import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { NoticePage } from '../components/NoticePage'
import type { AppState } from '../domain/types'
import { AppStateContext } from './appStateContext'
import { StorageBlocked } from './StorageBlocked'
import { loadState, saveState } from './store'

// 앱을 열 때 저장된 상태를 한 번 불러와 모든 화면이 함께 쓴다.
export function AppStateProvider({ children }: { children: ReactNode }) {
  const [loaded] = useState(loadState)

  if (loaded.kind === 'broken') {
    return (
      <NoticePage title="저장된 기록을 읽지 못했어요" action="새로고침" onAction={() => window.location.reload()}>
        <p>기록은 지우지 않고 그대로 두었어요. 새로고침해도 이 화면이 나오면 볼러에게 지금은 도전하거나 뽑을 수 없다고 알려 주세요.</p>
        <p>브라우저의 인터넷 사용 기록을 지우면 이벤트 기록도 사라지니 지우지 마세요.</p>
      </NoticePage>
    )
  }
  if (loaded.kind === 'unavailable') return <StorageBlocked />
  return <Ready initial={loaded.state}>{children}</Ready>
}

function Ready({ initial, children }: { initial: AppState; children: ReactNode }) {
  const [state, setState] = useState(initial)
  // 열자마자 한 번 저장해 본다. 첫 볼러가 온 뒤에야 저장이 안 되는 것을 알게 되지 않도록
  const [saveFailed, setSaveFailed] = useState(() => !saveState(initial))
  // 화면이 다시 그려지기 전에 두 번 눌러도 앞의 변경 위에서 이어지게 한다
  const latest = useRef(initial)
  // 저장하지 못했지만 버리면 안 되는 변경(keepIfFailed)을 반영한 상태. 화면을 나가도 남고, 다음 저장 때 함께 저장한다
  const kept = useRef<AppState | null>(null)

  const save = (next: AppState, keepIfFailed: boolean): boolean => {
    const saved = saveState(next)
    setSaveFailed(!saved)
    if (saved) {
      latest.current = next
      kept.current = null
      setState(next)
    } else if (keepIfFailed) {
      kept.current = next
    }
    return saved
  }

  return (
    <AppStateContext
      value={{
        state,
        saveFailed,
        update: (change, options) => save(change(kept.current ?? latest.current), options?.keepIfFailed ?? false),
        unsaved: () => kept.current,
        retrySave: () => void save(kept.current ?? latest.current, kept.current !== null),
      }}
    >
      {children}
    </AppStateContext>
  )
}
