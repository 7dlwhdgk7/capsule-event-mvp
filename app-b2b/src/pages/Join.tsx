import { Fragment, useEffect, useEffectEvent, useRef, useState } from 'react'
import type { ReactNode, Ref } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { EventRules } from '../components/EventRules'
import { Fold } from '../components/Fold'
import { KindPicker } from '../components/KindPicker'
import { HiddenMissions } from '../components/MissionList'
import { MissionPicker } from '../components/MissionPicker'
import { PickedLines } from '../components/PickedLines'
import { mayFocus } from '../components/mayFocus'
import { PickedNames } from '../components/PickedNames'
import { Sheet } from '../components/Sheet'
import { TeamScore, TeamSum, TeamTarget } from '../components/TeamTarget'
import { NO_INFO, kindId, kindOf } from '../components/kinds'
import type { BowlerInfo } from '../components/kinds'
import { isFirstPress } from '../components/press'
import { useIdle } from '../components/useIdle'
import { useNow } from '../components/useNow'
import { SETTLE_MS, useSettled } from '../components/useSettled'
import { MAX_PLAYERS, addEntry, setupOf } from '../domain/entry'
import { kindsToAsk, raisedScore, teamTarget } from '../domain/score'
import { DRAWS_PER_MISSION } from '../domain/setup'
import type { AppState, EventSetup, Mission, PlayerKind } from '../domain/types'
import { ROUTES } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { useTellInUse } from '../storage/inUse'

const count = (n: number) => n.toLocaleString('ko-KR')
const isChosen = (kind: PlayerKind | null) => kind !== null

/** 아무도 누르지 않은 채 이만큼 지나면 계속할지 묻는다 [제안] */
export const ASK_MS = 90_000
/** 묻고 나서 이만큼 더 지나면 첫 화면으로 돌아간다 [제안] */
export const LEAVE_MS = 20_000
/** 번호가 접수됐다고 알리고 첫 화면으로 돌아가기까지 [확정 2026-12-29] */
export const ACCEPTED_MS = 5000

type Step =
  | { at: 'rules' }
  | { at: 'people' }
  /** fixing 이면 확인 화면의 '볼러 정보 고치기'로 온 것이라 다시 확인 화면으로 돌아간다 */
  | { at: 'kinds'; fixing?: boolean }
  /** player 는 0부터. fixing 은 위와 같다 */
  | { at: 'pick'; player: number; fixing?: boolean }
  | { at: 'check' }
  | { at: 'done'; no: number }

