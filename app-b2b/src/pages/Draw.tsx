import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, Ref } from 'react'
import { Navigate, useNavigate, useNavigationType } from 'react-router-dom'
import { AwardPage } from '../components/AwardPage'
import { BigName, WhichTeam } from '../components/BigName'
import { EndPage } from '../components/EndPage'
import { Fold } from '../components/Fold'
import { PrizeCard } from '../components/PrizeCard'
import { mayFocus } from '../components/mayFocus'
import { ignoreHeldEnter } from '../components/press'
import { laneName, timeText } from '../components/teamName'
import { useNow } from '../components/useNow'
import { SETTLE_MS, useSettled } from '../components/useSettled'
import { GRADES, chanceText, countAll, countByGrade, fullRemaining } from '../domain/capsule'
import { isBeforeToday } from '../domain/day'
import { closeResult, drawForEntry, drawRest, drawingEntry, drawsOf, resultEntry, ticketsLeft } from '../domain/entry'
import { giveRows, notGivenCount } from '../domain/payout'
import type { AppState, CapsuleBox, DrawRecord, Entry, Grade } from '../domain/types'
import { randomCapsuleColor } from '../effects/capsuleColors'
import { CapsuleTray, TRAY_POUR_MS } from '../effects/CapsuleTray'
import { CHEER_MS, JACKPOT_GRADE, JACKPOT_MS } from '../effects/confetti'
import { CAPSULE_OPEN_MS, CAPSULE_STOP_MS, GachaMachine } from '../effects/GachaMachine'
import type { GachaPhase, GachaRun } from '../effects/GachaMachine'
import { Jackpot } from '../effects/Jackpot'
import { MachinePicture } from '../effects/MachinePicture'
import { prefersReducedMotion } from '../effects/reducedMotion'
import { useTray } from '../effects/useTray'
import { ROUTES } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { tellInUse, useTellInUse } from '../storage/inUse'
import type { InUse } from '../storage/inUse'

/** 상품 카드가 나온 뒤에도 잠깐 막아 둔다. 연출 중에 계속 누르던 손이 상품을 보기 전에 한 장을 더 쓰지 않게 */
const NEXT_WAIT_MS = 500
/** 마지막 상품을 보여 주는 시간. 그 뒤 결과 화면으로 넘어간다. 1등이면 폭죽이 끝날 때까지 */
const LAST_CARD_MS = 1500
/** 남은 장수를 한꺼번에 뽑을 때 기계가 흔들리는 시간. 그 뒤 캡슐들이 쏟아져 나온다 */
const SHAKE_MS = 900
/** 기기에서 동작 줄이기를 켰을 때: 움직임 없이 이만큼만 기다린다 (두 번 누른 손이 캡슐까지 열지 않게) */
const STILL_MS = 500
/** 동작 줄이기로 여러 장: 캡슐들이 놓이고 이만큼 뒤에 알린다. 알릴 자리가 먼저 있어야 화면 읽기 프로그램이 읽는다 */
const STILL_POUR_MS = 100

const count = (n: number) => n.toLocaleString('ko-KR')
/** "제1회차 남은 캡슐 496/500" */
const capsulesText = ({ round, prizes, remaining }: CapsuleBox) =>
  `제${round}회차 남은 캡슐 ${count(countAll(prizes, remaining))}/${count(countAll(prizes, fullRemaining(prizes)))}`

/** 방금 누른 뽑기 한 번. 이 화면에만 있고 저장하지 않는다: 화면을 나가거나 새로고침하면 연출만 사라지고 뽑은 기록은 남는다 */
type Run = GachaRun & {
  no: number
  /** 남은 장수를 한꺼번에 뽑았는지 */
  all: boolean
  /** 뽑기 전 상태. 캡슐을 열 때까지는 이것을 보여 준다 */
  before: AppState
  /** 기계의 모습에 더해, cheering: 1등이라 “대박!”이 떠 있음 / rest: 상품이 앞에 있고 다음 장을 뽑을 수 있음 / tray: 작아진 기계 아래에 쏟아진 캡슐들을 보여 줌 */
  phase: Exclude<GachaPhase, 'ready'> | 'cheering' | 'rest' | 'tray'
}

/** 운영자용 화면에 알릴 것: 이 팀이 캡슐을 여는 중이다 */
const openingBy = (no: number, from: number, all: boolean): InUse => ({ at: 'opening', no, from, ...(!all && { one: true }) })

