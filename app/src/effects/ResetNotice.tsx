import { gradeLabel } from '../data/prizes'
import { JACKPOT_GRADE } from './confetti'

/**
 * S등급이 모두 나와 캡슐통을 새로 채운다는 안내 (F-13, Task 19).
 * 폭죽이 끝난 뒤, 여러 장이면 모두 연 뒤에 한 번 나오고, 화면의 "제N회차 시작하기"를 누르면 새 통으로 바뀐다 [확정 2026-12-22].
 */
export function ResetNotice({
  round,
  already,
}: {
  /** 새 회차 */
  round: number
  /** 한 번에 뽑은 것 중 이미 새 회차의 통에서 나온 캡슐 수 */
  already: number
}) {
  return (
    <>
      <p className="reset-title">{gradeLabel(JACKPOT_GRADE)}이 모두 나왔어요!</p>
      <p className="reset-text">캡슐통을 새로 채울게요.</p>
      {already > 0 && (
        <p className="reset-text">
          이어서 나온 {already}개는 제{round}회차 캡슐이에요.
        </p>
      )}
    </>
  )
}
