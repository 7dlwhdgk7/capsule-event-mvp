import { DRAWS_PER_MISSION } from '../domain/setup'
import type { Mission } from '../domain/types'
import { Sheet } from './Sheet'
import { meaningOf, nameOf } from './missionText'
import { isFirstPress } from './press'

/** 미션 상자 오른쪽 위의 i. 미션의 뜻은 상자에 적지 않고 이 버튼을 누르면 창으로 보여 준다 [확정 2026-12-24] */
export function MissionInfoButton({ mission, onOpen }: { mission: Mission; onOpen: () => void }) {
  // 뜻을 적지 않은 미션에는 보여 줄 것이 없다
  if (meaningOf(mission) === null) return null
  return <InfoButton of={nameOf(mission)} onOpen={onOpen} />
}

/** 자세한 설명을 창으로 여는 i 버튼. of 는 무엇의 설명인지 */
export function InfoButton({ of, onOpen }: { of: string; onOpen: () => void }) {
  return (
    <button
      type="button"
      className="mission-info"
      aria-label={`${of} 설명 보기`}
      aria-haspopup="dialog"
      onClick={(e) => isFirstPress(e) && onOpen()}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" />
        <path d="M12 11.2v5.2M12 7.6v.01" />
      </svg>
    </button>
  )
}

/** 미션 하나의 설명 창. onEdit 이 있으면 '고치기'도 둔다 (사장님 화면에서 켠 미션) [확정 2026-12-29] */
export function MissionInfoSheet({
  mission,
  ticket = '뽑기권',
  onEdit,
  onClose,
}: {
  mission: Mission
  /** 장수 앞말. 팀이 받는 미션은 '팀에 뽑기권' */
  ticket?: string
  onEdit?: () => void
  onClose: () => void
}) {
  return (
    <Sheet title={nameOf(mission)} onClose={onClose}>
      <p className="sheet-text mission-info-text">{mission.meaning.trim() || '뜻을 적지 않았어요.'}</p>
      <p className="mission-info-foot">
        <span>{mission.level}</span>{' '}
        <strong>
          {ticket} {DRAWS_PER_MISSION}장
        </strong>
      </p>
      {onEdit ? (
        <div className="mission-info-actions">
          <button type="button" className="button button--line" onClick={onEdit}>
            고치기
          </button>
          <InfoClose />
        </div>
      ) : (
        <InfoClose />
      )}
    </Sheet>
  )
}

/** 설명 창의 닫기. 먼저 창을 닫아야 브라우저가 키보드 위치를 i 버튼으로 되돌린다 */
export const InfoClose = () => (
  <button type="button" className="button button--accent mission-info-close" onClick={(e) => e.currentTarget.closest('dialog')?.close()}>
    닫기
  </button>
)