/** 저절로 넘어갈 다음 모습과 걸리는 시간. null 이면 누군가 누를 때까지 그대로 */
function nextRun(run: Run, over: boolean, jackpot: boolean): [Run | null, number] | null {
  switch (run.phase) {
    case 'running':
      return run.all
        ? [{ ...run, phase: 'tray' }, run.still ? STILL_MS : SHAKE_MS]
        : [{ ...run, phase: 'waiting' }, run.still ? STILL_MS : CAPSULE_STOP_MS]
    case 'opening':
      return [{ ...run, phase: jackpot ? 'cheering' : 'shown' }, CAPSULE_OPEN_MS]
    case 'cheering':
      return [{ ...run, phase: 'shown' }, CHEER_MS]
    case 'shown':
      if (!over) return [{ ...run, phase: 'rest' }, NEXT_WAIT_MS]
      return [null, jackpot && !run.still ? JACKPOT_MS - CHEER_MS : LAST_CARD_MS]
    default:
      return null
  }
}

// 캡슐 뽑기 (B-07 — Task 10 뽑기와 결과, Task 14 캡슐 기계와 레버, Task 15 캡슐 열기와 여러 장 뽑기, Task 16 등급별 당첨 이펙트).
// 사용자가 정한 것 [확정 2026-12-21]: 한 장씩 뽑고 남은 장수는 한꺼번에 뽑을 수도 있음 / 방금 나온 상품은 크게 / 결과 화면은 '처음으로'를 누를 때까지.
// [확정 2026-12-22]: 가운데에 기계만 크게 두고 남은 캡슐과 뽑은 상품은 접어 두기 / 레버는 누르면 저절로 돌기 /
// 캡슐이 멈출 때까지 약 2초 / 상품은 기계 앞에 겹쳐서 / 멈춘 캡슐은 눌러서 열기 / 여는 데 약 2초 /
// 한꺼번에 뽑으면 캡슐이 쏟아지고 하나씩 또는 '모두 열기'로 열기 / 연출을 건너뛰는 '빠르게 열기'는 두지 않기 /
// 1등은 “대박!”이 먼저 나온 뒤 상품과 폭죽(약 4초) / 2~4등은 등급이 높을수록 화려하게 / '모두 열기'는 1등에서 멈춰 축하하고 이어서.
// [확정 2026-12-24]: 비스듬히 본 기계 / 다른 화면과 같은 밝은 바탕, 1등의 “대박!” 1초만 어둡게 / 캡슐이 나오는 2초 동안 “두근두근 / 캡슐을 뽑고 있어요”.
// [확정 2026-12-29]: 첫 캡슐을 뽑기 전에, 뽑기권이 몇 장이고 어떤 미션이 성공했는지 볼러마다 먼저 알린다 (AwardPage) /
// 한꺼번에 뽑으면 기계가 위에 작게 남고 그 아래에 캡슐이 쏟아진다 / 캡슐이 쏟아진 뒤에도 '남은 뽑기 0장'은 그대로 둔다 /
// 결과의 상품은 직원 화면과 같은 순서로 묶고 1등을 크게 / 직원이 상품을 모두 주면 알리고 5초 뒤 첫 화면으로.
// 뽑은 결과는 누른 순간 저장하고, 무엇을 보여 줄지는 모두 저장된 기록에서 읽는다. 그래서 새로고침하거나 기기를 껐다 켜도 이어지고,
// 저장하지 못한 결과는 보이지 않는다.
// 운영자용 화면에서 이벤트를 멈추거나, 뽑기를 나중으로 미루거나, 남은 장수를 취소하면 이 화면이 열린 채로 기록이 바뀐다 [확정 2026-12-29].
// 이미 뽑은 캡슐은 끝까지 열어 보여 준 뒤에 결과나 첫 화면으로 간다.
/** 어느 팀의 어떤 성공 확인인지. 직원이 고쳐서 다시 시작하면 달라진다 */
const awardOf = (e: Entry) => JSON.stringify([e.no, e.awarded, e.players.map((p) => p.succeeded), e.teamSucceeded])

