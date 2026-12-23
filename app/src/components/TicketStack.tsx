import type { CSSProperties } from 'react'
import { DROP_MS } from '../domain/result'

// 뽑기권 획득 연출 (Task 14): 받은 장수만큼 뽑기권 표가 쌓인다 [확정 2026-12-17 — "표가 한 장씩 쌓임"].
// 소리·진동 없이 화면만 [확정 2026-12-15]. 꾸밈이라 화면 읽기 프로그램은 건너뛴다 (장수는 제목이 알려 줌).

type Props = {
  /** 지금 보이는 표 수 (한 장씩 늘어난다) */
  shown: number
  /** 받은 장수: 다 쌓였을 때의 높이만큼 자리를 미리 잡아 화면이 밀리지 않게 */
  total: number
  /** 방금 받았을 때만 표가 떨어지며 쌓인다 (다시 열었을 때는 쌓인 모습 그대로) */
  live: boolean
}

export function TicketStack({ shown, total, live }: Props) {
  return (
    <div
      className={live ? 'ticket-stack ticket-stack--live' : 'ticket-stack'}
      style={{ '--total': Math.max(total, 1), '--drop': `${DROP_MS}ms` } as CSSProperties}
      aria-hidden="true"
    >
      {total === 0 ? (
        <span className="ticket ticket--empty">0장</span>
      ) : (
        Array.from({ length: shown }, (_, i) => (
          <span key={i} className="ticket" style={{ '--i': i } as CSSProperties}>
            뽑기권
          </span>
        ))
      )}
    </div>
  )
}
