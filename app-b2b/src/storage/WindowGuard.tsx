import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { NoticePage } from '../components/NoticePage'
import { ROLE_NAME, lockName } from '../role'
import type { Role } from '../role'
import { StorageBlocked } from './StorageBlocked'

/** 새로고침할 때 앞 화면이 닫히는 동안은 안내를 띄우지 않고 기다린다 */
export const BLOCK_NOTICE_MS = 1000

type Turn = 'checking' | 'mine' | 'blocked' | 'denied' | 'unsupported'

// 볼러용과 운영자용은 함께 열어 두지만 [확정 2026-12-29], 같은 화면을 창 두 개로 열면 먼저 연 창만 쓴다 [확정 2026-12-16].
// 두 창이 함께 뽑으면 같은 캡슐이 두 번 나올 수 있기 때문이다. 뽑는 것은 볼러용 창 하나뿐이다.
// 먼저 연 창이 닫히면 브라우저가 차례를 넘겨주므로 기다리던 창이 저절로 열린다.
export function WindowGuard({ role, children }: { role: Role; children: ReactNode }) {
  const [turn, setTurn] = useState<Turn>(() => ('locks' in navigator ? 'checking' : 'unsupported'))

  useEffect(() => {
    if (!('locks' in navigator)) return
    const waiting = new AbortController()
    let release = () => {}
    const closed = new Promise<void>((resolve) => {
      release = resolve
    })
    const timer = window.setTimeout(() => setTurn('blocked'), BLOCK_NOTICE_MS)

    navigator.locks
      .request(lockName(role), { signal: waiting.signal }, () => {
        window.clearTimeout(timer)
        if (!waiting.signal.aborted) setTurn('mine')
        return closed // 이 창이 닫힐 때까지 차례를 놓지 않는다
      })
      .catch((error: unknown) => {
        if (waiting.signal.aborted) return
        window.clearTimeout(timer)
        // 쿠키와 사이트 데이터를 막아 두면 크롬은 저장을 해 보기 전에 여기서 SecurityError 로 거절한다. 업데이트해도 풀리지 않는다
        setTurn(error instanceof DOMException && error.name === 'SecurityError' ? 'denied' : 'unsupported')
      })

    return () => {
      window.clearTimeout(timer)
      waiting.abort()
      release()
    }
  }, [role])

  if (turn === 'mine') return children
  if (turn === 'checking') return null
  if (turn === 'denied') return <StorageBlocked />
  if (turn === 'unsupported') {
    return (
      <NoticePage title="이 브라우저에서는 이벤트를 열 수 없어요">
        <p>브라우저를 최신 버전으로 업데이트한 뒤 다시 열어 주세요.</p>
      </NoticePage>
    )
  }
  return (
    <NoticePage title={`${ROLE_NAME[role]} 화면이 다른 창에 열려 있어요`}>
      <p>먼저 연 창에서 계속해 주세요. 그 창을 닫으면 여기에서 이어서 쓸 수 있어요.</p>
    </NoticePage>
  )
}
