import { useEffect, useRef, useState } from 'react'
import type { ReactNode, Ref } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { HiddenMissions } from '../components/MissionList'
import { MissionPicker } from '../components/MissionPicker'
import { PickedCards } from '../components/PickedCards'
import { Sheet } from '../components/Sheet'
import { isFirstPress } from '../components/press'
import { useIdle } from '../components/useIdle'
import { SETTLE_MS, useSettled } from '../components/useSettled'
import { MAX_PLAYERS, addEntry } from '../domain/entry'
import { teamScore } from '../domain/setup'
import type { AppState, EventSetup, Mission } from '../domain/types'
import { ROUTES } from '../routes'
import { useAppState } from '../storage/appStateContext'

const count = (n: number) => n.toLocaleString('ko-KR')

/** 아무도 누르지 않은 채 이만큼 지나면 계속할지 묻는다 [제안] */
export const ASK_MS = 90_000
/** 묻고 나서 이만큼 더 지나면 첫 화면으로 돌아간다 [제안] */
export const LEAVE_MS = 20_000

type Step =
  | { at: 'people' }
  /** player 는 0부터. fixing 이면 확인 화면의 '고치기'로 온 것이라 다시 확인 화면으로 돌아간다 */
  | { at: 'pick'; player: number; fixing?: boolean }
  | { at: 'check' }
  | { at: 'done'; no: number }

