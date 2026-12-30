import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { MISSION_CATALOG } from '../data/missions'
import { isBeforeFirstDraw } from '../domain/entry'
import { changeSetup } from '../domain/event'
import { parseQuantity } from '../domain/prizeRows'
import {
  BASE_DRAWS_RANGE,
  MAX_BASE_SCORE,
  MAX_PICKS_RANGE,
  DRAWS_PER_MISSION,
  MISSION_LEVELS,
  BAD_PRO,
  findSetupProblems,
  isValidLanes,
  isValidScore,
  orderMissions,
} from '../domain/setup'
import type { SetupProblem } from '../domain/setup'
import type { EventSetup, Mission, ScoreRules } from '../domain/types'
import { useAppState } from '../storage/appStateContext'
import { createInitialState } from '../storage/store'
import { Choices } from './Choices'
import { Fold } from './Fold'
import { InfoButton, MissionInfoSheet } from './MissionInfo'
import { ScoreRulesFields } from './ScoreRulesFields'
import type { ProTexts } from './ScoreRulesFields'
import { Sheet } from './Sheet'
import { Stepper } from './Stepper'
import { TeamScores } from './TeamScores'
import { noticeText } from './foldText'
import { nameOf } from './missionText'
import { PRO_ERROR, lanesError, setupProblemText } from './problemText'
import { ignoreHeldEnter, isFirstPress } from './press'

const count = (n: number) => n.toLocaleString('ko-KR')

