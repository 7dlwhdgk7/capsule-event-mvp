import { Link, useNavigate } from 'react-router-dom'
import { CapsuleJar } from '../components/CapsuleJar'
import { ICONS_WHEN_FULL } from '../components/capsuleSlots'
import { MissionList } from '../components/MissionList'
import { PrizeTable } from '../components/PrizeTable'
import { TeamScores } from '../components/TeamScores'
import { useIdle } from '../components/useIdle'
import { countAll, countByGrade, fullRemaining } from '../domain/capsule'
import { hasOldSetup, isBeforeFirstDraw } from '../domain/entry'
import { isValidScore } from '../domain/setup'
import type { EventSetup, EventStatus } from '../domain/types'
import { ROUTES } from '../routes'
import { useAppState } from '../storage/appStateContext'

const count = (n: number) => n.toLocaleString('ko-KR')

/** 아무도 누르거나 움직이지 않은 채 이만큼 지나면 다음 볼러를 위해 처음으로 돌아간다 [제안 2026-12-24] */
const REST_MS = 60_000

/** 진행 중이 아닐 때 맨 위에 두는 안내. 상품과 규칙은 그대로 보여 주고 '도전하기'만 숨긴다 [확정 2026-12-17] */
const NOTICE: Record<Exclude<EventStatus, 'open' | 'preparing'>, { title: string; text: string }> = {
  paused: {
    title: '잠시 멈췄어요',
    text: '다시 열리면 도전하고 캡슐을 뽑을 수 있어요. 남은 뽑기권도 그때 이어서 뽑고, 받은 날 영업이 끝날 때까지만 쓸 수 있어요. 궁금한 점은 직원에게 물어봐 주세요.',
  },
  'awaiting-round': {
    title: '1등이 모두 나왔어요',
    text: '캡슐통을 새로 채워 다음 회차를 준비하고 있어요. 남은 뽑기권은 새 회차가 열리면 이어서 뽑고, 받은 날 영업이 끝날 때까지만 쓸 수 있어요.',
  },
}