// 미션 먼저 고르기 (B-16, Task 9-1): 인원 → 볼러별 미션 → 고른 내용 확인 → 번호.
// 한 사람씩 차례로 고르고, 인원은 숫자 버튼 하나로 고르며, 하나도 안 골라도 넘어간다 [확정 2026-12-21].
// 번호를 받으면 고른 미션을 바꿀 수 없다 (낙장불입) [확정 2026-12-21]. 그래서 받기 전에 한 번 더 보여 준다.
// 이름과 연락처는 묻지 않는다. 번호를 받기 전에 나가면 고른 것은 남지 않는다.
// 받은 번호는 새로고침해도 '처음으로'를 누를 때까지 다시 보여 준다 [제안 2026-12-22]. 못 본 채 번호를 하나 더 받지 않게.
export default function Join() {
  const { state, update } = useAppState()
  const navigate = useNavigate()
  const given = numberGiven(state, useLocation().state)
  const [step, setStep] = useState<Step>(given ? { at: 'done', no: given.no } : { at: 'people' })
  /** 볼러마다 고른 미션 id. 길이가 인원 */
  const [picks, setPicks] = useState<string[][]>(given?.players.map((p) => p.picks) ?? [])
  const [failed, setFailed] = useState(false)
  const [asking, setAsking] = useState(false)

  // 단계가 바뀌면 맨 위로 올리고, 화면 읽기·키보드 위치도 새 제목으로 옮긴다
  const titleRef = useRef<HTMLHeadingElement>(null)
  const shown = useRef(step)
  useEffect(() => {
    if (shown.current === step) return
    shown.current = step
    window.scrollTo(0, 0)
    titleRef.current?.focus({ preventScroll: true })
  }, [step])

  const goHome = () => void navigate(ROUTES.home.path, { replace: true })
  const go = (next: Step) => {
    setFailed(false)
    setStep(next)
  }

  // 고르던 것이 있으면 바로 지우지 않고 먼저 묻는다
  const losing = picks.length > 0 && step.at !== 'done'
  useIdle(asking ? null : ASK_MS, () => (losing ? setAsking(true) : goHome()))
  useIdle(asking ? LEAVE_MS : null, goHome)

  const { setup, status } = state
  const people = picks.length
  const side = setup.missions.filter((m) => m.kind === 'personal' && m.name.trim())
  // 혼자 온 볼러는 팀 미션을 할 수 없으므로 보여 주지 않는다 (2명 이상인 팀만 [제안], domain/entry.ts judgeEntry)
  const hidden = setup.missions.filter(
    (m) => m.name.trim() && (m.kind === 'solo' || (m.kind === 'team' && people > 1)),
  )
  const limit = Math.min(setup.maxPicks, side.length)

  if (status !== 'open' && step.at !== 'done') {
    return (
      <section className="page-stack join-page">
        <h1 className="page-title">{ROUTES.join.title}</h1>
        <p className="page-lead">지금은 도전할 수 없어요. 이벤트가 열리면 미션을 고르고 번호를 받을 수 있어요.</p>
        <div>
          <button type="button" className="button button--accent" onClick={goHome}>
            처음으로
          </button>
        </div>
      </section>
    )
  }

  const choosePeople = (n: number) => {
    // 이전으로 돌아와 인원을 바꿔도 먼저 고른 사람의 미션은 남긴다
    setPicks(Array.from({ length: n }, (_, i) => picks[i] ?? []))
    go(limit > 0 ? { at: 'pick', player: 0 } : { at: 'check' })
  }

  const getNumber = () => {
    let no: number | null = null
    const saved = update((s) => {
      const next = addEntry(s, picks, new Date().toISOString())
      no = next?.entries.at(-1)?.no ?? null
      return next ?? s
    })
    if (!saved || no === null) return setFailed(true)
    // 새로고침해도 useLocation().state 로 읽힌다 (usr 는 라우터가 쓰는 이름).
    // navigate 로 넣으면 화면이 바뀐 것으로 알아 키보드 위치가 번호 제목에서 벗어난다
    window.history.replaceState({ ...(window.history.state as object | null), usr: { no } }, '')
    go({ at: 'done', no })
  }

  const leave = (
    <button type="button" className="button button--quiet join-leave" onClick={(e) => isFirstPress(e) && goHome()}>
      처음으로
    </button>
  )

  return (
    <>
      {step.at === 'people' && (
        <section className="page-stack join-page">
          <Head titleRef={titleRef} title="몇 명이 함께 도전하나요?" side={leave}>
            번호는 팀에 하나씩 드려요.
            <br />
            7명 이상이면 번호를 나눠 받아 주세요.
          </Head>
          <ul className="people-grid">
            {Array.from({ length: MAX_PLAYERS }, (_, i) => i + 1).map((n) => (
              <li key={n}>
                <button
                  type="button"
                  className="people-button"
                  aria-pressed={n === people}
                  onClick={(e) => isFirstPress(e) && choosePeople(n)}
                >
                  <strong>{n}</strong>명
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {step.at === 'pick' && (
        <PickStep
          key={step.player}
          titleRef={titleRef}
          leave={leave}
          player={step.player}
          people={people}
          side={side}
          hidden={hidden}
          limit={limit}
          picked={picks[step.player]}
          onChange={(next) => setPicks(picks.map((ids, i) => (i === step.player ? next : ids)))}
          onBack={
            step.fixing ? null : () => go(step.player === 0 ? { at: 'people' } : { at: 'pick', player: step.player - 1 })
          }
          onNext={() =>
            go(step.fixing || step.player === people - 1 ? { at: 'check' } : { at: 'pick', player: step.player + 1 })
          }
          nextLabel={step.fixing || step.player === people - 1 ? '고른 내용 확인' : `볼러 ${step.player + 2} 고르기`}
        />
      )}

      {step.at === 'check' && (
        <section className="join-page page-with-bar">
          <div className="page-stack">
            <Head titleRef={titleRef} title="이대로 번호를 받을까요?" side={leave}>
              {side.length > 0 ? (
                <>
                  고른 미션이 맞는지 봐 주세요.
                  <br />
                  번호를 받으면 바꿀 수 없어요.
                </>
              ) : (
                '이번 이벤트에는 미리 고를 미션이 없어요.'
              )}
            </Head>
            {side.length > 0 && (
              <PickedCards
                picks={picks}
                side={side}
                onFix={(player) => go({ at: 'pick', player, fixing: true })}
              />
            )}
            <TeamRules setup={setup} people={people} hasMissions={side.length + hidden.length > 0} />
          </div>
          <div className="action-bar join-bar">
            {failed && (
              <p className="action-reason join-failed" role="alert">
                번호를 받지 못했어요. 한 번 더 눌러 보고, 그래도 안 되면 직원을 불러 주세요.
              </p>
            )}
            <button
              type="button"
              className="button button--line"
              onClick={(e) => isFirstPress(e) && go(limit > 0 ? { at: 'pick', player: people - 1 } : { at: 'people' })}
            >
              이전
            </button>
            <button type="button" className="button button--accent action-next" onClick={(e) => isFirstPress(e) && getNumber()}>
              번호 받기
            </button>
          </div>
        </section>
      )}

      {step.at === 'done' && (
        <NumberStep titleRef={titleRef} no={step.no} picks={picks} side={side} onLeave={goHome} />
      )}

      {asking && (
        <Sheet title="계속할까요?" still onClose={() => setAsking(false)}>
          <p className="sheet-text">
            누르지 않으면 {LEAVE_MS / 1000}초 뒤에 처음 화면으로 돌아가요.
            {picks.some((ids) => ids.length > 0) && ' 고른 미션은 지워져요.'}
          </p>
          <div className="sheet-actions">
            {/* 화면 아래의 큰 버튼을 누르려는 순간 창이 뜰 수 있어, 같은 자리(맨 아래)에는 지우지 않는 버튼을 둔다 */}
            <button type="button" className="button button--line" onClick={goHome}>
              처음으로
            </button>
            {/* 먼저 창을 닫아야 브라우저가 키보드 위치를 묻기 전 자리로 되돌린다.
                닫혔다는 알림(onClose)은 화면을 다시 그릴 때 늦게 올 수 있어, 기다리지 않고 바로 끝낸다 */}
            <button
              type="button"
              className="button button--accent"
              onClick={(e) => {
                e.currentTarget.closest('dialog')?.close()
                setAsking(false)
              }}
            >
              계속하기
            </button>
          </div>
        </Sheet>
      )}
    </>
  )
}

/** 이 화면에서 방금 받은 번호. 새로고침해도 이동 기록에 남아 있다. 접수했거나 취소한 번호는 다시 보여 주지 않는다 */
function numberGiven(state: AppState, moved: unknown) {
  const no = (moved as { no?: unknown } | null)?.no
  return state.entries.find((e) => e.no === no && e.status === 'waiting')
}

/** 받은 번호. 계속 누르던 손이 번호를 보기 전에 닫지 않게, 손을 멈춘 뒤부터 '처음으로'가 눌린다 */
function NumberStep({
  titleRef,
  no,
  picks,
  side,
  onLeave,
}: {
  titleRef: Ref<HTMLHeadingElement>
  no: number
  picks: string[][]
  side: readonly Mission[]
  onLeave: () => void
}) {
  const { settled, waitAgain } = useSettled(SETTLE_MS)
  return (
    <section className="join-page page-with-bar">
      <div className="page-stack">
        <div className="card join-number">
          <h1 ref={titleRef} tabIndex={-1} className="join-title">
            {picks.length === 1 ? '내 번호' : '우리 팀 번호'} <strong><span className="join-no">{no}</span>번</strong>
          </h1>
          <p className="join-show">직원에게 이 번호를 보여 주세요.</p>
          <p className="join-keep">볼링을 친 뒤 이 번호로 결과를 확인해요. 꼭 기억해 주세요.</p>
          <p className="join-keep">뽑기권은 받은 날 영업이 끝날 때까지만 쓸 수 있어요.</p>
        </div>
        {side.length > 0 && <PickedCards picks={picks} side={side} />}
      </div>
      <div className="action-bar join-bar join-bar--one">
        <button
          type="button"
          className="button button--accent action-next"
          aria-disabled={!settled || undefined}
          onPointerDown={waitAgain}
          onClick={() => (settled ? onLeave() : waitAgain())}
        >
          처음으로
        </button>
      </div>
    </section>
  )
}

/** 단계마다 맨 위: 큰 제목, 오른쪽에 '처음으로', 아래에 한두 줄 안내 */
function Head({
  titleRef,
  title,
  side,
  children,
}: {
  titleRef: Ref<HTMLHeadingElement>
  title: ReactNode
  side: ReactNode
  children: ReactNode
}) {
  return (
    <div>
      <div className="join-head">
        <h1 ref={titleRef} tabIndex={-1} className="page-title join-title">
          {title}
        </h1>
        {side}
      </div>
      <p className="page-lead">{children}</p>
    </div>
  )
}

/** 볼러 한 명의 차례 */
function PickStep({
  titleRef,
  leave,
  player,
  people,
  side,
  hidden,
  limit,
  picked,
  onChange,
  onBack,
  onNext,
  nextLabel,
}: {
  titleRef: Ref<HTMLHeadingElement>
  leave: ReactNode
  player: number
  people: number
  side: readonly Mission[]
  hidden: readonly Mission[]
  limit: number
  picked: readonly string[]
  onChange: (picked: string[]) => void
  onBack: (() => void) | null
  onNext: () => void
  nextLabel: string
}) {
  /** 더 고를 수 없는데 눌렀는지. 고른 것을 바꾸면 사라진다 */
  const [blocked, setBlocked] = useState(false)
  const left = limit - picked.length

  return (
    <section className="join-page page-with-bar">
      <div className="page-stack">
        <Head
          titleRef={titleRef}
          title={
            people === 1 ? (
              ROUTES.join.title
            ) : (
              <>
                볼러 {player + 1} <span className="join-of">/ {people}명</span>
              </>
            )
          }
          side={leave}
        >
          사이드 미션은 고른 것만 인정해요.
          <br />
          {limit}개까지 골라 주세요.
        </Head>

        <MissionPicker
          missions={side}
          limit={limit}
          picked={picked}
          onChange={(next) => {
            setBlocked(false)
            onChange(next)
          }}
          onBlocked={() => setBlocked(true)}
        />

        {hidden.length > 0 && (
          <section className="card join-hidden" aria-labelledby="join-hidden-title">
            <h2 id="join-hidden-title" className="section-title">
              고르지 않아도 되는 미션
            </h2>
            <HiddenMissions missions={hidden} />
          </section>
        )}
        <p className="card-note">모든 미션은 한 게임 안에서 판정해요.</p>
      </div>

      <div className="action-bar join-bar">
        <div className="join-status" role="status">
          <p className="action-total">
            고른 미션 <strong>{picked.length}개</strong> <span>{left > 0 ? `${left}개 더 고를 수 있어요` : '모두 골랐어요'}</span>
          </p>
          {blocked && <p className="join-blocked">바꾸려면 고른 미션을 한 번 더 눌러 먼저 빼 주세요.</p>}
        </div>
        {onBack && (
          <button type="button" className="button button--line" onClick={(e) => isFirstPress(e) && onBack()}>
            이전
          </button>
        )}
        {/* 하나도 안 골라도 넘어가되, 버튼 글자로 한 번 알린다 [확정 2026-12-21] */}
        <button
          type="button"
          className={`button ${picked.length > 0 ? 'button--accent' : 'button--ink'} action-next`}
          onClick={(e) => isFirstPress(e) && onNext()}
        >
          {picked.length > 0 ? nextLabel : '고르지 않고 넘어가기'}
        </button>
      </div>
    </section>
  )
}

/** 이 팀이 채울 점수와 받을 기본 뽑기권 */
function TeamRules({ setup, people, hasMissions }: { setup: EventSetup; people: number; hasMissions: boolean }) {
  const guide = setup.scoreGuide.trim()
  const each = `${guide && `${guide} `}1인당 ${count(setup.basePerPerson)}점`
  return (
    <section className="card" aria-label="우리 팀 규칙">
      <dl className="rule-list">
        <dt>기준 점수</dt>
        <dd>
          {people === 1 ? (
            `${each} 이상`
          ) : (
            <>
              팀 합계 {count(teamScore(setup.basePerPerson, people))}점 이상
              <span className="rule-sub">
                {each} × {people}명
              </span>
            </>
          )}
        </dd>
        {setup.baseDraws > 0 && (
          <>
            <dt>기본 뽑기권</dt>
            <dd>기준 점수 이상이면 {count(setup.baseDraws * people)}장</dd>
          </>
        )}
      </dl>
      {hasMissions && <p className="card-note">기준 점수 이상이어야 성공한 미션의 뽑기권도 받아요.</p>}
    </section>
  )
}