/** 여러 기기 주소에서도 쓸 수 있게 직접 만든다 (crypto.randomUUID 는 https 에서만 된다) */
const newId = () => `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

const CATALOG_IDS = new Set(MISSION_CATALOG.map((m) => m.id))
const isCustom = (m: Mission) => !CATALOG_IDS.has(m.id)
const catalogOf = (id: string) => MISSION_CATALOG.find((m) => m.id === id)

type Kind = Mission['kind']

/** 시트의 칸. 히든 미션은 혼자 하는 것과 팀이 하는 것으로 나눈다 [확정 2026-12-17: 시트를 참고한 화면, 2026-12-21: 혼자 하는 히든 미션] */
const SECTIONS: readonly { kind: Kind; title: string; note: string; add: string }[] = [
  {
    kind: 'personal',
    title: '사이드 미션',
    note: `볼러가 미리 고른 미션만 인정해요. 성공하면 ${DRAWS_PER_MISSION}장, 같은 미션은 한 번만 줘요.`,
    add: '사이드 미션 직접 추가',
  },
  {
    kind: 'solo',
    title: '히든 미션 · 개인',
    note: `고르지 않아도 성공한 볼러에게 줘요. 성공할 때마다 ${DRAWS_PER_MISSION}장씩 줘요.`,
    add: '히든 미션(개인) 직접 추가',
  },
  {
    kind: 'team',
    title: '히든 미션 · 팀',
    note: `고르지 않아도 팀이 함께 성공하면 줘요. 성공할 때마다 팀에 ${DRAWS_PER_MISSION}장을 줘요.`,
    add: '히든 미션(팀) 직접 추가',
  },
]

const KIND_LABEL: Record<Kind, string> = { personal: '사이드 미션 (개인)', solo: '히든 미션 (개인)', team: '히든 미션 (팀)' }

/** 처음 값을 시트 값으로 바꾸기(2026-12-17) 전에 만든 기록의 처음 값. 한 번도 고치지 않았으면 시트 값으로 채운다 */
const OLD_BLANK = { name: '', scoreGuide: '', basePerPerson: 0, baseDraws: 1, maxPicks: 3, missions: [] }
const startingSetup = (setup: EventSetup) =>
  JSON.stringify({ ...setup, lanes: undefined, scoreRules: undefined, notice: undefined }) === JSON.stringify(OLD_BLANK)
    ? { ...createInitialState().setup, lanes: setup.lanes }
    : setup

/** 프로 점수를 적다가 잘못된 글자가 있는지. 빈칸과 0은 쓰지 않는 것이다 */
const proOf = (text: string) => parseQuantity(text) || (['', '0'].includes(text.trim()) ? 0 : BAD_PRO)
const isBadPro = (text: string) => proOf(text) !== 0 && !isValidScore(proOf(text))
/** 저장된 프로 점수를 칸에 적는 글자. 잘못 적은 채 나갔으면 고칠 것이 남았다고 보이게 '?' */
const proText = (score: number) => (score === 0 ? '' : score === BAD_PRO ? '?' : String(score))

type Cell = { mission: Mission; on: boolean }

const isRulesProblem = ({ kind }: SetupProblem) => kind === 'big-handicap' || kind === 'bad-pro'

// 볼러가 볼 이벤트 시트를 꾸미는 칸 (Task 6, B-04·B-05). 실제 볼링장 시트처럼 미션을 ○로 보여 주고 눌러 ●로 켠다.
// 적는 대로 저장한다.
export function SetupEditor({
  locked,
  nextLabel,
  onNext,
}: {
  /** 이벤트가 열린 동안: 글자(이벤트 이름, 점수 안내, 미션 이름과 뜻)와 레인 수만 고친다 (Task 7) */
  locked: boolean
  nextLabel: string
  onNext: () => void
}) {
  const { state, saveFailed, update, unsaved } = useAppState()
  /** 바꿔도 신청할 때의 내용으로 확인하는 팀 (Task 13) */
  const inProgress = state.entries.filter(isBeforeFirstDraw).length
  // 저장하지 못한 채 화면을 나갔다 오면, 그때 적은 내용부터 다시 보여 준다
  const [initial] = useState(() => startingSetup((unsaved() ?? state).setup))
  const [name, setName] = useState(initial.name)
  const [lanesText, setLanesText] = useState(initial.lanes > 0 ? String(initial.lanes) : '')
  const [guide, setGuide] = useState(initial.scoreGuide)
  const [scoreText, setScoreText] = useState(initial.basePerPerson > 0 ? String(initial.basePerPerson) : '')
  const [baseDraws, setBaseDraws] = useState(initial.baseDraws)
  const [maxPicks, setMaxPicks] = useState(initial.maxPicks)
  const [rules, setRules] = useState(initial.scoreRules)
  const [proTexts, setProTexts] = useState<ProTexts>({
    man: proText(initial.scoreRules.proMan),
    woman: proText(initial.scoreRules.proWoman),
  })
  const [notice, setNotice] = useState(initial.notice)
  /** 시트에서 켠 미션. 볼러에게 이 순서로 보인다 */
  const [missions, setMissions] = useState(initial.missions)
  /**
   * 다음 버튼을 누른 때 있던 미션. 빈칸은 이때부터, 이때 있던 미션만 알려 준다 (그 뒤에 추가한 미션을 적기도 전에 잘못됐다고 하지 않게).
   * 누를 때마다 새로 만들어, 고칠 점이 그대로여도 다시 그려지고 키보드 위치를 옮긴다
   */
  const [checked, setChecked] = useState<{ missionIds: readonly string[] } | null>(null)
  /** 미션을 빼기 직전의 목록. 다른 것을 고치면 사라진다 */
  const [undo, setUndo] = useState<{ text: string; missions: Mission[] } | null>(null)
  /** '모두 끄기'로 끈 묶음의 미션. 그 묶음을 다시 모두 켜면 고쳐 둔 글자와 직접 추가한 미션까지 돌아온다 [제안] */
  const turnedOff = useRef<Partial<Record<Kind, Mission[]>>>({})
  /** 고치는 중인 미션과 창을 열 때의 모습. 막 추가한 미션(fresh)이면 이름 칸부터 적고, 설명 창에서 넘어왔으면(still) 또 올라오지 않는다 */
  const [editTarget, setEditTarget] = useState<{ id: string; fresh: boolean; before: Mission; still?: boolean } | null>(null)
  /** 뜻을 보는 중인 미션 */
  const [info, setInfo] = useState<Cell | null>(null)
  /** 점수 규칙은 접어 둔다. 고칠 것이 남은 채로 들어왔거나 다음을 눌러 고치러 가면 펼친다 */
  const [rulesOpen, setRulesOpen] = useState(() => findSetupProblems(initial).some(isRulesProblem))

  const typedLanes = parseQuantity(lanesText)
  const setup: EventSetup = {
    name,
    // 이벤트가 열린 동안 잘못 적거나 비우면 이 화면에 들어올 때의 수로 둔다. 100을 적는 사이에 저장된 1과 10이 남으면 접수할 레인이 모자란다
    lanes: locked && !isValidLanes(typedLanes) ? initial.lanes : typedLanes,
    scoreGuide: guide,
    basePerPerson: parseQuantity(scoreText),
    baseDraws,
    maxPicks,
    missions,
    scoreRules: { ...rules, proMan: proOf(proTexts.man), proWoman: proOf(proTexts.woman) },
    notice,
  }
  const setupText = JSON.stringify(setup)

  // 적는 대로 저장한다. 저장하지 못해도 적은 내용은 기억해 두고 다음 저장 때 함께 저장한다.
  // 기억해 둔 내용과도 비교한다: 되돌려서 저장된 내용과 같아지면 기억해 둔 앞의 내용을 바꿔야 한다
  // 글자만 고칠 때 다른 값을 지키는 일과 먼저 신청한 팀의 미션을 남기는 일은 changeSetup 이 한다
  useEffect(() => {
    const edited = JSON.parse(setupText) as EventSetup
    const saved = unsaved() ?? state
    if (changeSetup(saved, edited) === saved) return
    update((s) => changeSetup(s, edited), { keepIfFailed: true })
  }, [setupText, saveFailed, state, unsaved, update])

  // 칸이 생기거나 없어진 뒤 키보드 위치를 옮길 곳. stay 이면 화면을 움직이지 않는다
  const focusTo = useRef<{ id: string; stay?: boolean } | null>(null)
  useEffect(() => {
    if (focusTo.current === null) return
    document.getElementById(focusTo.current.id)?.focus({ preventScroll: focusTo.current.stay })
    focusTo.current = null
  })

  const badPro = { man: isBadPro(proTexts.man), woman: isBadPro(proTexts.woman) }
  const problems: SetupProblem[] = findSetupProblems({ ...setup, lanes: typedLanes })
  const has = (kind: SetupProblem['kind'], id?: string) =>
    problems.some((p) => p.kind === kind && (id === undefined || ('missionId' in p && p.missionId === id)))

  /** 미션 목록을 바꾼다. 빼기 같은 큰 변경이면 되돌리기 안내를 남긴다. 되돌리면 before 로 돌아간다 */
  const change = (next: Mission[], undoText?: string, before: Mission[] = missions) => {
    setUndo(undoText ? { text: undoText, missions: before } : null)
    setMissions(orderMissions(next, MISSION_CATALOG))
  }
  /** 이벤트 내용 칸을 고친다. 되돌리기 안내는 사라진다 */
  const edit = <T,>(set: (value: T) => void) => (value: T) => {
    setUndo(null)
    set(value)
  }
  const editMission = (id: string, part: Partial<Mission>) => change(missions.map((m) => (m.id === id ? { ...m, ...part } : m)))

  const cells = (kind: Kind): Cell[] => {
    const on = new Map(missions.map((m) => [m.id, m]))
    return [
      ...MISSION_CATALOG.map((c) => ({ mission: on.get(c.id) ?? c, on: on.has(c.id) })),
      ...missions.filter(isCustom).map((mission) => ({ mission, on: true })),
    ].filter((cell) => cell.mission.kind === kind)
  }

  /** 글자만 고칠 때는 켠 미션만 보인다 (켜고 끄지 않으므로) */
  const shownCells = (kind: Kind): Cell[] =>
    locked ? missions.filter((m) => m.kind === kind).map((mission) => ({ mission, on: true })) : cells(kind)

  /** 하나씩 뺀 미션은 뺄 뜻이 있던 것이라, 모두 켜기로 되살리지 않는다 */
  const forget = (ids: readonly string[]) => {
    for (const { kind } of SECTIONS) turnedOff.current[kind] = turnedOff.current[kind]?.filter((m) => !ids.includes(m.id))
  }

  const toggle = ({ mission, on }: Cell, byPointer: boolean) => {
    if (!on) {
      change([...missions, mission])
      return
    }
    forget([mission.id])
    // 직접 추가한 미션은 끄면 시트에서 사라지므로 추가 버튼으로 옮긴다.
    // 칸을 바꾼 추천 미션은 끄면 원래 칸으로 돌아가므로 그 자리로 따라간다
    if (isCustom(mission)) focusTo.current = { id: `add-${mission.kind}`, stay: byPointer }
    else if (mission.kind !== catalogOf(mission.id)?.kind) focusTo.current = { id: `${mission.id}-toggle`, stay: byPointer }
    change(
      missions.filter((m) => m.id !== mission.id),
      `${title(mission)} ${isCustom(mission) ? '지웠어요' : '뺐어요'}.`,
    )
  }
  /** 묶음의 미션을 모두 켠다. 이미 모두 켜져 있으면 모두 끈다 [확정 2026-12-29]. 잘못 눌러도 한 번에 되돌린다 */
  const toggleAll = (kind: Kind, title: string) => {
    const all = cells(kind)
    const off = all.filter((cell) => !cell.on).map((cell) => cell.mission)
    if (off.length > 0) {
      const kept = (turnedOff.current[kind] ?? []).filter((m) => !missions.some((on) => on.id === m.id))
      const added = [...kept, ...off.filter((m) => !kept.some((k) => k.id === m.id))]
      change([...missions, ...added], `${title} ${count(added.length)}개를 켰어요.`)
      return
    }
    // 칸을 옮긴 미션이 옛 칸의 기억에서 되살아나지 않게, 지금 칸에만 기억한다
    forget(all.map((cell) => cell.mission.id))
    turnedOff.current[kind] = all.map((cell) => cell.mission)
    const mine = all.filter((cell) => isCustom(cell.mission)).length
    change(
      missions.filter((m) => m.kind !== kind),
      `${title} ${count(all.length)}개를 껐어요.${mine > 0 ? ` 직접 추가한 ${count(mine)}개는 지웠어요.` : ''}`,
    )
  }
  const addCustom = (kind: Kind) => {
    const mission: Mission = { id: newId(), name: '', meaning: '', level: '보통', kind }
    change([...missions, mission])
    setEditTarget({ id: mission.id, fresh: true, before: mission })
  }
  const undoLast = () => {
    if (!undo || locked) return
    focusTo.current = { id: 'mission-total' }
    change(undo.missions)
  }

  const editing = missions.find((m) => m.id === editTarget?.id) ?? null
  /**
   * 창을 닫을 때 남길 모습. 이름을 모두 지웠으면 창을 열 때의 이름(추천 미션은 원래 이름)으로 돌린다.
   * 막 추가하고 아무것도 적지 않은 미션은 null: 남기지 않는다
   */
  const settle = (m: Mission): Mission | null => {
    if (m.name.trim() !== '') return m
    const name = editTarget?.before.name.trim() ? editTarget.before.name : catalogOf(m.id)?.name
    if (name) return { ...m, name }
    if (editTarget?.fresh && m.meaning.trim() === '') return null
    return m
  }
  const closeEditor = () => {
    setEditTarget(null)
    if (!editing) return
    const settled = settle(editing)
    if (settled === null) {
      focusTo.current = { id: `add-${editing.kind}` }
      change(missions.filter((m) => m.id !== editing.id))
      return
    }
    focusTo.current = { id: `${editing.id}-toggle` }
    if (settled !== editing) editMission(editing.id, { name: settled.name })
  }
  /** 고치기 창의 '이 미션 빼기'. 되돌리면 창을 닫았을 때의 모습으로 돌아온다 */
  const removeEditing = () => {
    if (!editing) return
    setEditTarget(null)
    forget([editing.id])
    const settled = settle(editing)
    const rest = missions.filter((m) => m.id !== editing.id)
    focusTo.current = { id: isCustom(editing) ? `add-${editing.kind}` : `${editing.id}-toggle` }
    if (settled === null) {
      change(rest)
      return
    }
    change(
      rest,
      `${title(settled)} ${isCustom(settled) ? '지웠어요' : '뺐어요'}.`,
      missions.map((m) => (m.id === settled.id ? settled : m)),
    )
  }

  /** Enter: 다음 칸으로. 한글을 조합하는 중에 누른 Enter 는 글자를 정하는 것이므로 넘어가지 않는다 */
  const onEnter = (e: KeyboardEvent<HTMLInputElement>, nextId: string | null) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    e.preventDefault()
    // 다음 칸이 없으면(글자만 고칠 때 점수 안내 다음) 키보드를 닫는다
    if (nextId) document.getElementById(nextId)?.focus()
    else e.currentTarget.blur()
  }

  const next = () => {
    if (saveFailed) return
    if (problems.length === 0) {
      onNext()
      return
    }
    setChecked({ missionIds: missions.map((m) => m.id) })
    const id = firstToFix()
    // 접어 둔 칸에 있으면 펼친 뒤에 데려간다
    if (id === 'setup-handicap-less' || id.startsWith('setup-pro-')) setRulesOpen(true)
    focusTo.current = { id }
  }

  /** 아래에 보이는 이유(setupProblemText)와 같은 문제를 가리키는 칸. 미션이 여럿이면 화면에 보이는 순서로 첫 번째 */
  const firstToFix = (): string => {
    if (has('no-name')) return 'setup-name'
    if (has('bad-lanes')) return 'setup-lanes'
    if (has('bad-score')) return 'setup-score'
    if (has('big-handicap')) return 'setup-handicap-less'
    if (has('bad-pro')) return badPro.man ? 'setup-pro-man' : 'setup-pro-woman'
    const inOrder = SECTIONS.flatMap(({ kind }) => missions.filter((m) => m.kind === kind))
    const missing = inOrder.find((m) => has('mission-no-name', m.id))
    const same = inOrder.find((m) => has('mission-same-name', m.id))
    const mission = missing ?? same
    return mission ? `${mission.id}-edit` : 'mission-total'
  }

  // 글자만 고칠 때는 적는 대로 볼러에게 보이므로, 잘못 적은 것은 저장하지 않고 바로 알려 준다
  const keptNote = locked ? ' 고치기 전까지 볼러에게는 전에 적은 이름이 보여요.' : ''
  const nameError = has('no-name') && (checked || locked) ? `이벤트 이름을 적어 주세요.${keptNote}` : null
  const blank = { lanes: lanesText.trim() === '', score: scoreText.trim() === '' }
  const laneError =
    has('bad-lanes') && (checked || locked || !blank.lanes)
      ? lanesError(blank.lanes) + (locked && isValidLanes(initial.lanes) ? ` 고치기 전까지 전에 적은 ${count(initial.lanes)}개로 둬요.` : '')
      : null
  const scoreError = !has('bad-score')
    ? null
    : !blank.score
      ? `시작 점수는 1부터 ${count(MAX_BASE_SCORE)}까지 숫자로 적어 주세요.`
      : checked
        ? '1인당 시작 점수를 적어 주세요.'
        : null
  const missionError = (m: Mission) => {
    if (has('mission-same-name', m.id)) {
      return locked ? `같은 이름의 미션이 있어요. 이름을 바꿔 주세요.${keptNote}` : '같은 이름의 미션이 있어요. 이름을 바꾸거나 하나를 빼 주세요.'
    }
    if (has('mission-no-name', m.id) && (locked || checked?.missionIds.includes(m.id))) return `미션 이름을 적어 주세요.${keptNote}`
    return null
  }

  const reason = saveFailed
    ? '아직 저장하지 못했어요. 화면 위의 ‘다시 저장하기’를 눌러 주세요.'
    : setupProblemText(problems, blank)
  const score = parseQuantity(scoreText)
  const sideCount = missions.filter((m) => m.kind === 'personal').length

  return (
    <div className="setup-editor">
      <div className="setup-cards">
        {locked ? (
          <p className="card locked-note">
            이벤트가 열려 있어 글자와 레인 수만 고칠 수 있어요. 점수 규칙, 뽑기권 수, 미션 켜기·끄기와 칸은 다음 회차에 바꿀 수 있어요.
          </p>
        ) : (
          inProgress > 0 && (
            <p className="card locked-note">
              아직 뽑지 않은 {count(inProgress)}팀은 신청할 때의 미션과 달성 점수로 확인해요. 여기서 바꾼 내용은 새로 신청하는
              팀부터 써요.
            </p>
          )
        )}
        <section className="card setup-head" aria-label="이벤트 내용">
          <div className="field">
            <label htmlFor="setup-name" className="field-label">
              이벤트 이름
            </label>
            <input
              id="setup-name"
              className="input setup-name"
              aria-invalid={nameError !== null}
              aria-describedby={nameError ? 'setup-name-error' : undefined}
              maxLength={30}
              autoComplete="off"
              enterKeyHint="next"
              value={name}
              onChange={(e) => edit(setName)(e.target.value)}
              onKeyDown={(e) => onEnter(e, 'setup-lanes')}
            />
            {nameError && (
              <p id="setup-name-error" className="field-error">
                {nameError}
              </p>
            )}
          </div>

          {/* 직원이 접수할 때 누를 레인 번호의 수. 규칙이 아니라 볼링장의 사실이라 이벤트를 연 뒤에도 고칠 수 있다 [제안] */}
          <div className="field">
            <label htmlFor="setup-lanes" className="field-label">
              레인 수
            </label>
            <span className="score-input">
              <input
                id="setup-lanes"
                className="input"
                aria-invalid={laneError !== null}
                aria-describedby={laneError ? 'setup-lanes-error' : undefined}
                inputMode="numeric"
                maxLength={3}
                autoComplete="off"
                enterKeyHint="next"
                value={lanesText}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => edit(setLanesText)(e.target.value)}
                onKeyDown={(e) => onEnter(e, 'setup-guide')}
              />
              개
            </span>
            {laneError && (
              <p id="setup-lanes-error" className="field-error">
                {laneError}
              </p>
            )}
          </div>

          <fieldset className="score-fields">
            <legend className="section-title">달성 점수</legend>
            <div className="field">
              <label htmlFor="setup-guide" className="field-label">
                점수를 보는 방법
              </label>
              <input
                id="setup-guide"
                className="input"
                placeholder="예: 2게임 합계"
                maxLength={20}
                autoComplete="off"
                enterKeyHint={locked ? 'done' : 'next'}
                value={guide}
                onChange={(e) => edit(setGuide)(e.target.value)}
                onKeyDown={(e) => onEnter(e, locked ? null : 'setup-score')}
              />
            </div>
            {locked ? (
              <p className="field-static">
                <span className="field-label">1인당 시작 점수</span>
                <strong>{count(score)}점 이상</strong>
              </p>
            ) : (
              <div className="field">
                <label htmlFor="setup-score" className="field-label">
                  1인당 시작 점수
                </label>
                <span className="score-input">
                  <input
                    id="setup-score"
                    className="input"
                    aria-invalid={scoreError !== null}
                    aria-describedby={scoreError ? 'setup-score-error' : undefined}
                    inputMode="numeric"
                    maxLength={5}
                    autoComplete="off"
                    enterKeyHint="done"
                    value={scoreText}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => edit(setScoreText)(e.target.value)}
                  />
                  점 이상
                </span>
              </div>
            )}
            {scoreError && (
              <p id="setup-score-error" className="field-error">
                {scoreError}
              </p>
            )}
            {isValidScore(score) && (
              <p className="setup-team">
                팀은 합계로 봐요. <TeamScores perPerson={score} />
              </p>
            )}
          </fieldset>

          {locked ? (
            <p className="field-static">
              <span className="field-label">달성 점수 이상이면 1인당 뽑기권</span>
              <strong>{count(baseDraws)}장</strong>
            </p>
          ) : (
            <Stepper
              id="setup-base-draws"
              label="달성 점수 이상이면 1인당 뽑기권"
              value={baseDraws}
              min={BASE_DRAWS_RANGE.min}
              max={BASE_DRAWS_RANGE.max}
              unit="장"
              onChange={edit(setBaseDraws)}
            />
          )}
        </section>

        <div className="card setup-folds">
          <ScoreRulesFields
            rules={setup.scoreRules}
            pro={proTexts}
            locked={locked}
            open={rulesOpen}
            handicapError={has('big-handicap') ? setupProblemText([{ kind: 'big-handicap' }], blank) : null}
            proErrors={{ man: badPro.man ? PRO_ERROR : null, woman: badPro.woman ? PRO_ERROR : null }}
            onOpen={setRulesOpen}
            onChange={(part: Partial<ScoreRules>) => edit(setRules)({ ...rules, ...part })}
            onPro={(part) => edit(setProTexts)({ ...proTexts, ...part })}
          />
          <section className="setup-fold" aria-label="이용 안내">
            <Fold title="이용 안내" heading note={noticeText(notice)} reveal>
              <div className="field">
                <label htmlFor="setup-notice" className="field-label">
                  참가비, 이용 제한처럼 볼러가 알아야 할 것 (한 줄에 하나씩)
                </label>
                <textarea
                  id="setup-notice"
                  className="input setup-notice"
                  rows={9}
                  maxLength={1000}
                  value={notice}
                  onChange={(e) => edit(setNotice)(e.target.value)}
                />
              </div>
            </Fold>
          </section>
        </div>

        {!locked && (
          <p className="mission-hint">
            넣을 미션을 눌러 ●로 켜 주세요. 뜻은 i를 누르면 보이고, 켠 미션은 거기서 고칠 수 있어요.
          </p>
        )}

        {SECTIONS.map((section) => (
          <section
            key={section.kind}
            className="card mission-section"
            aria-labelledby={`section-${section.kind}`}
          >
            <div className="mission-banner">
              <h2 id={`section-${section.kind}`} className="section-title">
                {section.title}
              </h2>
              <p>{section.note}</p>
              {!locked && <AllButton cells={cells(section.kind)} title={section.title} onPress={() => toggleAll(section.kind, section.title)} />}
            </div>
            {section.kind === 'personal' && locked && (
              <p className="field-static">
                <span className="field-label">1인당 고를 수 있는 사이드 미션</span>
                <strong>{count(maxPicks)}개</strong>
              </p>
            )}
            {section.kind === 'personal' && !locked && (
              <Stepper
                id="setup-max-picks"
                label="1인당 고를 수 있는 사이드 미션"
                value={maxPicks}
                min={MAX_PICKS_RANGE.min}
                max={MAX_PICKS_RANGE.max}
                unit="개"
                onChange={edit(setMaxPicks)}
              />
            )}
            {locked && !missions.some((m) => m.kind === section.kind) && <p className="mission-empty">켠 미션이 없어요.</p>}
            <ul className="mission-grid pick-grid">
              {shownCells(section.kind).map((cell) => {
                const { mission: m, on } = cell
                const label = nameOf(m)
                const error = on ? missionError(m) : null
                const title = (
                  <>
                    <span className="mission-mark" aria-hidden="true" />
                    <span className="mission-name">{label}</span>
                  </>
                )
                return (
                  <li key={m.id} className={on ? 'mission-cell mission-cell--on' : 'mission-cell'}>
                    {/* 글자만 고칠 때는 켜고 끄지 않으므로 버튼이 아니다. 창을 닫은 뒤 키보드 위치는 여기로 돌아온다 */}
                    {locked ? (
                      <p id={`${m.id}-toggle`} className="mission-toggle mission-toggle--static" tabIndex={-1}>
                        {title}
                      </p>
                    ) : (
                      <button
                        id={`${m.id}-toggle`}
                        type="button"
                        className="mission-toggle"
                        aria-pressed={on}
                        aria-describedby={`${m.id}-level${error ? ` ${m.id}-error` : ''}`}
                        onClick={(e) => isFirstPress(e) && toggle(cell, e.detail > 0)}
                      >
                        {title}
                      </button>
                    )}
                    {/* 뜻과 고치기는 볼러 화면과 같은 i 창에 둔다 [확정 2026-12-29] */}
                    <InfoButton of={label} onOpen={() => setInfo(cell)} />
                    {error && (
                      <p id={`${m.id}-error`} className="field-error">
                        {error}
                      </p>
                    )}
                    <div className="mission-foot">
                      <span id={`${m.id}-level`} className="mission-level">
                        {m.level}
                      </span>
                      {/* 글자를 고치러 온 화면과 고칠 것이 있는 미션에는 상자에서 바로 누르게 둔다 [제안] */}
                      {(locked || error) && (
                        <button
                          id={`${m.id}-edit`}
                          type="button"
                          className="button button--quiet mission-edit"
                          aria-label={`${label} 고치기`}
                          aria-describedby={error ? `${m.id}-error` : undefined}
                          onClick={(e) => isFirstPress(e) && setEditTarget({ id: m.id, fresh: false, before: m })}
                        >
                          고치기
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
            {!locked && (
              <button
                type="button"
                id={`add-${section.kind}`}
                className="button button--line"
                onClick={(e) => isFirstPress(e) && addCustom(section.kind)}
              >
                {section.add}
              </button>
            )}
          </section>
        ))}

        <p className="mission-footnote">모든 미션은 한 게임 안에서 판정해요.</p>
      </div>

      {info && (
        <MissionInfoSheet
          mission={info.mission}
          ticket={info.mission.kind === 'team' ? '팀에 뽑기권' : undefined}
          onEdit={
            info.on
              ? () => {
                  setInfo(null)
                  setEditTarget({ id: info.mission.id, fresh: false, before: info.mission, still: true })
                }
              : undefined
          }
          onClose={() => setInfo(null)}
        />
      )}

      {editing && (
        <Sheet
          title="미션 고치기"
          closeIcon
          still={editTarget?.still}
          initialFocusId={editTarget?.fresh ? 'mission-name' : undefined}
          onClose={closeEditor}
        >
          <MissionForm
            mission={editing}
            locked={locked}
            nameError={missionError(editing)}
            onChange={(part) => editMission(editing.id, part)}
            onRemove={removeEditing}
            onDone={closeEditor}
          />
        </Sheet>
      )}

      <div className="action-bar">
        <div className="action-undo" role="status">
          {undo && !locked && (
            <>
              <span>{undo.text}</span>
              <button type="button" className="button button--quiet" onClick={(e) => isFirstPress(e) && undoLast()}>
                되돌리기
              </button>
            </>
          )}
        </div>
        <p id="mission-total" className="action-total" tabIndex={-1}>
          넣은 미션 <strong>{count(missions.length)}개</strong>{' '}
          <span>
            사이드 {count(sideCount)} · 히든 {count(missions.length - sideCount)}
          </span>
        </p>
        <button
          type="button"
          className="button button--accent action-next"
          aria-describedby={reason ? 'next-reason' : undefined}
          onClick={next}
        >
          {nextLabel}
        </button>
        {reason && (
          <p id="next-reason" className="action-reason">
            {reason}
          </p>
        )}
      </div>
    </div>
  )
}

/** 묶음에서 켠 수와, 한 번에 켜고 끄는 버튼 */
function AllButton({ cells, title, onPress }: { cells: readonly Cell[]; title: string; onPress: () => void }) {
  if (cells.length === 0) return null
  const on = cells.filter((cell) => cell.on).length
  const text = on === cells.length ? '모두 끄기' : '모두 켜기'
  return (
    <div className="mission-all">
      <span>
        {count(cells.length)}개 중 <strong>{count(on)}개</strong>
      </span>
      <button
        type="button"
        className="button button--line"
        aria-label={`${title} ${text}`}
        data-toggle
        onKeyDown={ignoreHeldEnter}
        onClick={(e) => isFirstPress(e) && onPress()}
      >
        {text}
      </button>
    </div>
  )
}

/** 미션 하나의 이름, 뜻, 칸, 난이도. 고치는 대로 저장한다 */
function MissionForm({
  mission,
  locked,
  nameError,
  onChange,
  onRemove,
  onDone,
}: {
  mission: Mission
  /** 이벤트가 열려 있어 글자(이름, 뜻)만 고치는지 */
  locked: boolean
  nameError: string | null
  onChange: (part: Partial<Mission>) => void
  onRemove: () => void
  onDone: () => void
}) {
  return (
    <div className="mission-form">
      <div className="field">
        <label htmlFor="mission-name" className="field-label">
          미션 이름
        </label>
        <input
          id="mission-name"
          className="input"
          aria-invalid={nameError !== null}
          aria-describedby={nameError ? 'mission-name-error' : undefined}
          placeholder="예: 더블 스타트"
          maxLength={20}
          autoComplete="off"
          enterKeyHint="next"
          value={mission.name}
          onChange={(e) => onChange({ name: e.target.value })}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
            e.preventDefault()
            document.getElementById('mission-meaning')?.focus()
          }}
        />
        {nameError && (
          <p id="mission-name-error" className="field-error">
            {nameError}
          </p>
        )}
      </div>
      <div className="field">
        <label htmlFor="mission-meaning" className="field-label">
          뜻 (볼러에게 보여요)
        </label>
        <input
          id="mission-meaning"
          className="input"
          placeholder="예: 1·2프레임 모두 스트라이크"
          maxLength={60}
          autoComplete="off"
          value={mission.meaning}
          onChange={(e) => onChange({ meaning: e.target.value })}
        />
      </div>
      {locked ? (
        <p className="sheet-text mission-fixed">
          {KIND_LABEL[mission.kind]} · {mission.level}
          <br />
          이벤트가 열린 동안에는 바꿀 수 없어요. 다음 회차에 바꿀 수 있어요.
        </p>
      ) : (
        <>
          <Choices
            legend="시트의 칸"
            name="mission-kind"
            options={(['personal', 'solo', 'team'] as const).map((kind) => ({ value: kind, label: KIND_LABEL[kind] }))}
            value={mission.kind}
            onChange={(kind) => onChange({ kind })}
          />
          <Choices
            legend="난이도"
            name="mission-level"
            options={MISSION_LEVELS.map((level) => ({ value: level, label: level }))}
            value={mission.level}
            onChange={(level) => onChange({ level })}
          />
        </>
      )}
      <div className="mission-form-actions">
        {!locked && (
          <button type="button" className="button button--quiet" onClick={onRemove}>
            이 미션 빼기
          </button>
        )}
        <button type="button" className="button button--accent" onClick={onDone}>
          완료
        </button>
      </div>
    </div>
  )
}

const title = (m: Mission) => (m.name.trim() ? `‘${m.name.trim()}’ 미션을` : '이름 없는 미션을')