export default function Draw() {
  const { state } = useAppState()
  const [pressed, setRun] = useState<Run | null>(null)

  /** 이 화면을 열 때 이미 뽑고 있던 팀. 그 뒤에 저절로 바뀐 팀과 가른다 */
  const byHand = useNavigationType() === 'POP'
  const [first] = useState(() => {
    const now = byHand ? drawingEntry(state) : undefined
    return now && awardOf(now)
  })
  /** 볼러가 뽑기권 안내를 읽고 '뽑으러 가기'를 누른 것. 저장하지 않으므로 첫 뽑기 전에 새로고침하면 다시 나온다 */
  const [read, setRead] = useState<string | null>(null)

  const isOver = (r: Run) => drawingEntry(state)?.no !== r.no
  /** 그 뽑기에서 나온 기록. 저장된 것에서 읽는다 */
  const drawnBy = (r: Run) => drawsOf(state, r.no).slice(drawsOf(r.before, r.no).length)
  /** 열지 않고 돌아간 뒤에 하루가 바뀌어 저절로 정리한 어제 팀인지. 오늘 온 팀의 캡슐은 낮 12시에 정리하는 순간에도 그대로 둔다 */
  const isLeftBehind = ({ no, before }: Run) => {
    const { entries, sweptAt } = state
    return sweptAt !== undefined && sweptAt !== before.sweptAt && entries.some((e) => e.no === no && isBeforeToday(e.createdAt, Date.parse(sweptAt)))
  }
  // 상품을 다 보여 주고 다음 장을 기다리던 중에 운영자가 끝냈거나, 기록을 지웠으면 더 보여 줄 것이 없다.
  // 열지 않은 캡슐이 밤을 넘기면 오늘 첫 볼러가 남의 상품을 열게 되므로 그것도 닫는다. 뽑은 상품은 직원 화면의 '상품 지급'에 남는다 [제안]
  const isGone = (r: Run) => (r.phase === 'rest' && isOver(r)) || isLeftBehind(r) || drawnBy(r).length === 0
  const run = pressed && isGone(pressed) ? null : pressed
  // 마지막 장이었는지 (또는 마지막 1등이 나왔거나 운영자가 끝내 멈췄는지)
  const over = run !== null && isOver(run)
  // 연출이 도는 동안에는 다음 팀의 뽑기를 시작하지 못하게 알린다
  useTellInUse(run && run.phase !== 'rest' ? openingBy(run.no, drawsOf(run.before, run.no).length, run.all) : null)

  // 이번에 뽑은 기록
  const drawn = run ? drawnBy(run) : []
  const grade = drawn[0]?.grade ?? null
  const jackpot = grade === JACKPOT_GRADE

  // 캡슐이 나오는 중에 운영자가 멈춰도 그 시간을 처음부터 다시 재지 않는다
  const last = run?.phase === 'shown' && over
  useEffect(() => {
    const step = run && nextRun(run, last, jackpot)
    if (!step) return
    const timer = window.setTimeout(() => setRun(step[0]), step[1])
    return () => window.clearTimeout(timer)
  }, [run, last, jackpot])

  // 캡슐을 열 때까지는 뽑기 전 수량과 목록을 보여 준다 (어느 등급이 줄었는지로 상품이 먼저 드러나지 않게)
  const hidden = run !== null && !['shown', 'rest', 'tray'].includes(run.phase)
  const view = hidden ? run.before : state
  const entry = run ? view.entries.find((e) => e.no === run.no) : drawingEntry(view)
  const result = resultEntry(state)

  if (run?.phase === 'tray' && entry && view.box && drawn.length > 0) {
    return <Tray key={run.id} entry={entry} box={view.box} records={drawn} still={run.still} onRun={setRun} />
  }
  if (entry && view.box) {
    const award = awardOf(entry)
    const changed = award !== first
    // 한 장이라도 뽑았으면(멈췄다가 이어서, 새로고침) 바로 뽑기 화면이다
    if (entry.drawn === 0 && award !== read) {
      return <AwardPage key={award} entry={entry} changed={changed} onGo={() => setRead(award)} />
    }
    return (
      <Drawing
        key={entry.no}
        changed={changed || award === read}
        pressed={award === read}
        entry={entry}
        box={view.box}
        draws={drawsOf(view, entry.no)}
        run={run}
        grade={grade}
        jackpot={jackpot}
        over={over}
        onRun={setRun}
      />
    )
  }
  if (result) {
    return notGivenCount(state, result.no) > 0 ? <Result key={result.no} entry={result} /> : <AllGiven key={result.no} entry={result} />
  }
  // 뽑을 팀이 없다: 운영자가 멈췄거나, 나중에 이어 뽑기로 했거나, 다른 팀을 잘못 눌러 되돌렸다
  return <Navigate to={ROUTES.home.path} replace />
}