// 미션 먼저 고르기 (B-16, Task 9-1): 규칙 확인 → 인원 → 남자·여자·프로 → 볼러별 미션 → 고른 내용 확인 → 번호.
// 규칙은 '확인했어요'를 눌러야 넘어가고, 남자·여자·프로는 볼러가 고르면 앱이 팀의 달성 점수를 계산한다 [확정 2026-12-24].
// 한 사람씩 차례로 고르고, 인원은 숫자 버튼 하나로 고르며, 하나도 안 골라도 넘어간다 [확정 2026-12-21].
// 번호를 받으면 고른 미션을 바꿀 수 없다 (낙장불입) [확정 2026-12-21]. 그래서 받기 전에 한 번 더 보여 준다.
// 이름과 연락처는 묻지 않는다. 번호를 받기 전에 나가면 고른 것은 남지 않는다.
// 받은 번호는 새로고침해도 '처음으로'를 누를 때까지 다시 보여 준다 [제안 2026-12-22]. 못 본 채 번호를 하나 더 받지 않게.
// 운영자용 화면에서 그 번호를 접수하면 바로 접수됐다고 알리고, 5초 뒤 첫 화면으로 돌아간다 [확정 2026-12-29].
export default function Join() {
  const { state, update } = useAppState()
  const navigate = useNavigate()
  const given = numberGiven(state, useLocation().state)
  const [step, setStep] = useState<Step>(given ? { at: 'done', no: given.no } : { at: 'rules' })
  /** 볼러마다 고른 미션 id. 길이가 인원 */
  const [picks, setPicks] = useState<string[][]>(given?.players.map((p) => p.picks) ?? [])
  /** 볼러마다 고른 정보(남자·여자, 프로). 구분을 묻지 않는 이벤트에서는 쓰지 않는다 */
  const [bowlers, setBowlers] = useState<BowlerInfo[]>([])
  const [failed, setFailed] = useState(false)
  const [asking, setAsking] = useState(false)

  // 단계가 바뀌면 맨 위로 올리고, 화면 읽기·키보드 위치도 새 제목으로 옮긴다
  const titleRef = useRef<HTMLHeadingElement>(null)
  /** 고르는 중에 이벤트가 멈췄거나 회차가 끝났다. 안내가 저절로 나왔다 사라질 때도 단계가 바뀐 것과 같다 */
  const closed = state.status !== 'open' && step.at !== 'done'
  const shown = useRef({ step, closed })
  useEffect(() => {
    if (shown.current.step === step && shown.current.closed === closed) return
    shown.current = { step, closed }
    window.scrollTo(0, 0)
    if (mayFocus()) titleRef.current?.focus({ preventScroll: true })
  }, [step, closed])

  const goHome = () => void navigate(ROUTES.home.path, { replace: true })
  const go = (next: Step) => {
    setFailed(false)
    setStep(next)
  }

  // 고르던 것이 있으면 바로 지우지 않고 먼저 묻는다
  const losing = picks.length > 0 && step.at !== 'done'
  useIdle(asking ? null : ASK_MS, () => (losing ? setAsking(true) : goHome()))
  useIdle(asking ? LEAVE_MS : null, goHome)

  const { status } = state
  const numbered = step.at === 'done' ? state.entries.find((e) => e.no === step.no) : undefined
  // 운영자가 앞 팀의 뽑기를 시작하면 고르던 것이나 번호가 사라지므로, 쓰는 동안은 시작하지 못하게 알린다.
  // 접수까지 끝난 번호는 더 볼 것이 없고, 규칙만 읽는 중이면 잃을 것이 없다
  useTellInUse(
    step.at !== 'done'
      ? status === 'open' && (step.at !== 'rules' || picks.length > 0)
        ? { at: 'choosing' }
        : null
      : numbered?.status === 'waiting'
        ? { at: 'number', no: step.no }
        : null,
  )
  /** 번호를 받은 뒤에는 받을 때의 내용. 그사이 사장님이 바꿨어도 받은 점수와 미션은 그대로다 [확정 2026-12-22] */
  const setup = numbered ? setupOf(state, numbered) : state.setup
  const people = picks.length
  const asked = kindsToAsk(setup.scoreRules)
  const raised = raisedScore(state, useNow())
  const kinds = bowlers.map((info) => kindOf(info, asked))
  /** 점수를 계산할 때 쓰는 구분. 번호를 받은 뒤에는 번호에 저장된 것을 쓴다. 묻지 않은 팀은 undefined 가 인원만큼 */
  const known = numbered
    ? numbered.players.map((p) => p.kind)
    : picks.map((_, i) => (asked.length > 0 ? (kinds[i] ?? undefined) : undefined))
  const side = setup.missions.filter((m) => m.kind === 'personal' && m.name.trim())
  // 혼자 온 볼러는 팀 미션을 할 수 없으므로 보여 주지 않는다 (2명 이상인 팀만 [제안], domain/entry.ts judgeEntry)
  const hidden = setup.missions.filter(
    (m) => m.name.trim() && (m.kind === 'solo' || (m.kind === 'team' && people > 1)),
  )
  const limit = Math.min(setup.maxPicks, side.length)

  // 고르는 중에 사장님이 열기를 취소하거나 기록을 지웠다. 다시 열면 미션과 점수가 다를 수 있어 처음부터 고른다.
  // 2회차부터는 열기를 취소하면 준비 중이 아니라 새 회차 대기로 돌아간다. 멈춤은 글자만 바꿀 수 있어 그대로 둔다
  if (closed && status !== 'paused' && (step.at !== 'rules' || picks.length > 0)) {
    setPicks([])
    setBowlers([])
    setAsking(false)
    setStep({ at: 'rules' })
  }
  // 받은 번호의 기록이 지워졌다 (사장님이 연습 기록을 지움)
  if (step.at === 'done' && !numbered) return <Navigate to={ROUTES.home.path} replace />
  if (closed) {
    return (
      <section className="page-stack join-page">
        <h1 ref={titleRef} className="page-title" tabIndex={-1}>
          {ROUTES.join.title}
        </h1>
        <p className="page-lead">지금은 도전할 수 없어요. 이벤트가 열리면 미션을 고르고 번호를 받을 수 있어요.</p>
        <div>
          <button type="button" className="button button--accent" onClick={goHome}>
            처음으로
          </button>
        </div>
      </section>
    )
  }

  /** 번호를 받기 전에 확인할 것: 볼러가 고른 것만 */
  const toCheck =
    side.length > 0 ? `${asked.length > 0 ? '달성 점수와 ' : ''}고른 미션이` : asked.length > 0 ? '달성 점수가' : '인원이'
  const afterKinds: Step = limit > 0 ? { at: 'pick', player: 0 } : { at: 'check' }
  /** 미션 고르기 바로 앞 단계 */
  const beforePicks: Step = asked.length > 0 ? { at: 'kinds' } : { at: 'people' }
  const choosePeople = (n: number) => {
    // 이전으로 돌아와 인원을 바꿔도 먼저 고른 사람의 미션은 남긴다
    setPicks(Array.from({ length: n }, (_, i) => picks[i] ?? []))
    setBowlers(Array.from({ length: n }, (_, i) => bowlers[i] ?? NO_INFO))
    go(asked.length > 0 ? { at: 'kinds' } : afterKinds)
  }

  const getNumber = () => {
    let no: number | null = null
    const saved = update((s) => {
      const next = addEntry(s, picks, new Date().toISOString(), asked.length > 0 ? kinds.filter(isChosen) : [])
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
      {step.at === 'rules' && (
        <section className="join-page rules-page page-with-bar">
          <div className="page-stack">
            <Head titleRef={titleRef} title="도전하기 전에 확인해 주세요" side={leave}>
              규칙은 바뀔 수 있어요. 지난번에 왔더라도 한 번 더 봐 주세요.
            </Head>
            <EventRules setup={setup} raised={raised} />
          </div>
          <div className="action-bar join-bar join-bar--one">
            <button
              type="button"
              className="button button--accent action-next"
              onClick={(e) => isFirstPress(e) && go({ at: 'people' })}
            >
              확인했어요
            </button>
          </div>
        </section>
      )}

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
          <div>
            <button type="button" className="button button--line" onClick={(e) => isFirstPress(e) && go({ at: 'rules' })}>
              규칙 다시 보기
            </button>
          </div>
        </section>
      )}

      {step.at === 'kinds' && (
        <KindStep
          titleRef={titleRef}
          leave={leave}
          setup={setup}
          raised={raised}
          options={asked}
          bowlers={bowlers}
          onChange={(player, info) => setBowlers(bowlers.map((b, i) => (i === player ? info : b)))}
          onBack={step.fixing ? null : () => go({ at: 'people' })}
          onNext={() => go(step.fixing ? { at: 'check' } : afterKinds)}
          nextLabel={step.fixing ? '고른 내용 확인' : '다음'}
        />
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
            step.fixing ? null : () => go(step.player === 0 ? beforePicks : { at: 'pick', player: step.player - 1 })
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
              {toCheck} 맞는지 봐 주세요.
              <br />
              번호를 받으면 바꿀 수 없어요.
            </Head>
            {side.length > 0 && (
              <PickedLines
                picks={picks}
                kinds={known}
                side={side}
                onFix={(player) => go({ at: 'pick', player, fixing: true })}
              />
            )}
            <TeamRules
              setup={setup}
              kinds={known}
              raised={raised}
              hasMissions={side.length + hidden.length > 0}
              onFix={asked.length > 0 ? () => go({ at: 'kinds', fixing: true }) : null}
            />
            {/* 고를 미션이 없어 미션 고르기를 건너뛴 이벤트에서는 히든 미션을 여기서 알린다 */}
            {limit === 0 && hidden.length > 0 && (
              <>
                <HiddenCard missions={hidden} />
                <p className="card-note">모든 미션은 한 게임 안에서 판정해요.</p>
              </>
            )}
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
              onClick={(e) => isFirstPress(e) && go(limit > 0 ? { at: 'pick', player: people - 1 } : beforePicks)}
            >
              이전
            </button>
            <button type="button" className="button button--accent action-next" onClick={(e) => isFirstPress(e) && getNumber()}>
              번호 받기
            </button>
          </div>
        </section>
      )}

      {numbered?.status === 'waiting' && (
        <NumberStep
          titleRef={titleRef}
          no={numbered.no}
          picks={picks}
          side={side}
          target={<TeamScore setup={setup} kinds={known} raised={numbered.raised ?? 0} />}
          onLeave={goHome}
        />
      )}
      {numbered && numbered.status !== 'waiting' && (
        <NumberEnd
          no={numbered.no}
          cancelled={numbered.status === 'cancelled'}
          target={<TeamScore setup={setup} kinds={known} raised={numbered.raised ?? 0} />}
          onLeave={goHome}
        />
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

/**
 * 받은 번호. 번호, 달성 점수, 볼러마다 미션 이름만 한 화면에 담는다 [확정 2026-12-29].
 * 점수가 굳는 때와 뽑기권 사용 기한은 도전 전 규칙에서 알린다 (EventRules). 계속 누르던 손이 번호를 보기 전에 닫지 않게, 손을 멈춘 뒤부터 '처음으로'가 눌린다 */
function NumberStep({
  titleRef,
  no,
  picks,
  side,
  target,
  onLeave,
}: {
  titleRef: Ref<HTMLHeadingElement>
  no: number
  picks: string[][]
  side: readonly Mission[]
  /** 이 번호로 넘어야 하는 점수 */
  target: ReactNode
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
        </div>
        <section className="card join-summary" aria-label={side.length > 0 ? '달성 점수와 고른 미션' : '달성 점수'}>
          <dl className="rule-list">
            <dt>달성 점수</dt>
            <dd>{target}</dd>
          </dl>
          {side.length > 0 && (
            <dl className="rule-list">
              {picks.map((ids, i) => (
                <Fragment key={i}>
                  <dt>{picks.length === 1 ? '고른 미션' : `볼러 ${i + 1}`}</dt>
                  <dd>
                    <PickedNames ids={ids} side={side} />
                  </dd>
                </Fragment>
              ))}
            </dl>
          )}
        </section>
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

/** 떠 있던 번호를 운영자용 화면에서 접수하거나 취소했을 때. 잠깐 알리고 다음 팀을 위해 첫 화면으로 돌아간다 [확정 2026-12-29] */
function NumberEnd({
  no,
  cancelled,
  target,
  onLeave,
}: {
  no: number
  cancelled: boolean
  target: ReactNode
  onLeave: () => void
}) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  const leave = useEffectEvent(onLeave)
  useEffect(() => {
    // 앞 화면의 버튼이 사라졌으므로 키보드와 화면 읽기 위치를 새 제목으로 옮긴다
    if (mayFocus()) titleRef.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
    const timer = window.setTimeout(leave, ACCEPTED_MS)
    return () => window.clearTimeout(timer)
  }, [])
  return (
    <section className="join-page page-with-bar">
      <div className="page-stack">
        <div className="card join-number">
          <h1 ref={titleRef} tabIndex={-1} className="join-title">
            <strong>
              <span className="join-no">{no}</span>번
            </strong>{' '}
            <span className="join-end">{cancelled ? '취소됐어요' : '접수됐어요'}</span>
          </h1>
          <p className="join-show">
            {cancelled ? '다시 도전하려면 번호를 새로 받아 주세요.' : '볼링을 마치면 직원에게 번호를 말해 주세요.'}
          </p>
        </div>
        {!cancelled && (
          <section className="card join-summary" aria-label="달성 점수">
            <dl className="rule-list">
              <dt>달성 점수</dt>
              <dd>{target}</dd>
            </dl>
          </section>
        )}
      </div>
      <div className="action-bar join-bar join-bar--one">
        <button type="button" className="button button--accent action-next" onClick={(e) => isFirstPress(e) && onLeave()}>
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

const HIDDEN_TITLE = '고르지 않아도 되는 히든 미션'

/** 볼러마다 나오는 미션 고르기에서는 한 줄로 접어 두고, 눌러서 펼친다 [확정 2026-12-29] */
function HiddenFold({ missions }: { missions: readonly Mission[] }) {
  if (missions.length === 0) return null
  return (
    <section className="card join-hidden-fold" aria-label={HIDDEN_TITLE}>
      <Fold title={`${HIDDEN_TITLE} ${missions.length}개`} heading reveal>
        <HiddenMissions missions={missions} />
      </Fold>
    </section>
  )
}

/** 번호를 받기 전 확인 화면에서 한 번만 보이는 히든 미션 안내. 보여 줄 미션이 없으면 칸도 없다 */
function HiddenCard({ missions }: { missions: readonly Mission[] }) {
  if (missions.length === 0) return null
  return (
    <section className="card join-hidden" aria-labelledby="join-hidden-title">
      <h2 id="join-hidden-title" className="section-title">
        {HIDDEN_TITLE}
      </h2>
      <HiddenMissions missions={missions} />
    </section>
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
          <br />
          성공한 미션마다 뽑기권 {DRAWS_PER_MISSION}장을 드려요.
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

        <HiddenFold missions={hidden} />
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

/** 볼러마다 남자·여자·프로를 고르는 차례. 모두 고르면 막대에 팀의 달성 점수가 나온다 */
function KindStep({
  titleRef,
  leave,
  setup,
  raised,
  options,
  bowlers,
  onChange,
  onBack,
  onNext,
  nextLabel,
}: {
  titleRef: Ref<HTMLHeadingElement>
  leave: ReactNode
  setup: EventSetup
  raised: number
  options: readonly PlayerKind[]
  bowlers: readonly BowlerInfo[]
  onChange: (player: number, info: BowlerInfo) => void
  onBack: (() => void) | null
  onNext: () => void
  nextLabel: string
}) {
  /** 다 고르지 않고 '다음'을 눌렀는지. 하나를 고르면 사라진다 */
  const [blocked, setBlocked] = useState(false)
  const people = bowlers.length
  const kinds = bowlers.map((info) => kindOf(info, options))
  const chosen = kinds.filter(isChosen)
  const missing = kinds.indexOf(null)
  const next = () => {
    if (missing < 0) return onNext()
    setBlocked(true)
    const first = document.getElementById(kindId(missing))
    first?.focus({ preventScroll: true })
    first?.closest('li')?.scrollIntoView({ block: 'center' })
  }
  return (
    <section className="join-page page-with-bar">
      <div className="page-stack">
        <Head titleRef={titleRef} title="볼러 정보를 선택해 주세요" side={leave}>
          고르면 달성 점수가 자동으로 나와요.
          <br />
          점수를 계산할 때만 써요.
        </Head>
        <KindPicker
          options={options}
          bowlers={bowlers}
          onChange={(player, info) => {
            setBlocked(false)
            onChange(player, info)
          }}
        />
        {/* 셈은 막대에 두지 않는다. 다 고르는 순간 막대가 커져, 방금 누른 줄의 '프로'를 덮는다 */}
        {missing < 0 && (
          <p className="kind-sum">
            <TeamSum setup={setup} kinds={chosen} raised={raised} />
          </p>
        )}
      </div>
      <div className="action-bar join-bar">
        <div className="join-status" role="status">
          <p className="action-total">
            {missing < 0 ? (
              <TeamScore setup={setup} kinds={chosen} raised={raised} />
            ) : people === 1 ? (
              '남자나 여자를 골라 주세요.'
            ) : (
              <>
                {people}명 중 {chosen.length}명 골랐어요.
                {chosen.length > 0 && (
                  <>
                    {' '}
                    지금까지 <strong>{teamTarget(setup, chosen, raised).toLocaleString('ko-KR')}점</strong>
                  </>
                )}
              </>
            )}
          </p>
          {blocked && <p className="join-blocked">{people === 1 ? '남자나 여자를 먼저 눌러 주세요.' : `볼러 ${missing + 1}의 남자나 여자를 눌러 주세요.`}</p>}
        </div>
        {onBack && (
          <button type="button" className="button button--line" onClick={(e) => isFirstPress(e) && onBack()}>
            이전
          </button>
        )}
        <button
          type="button"
          className={`button ${missing < 0 ? 'button--accent' : 'button--ink'} action-next`}
          onClick={(e) => isFirstPress(e) && next()}
        >
          {nextLabel}
        </button>
      </div>
    </section>
  )
}

/** 이 팀이 넘을 점수와 받을 기본 뽑기권 */
function TeamRules({
  setup,
  kinds,
  raised,
  hasMissions,
  onFix,
}: {
  setup: EventSetup
  kinds: readonly (PlayerKind | undefined)[]
  raised: number
  hasMissions: boolean
  /** 남자·여자·프로를 다시 고르러 간다. 묻지 않은 이벤트면 null */
  onFix: (() => void) | null
}) {
  return (
    <section className="card" aria-label="우리 팀 규칙">
      <dl className="rule-list">
        <dt>달성 점수</dt>
        <dd>
          <TeamTarget setup={setup} kinds={kinds} raised={raised} />
          {onFix && (
            <button type="button" className="button button--line target-fix" onClick={(e) => isFirstPress(e) && onFix()}>
              볼러 정보 고치기
            </button>
          )}
        </dd>
        {setup.baseDraws > 0 && (
          <>
            <dt>기본 뽑기권</dt>
            <dd>달성 점수 이상이면 {count(setup.baseDraws * kinds.length)}장</dd>
          </>
        )}
      </dl>
      {hasMissions && <p className="card-note">달성 점수 이상이어야 성공한 미션의 뽑기권도 받아요.</p>}
    </section>
  )
}
