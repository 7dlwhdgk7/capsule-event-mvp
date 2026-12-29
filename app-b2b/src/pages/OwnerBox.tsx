import { Link, useLocation, useNavigate } from 'react-router-dom'
import { BoxSummary } from '../components/BoxSummary'
import { PrizeEditor } from '../components/PrizeEditor'
import { canCancelOpen, isPrizeListLocked } from '../domain/event'
import { isSetupDone } from '../domain/setup'
import { isFromCheck, ownerTitle, toStaffLabel } from '../ownerWork'
import { ROUTES } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { useShownBox, useShownStatus } from '../storage/useShownStatus'

// 사장님이 캡슐통에 넣을 상품을 적는 화면 (Task 5, B-02).
// 이벤트를 연 뒤에는 이번 회차의 구성을 볼 수만 있다 (Task 7, PRD_B2B 5.4)
export default function OwnerBox() {
  const navigate = useNavigate()
  const { state } = useAppState()
  const status = useShownStatus()
  const box = useShownBox()
  const fromCheck = isFromCheck(useLocation().state)

  if (isPrizeListLocked(state) && box) {
    const ended = status === 'awaiting-round'
    const first = box.round === 1
    return (
      <section>
        <h1 className="page-title">{ownerTitle('box', state, status)}</h1>
        <p className="page-note">
          {ended
            ? '1등이 모두 나와 이번 회차가 끝났어요. 다음 회차의 상품은 새 회차 열기에서 정해요.'
            : `제${box.round}회차가 열려 있어 상품과 수량은 볼 수만 있어요.`}
        </p>
        {!ended && canCancelOpen(state) && (
          <div className="card locked-note">
            {/* 열기는 연 자리에서 취소한다 */}
            <p>아직 아무도 뽑지 않았어요. 수량이 틀렸다면 열기를 취소하고 고쳐 주세요.</p>
            <Link to={(first ? ROUTES.open : ROUTES.round).path} replace className="button button--line">
              열기 취소하러 가기
            </Link>
          </div>
        )}
        {ended && (
          <Link to={ROUTES.round.path} replace className="button button--accent locked-link">
            새 회차 열기
          </Link>
        )}
        <section className="card" aria-labelledby="locked-prizes-title">
          <h2 id="locked-prizes-title" className="section-title locked-prizes-title">
            제{box.round}회차 상품
          </h2>
          <BoxSummary prizes={box.prizes} remaining={box.remaining} />
        </section>
      </section>
    )
  }

  // 최종 확인에서 고치러 왔으면 그 자리로 바로 돌아간다. 이벤트 준비에서 상품만 고치러 왔으면,
  // 미션까지 정한 뒤에는 준비를 어디까지 했는지 보이는 곳으로 돌아간다 [확정 2026-12-29]
  const next = fromCheck
    ? { label: '최종 확인하기', to: ROUTES.open.path }
    : isSetupDone(state.setup)
      ? { label: toStaffLabel(state), to: ROUTES.staff.path }
      : { label: '미션 정하기', to: ROUTES.missions.path }
  return (
    <section className="page-with-bar">
      <h1 className="page-title">{ROUTES.box.title}</h1>
      <p className="page-note">캡슐에 넣을 상품과 수량을 등급별로 적어 주세요. 적는 대로 이 기기에 저장돼요.</p>
      <PrizeEditor nextLabel={next.label} onNext={() => void navigate(next.to, { replace: true })} />
    </section>
  )
}