/** 뽑는 중: 버튼은 화면 맨 아래에 붙어 있어 상품이 쌓여도 움직이지 않는다 */
function Drawing({
  changed,
  pressed,
  entry,
  box,
  draws,
  run,
  grade,
  jackpot,
  over,
  onRun,
}: {
  /** 다른 화면에서 바뀌어 왔는지 */
  changed: boolean
  /** 볼러가 '뽑으러 가기'를 눌러 왔는지. 저절로 바뀐 것이 아니다 */
  pressed: boolean
  entry: Entry
  box: CapsuleBox
  draws: DrawRecord[]
  run: Run | null
  /** 이번에 나온 상품의 등급. 캡슐을 열기 시작해야 보인다 */
  grade: Grade | null
  /** 이번에 나온 상품이 1등이다 */
  jackpot: boolean
  over: boolean
  onRun: (run: Run) => void
}) {
  const { state, update, saveFailed } = useAppState()
  const reasonId = useId()
  const machineRef = useRef<HTMLDivElement>(null)
  // 화면이 다시 그려지기 전에 두 번 눌려도 한 장만 뽑는다
  const pressedOn = useRef<AppState | null>(null)
  // 캡슐이 나오는 때부터 열어서 상품이 보이기 전까지
  const busy = run !== null && run.phase !== 'shown' && run.phase !== 'rest'
  // 다른 화면에서 '처음으로' 따위를 누르려던 손이, 막 바뀐 이 화면에서 한 장을 쓰지 않게 잠깐 막아 둔다.
  // 스스로 '뽑으러 가기'를 눌러 왔어도 한 번 더 누른 손이 같은 자리의 뽑기 버튼에 닿으므로, 다음 장을 기다리는 만큼은 막는다
  const { settled, waitAgain } = useSettled(pressed ? NEXT_WAIT_MS : SETTLE_MS, !pressed && !changed)
  const canDraw = (run === null || run.phase === 'rest') && !saveFailed && settled
  const canOpen = run?.phase === 'waiting'
  const cheering = run?.phase === 'cheering'
  // 한 장은 누른 순간 쓴 것이므로 바로 줄인다. 한꺼번에 뽑으면 마지막 1등에서 멈춰 장수가 남을 수도 있으므로 캡슐이 쏟아질 때까지 그대로 둔다
  const left = busy && !run.all ? ticketsLeft(entry) - 1 : ticketsLeft(entry)
  // 새 회차에서 이어 뽑을 때, 지난 회차의 상품이 방금 나온 것처럼 보이지 않게
  const last = draws.at(-1)
  const latest = !busy && last?.round === box.round ? last : undefined
  const total = countAll(box.prizes, fullRemaining(box.prizes))
  const leftInBox = countAll(box.prizes, box.remaining)

  // 앞 팀의 결과에서 바로 바뀌면 누르던 버튼이 사라지므로, 맨 위의 레인 번호부터 보고 읽게 한다
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!changed) return
    window.scrollTo(0, 0)
    if (mayFocus()) titleRef.current?.focus({ preventScroll: true })
  }, [changed])

  // 펼친 칸을 내려 보던 중에 뽑아도 기계가 보이게 맨 위로 옮긴다. 크게 확대해 버튼에 가려지면 그만큼 더 내린다
  const runId = run?.id
  useLayoutEffect(() => {
    if (runId === undefined) return
    window.scrollTo(0, 0)
    machineRef.current?.scrollIntoView({ block: 'nearest' })
  }, [runId])

  const press = (all: boolean) => {
    if (!settled) return waitAgain()
    if (!canDraw || pressedOn.current === state) return
    const now = new Date().toISOString()
    let before: AppState | undefined
    // 뽑은 기록보다 먼저 알려야, 열기 전에 운영자 화면에 상품이 드러나거나 다음 팀이 시작되는 틈이 없다
    tellInUse(openingBy(entry.no, draws.length, all))
    const saved = update((s) => {
      // 누르는 순간 운영자가 멈췄거나 다른 팀으로 바꿨으면 뽑지 않는다
      if (drawingEntry(s)?.no !== entry.no) return s
      const next = all ? drawRest(s, now) : drawForEntry(s, now)
      if (next) before = s
      return next ?? s
    })
    // 저장된 경우에만 기계가 돈다. 저장하지 못한 결과는 버리고, 뽑지 않았으면 화면만 바뀐다
    if (!saved || !before) return tellInUse(null)
    pressedOn.current = state
    onRun({
      id: `${entry.no}-${draws.length}`,
      no: entry.no,
      all,
      color: all ? null : randomCapsuleColor(),
      still: prefersReducedMotion(),
      before,
      phase: 'running',
    })
  }
  const openCapsule = () => {
    if (!canOpen) return
    // 기다리는 동안 칸을 펼쳐 내려갔어도 열리는 모습이 보이게
    machineRef.current?.scrollIntoView({ block: 'nearest' })
    onRun({ ...run, phase: !run.still ? 'opening' : jackpot ? 'cheering' : 'shown' })
  }
  const button = {
    type: 'button',
    'aria-describedby': saveFailed ? reasonId : undefined,
    onKeyDown: ignoreHeldEnter,
    onPointerDown: waitAgain,
  } as const
  const hint = () => {
    if (canOpen) return '캡슐이나 버튼을 눌러 열어 보세요.'
    if (run?.phase === 'running') {
      // 동작 줄이기에서는 캡슐이 곧바로 놓인다. 큰 글자가 잠깐 나왔다 사라져 번쩍이지 않게 한 줄로
      if (run.still) return '캡슐을 뽑고 있어요.'
      return (
        <>
          <strong className="draw-thump">두근두근</strong> <span>캡슐을 뽑고 있어요</span>
        </>
      )
    }
    if (busy) return '캡슐을 열고 있어요.'
    // 운영자가 이벤트를 멈췄거나 나중으로 미뤘으면 모아 보는 화면 없이 첫 화면으로 간다
    if (over) return resultEntry(state) ? '곧 뽑은 상품을 모아서 보여 드려요.' : ''
    // 뽑을 수 없는 까닭은 버튼 위에 나온다
    return saveFailed ? '' : `레버를 누르면 캡슐이 나와요.${draws.length === 0 ? ' 모든 캡슐에 상품이 있어요.' : ''}`
  }

  /** “대박!”이 떠 있는 동안 기계는 막 연 모습 그대로다 */
  const machinePhase = (): GachaPhase => {
    if (run === null || run.phase === 'rest') return latest ? 'shown' : 'ready'
    if (run.phase === 'cheering') return 'opening'
    return run.phase === 'tray' ? 'ready' : run.phase
  }

  const mainLabel = () => {
    if (canOpen) return '캡슐 열기'
    if (busy) return run.phase === 'running' ? '뽑는 중…' : '여는 중…'
    return '한 장 뽑기'
  }

  return (
    <div className="page-with-bar draw-page" data-cheering={cheering}>
      {jackpot && (cheering || !busy) && <Jackpot />}
      <Head titleRef={titleRef} entry={entry} left={left} />

      <div ref={machineRef} className="draw-machine">
        <p className="draw-hint draw-hint--machine">{hint()}</p>
        <GachaMachine
          left={leftInBox}
          total={total}
          run={run}
          phase={machinePhase()}
          grade={grade}
          disabled={!canDraw}
          onPress={() => press(false)}
          onOpen={openCapsule}
        >
          {/* 처음부터 화면에 두어야 상품이 나올 때 화면 읽기 프로그램이 읽어 준다 */}
          <div className="gacha-result" role="status">
            {canOpen && <p className="sr-only">캡슐이 나왔어요. ‘캡슐 열기’를 눌러 주세요.</p>}
            {cheering && <p className="sr-only">대박!</p>}
            {latest && (
              <>
                {/* 같은 상품이 이어서 나와도 새로 뽑은 것인지 알 수 있게 몇 번째인지 함께 적는다 */}
                <PrizeCard key={latest.id} grade={latest.grade} name={latest.prizeName}>
                  <span>{draws.length}번째 캡슐</span>
                </PrizeCard>
                <p className="sr-only">남은 뽑기 {left}장</p>
              </>
            )}
          </div>
        </GachaMachine>
      </div>

      <div className="draw-folds">
        <Fold title={capsulesText(box)} reveal>
          <GradesLeft box={box} />
        </Fold>
        <Fold title={`뽑은 상품 ${draws.length}개`} reveal>
          {draws.length > 0 ? <DrawnItems draws={draws} /> : <p className="draw-note">아직 뽑은 상품이 없어요.</p>}
        </Fold>
      </div>

      <div className="action-bar draw-bar">
        {saveFailed && (
          <p id={reasonId} className="draw-reason">
            지금은 뽑을 수 없어요. 뽑기권은 그대로예요. 화면 위의 ‘다시 저장하기’를 눌러 주세요.
          </p>
        )}
        {left > 1 && (
          <button {...button} aria-disabled={!canDraw || undefined} className="button button--line" onClick={() => press(true)}>
            남은 {left}장 한꺼번에 뽑기
          </button>
        )}
        {/* 캡슐을 누르기 어려운 사람도 이 버튼으로 똑같이 연다 */}
        <button
          {...button}
          aria-disabled={!(canDraw || canOpen) || undefined}
          className="button button--accent"
          onClick={() => (canOpen ? openCapsule() : press(false))}
        >
          {mainLabel()}
        </button>
      </div>
    </div>
  )
}

