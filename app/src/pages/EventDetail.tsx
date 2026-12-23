import { useId } from 'react'
import { Link } from 'react-router-dom'
import { CapsuleJar } from '../components/CapsuleJar'
import { PrizeTable } from '../components/PrizeTable'
import { BASIC_EVENT } from '../data/events'
import { FULL_BOX, PRIZES } from '../data/prizes'
import { countAll, countByGrade } from '../domain/capsule'
import { openStep } from '../domain/progress'
import { teamBaseScore } from '../domain/tickets'
import { ROUTES, loginState, openStepPath } from '../routes'
import { useAppState } from '../storage/appStateContext'

/** 기준 점수 설명에 예로 드는 인원 */
const EXAMPLE_PLAYERS = 3

// 이벤트 상세 (F-02, F-12): 로그인 없이 캡슐통·상품·규칙·참여 전 안내를 보고 참여한다
export default function EventDetail() {
  const { state } = useAppState()
  const { round, remaining } = state.box
  const event = BASIC_EVENT
  const playingId = useId()
  const left = countAll(PRIZES, remaining)
  const total = countAll(PRIZES, FULL_BOX)
  // 이미 참여 중이면 "참여하기" 대신 남은 단계로 바로 보낸다 [확정 2026-12-22]
  const playing = state.nickname === null ? null : openStep(state.participations)
  // 가득 찬 통이 그림에서 캡슐 50개쯤으로 보이게
  const perIcon = Math.ceil(total / 50)

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">{event.name}</h1>
        <p className="page-lead">{event.summary}</p>
      </div>

      <section className="card jar-card" aria-label="캡슐통">
        <CapsuleJar leftByGrade={countByGrade(PRIZES, remaining)} perIcon={perIcon} />
        <div>
          <p className="jar-label">제{round}회차 남은 캡슐</p>
          <p className="jar-count">
            {left}
            <span>/{total}</span>
          </p>
          <p className="jar-promise">모든 캡슐에 상품이 있어요.</p>
          <p className="jar-legend">그림은 {perIcon}개를 1개로 줄여 그렸고, 색은 등급이에요.</p>
        </div>
      </section>

      <h2 className="section-title">상품과 확률</h2>
      <section className="card prize-card" aria-label="상품과 확률">
        <p className="card-note">뽑기권 1장으로 캡슐 1개를 뽑아요. 확률은 지금 남은 수량으로 계산했어요.</p>
        <PrizeTable remaining={remaining} />
      </section>

      <h2 className="section-title">이벤트 규칙</h2>
      <section className="card" aria-label="이벤트 규칙">
        <dl className="rule-list">
          <dt>참가 인원</dt>
          <dd>
            {event.minPlayers}~{event.maxPlayers}명
          </dd>
          <dt>게임 수</dt>
          <dd>{event.games}게임</dd>
          <dt>기준 점수</dt>
          <dd>
            1인당 {event.basePerPerson}점 ({EXAMPLE_PLAYERS}명이면 팀 합계{' '}
            {teamBaseScore(event.basePerPerson, EXAMPLE_PLAYERS)}점)
          </dd>
          <dt>기본 뽑기권</dt>
          <dd>기준 점수를 채운 게임마다 팀원 모두 1장씩</dd>
          <dt>미션 뽑기권</dt>
          {/* \u00a0: 좁은 화면에서 '한 게임에'가 두 줄로 갈라지지 않게 */}
          <dd>
            게임마다 달성한 사람만 미션 1개에 1장씩, {'한\u00a0게임에'} 1인당 최대 {event.missionTicketCapPerGame}장
          </dd>
          <dt>인증 방법</dt>
          <dd>체험판은 실제 인증 없이 결과를 직접 선택</dd>
        </dl>
        <p className="card-note">게임 수와 기준 점수는 체험판 예시예요.</p>
      </section>

      <h2 className="section-title">미션 {event.missions.length}개</h2>
      <section className="card" aria-label="미션">
        <ul className="bullet-list">
          {event.missions.map((mission) => (
            <li key={mission.id}>{mission.name}</li>
          ))}
        </ul>
      </section>

      <h2 className="section-title">참여 전 안내</h2>
      <section className="card" aria-label="참여 전 안내">
        <ul className="bullet-list">
          {event.notices.map((notice) => (
            <li key={notice}>{notice}</li>
          ))}
        </ul>
      </section>

      {/* 참여할 때는 로그인이 필요하다 [확정]: 로그인 전이면 로그인을 거쳐 결제로 */}
      <div className="action-bar submit-bar">
        {playing ? (
          <>
            <p id={playingId} className="field-hint">
              이미 참여 중이에요.
            </p>
            <Link to={openStepPath(playing)} className="button button--accent" aria-describedby={playingId}>
              이어서 하기
            </Link>
          </>
        ) : (
          <Link
            to={state.nickname === null ? ROUTES.login.path : ROUTES.pay.path}
            state={state.nickname === null ? loginState(ROUTES.pay.path) : undefined}
            className="button button--accent"
          >
            참여하기
          </Link>
        )}
      </div>
    </div>
  )
}
