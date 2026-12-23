import type { AppState } from '../domain/types'
import { useAppState } from '../storage/appStateContext'
import { hasRecords } from '../storage/store'
import { ConfirmSheet } from './ConfirmSheet'
import { useAccountActions } from './useAccountActions'

/** "처음부터 다시 체험" 확인 창 (F-20). 메뉴와 마이페이지에서 함께 쓴다 */
export function ResetSheet({ onClose }: { onClose: () => void }) {
  const { state } = useAppState()
  const { restart } = useAccountActions()
  return <ResetConfirm state={state} onConfirm={restart} onClose={onClose} />
}

/** 지금 보이지 않는 기록도 함께 지워질 때 덧붙이는 말. 없으면 null */
function hiddenRecords(state: AppState): string | null {
  if (state.others.length > 0) return '다른 닉네임으로 체험한 기록도 함께 지워져요.'
  if (state.nickname === null && hasRecords(state)) return '로그아웃한 닉네임의 기록도 함께 지워져요.'
  return null
}

/** 확인 창의 내용. 앱이 멈춘 화면(ErrorScreen)에서도 쓰므로 상태를 넘겨받는다 */
export function ResetConfirm({
  state,
  onConfirm,
  onClose,
}: {
  state: AppState
  onConfirm: () => void
  onClose: () => void
}) {
  const hidden = hiddenRecords(state)
  return (
    <ConfirmSheet title="처음부터 다시 체험할까요?" action="모두 지우고 다시 체험" onConfirm={onConfirm} onClose={onClose}>
      <p className="sheet-text">
        이 기기에 저장된 닉네임, 참여 기록, 뽑기권, 뽑은 상품이 모두 지워지고 캡슐통도 처음 상태로 돌아가요. 지운 기록은
        되돌릴 수 없어요.
      </p>
      {hidden && <p className="sheet-text">{hidden}</p>}
    </ConfirmSheet>
  )
}