function Head({ titleRef, entry, left }: { titleRef?: Ref<HTMLHeadingElement>; entry: Entry; left: number }) {
  return (
    <div className="draw-head">
      <h1 ref={titleRef} tabIndex={titleRef ? -1 : undefined} className="page-title">
        {laneName(entry)} 캡슐 뽑기
        <WhichTeam entry={entry} />
      </h1>
      <p className="draw-left">
        남은 뽑기 <strong>{left}장</strong>
      </p>
    </div>
  )
}

/** 한꺼번에 뽑은 뒤: 쏟아져 나온 캡슐들을 하나씩, 또는 '모두 열기'로 연다 [확정 2026-12-22]. 다 열면 결과 화면으로 넘어간다 */
function Tray({
  entry,
  box,
  records,
  still,
  onRun,
}: {
  entry: Entry
  box: CapsuleBox
  records: DrawRecord[]
  still: boolean
  onRun: (run: null) => void
}) {
  const allRef = useRef<HTMLButtonElement>(null)
  const [pouring, setPouring] = useState(true)
  // '한꺼번에 뽑기'를 계속 누르던 손이 같은 자리의 '모두 열기'까지 누르지 않게
  const { settled, waitAgain } = useSettled(TRAY_POUR_MS)
  const tray = useTray(records.map((r) => r.grade))
  const done = tray.states.every((s) => s === 'open')
  const waiting = !tray.openingAll && tray.states.includes('closed')
  const canOpenAll = settled && waiting
  const firstOrder = entry.drawn - records.length + 1
  // 다 연 상품을 볼 시간이 지났는지
  const [seen, setSeen] = useState(false)
  const leaving = seen && tray.jackpot === null

  useEffect(() => {
    // 누르던 버튼이 사라졌으면 키보드 위치를 '모두 열기'로 옮긴다
    if (document.activeElement === document.body && mayFocus()) allRef.current?.focus({ preventScroll: true })
    const timer = window.setTimeout(() => setPouring(false), still ? STILL_POUR_MS : TRAY_POUR_MS)
    return () => window.clearTimeout(timer)
  }, [still])

  useEffect(() => {
    if (!done) return
    const timer = window.setTimeout(() => setSeen(true), LAST_CARD_MS)
    return () => window.clearTimeout(timer)
  }, [done])
  // 1등의 폭죽이 남아 있으면 끝난 뒤에 넘어간다
  useEffect(() => {
    if (leaving) onRun(null)
  }, [leaving, onRun])

  const mainLabel = () => {
    if (pouring) return '뽑는 중…'
    if (done) return '모두 열었어요'
    return waiting ? '모두 열기' : '여는 중…'
  }
  const hint = () => {
    // 떨어지는 동안에는 누를 수 없다
    if (pouring) return ''
    if (done) return '곧 뽑은 상품을 모아서 보여 드려요.'
    if (waiting) return '캡슐을 눌러 하나씩 열어 보세요.'
    return tray.openingAll ? '캡슐을 차례로 열고 있어요.' : '캡슐을 열고 있어요.'
  }
  /** 손으로 연 캡슐과 1등의 상품. 번호가 있어야 같은 상품이 이어서 나와도 화면 읽기 프로그램이 다시 읽는다 */
  const announcement = tray.announced
    // '모두 열기'로 끝나면 전에 손으로 연 상품을 마지막 상품처럼 다시 읽지 않는다
    .filter((i) => !(done && tray.openingAll) || records[i].grade === JACKPOT_GRADE)
    .map((i) => {
      const name = `${firstOrder + i}번째 캡슐`
      if (tray.states[i] === 'cheering') return `${name}, 대박! `
      return tray.states[i] === 'open' ? `${name}, ${records[i].grade}등 ${records[i].prizeName}. ` : ''
    })
    .join('')

  return (
    <div className="page-with-bar draw-page" data-cheering={tray.states.includes('cheering')}>
      {tray.jackpot !== null && <Jackpot key={tray.jackpot} />}
      <Head entry={entry} left={ticketsLeft(entry)} />
      <div className="draw-machine tray-stage" style={{ '--capsules': records.length } as CSSProperties}>
        <MachinePicture
          className="tray-machine"
          left={countAll(box.prizes, box.remaining)}
          total={countAll(box.prizes, fullRemaining(box.prizes))}
        />
        <p className="draw-count">캡슐 {records.length}개가 나왔어요</p>
        {/* 캡슐이 많아도 하나씩 열 수 있다는 것이 보이게 캡슐 위에 둔다 */}
        <p className="draw-hint">{hint()}</p>
        <CapsuleTray
          records={records}
          firstOrder={firstOrder}
          states={tray.states}
          pouring={pouring}
          follow={tray.openingAll}
          onOpen={tray.open}
          afterLast={allRef}
        />
        <p className="sr-only" role="status">
          {!pouring &&
            tray.announced.length === 0 &&
            !tray.openingAll &&
            `캡슐 ${records.length}개가 나왔어요. 하나씩 누르거나 ‘모두 열기’를 눌러 주세요.`}
          {announcement}
          {done && '캡슐을 모두 열었어요.'}
        </p>
      </div>

      <div className="action-bar draw-bar">
        <button
          ref={allRef}
          type="button"
          className="button button--accent"
          aria-disabled={!canOpenAll || undefined}
          onPointerDown={waitAgain}
          onClick={() => (canOpenAll ? tray.openAll() : waitAgain())}
          onKeyDown={ignoreHeldEnter}
        >
          {mainLabel()}
        </button>
      </div>
    </div>
  )
}

