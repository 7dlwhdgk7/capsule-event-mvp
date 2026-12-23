import { useEffect, useId, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { DrawSummary } from '../components/DrawSummary'
import { FULL_BOX, PRIZES, gradeLabel } from '../data/prizes'
import { GRADES, chanceText, countAll, countByGrade, endsRound, takeOut } from '../domain/capsule'
import { drawsSinceTickets } from '../domain/progress'
import type { CapsuleBox, DrawRecord, Remaining } from '../domain/types'
import { randomCapsuleColor } from '../effects/capsuleColors'
import { bringIntoView } from '../effects/bringIntoView'
import { CapsuleTray, TRAY_POUR_MS } from '../effects/CapsuleTray'
import { CAPSULE_OPEN_MS, CAPSULE_STOP_MS, GachaMachine, SWAP_IN_MS, SWAP_OUT_MS } from '../effects/GachaMachine'
import type { GachaPhase, GachaRun } from '../effects/GachaMachine'
import { CHEER_MS, JACKPOT_GRADE, JACKPOT_MS } from '../effects/confetti'
import { Jackpot } from '../effects/Jackpot'
import { PrizeReveal } from '../effects/PrizeReveal'
import { ResetNotice } from '../effects/ResetNotice'
import { pressOnce } from '../effects/pressOnce'
import { prefersReducedMotion } from '../effects/reducedMotion'
import { useTray } from '../effects/useTray'
import { ROUTES, infoPath, loginState } from '../routes'
import { useAppState } from '../storage/appStateContext'

/** 여러 장을 뽑을 때 기계가 흔들리는 시간. 그 뒤 캡슐들이 쏟아져 나온다 */
const MACHINE_SHAKE_MS = 900
/** 움직임 줄이기: 떨어지는 모습 없이 잠깐만 기다린다 (두 번 누른 손이 캡슐까지 열지 않게) */
const STILL_MS = 500
/** 움직임 줄이기로 여러 장: 캡슐들이 놓이고 이만큼 뒤에 알린다. 알릴 자리가 먼저 있어야 화면 읽기 프로그램이 읽는다 */
const STILL_POUR_MS = 100
/** 결과가 나온 뒤에도 잠깐 막아 둔다: 연출 중에 계속 누르던 손이 결과를 보기 전에 한 장을 더 쓰지 않게 */
const SETTLE_MS = 500

/**
 * ready: 돌릴 수 있음 / running: 기계가 돌고 캡슐이 나오는 중 / pouring: 여러 캡슐이 떨어지는 중 /
 * waiting: 닫힌 캡슐이 열기를 기다림 / opening: 한 장을 여는 중 / cheering: 한 장이 S등급이라 "대박!"이 떠 있음 /
 * settling: 결과가 막 나옴 / ending: 새 회차 안내가 막 나옴 / ended: 새 회차 시작을 누르기를 기다림 /
 * removing·refilling: 지금 통이 빠지고 새 통이 들어오는 중 /
 * closing: 뽑기권을 다 써서 마무리가 막 나옴
 */
type Phase =
  | 'ready'
  | 'running'
  | 'pouring'
  | 'waiting'
  | 'opening'
  | 'cheering'
  | 'settling'
  | 'ending'
  | 'ended'
  | 'removing'
  | 'refilling'
  | 'closing'

/** 방금 뽑은 것: 기록 이름표들과 그 연출 */
type Run = GachaRun & {
  /** 여러 장을 한 번에 뽑았는지 */
  all: boolean
  ids: readonly string[]
  /** 뽑은 캡슐들의 색 (기록과 같은 순서) */
  colors: readonly number[]
  /** 뽑기 전 캡슐통 */
  boxBefore: CapsuleBox
  /** S등급이 모두 나온 뒤 새 회차를 시작했다: 뽑은 결과는 치우고 새 통을 보여 준다 */
  restarted: boolean
}

/** 다음 단계를 정할 때 함께 보는 것 */
type Situation = {
  /** 한 장이 S등급이다 */
  jackpot: boolean
  /** 여러 장이 모두 열렸다 */
  trayOpen: boolean
  /** 여러 장에서 나온 S등급의 이펙트가 아직 이어진다 */
  fireworks: boolean
  /** S등급이 모두 나와 회차가 끝났다 */
  ended: boolean
  /** 뽑기권을 다 썼다 */
  last: boolean
}

/** 저절로 넘어갈 다음 단계와 걸리는 시간. null이면 사용자가 누를 때까지, 또는 상황이 바뀔 때까지 그대로 */
function nextPhase(
  phase: Phase,
  run: Run,
  { jackpot, trayOpen, fireworks, ended, last }: Situation,
): readonly [Phase, number] | null {
  switch (phase) {
    case 'running':
      return run.all
        ? ['pouring', run.still ? STILL_MS : MACHINE_SHAKE_MS]
        : ['waiting', run.still ? STILL_MS : CAPSULE_STOP_MS]
    case 'pouring':
      return ['waiting', run.still ? STILL_POUR_MS : TRAY_POUR_MS]
    case 'opening':
      return [jackpot ? 'cheering' : 'settling', CAPSULE_OPEN_MS]
    case 'cheering':
      return ['settling', CHEER_MS]
    case 'settling': {
      if (!ended && !last) return ['ready', SETTLE_MS]
      // 새 회차 안내와 마무리는 S등급 폭죽이 끝난 뒤에 나온다. 이어서 뽑을 것이 없으니 기다려도 손해가 없다
      if (fireworks) return null
      return [ended ? 'ending' : 'closing', jackpot && !run.still ? JACKPOT_MS - CHEER_MS : SETTLE_MS]
    }
    // 안내와 버튼이 나온 뒤 잠깐: 계속 누르던 손이 S등급 카드를 보기 전에 치우지 않게
    case 'ending':
      return ['ended', SETTLE_MS]
    case 'removing':
      return ['refilling', run.still ? 0 : SWAP_OUT_MS]
    case 'refilling':
      return [last ? 'closing' : 'ready', run.still ? STILL_MS : SWAP_IN_MS]
    case 'closing':
      return ['ready', SETTLE_MS]
    // 여러 장은 마지막 캡슐까지 열리면 끝난다
    case 'waiting':
      return run.all && trayOpen ? ['settling', 0] : null
    default:
      return null
  }
}

// 캡슐 뽑기 (F-11~F-13 — Task 15 뽑기, Task 16 기계 연출, Task 17 캡슐 열기와 여러 장 뽑기, Task 18 당첨 이펙트, Task 19 새 회차와 마무리).
// 사용자가 정한 것 [확정 2026-12-21]: 확인 창 없이 바로 뽑기 / 뽑기권이 없으면 언제나 이벤트 상세로 /
// 새로고침하거나 다시 들어오면 결과 카드 없이 처음 모습(뽑은 상품은 내 상품함에서) / 상품 구성은 등급별 4줄 /
// 캡슐통 아래에 레버를 붙인 기계, 무작위 캡슐 색, 약 2초 연출, 결과 카드는 기계 앞에 겹쳐서 /
// 멈춘 캡슐이나 버튼을 눌러 열기, 등급 색 빛, 여는 데 약 2초 / 언제든 남은 뽑기권을 모두 한 번에, 하나씩 열거나 모두 열기.
// [확정 2026-12-22]: S등급은 "대박!"이 먼저 나온 뒤 상품 카드, 이펙트는 약 4초 / 여러 장을 열 때도 S등급은 멈춰서 화면 가득 /
// S등급이 모두 나오면 폭죽이 끝난 뒤(여러 장이면 모두 연 뒤 한 번) 알리고, 버튼을 누르면 새 통으로 바뀐다 /
// 뽑기권을 다 쓰면 이번에 뽑은 상품을 등급별로 모아 보여 주고 "내 상품함 보기"를 먼저 둔다.
export default function Draw() {
  const { state, draw } = useAppState()
  const noteId = useId()
  const resultId = useId()
  const roundId = useId()
  // 이 화면에서 방금 뽑은 것. 화면을 나가거나 새로고침하면 사라지고, 기록은 저장돼 있다
  const [run, setRun] = useState<Run | null>(null)
  const [phase, setPhase] = useState<Phase>('ready')
  // 마무리가 나오며 뽑기 버튼이 사라질 때, 그 버튼에 키보드 위치가 있었는지
  const [handOver, setHandOver] = useState(false)
  const mainButton = useRef<HTMLButtonElement>(null)
  const allButton = useRef<HTMLButtonElement>(null)
  const actions = useRef<HTMLDivElement>(null)
  // 손가락과 버튼을 거의 동시에 써도 한 번만 뽑게, 화면을 다시 그리기 전부터 막는다
  const busy = useRef(false)

  // 다른 탭에서 뽑기권을 먼저 썼으면 그만큼 기록이 생기지 않는다. 하나도 없으면 연출도 하지 않는다
  const records = run === null ? [] : state.draws.filter((d) => run.ids.includes(d.id))
  const live = run !== null && records.length > 0
  const single = live && !run.all
  const jackpot = single && records[0].grade === JACKPOT_GRADE
  const tray = useTray(records.map((r) => r.grade))
  const last = state.tickets < 1
  // 이번에 뽑은 S등급으로 회차가 끝나, 저장된 캡슐통은 이미 새로 채워져 있다
  const ended = live && endsRound(state.box, state.draws, run.ids)
  const situation: Situation = {
    jackpot,
    trayOpen: tray.states.every((s) => s === 'open'),
    fireworks: tray.jackpot !== null,
    ended,
    last,
  }
  const [next, after] =
    (phase === 'ready' ? null : live ? nextPhase(phase, run, situation) : (['ready', 0] as const)) ?? [null, 0]

  useEffect(() => {
    if (phase === 'ready') busy.current = false
    if (next === null) return
    const timer = window.setTimeout(() => {
      if (next === 'closing') setHandOver(document.activeElement === mainButton.current)
      // 새 회차 안내가 나오면 "N장 한 번에"가 사라진다. 여기 있던 키보드 위치는 시작 버튼으로 옮긴다
      if (next === 'ending' && document.activeElement === allButton.current) mainButton.current?.focus({ preventScroll: true })
      setPhase(next)
    }, after)
    return () => window.clearTimeout(timer)
  }, [phase, next, after])

  // 여러 장을 열어 화면이 길어졌어도 새 회차 안내가 보이게
  useEffect(() => {
    if (phase === 'ending') bringIntoView(actions.current)
  }, [phase])

  // 로그인 전이면 로그인을 거쳐 이 화면으로 돌아온다
  if (state.nickname === null) {
    return <Navigate to={ROUTES.login.path} replace state={loginState(ROUTES.draw.path)} />
  }

  // 새 회차를 시작하기 전까지의 결과 화면인지 / 결과가 나왔는지(여러 장이면 모두 열렸는지) / 아직 나오는 중인지
  const current = live && !run.restarted
  const noticing = phase === 'ending' || phase === 'ended'
  const shown = current && (phase === 'settling' || noticing || phase === 'closing' || phase === 'ready')
  const hidden = current && !shown
  const swapping = phase === 'removing' || phase === 'refilling'
  // 뽑은 결과는 이미 저장됐지만, 다 열 때까지는 뽑기 전 수량을 보여 준다
  // (어느 등급이 줄었는지, 새 회차로 바뀌었는지로 결과가 먼저 드러나지 않게).
  // 회차가 끝났으면 새 통이 들어올 때까지 S등급이 빠진 지난 통 그대로다
  const box = () => {
    if (hidden) return run.boxBefore
    return ended && (shown || phase === 'removing') ? takeOut(run.boxBefore, records) : state.box
  }
  const { round, remaining } = box()
  const left = countAll(PRIZES, remaining)
  const total = countAll(PRIZES, FULL_BOX)
  const canTurn = phase === 'ready' && !last
  // 뽑기권 없이 들어왔을 때의 안내 / 여기서 마지막 뽑기권까지 쓴 뒤의 마무리
  const empty = last && !live
  const finished = last && live && (phase === 'closing' || phase === 'ready')
  // 기계 대신 쏟아져 나온 캡슐들을 보여 주는 때
  const inTray = current && run.all && phase !== 'running'
  const canOpenAll = inTray && phase === 'waiting' && !tray.openingAll && tray.states.includes('closed')
  const canOpen = single && phase === 'waiting'
  const canRestart = phase === 'ended'
  // 지금 화면 가득 축하할 S등급 상품 ("대박!"부터 마지막 폭죽까지)
  const celebrated = inTray
    ? tray.jackpot !== null && records[tray.jackpot]
    : jackpot && (phase === 'cheering' || shown) && records[0]
  // "대박!"이 떠 있는 동안
  const cheering = phase === 'cheering' || (inTray && tray.jackpot !== null && tray.states[tray.jackpot] === 'cheering')
  // 남은 뽑기권을 모두 쓰는 버튼은 2장부터. 한 장을 뽑는 동안에도 자리를 지켜 옆 버튼이 움직이지 않는다
  const offerAll = state.tickets > 1 && !(hidden && run.all) && !noticing && !swapping

  const turn = (by: GachaRun['by'], count = 1) => {
    if (!canTurn || busy.current) return
    busy.current = true
    const all = count > 1
    const colors = Array.from({ length: count }, randomCapsuleColor)
    const ids = draw(count)
    tray.fill(count)
    setRun({
      id: ids[0],
      color: all ? null : colors[0],
      by,
      still: prefersReducedMotion(),
      all,
      ids,
      colors,
      boxBefore: state.box,
      restarted: false,
    })
    setPhase('running')
  }
  /** 새 회차 시작: 결과를 치우고 새 통으로 바꾼다. 저장된 캡슐통은 S등급이 나온 순간 이미 새로 채워졌다 */
  const restart = () => {
    if (run === null) return
    setRun({ ...run, restarted: true })
    setPhase('removing')
  }
  const openOne = () => {
    if (canOpen) setPhase(!run.still ? 'opening' : jackpot ? 'cheering' : 'settling')
  }
  const pressMain = () => {
    if (canRestart) restart()
    else if (canOpenAll) tray.openAll()
    else if (canOpen) openOne()
    else turn('button')
  }
  const mainLabel = () => {
    if (noticing) return `제${state.box.round}회차 시작하기`
    if (swapping) return '바꾸는 중…'
    if (!current) return '돌리기'
    if (phase === 'settling' && (ended || last)) return celebrated ? '축하하는 중…' : '여는 중…'
    if (shown) return '한 번 더 돌리기'
    if (phase === 'running' || phase === 'pouring') return '돌리는 중…'
    if (run.all) return canOpenAll ? '모두 열기' : '여는 중…'
    return canOpen ? '캡슐 열기' : '여는 중…'
  }
  const hint = () => {
    if (inTray) return shown ? '모두 내 상품함에 담았어요.' : '캡슐을 눌러 하나씩 열어 보세요.'
    if (canOpen) return '캡슐이나 버튼을 눌러 열어 보세요.'
    if (phase === 'opening' || phase === 'cheering') return '캡슐을 열고 있어요.'
    if (swapping) return '새 캡슐통으로 바꾸고 있어요.'
    if (empty) return '모든 캡슐에 상품이 있어요.'
    // 결과가 나왔는데 이어서 돌릴 수 없으면 비워 둔다. 결과가 나오기 전에는 그대로 두어야 회차가 끝난 것이 먼저 드러나지 않는다
    if (finished || (shown && (ended || last))) return ''
    return '레버를 한 바퀴 돌리거나 버튼을 눌러 보세요.'
  }
  /**
   * 여러 장 중 손으로 연 캡슐과 S등급의 상품을 화면 읽기 프로그램에 알린다. 번호가 있어야 같은 상품이 이어서 나와도 다시 읽는다.
   * 한 줄로 이어서 알려야, 잇달아 열어도 먼저 연 상품이 묻히지 않는다
   */
  const announcement = () =>
    tray.announced
      .map((at) => {
        if (tray.states[at] === 'cheering') return `${at + 1}번째 캡슐, 대박! `
        if (tray.states[at] !== 'open') return ''
        return `${at + 1}번째 캡슐, ${gradeLabel(records[at].grade)} ${records[at].prizeName}. `
      })
      .join('')
  /** 기계가 보여 줄 모습. "대박!"이 떠 있는 동안 기계는 막 연 모습 그대로다 */
  const machinePhase = (): GachaPhase => {
    if (!current) return 'ready'
    if (shown) return 'shown'
    if (phase === 'opening' || phase === 'cheering') return 'opening'
    return phase === 'waiting' ? 'waiting' : 'running'
  }
  /** 위쪽 숫자와 버튼 아래 안내가 바뀐 것을 화면 읽기 프로그램에도 결과와 함께 알린다 */
  const ticketsLeft = last ? '뽑기권을 모두 썼어요.' : `남은 뽑기권은 ${state.tickets}장이에요.`

  return (
    <div className="page-stack draw-page" data-cheering={cheering}>
      {celebrated && <Jackpot key={celebrated.id} />}
      <h1 className="page-title draw-title">{ROUTES.draw.title}</h1>

      <dl className="draw-status">
        <div>
          <dt>내 뽑기권</dt>
          <dd>
            {state.tickets}
            <span>장</span>
          </dd>
        </div>
        <div>
          <dt>제{round}회차 남은 캡슐</dt>
          <dd>
            {left}
            <span>/{total}</span>
          </dd>
        </div>
      </dl>

      <Composition remaining={remaining} left={left} />

      <div className="draw-machine">
        {inTray ? (
          <>
            <p className="draw-count">캡슐 {records.length}개가 나왔어요</p>
            <CapsuleTray
              records={records}
              colors={run.colors}
              states={tray.states}
              pouring={phase === 'pouring'}
              follow={tray.openingAll}
              onOpen={tray.open}
              afterLast={mainButton}
            />
            <p className="sr-only" role="status">
              {phase === 'waiting' &&
                tray.announced.length === 0 &&
                !tray.openingAll &&
                `캡슐 ${records.length}개가 나왔어요. 하나씩 누르거나 "모두 열기"를 눌러 보세요.`}
              <span id={resultId}>{announcement()}</span>
              {shown && `캡슐을 모두 열었어요. ${gradeCounts(records)}. 내 상품함에 담았어요. ${ticketsLeft}`}
            </p>
          </>
        ) : (
          <GachaMachine
            left={left}
            perIcon={Math.ceil(total / 50)}
            run={current ? run : null}
            phase={machinePhase()}
            grade={records[0]?.grade ?? null}
            disabled={!canTurn}
            swap={
              swapping && live
                ? {
                    from: countAll(PRIZES, takeOut(run.boxBefore, records).remaining),
                    to: phase === 'refilling' ? left : null,
                    round: state.box.round,
                  }
                : null
            }
            onTurn={() => turn('lever')}
            onOpen={openOne}
          >
            {/* 기계 앞에 겹쳐 나오므로 결과가 나와도 아래 버튼이 움직이지 않는다 */}
            <div id={resultId} className="gacha-result" role="status">
              {canOpen && <p className="sr-only">캡슐이 나왔어요. 버튼을 눌러 열어 보세요.</p>}
              {phase === 'cheering' && <p className="sr-only">대박!</p>}
              {shown && (
                <PrizeReveal record={records[0]} order={state.draws.indexOf(records[0]) + 1}>
                  {ticketsLeft}
                </PrizeReveal>
              )}
            </div>
          </GachaMachine>
        )}
        <p className="draw-hint">{hint()}</p>
      </div>

      {/* 캡슐이 많아 화면보다 길어져도 "모두 열기"는 아래쪽에 붙어 보인다.
          새 회차 안내는 키가 커서, 여러 장일 때 붙이면 마지막 줄의 상품 이름을 가린다. 그때는 제자리에 두고 화면을 내려 보여 준다 */}
      <div
        ref={actions}
        className="button-stack draw-actions"
        data-stuck={(inTray && !shown) || (noticing && !inTray)}
      >
        {/* 안내가 나올 자리가 먼저 있어야 화면 읽기 프로그램이 읽는다 */}
        <div id={roundId} className={noticing ? 'reset-notice' : 'sr-only'} aria-live="polite">
          {noticing && (
            <ResetNotice
              round={state.box.round}
              already={records.filter((r) => r.round === state.box.round).length}
            />
          )}
          {live && run.restarted && !swapping && `제${round}회차를 시작했어요. 남은 캡슐은 ${left}개예요.`}
        </div>
        {finished ? (
          <DrawSummary
            draws={drawsSinceTickets(state)}
            locked={phase === 'closing'}
            takeFocus={handOver}
            justSaid={run.restarted ? roundId : resultId}
          />
        ) : (
          <div className="draw-turns">
            {/* disabled 대신 aria-disabled: 막 누른 버튼에서 키보드 위치를 잃지 않게.
                레버를 손가락으로 돌리기 어려운 사람도 이 버튼으로 똑같이 뽑고 연다 */}
            <button
              ref={mainButton}
              type="button"
              className="button button--accent draw-button"
              aria-disabled={!(canTurn || canOpen || canOpenAll || canRestart)}
              aria-describedby={empty ? noteId : undefined}
              onClick={pressMain}
              onKeyDown={pressOnce}
            >
              {mainLabel()}
            </button>
            {offerAll && (
              <button
                ref={allButton}
                type="button"
                className="button button--line draw-button"
                aria-disabled={!canTurn}
                onClick={(e) => {
                  // 누르면 이 버튼은 사라지므로, 여기 있던 키보드 위치를 남는 버튼으로 옮긴다
                  if (canTurn && document.activeElement === e.currentTarget) mainButton.current?.focus({ preventScroll: true })
                  turn('button', state.tickets)
                }}
                onKeyDown={pressOnce}
              >
                {state.tickets}장 한 번에
              </button>
            )}
          </div>
        )}
        {empty && (
          <>
            <p id={noteId} className="draw-note">
              뽑기권이 없어요. 이벤트에 참여해 뽑기권을 받아 보세요.
            </p>
            <Link to={ROUTES.eventDetail.path} className="button button--accent">
              이벤트 참여하기
            </Link>
          </>
        )}
        {shown && !last && !ended && (
          <Link to={ROUTES.my.path} className="button button--line">
            내 상품함 보기
          </Link>
        )}
      </div>
    </div>
  )
}

/** 예: "S등급 1개, C등급 6개" */
function gradeCounts(records: readonly DrawRecord[]): string {
  return GRADES.map((grade) => [grade, records.filter((r) => r.grade === grade).length] as const)
    .filter(([, count]) => count > 0)
    .map(([grade, count]) => `${gradeLabel(grade)} ${count}개`)
    .join(', ')
}

/** 상품 구성 보기 (F-12): 등급마다 남은 수량과 지금 확률 한 줄씩. 상품별 확률은 확률 안내 화면에서 */
function Composition({ remaining, left }: { remaining: Remaining; left: number }) {
  const leftByGrade = countByGrade(PRIZES, remaining)
  const totalByGrade = countByGrade(PRIZES, FULL_BOX)
  return (
    <details className="draw-composition">
      <summary>
        상품 구성 보기
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      <div className="draw-composition-body">
        <table className="prize-table">
          <thead>
            <tr>
              <th scope="col">등급</th>
              <th scope="col">남은 수량</th>
              <th scope="col">지금 확률</th>
            </tr>
          </thead>
          <tbody>
            {GRADES.map((grade) => (
              <tr key={grade}>
                <th scope="row">
                  <span className={`grade-badge grade-badge--${grade}`}>{gradeLabel(grade)}</span>
                </th>
                <td>
                  {leftByGrade[grade]}/{totalByGrade[grade]}
                </td>
                <td>{chanceText(leftByGrade[grade], left)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Link to={infoPath('probability')} className="draw-chances">
          상품별 확률 보기
        </Link>
      </div>
    </details>
  )
}
