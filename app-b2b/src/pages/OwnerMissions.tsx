import { useNavigate } from 'react-router-dom'
import { SetupEditor } from '../components/SetupEditor'
import { isSetupLocked } from '../domain/event'
import { ROUTES } from '../routes'
import { useShownStatus } from '../storage/useShownStatus'

// 사장님이 이벤트 시트(이벤트 이름, 달성 점수, 미션)를 꾸미는 화면 (Task 6, B-04·B-05)
export default function OwnerMissions() {
  const navigate = useNavigate()
  const status = useShownStatus()
  const locked = isSetupLocked({ status })
  // 1등이 모두 나온 뒤에는 다음 회차의 미션을 정하는 것이므로 새 회차 열기로 돌아간다
  const nextRound = status === 'awaiting-round'
  return (
    <section className="page-with-bar">
      <h1 className="page-title">{ROUTES.missions.title}</h1>
      <p className="page-note">
        {locked
          ? '볼러에게 보이는 이벤트 이름과 미션의 글자를 고칠 수 있어요. 적는 대로 이 기기에 저장돼요.'
          : '볼러가 볼 이벤트 시트를 꾸며요. 넣을 미션을 눌러 ●로 켜 주세요. 적는 대로 이 기기에 저장돼요.'}
      </p>
      {/* 글자를 고치던 중에 1등이 모두 나와 회차가 끝나면, 저장된 내용에서 새로 시작한다 */}
      <SetupEditor
        key={String(locked)}
        locked={locked}
        nextLabel={nextRound ? '새 회차 확인하기' : '최종 확인하기'}
        onNext={() => void navigate((nextRound ? ROUTES.round : ROUTES.open).path, { replace: true })}
      />
    </section>
  )
}