/** 결과를 닫고 첫 화면으로 간다. 저장하지 못했으면 닫지 않고 알린다 */
function useCloseResult() {
  const { update, saveFailed } = useAppState()
  const navigate = useNavigate()
  const [failed, setFailed] = useState(false)
  return {
    close: () => {
      if (update(closeResult)) void navigate(ROUTES.home.path, { replace: true })
      else setFailed(true)
    },
    notice: failed && saveFailed && (
      <p className="draw-reason" role="alert">
        저장하지 못해 닫지 않았어요. 화면 위의 ‘다시 저장하기’를 눌러 주세요.
      </p>
    ),
  }
}

/**
 * 새 회차를 기다리는 팀에게. 그사이 레인은 다른 팀이 쓰므로 레인 번호만으로는 찾을 수 없다.
 * 직원 화면에 적힌 신청한 시각까지 말하게 한다 [제안]
 */
const keptText = (entry: Entry, kept: number, now: number) =>
  `남은 뽑기 ${kept}장은 보관했어요. 새 회차가 열리면 직원에게 ‘${laneName(entry)}, ${timeText(entry.createdAt, now)} 신청’이라고 말하고 이어서 뽑으세요.`

/**
 * 뽑기를 마친 뒤: 레인 번호와 뽑은 상품을 모두 보여 준다. 누군가 '처음으로'를 누르거나 [확정 2026-12-21]
 * 직원이 상품을 모두 줄 때까지 [확정 2026-12-29] 남는다
 */
