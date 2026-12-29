import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { NoticePage } from '../components/NoticePage'
import type { AppState } from '../domain/types'
import { AppStateContext } from './appStateContext'
import { StorageBlocked } from './StorageBlocked'
import { STORAGE_KEY, loadState, saveState, savedText } from './store'

type Change = (state: AppState) => AppState

// 앱을 열 때 저장된 상태를 한 번 불러와 모든 화면이 함께 쓴다.
// 볼러용과 운영자용은 창이 따로다 [확정 2026-12-29]. 한쪽이 저장하면 다른 쪽이 바로 읽어 화면을 바꾼다.
export function AppStateProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState(loadState)

  if (loaded.kind === 'broken') {
    return (
      <NoticePage title="저장된 기록을 읽지 못했어요" action="새로고침" onAction={() => window.location.reload()}>
        <p>기록은 지우지 않고 그대로 두었어요. 새로고침해도 이 화면이 나오면 볼러에게 지금은 도전하거나 뽑을 수 없다고 알려 주세요.</p>
        <p>브라우저의 인터넷 사용 기록을 지우면 이벤트 기록도 사라지니 지우지 마세요.</p>
      </NoticePage>
    )
  }
  if (loaded.kind === 'unavailable') return <StorageBlocked />
  return (
    <Ready initial={loaded.state} onBroken={() => setLoaded({ kind: 'broken' })}>
      {children}
    </Ready>
  )
}

function Ready({ initial, onBroken, children }: { initial: AppState; onBroken: () => void; children: ReactNode }) {
  const [state, setState] = useState(initial)
  // 열자마자 한 번 저장해 본다. 첫 볼러가 온 뒤에야 저장이 안 되는 것을 알게 되지 않도록
  const [saveFailed, setSaveFailed] = useState(() => !saveState(initial))
  // 화면이 다시 그려지기 전에 두 번 눌러도 앞의 변경 위에서 이어지게 한다
  const latest = useRef(initial)
  /** latest 를 읽거나 저장했을 때의 글. 다른 창이 그 뒤에 바꿨는지 이것과 견준다 */
  const [firstText] = useState(savedText)
  const seen = useRef(firstText)
  // 저장하지 못했지만 버리면 안 되는 변경(keepIfFailed). 화면을 나가도 남고, 다음 저장 때 함께 저장한다.
  // 결과가 아니라 변경을 기억한다: 그사이 다른 창이 바꾼 것을 되돌리지 않게
  const kept = useRef<Change[]>([])

  /** 다른 창이 저장한 것을 읽어 온다. 읽을 수 없는 기록이면 false: 덮어쓰지 않는다 */
  const catchUp = (): boolean => {
    const text = savedText()
    // 기록이 없어졌으면 이 창이 가진 것을 지킨다. 다음 저장 때 다시 적힌다
    if (text === null || text === seen.current) return true
    const loaded = loadState()
    if (loaded.kind !== 'ok') {
      onBroken()
      return false
    }
    seen.current = text
    latest.current = loaded.state
    setState(loaded.state)
    return true
  }
  const onOtherSave = useEffectEvent(() => void catchUp())
  /**
   * 브라우저의 기록을 모두 지웠다. 이 창이 가진 것을 바로 다시 적는다.
   * 그대로 두면 다른 창이 새로 켜지면서 빈 기록을 저장하고, 이 창도 그것을 따라간다
   */
  const onCleared = useEffectEvent(() => {
    if (savedText() === null && saveState(latest.current)) seen.current = savedText()
  })
  useEffect(() => {
    // storage 는 다른 창이 저장했을 때만 온다. 이 창이 저장한 것은 오지 않는다
    const listen = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) onOtherSave()
      else if (e.key === null) onCleared()
    }
    // 잠들었던 창은 그사이의 알림을 못 받았을 수 있어, 다시 보일 때 한 번 더 읽는다
    const wake = () => onOtherSave()
    window.addEventListener('storage', listen)
    window.addEventListener('pageshow', wake)
    document.addEventListener('visibilitychange', wake)
    return () => {
      window.removeEventListener('storage', listen)
      window.removeEventListener('pageshow', wake)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [])

  const save = (changes: Change[], keepIfFailed: boolean): boolean => {
    if (!catchUp()) return false
    const next = withChanges(latest.current, changes)
    const saved = saveState(next)
    setSaveFailed(!saved)
    if (saved) {
      seen.current = savedText()
      latest.current = next
      kept.current = []
      setState(next)
    } else if (keepIfFailed) {
      kept.current = changes
    }
    return saved
  }

  return (
    <AppStateContext
      value={{
        state,
        saveFailed,
        update: (change, options) => save([...kept.current, change], options?.keepIfFailed ?? false),
        unsaved: () => (kept.current.length > 0 ? withChanges(latest.current, kept.current) : null),
        retrySave: () => void save(kept.current, kept.current.length > 0),
      }}
    >
      {children}
    </AppStateContext>
  )
}

const withChanges = (state: AppState, changes: readonly Change[]) => changes.reduce((s, change) => change(s), state)
