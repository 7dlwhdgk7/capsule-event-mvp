import { MAX_PLAYERS } from '../domain/entry'
import { handicapOf } from '../domain/score'
import { noticeLines, teamScore } from '../domain/setup'
import type { EventSetup } from '../domain/types'
import { Fold } from './Fold'
import { HiddenMissions } from './MissionList'

const count = (n: number) => n.toLocaleString('ko-KR')

// 도전하기 전에 확인하는 규칙 한 장 [확정 2026-12-24]. 실제 볼링장 시트처럼 점수 → 핸디와 뽑기권 → 이용 안내 순서로 둔다.
// 점수는 지금 도전하면 넘어야 하는 점수(오른 점수를 더한 것)다.
export function EventRules({ setup, raised }: { setup: EventSetup; raised: number }) {
  const { basePerPerson, baseDraws, scoreRules, scoreGuide } = setup
  const { rise, womanHandicap, games, proMan, proWoman } = scoreRules
  const score = basePerPerson + raised
  const guide = scoreGuide.trim()
  const missions = setup.missions.filter((m) => m.name.trim())
  const hidden = missions.filter((m) => m.kind !== 'personal')
  const notice = noticeLines(setup.notice)
  const pro = [proMan > 0 && `남자 ${count(proMan)}점`, proWoman > 0 && `여자 ${count(proWoman)}점`].filter(Boolean)

  return (
    <div className="counter-grid">
      <div className="counter-column">
        <section className="card" aria-labelledby="rules-score-title">
          <h2 id="rules-score-title" className="section-title">
            달성 점수
          </h2>
          <p className="rules-score">
            1인 기준 <strong>{count(score)}점</strong> 이상
            {guide && <span className="rule-sub">{guide} 점수예요. 팀은 모두 더한 점수로 봐요.</span>}
          </p>
          <ul className="team-scores">
            {Array.from({ length: MAX_PLAYERS }, (_, i) => i + 1).map((n) => (
              <li key={n}>
                {n}명 <strong>{count(teamScore(score, n))}점</strong>
              </li>
            ))}
          </ul>
          {rise > 0 && (
            <ul className="notice-list">
              <li>1등 상품이 나올 때마다 1인당 {count(rise)}점씩 올라요.</li>
              <li>월요일마다 시작 점수 {count(basePerPerson)}점으로 돌아가요.</li>
              <li>번호를 받으면 그때 점수로 정해져요. 그 뒤에 1등이 나와도 오르지 않아요.</li>
            </ul>
          )}
        </section>

        <section className="card" aria-label="핸디와 뽑기권">
          <dl className="rule-list">
            {handicapOf(scoreRules) > 0 && (
              <>
                <dt>여자 핸디</dt>
                <dd>
                  게임당 {count(womanHandicap)}점
                  <span className="rule-sub">
                    {count(games)}게임이면 달성 점수에서 {count(handicapOf(scoreRules))}점을 빼요
                  </span>
                </dd>
              </>
            )}
            {pro.length > 0 && (
              <>
                <dt>프로</dt>
                <dd>
                  {pro.join(' · ')}
                  <span className="rule-sub">점수가 오르지 않고 늘 같아요</span>
                </dd>
              </>
            )}
            <dt>기본 뽑기권</dt>
            {/* 달성 점수와 같아도 통과한다 (팀 합계 이상) */}
            <dd>{baseDraws > 0 ? `달성 점수 이상이면 1인당 ${baseDraws}장` : '없어요'}</dd>
            {missions.length > 0 && (
              <>
                <dt>미션 뽑기권</dt>
                {/* 달성 점수보다 낮으면 모든 미션이 실패 [확정 2026-12-16] */}
                <dd>달성 점수 이상이어야 성공한 미션의 뽑기권도 받아요</dd>
              </>
            )}
            {/* 그날까지만 [확정 2026-12-21]. 자정을 넘겨 여는 볼링장도 있어 날짜가 아니라 영업으로 적는다 */}
            <dt>사용 기한</dt>
            <dd>뽑기권은 받은 날 영업이 끝날 때까지만 쓸 수 있어요</dd>
            <dt>새 회차</dt>
            <dd>
              1등이 모두 나오면 캡슐통을 새로 채워 다음 회차를 열어요
              {rise > 0 && <span className="rule-sub">그때 달성 점수도 시작 점수로 돌아가요</span>}
            </dd>
          </dl>
        </section>
      </div>

      <div className="counter-column">
        {notice.length > 0 && (
          <section className="card" aria-labelledby="rules-notice-title">
            <h2 id="rules-notice-title" className="section-title">
              이용 안내
            </h2>
            <ul className="notice-list">
              {notice.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </section>
        )}
        {hidden.length > 0 && (
          <section className="card" aria-label="히든 미션">
            <Fold title={`히든 미션 ${hidden.length}개`} note="고르지 않아도 성공하면 뽑기권을 줘요">
              <HiddenMissions missions={hidden} />
              <p className="card-note">모든 미션은 한 게임 안에서 판정해요.</p>
            </Fold>
          </section>
        )}
      </div>
    </div>
  )
}
