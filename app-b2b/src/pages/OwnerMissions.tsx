import { useNavigate } from 'react-router-dom'
import { SetupEditor } from '../components/SetupEditor'
import { isSetupLocked } from '../domain/event'
import { ownerTitle, toStaffLabel } from '../ownerWork'
import { ROUTES } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { useShownStatus } from '../storage/useShownStatus'

// 사장님이 이벤트 시트(이벤트 이름, 달성 점수, 미션)를 꾸미는 화면 (Task 6, B-04·B-05)
export default function OwnerMissions() {
  const navigate = useNavigate()
  const { state } = useAppState()
  const status = useShownStatus()
  const locked = isSetupLocked({ status })
  // 열려 있는 동안은 적는 대로 볼러에게 보여 더 확인할 것이 없고, 1등이 모두 나온 뒤에는 다음 회차의 미션을 정하는 것이다
  const next = locked
    ? { label: toStaffLabel(state), to: ROUTES.staff.path }
    : status === 'awaiting-round'
      ? { label: '새 회차 확인하기', to: ROUTES.round.path }
      : { label: '최종 확인하기', to: ROUTES.open.path }
  return (
    <section className="page-with-bar">
      <h1 className="page-title">{ownerTitle('missions', state, status)}</h1>
      <p className="page-note">
        {locked
          ? '볼러에게 보이는 이벤트 이름과 미션의 글자를 고칠 수 있어요. 적는 대로 이 기기에 저장돼요.'
          : '볼러가 볼 이벤트 시트를 꾸며요. 넣을 미션을 눌러 ●로 켜 주세요. 적는 대로 이 기기에 저장돼요.'}
      </p>
      {/* 글자를 고치던 중에 1등이 모두 나와 회차가 끝나면, 저장된 내용에서 새로 시작한다 */}
      <SetupEditor
        key={String(locked)}
        locked={locked}
        nextLabel={next.label}
        onNext={() => void navigate(next.to, { replace: true })}
      />
    </section>
  )
}