function Result({ entry }: { entry: Entry }) {
  const { state } = useAppState()
  const now = useNow()
  const titleRef = useRef<HTMLHeadingElement>(null)
  const keptId = useId()
  const wonId = useId()
  const { settled, waitAgain } = useSettled(SETTLE_MS)
  const { close, notice } = useCloseResult()
  // 1등이 모두 나와 멈췄으면 남은 장수가 팀에 보관돼 있다
  const kept = ticketsLeft(entry)

  useEffect(() => {
    // 누르던 버튼이 사라졌으므로 키보드와 화면 읽기 위치를 결과 제목으로 옮긴다
    if (mayFocus()) titleRef.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [])

  return (
    <div className="page-with-bar draw-page">
      <div className="draw-grid draw-grid--result">
        <section className="card join-number">
          {/* 제목으로 옮겨 갈 때 보관 안내와 나온 상품까지 이어서 읽어 준다 */}
          <h1
            ref={titleRef}
            tabIndex={-1}
            className="join-title"
            aria-describedby={kept > 0 ? `${keptId} ${wonId}` : wonId}
          >
            {kept > 0 ? '1등이 모두 나왔어요' : '뽑기를 마쳤어요'}{' '}
            <BigName entry={entry} />
          </h1>
          <p className="join-show">직원에게 레인 번호를 말하고 상품을 받으세요.</p>
          {kept > 0 && (
            <p id={keptId} className="join-keep">
              {keptText(entry, kept, now)} 신청한 날 영업이 끝날 때까지만 쓸 수 있어요.
            </p>
          )}
          {state.box && <p className="join-keep">{capsulesText(state.box)}</p>}
        </section>
        <WonList no={entry.no} listId={wonId} />
      </div>

      <div className="action-bar draw-bar">
        {notice}
        <button
          type="button"
          className="button button--accent"
          aria-disabled={!settled || undefined}
          onPointerDown={waitAgain}
          onClick={() => (settled ? close() : waitAgain())}
        >
          처음으로
        </button>
      </div>
    </div>
  )
}

/** 직원이 상품을 모두 준 뒤. 잠깐 알리고 첫 화면으로 돌아간다 [확정 2026-12-29] */
function AllGiven({ entry }: { entry: Entry }) {
  const { saveFailed } = useAppState()
  const now = useNow()
  const { close, notice } = useCloseResult()
  const kept = ticketsLeft(entry)
  // 새 회차를 기다리는 팀이 다 끝난 줄 알고 가지 않게, 인사 대신 남은 장수를 알린다
  const show = kept > 0 ? keptText(entry, kept, now) : '함께해 주셔서 고마워요. 못 받은 상품이 있으면 직원에게 말해 주세요.'
  return (
    // 저장하지 못해 닫지 못했으면, 다시 저장한 뒤 처음부터 다시 세어 닫는다
    <EndPage key={String(saveFailed)} entry={entry} end="상품을 모두 드렸어요" show={show} onLeave={close}>
      {notice}
    </EndPage>
  )
}

/**
 * 결과 화면의 뽑은 상품. 직원 화면의 상품 지급과 같은 순서로, 같은 상품은 개수로 묶는다 [확정 2026-12-29].
 * 맨 위의 1등은 크게 보여 준다. 준 상품이 내려가지 않게 순서는 처음 정한 대로 둔다
 */
function WonList({ no, listId }: { no: number; listId: string }) {
  const { state } = useAppState()
  const titleId = useId()
  const rows = giveRows(state, no)
  // 지난 회차에 이미 받은 1등은 아래에 있으므로 크게 하지 않는다
  const [order] = useState(() => rows.map((r) => ({ key: r.key, big: r.grade === JACKPOT_GRADE && r.left > 0 })))
  return (
    <section className="draw-drawn" aria-labelledby={titleId}>
      <h2 id={titleId} className="section-title">
        뽑은 상품 {rows.reduce((sum, r) => sum + r.total, 0)}개
      </h2>
      <ul id={listId} className="draw-list">
        {order.map(({ key, big }) => {
          const row = rows.find((r) => r.key === key)
          if (!row) return null
          const { grade, name, total, left } = row
          const given = left < total && (
            <span className="won-given"> {left === 0 ? '지급 완료' : `${total - left}개 지급 완료`}</span>
          )
          if (big) {
            return (
              <li key={key} className={left === 0 ? 'draw-list-big draw-list-big--given' : 'draw-list-big'}>
                <PrizeCard grade={grade} name={total > 1 ? `${name} ${total}개` : name}>
                  {given}
                </PrizeCard>
              </li>
            )
          }
          return (
            <li key={key} className={left === 0 ? 'won-row won-row--given' : 'won-row'}>
              <span className={`grade-badge grade-badge--${grade}`}>{grade}등</span>{' '}
              <span className="draw-list-name">
                {name} <strong>{total}개</strong>
              </span>
              {given}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** 뽑는 동안 접어 두는 뽑은 상품 목록. 방금 뽑은 것이 맨 위 */
function DrawnItems({ draws }: { draws: DrawRecord[] }) {
  return (
    <ul className="draw-list">
      {draws
        .map((d, i) => (
          <li key={d.id}>
            <span className="draw-order">{i + 1}번째</span>{' '}
            <span className={`grade-badge grade-badge--${d.grade}`}>{d.grade}등</span>{' '}
            <span className="draw-list-name">{d.prizeName}</span>
            {/* 지난 회차에 이미 받은 상품을 새 회차에서 또 주지 않게 */}
            {d.givenAt !== null && <span className="draw-given"> 지급 완료</span>}
          </li>
        ))
        .reverse()}
    </ul>
  )
}

/** 등급별 남은 수량과 지금 확률 [확정 2026-12-21]. 뽑을 때마다 바뀐다 */
function GradesLeft({ box }: { box: CapsuleBox }) {
  const left = countAll(box.prizes, box.remaining)
  const leftByGrade = countByGrade(box.prizes, box.remaining)
  const totalByGrade = countByGrade(box.prizes, fullRemaining(box.prizes))
  return (
    <table className="prize-table">
      <thead>
        <tr>
          <th scope="col">등급</th>
          <th scope="col">남은 수량</th>
          <th scope="col">지금 확률</th>
        </tr>
      </thead>
      <tbody>
        {GRADES.filter((grade) => totalByGrade[grade] > 0).map((grade) => (
          <tr key={grade}>
            <th scope="row">
              <span className={`grade-badge grade-badge--${grade}`}>{grade}등</span>
            </th>
            <td>
              {count(leftByGrade[grade])}/{count(totalByGrade[grade])}
            </td>
            <td>{chanceText(leftByGrade[grade], left)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