// 이벤트 안내 (B-05, Task 8): 볼러가 가입 없이 상품, 남은 수량, 지금 확률, 기준 점수, 미션을 본다.
// 볼러 앱의 이벤트 상세 순서를 따른다 [확정 2026-12-17]: 이름 → 캡슐통 → 상품과 확률 → 규칙 → 미션 → '도전하기'
// 이름 아래에 참여하는 순서 4단계와 참가비 안내를 둔다 [확정 2026-12-24].
// 진행 중에는 대기 화면(Welcome)을 눌러야 나오고, 진행 중이 아니면 첫 화면에 바로 나온다.
export default function CounterHome() {
  const { state } = useAppState()
  const navigate = useNavigate()
  const { box, setup, status } = state

  // 앞사람이 아래까지 읽고 가면 다음 볼러는 중간부터 보게 된다
  useIdle(REST_MS, () => {
    if (status === 'open') void navigate(ROUTES.home.path, { replace: true })
    else window.scrollTo(0, 0)
  })

  if (status === 'preparing' || box === null) {
    return (
      <section className="page-stack counter-page">
        <div>
          <h1 className="page-title">이벤트를 준비하고 있어요</h1>
          <p className="page-lead">준비가 끝나면 이 화면에서 상품과 남은 수량, 미션을 볼 수 있어요.</p>
        </div>
      </section>
    )
  }

  const left = countAll(box.prizes, box.remaining)
  const total = countAll(box.prizes, fullRemaining(box.prizes))
  // 그림 1개가 캡슐 몇 개인지. 나누어떨어질 때만 범례에 숫자를 적는다
  const perIcon = total / ICONS_WHEN_FULL
  const legend =
    perIcon === 1
      ? '그림의 색은 등급이에요.'
      : Number.isInteger(perIcon)
        ? `그림은 ${count(perIcon)}개를 1개로 줄여 그렸고, 색은 등급이에요.`
        : '그림은 남은 비율대로 그렸고, 색은 등급이에요.'
  const open = status === 'open'
  const notice = status === 'open' ? null : NOTICE[status]
  const guide = setup.scoreGuide.trim()
  // 새 회차 준비 중에는 사장님이 다음 회차 값을 고치는 중일 수 있다. 쓸 수 없는 점수와 이름 없는 미션은 볼러에게 보이지 않는다
  const scoreOk = isValidScore(setup.basePerPerson)
  const missions = setup.missions.filter((m) => m.name.trim())
  const canPick = missions.some((m) => m.kind === 'personal')
  // 미션이 바뀌기 전에 번호를 받은 팀이 아직 있으면, 여기 보이는 미션과 다르게 확인한다고 알린다 (Task 13)
  const someOld = state.entries.some((e) => isBeforeFirstDraw(e) && hasOldSetup(state, e))

  return (
    <div className={open ? 'counter-page page-with-bar' : 'counter-page'}>
      <div className="page-stack">
        <h1 className="page-title guide-title">{setup.name.trim() || '캡슐 이벤트'}</h1>

        {notice && (
          <section className="card counter-notice" aria-labelledby="counter-notice-title">
            <h2 id="counter-notice-title">{notice.title}</h2>
            <p>{notice.text}</p>
          </section>
        )}

        <Steps setup={setup} canPick={canPick} scoreOk={scoreOk} />

        {/* 넓은 화면(1024px부터)은 왼쪽 캡슐통·상품, 오른쪽 규칙·미션 */}
        <div className="counter-grid">
          <div className="counter-column">
            <section className="card jar-card" aria-label="캡슐통">
              <CapsuleJar leftByGrade={countByGrade(box.prizes, box.remaining)} total={total} />
              <div>
                <p className="jar-label">제{box.round}회차 남은 캡슐</p>
                <p className="jar-count">
                  {count(left)}
                  <span>/{count(total)}</span>
                </p>
                <p className="jar-promise">모든 캡슐에 상품이 있어요.</p>
                <p className="jar-legend">{legend}</p>
              </div>
            </section>

            <section className="counter-section" aria-labelledby="counter-prizes-title">
              <h2 id="counter-prizes-title" className="section-title">
                상품과 확률
              </h2>
              {/* 아주 좁거나 크게 확대하면 표만 카드 안에서 옆으로 움직인다 (볼러 앱과 같음) */}
              <div className="card prize-card">
                <p className="card-note">뽑기권 1장으로 캡슐 1개를 뽑아요. 확률은 지금 남은 수량으로 계산했어요.</p>
                <PrizeTable prizes={box.prizes} remaining={box.remaining} />
              </div>
            </section>
          </div>

          <div className="counter-column">
            <section className="counter-section" aria-labelledby="counter-rules-title">
              <h2 id="counter-rules-title" className="section-title">
                이벤트 규칙
              </h2>
              <div className="card">
                <dl className="rule-list">
                  <dt>기준 점수</dt>
                  <dd>
                    {scoreOk ? (
                      <>
                        {guide && `${guide} `}1인당 {count(setup.basePerPerson)}점 이상
                        <span className="rule-sub">
                          팀은 합계로 봐요. <TeamScores perPerson={setup.basePerPerson} />
                        </span>
                      </>
                    ) : (
                      '직원에게 물어봐 주세요'
                    )}
                  </dd>
                  <dt>기본 뽑기권</dt>
                  <dd>
                    {/* 기준 점수와 같아도 통과한다 (팀 합계 이상) */}
                    {setup.baseDraws > 0 ? `기준 점수 이상이면 1인당 ${setup.baseDraws}장` : '없어요'}
                  </dd>
                  {missions.length > 0 && (
                    <>
                      <dt>미션 뽑기권</dt>
                      {/* 기준 점수보다 낮으면 모든 미션이 실패 [확정 2026-12-16] */}
                      <dd>기준 점수 이상이어야 성공한 미션의 뽑기권도 받아요</dd>
                    </>
                  )}
                  {someOld && (
                    <>
                      <dt>먼저 받은 번호</dt>
                      <dd>미션이나 기준 점수가 바뀌기 전에 번호를 받은 팀은 받을 때의 내용으로 확인해요</dd>
                    </>
                  )}
                  {/* 그날까지만 [확정 2026-12-21]. 자정을 넘겨 여는 볼링장도 있어 날짜가 아니라 영업으로 적는다 */}
                  <dt>사용 기한</dt>
                  <dd>뽑기권은 받은 날 영업이 끝날 때까지만 쓸 수 있어요</dd>
                  <dt>새 회차</dt>
                  <dd>1등이 모두 나오면 캡슐통을 새로 채워 다음 회차를 열어요</dd>
                </dl>
              </div>
            </section>

            <section className="counter-section" aria-labelledby="counter-missions-title">
              <h2 id="counter-missions-title" className="section-title">
                {missions.length > 0 ? `미션 ${missions.length}개` : '미션'}
              </h2>
              <div className="card">
                <MissionList missions={missions} maxPicks={setup.maxPicks} />
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* 진행 중일 때만 도전할 수 있다 */}
      {open && (
        <div className="action-bar counter-bar">
          <Link to={ROUTES.join.path} replace className="button button--accent action-next">
            도전하기
          </Link>
        </div>
      )}
    </div>
  )
}

/** 참여하는 순서 [확정 2026-12-24]. 점수는 볼러가 가장 먼저 묻는 것이라 규칙까지 내리지 않아도 보이게 한다 */
function Steps({ setup, canPick, scoreOk }: { setup: EventSetup; canPick: boolean; scoreOk: boolean }) {
  const guide = setup.scoreGuide.trim()
  return (
    <section className="card" aria-labelledby="counter-steps-title">
      <h2 id="counter-steps-title" className="section-title steps-title">
        이렇게 진행해요
      </h2>
      <ol className="steps">
        <li>{canPick ? '미션 고르고 번호 받기' : '번호 받기'}</li>
        <li>
          볼링 치기
          {scoreOk && (
            <span>
              {/* 1인당 점수만 적으면 팀원 한 명씩 모두 넘겨야 하는 줄 안다 */}
              {guide && `${guide} `}1인당 {count(setup.basePerPerson)}점 이상, <span>팀은 합계로 봐요</span>
            </span>
          )}
        </li>
        <li>직원에게 확인받기</li>
        <li>받은 뽑기권만큼 캡슐 뽑기</li>
      </ol>
      {/* 앱은 결제를 다루지 않는다. 참가비가 있는 곳도 없는 곳도 맞는 말로 적는다 */}
      <p className="card-note">참가비가 있는지는 직원에게 물어봐 주세요.</p>
    </section>
  )
}
