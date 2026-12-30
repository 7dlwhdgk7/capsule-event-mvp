// Task 2 완료 확인: 껐다 켜도 그대로, 저장 실패 시 변경 안 됨, 망가진 저장값 보존, 창 두 개 중 나중 창 막기
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App'
import { NO_SCORE_RULES } from '../domain/score'
import type { AppState } from '../domain/types'
import { SaveAlert } from '../components/SaveAlert'
import { AppStateProvider } from './AppStateProvider'
import { BLOCK_NOTICE_MS, WindowGuard } from './WindowGuard'
import { useAppState } from './appStateContext'
import { STORAGE_KEY, createInitialState, loadState, saveState } from './store'

/** 운영 중인 기록: 2명 팀이 5장을 받아 2장을 뽑은 상태 */
const RUNNING: AppState = {
  version: 1,
  status: 'open',
  setup: {
    name: '주말 캡슐 이벤트',
    lanes: 20,
    scoreGuide: '2게임 합산',
    basePerPerson: 350,
    baseDraws: 2,
    maxPicks: 3,
    missions: [
      { id: 'm1', name: '더블 스타트', meaning: '1·2프레임 스트라이크', level: '보통', kind: 'personal' },
      { id: 'm2', name: '2인 480점', meaning: '2명 합계 480점 이상', level: '어려움', kind: 'team' },
    ],
    scoreRules: NO_SCORE_RULES,
    notice: '',
  },
  prizes: [
    { id: 'a', name: '1등 상품', grade: 1, quantity: 2 },
    { id: 'b', name: '4등 상품', grade: 4, quantity: 8 },
  ],
  box: {
    round: 1,
    prizes: [
      { id: 'a', name: '1등 상품', grade: 1, quantity: 2 },
      { id: 'b', name: '4등 상품', grade: 4, quantity: 8 },
    ],
    remaining: { a: 2, b: 6 },
  },
  entries: [
    {
      no: 1,
      lane: 7,
      status: 'drawing',
      players: [
        { picks: ['m1'], succeeded: ['m1'] },
        { picks: [], succeeded: [] },
      ],
      passed: true,
      teamSucceeded: [],
      awarded: 5,
      drawn: 2,
      voided: 0,
      createdAt: '2026-12-16T05:00:00.000Z',
    },
  ],
  draws: [1, 2].map((n) => ({
    id: `d${n}`,
    entryNo: 1,
    prizeId: 'b',
    prizeName: '4등 상품',
    grade: 4 as const,
    round: 1,
    drawnAt: '2026-12-16T06:00:00.000Z',
    givenAt: null,
  })),
}

const raw = () => localStorage.getItem(STORAGE_KEY)
const put = (value: unknown) => localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
const failSaving = () =>
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('가득 참', 'QuotaExceededError')
  })

function Probe() {
  const { state, update } = useAppState()
  const addEntry = () =>
    update((s) => ({ ...s, setup: { ...s.setup, maxPicks: s.setup.maxPicks + 1 } }))
  return (
    <>
      <output>{state.setup.maxPicks}</output>
      <button onClick={() => addEntry()}>한 번</button>
      <button
        onClick={() => {
          addEntry()
          addEntry()
        }}
      >
        연달아 두 번
      </button>
    </>
  )
}

const renderApp = () =>
  render(
    <MemoryRouter>
      <AppRoutes role="bowler" />
    </MemoryRouter>,
  )

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('저장과 불러오기', () => {
  it('처음에는 준비 중이고, 미션은 1인당 최대 3개다', () => {
    const loaded = loadState()
    expect(loaded).toEqual({ kind: 'ok', state: createInitialState() })
    expect(createInitialState()).toMatchObject({ status: 'preparing', box: null, setup: { maxPicks: 3 } })
  })

  it('저장한 뒤 다시 열면 상품 구성, 뽑기 결과, 남은 장수가 그대로다', () => {
    expect(saveState(RUNNING)).toBe(true)
    expect(loadState()).toEqual({ kind: 'ok', state: RUNNING })
  })

  it('새 회차를 기다리는 상태도 그대로 다시 열린다', () => {
    const waiting: AppState = {
      ...RUNNING,
      status: 'awaiting-round',
      box: { ...RUNNING.box!, remaining: { a: 0, b: 6 } },
    }
    expect(saveState(waiting)).toBe(true)
    expect(loadState()).toEqual({ kind: 'ok', state: waiting })
  })

  it('새 회차를 열고 미션을 바꾼 기록도 그대로 다시 열린다 (지난 회차의 통, 신청할 때의 이벤트 내용)', () => {
    const box = RUNNING.box!
    const second: AppState = {
      ...RUNNING,
      box: { ...box, round: 2 },
      lastBox: { ...box, remaining: { a: 0, b: 6 } },
      pastSetups: [RUNNING.setup],
      entries: RUNNING.entries.map((e) => ({ ...e, pastSetup: 0 })),
    }
    expect(saveState(second)).toBe(true)
    expect(loadState()).toEqual({ kind: 'ok', state: second })
  })

  it('새 도전 마감, 영업 끝내기, 저절로 정리한 날도 그대로 다시 열린다', () => {
    const at = '2026-12-16T14:00:00.000Z'
    const closed: AppState = {
      ...RUNNING,
      entries: [{ ...RUNNING.entries[0], status: 'done', voided: 3 }],
      joinClosedAt: at,
      closing: { at, wasOpen: true, teams: [{ no: 1, from: 'ready', tickets: 3 }] },
      sweptAt: at,
    }
    expect(saveState(closed)).toBe(true)
    expect(loadState()).toEqual({ kind: 'ok', state: closed })
  })

  it('레인이 생기기 전에 저장한 기록은 레인 수를 적지 않은 것으로 열린다. 칸의 순서도 새 기록과 같다 (2026-12-30)', () => {
    const { lanes: _, ...setup } = RUNNING.setup
    const { lane: _lane, ...team } = RUNNING.entries[0]
    put({ ...RUNNING, setup, entries: [{ ...team, pastSetup: 0 }], pastSetups: [setup] })
    const loaded = loadState()
    if (loaded.kind !== 'ok') throw new Error('열려야 하는 기록입니다')
    const same = { ...RUNNING.setup, lanes: 0 }
    expect(loaded.state).toEqual({ ...RUNNING, setup: same, entries: [{ ...team, pastSetup: 0 }], pastSetups: [same] })
    // 순서가 다르면 같은 내용인데도 바뀐 것으로 본다
    expect(Object.keys(loaded.state.setup)).toEqual(Object.keys(createInitialState().setup))
    expect(Object.keys(loaded.state.pastSetups![0])).toEqual(Object.keys(createInitialState().setup))
  })

  it('Task 10 전에 저장해 결과를 보여 줄 팀이 없는 기록도 그대로 열린다', () => {
    expect(RUNNING).not.toHaveProperty('resultNo')
    put(RUNNING)
    expect(loadState()).toEqual({ kind: 'ok', state: RUNNING })
  })

  it('점수 규칙이 없던 때의 기록: 준비 중이면 시트 값으로 채우고, 이미 연 이벤트에는 없던 규칙을 만들지 않는다', () => {
    const old = (state: AppState) => {
      const strip = ({ scoreRules: _rules, notice: _notice, ...setup }: AppState['setup']) => setup
      const { setup, pastSetups, ...rest } = state
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ ...rest, setup: strip(setup), ...(pastSetups && { pastSetups: pastSetups.map(strip) }) }),
      )
      const loaded = loadState()
      if (loaded.kind !== 'ok') throw new Error(loaded.kind)
      return loaded.state
    }
    const initial = createInitialState()
    expect(old(initial)).toEqual(initial)
    // 이미 연 이벤트에는 표시를 남겨, 다시 준비할 때 시트 규칙으로 채운다 (event.ts readyRules)
    expect(old(RUNNING)).toEqual({ ...RUNNING, noRules: true })
    const withPast: AppState = {
      ...RUNNING,
      pastSetups: [RUNNING.setup],
      entries: RUNNING.entries.map((e) => ({ ...e, pastSetup: 0 })),
    }
    expect(old(withPast)).toEqual({ ...withPast, noRules: true })
    expect(saveState(old(RUNNING))).toBe(true)
    expect(loadState()).toEqual({ kind: 'ok', state: { ...RUNNING, noRules: true } })
  })

  it('2026-12-24 전에 저장한 난이도와 장수는 새 규칙으로 바꿔 연다', () => {
    const old = (id: string, level: string, draws = 1) => ({ id, name: id, meaning: '', level, draws, kind: 'personal' })
    const missions = [
      old('a', '초보'),
      old('b', '중급', 2),
      old('c', '고급'),
      // '운'은 추천 미션이면 새 목록의 난이도, 직접 추가한 미션이면 보통
      old('side-1-1', '운', 2),
      old('side-ends-0', '운'),
      old('d', '운'),
    ]
    const setup = { ...RUNNING.setup, missions }
    put({ ...RUNNING, setup, pastSetups: [setup], cleared: { ...RUNNING, setup } })
    const loaded = loadState()
    if (loaded.kind !== 'ok') throw new Error(loaded.kind)
    for (const now of [loaded.state.setup, loaded.state.pastSetups![0], loaded.state.cleared!.setup]) {
      expect(now.missions.map((m) => m.level)).toEqual(['쉬움', '보통', '어려움', '어려움', '보통', '보통'])
      expect(now.missions[1]).toEqual({ id: 'b', name: 'b', meaning: '', level: '보통', kind: 'personal' })
    }
    // 모르는 난이도는 고치지 않고 망가진 기록으로 본다
    put({ ...RUNNING, setup: { ...setup, missions: [old('a', '최고')] } })
    expect(loadState()).toEqual({ kind: 'broken' })
  })

  it('2장짜리 미션으로 신청한 팀은 아직 뽑지 않았으면 1장으로 다시 세고, 뽑기 시작했으면 그대로 둔다', () => {
    const setup = { ...RUNNING.setup, missions: RUNNING.setup.missions.map((m) => ({ ...m, level: '운', draws: 2 })) }
    const [entry] = RUNNING.entries
    const old = {
      ...RUNNING,
      setup,
      entries: [
        { ...entry, awarded: 6 },
        { ...entry, no: 2, status: 'ready', awarded: 6, drawn: 0 },
        { ...entry, no: 3, status: 'done', awarded: 6, drawn: 0, voided: 6 },
      ],
    }
    put({ ...old, cleared: old })
    const loaded = loadState()
    if (loaded.kind !== 'ok') throw new Error(loaded.kind)
    expect(loaded.state.entries.map((e) => e.awarded)).toEqual([6, 5, 6])
    expect(loaded.state.cleared!.entries.map((e) => e.awarded)).toEqual([6, 5, 6])
    // 새 규칙으로 저장한 뒤에는 다시 세지 않는다
    expect(saveState(loaded.state)).toBe(true)
    expect(loadState()).toEqual(loaded)
  })

  it('멈춘 이벤트도 그대로 다시 열린다', () => {
    const paused: AppState = { ...RUNNING, status: 'paused' }
    expect(saveState(paused)).toBe(true)
    expect(loadState()).toEqual({ kind: 'ok', state: paused })
  })

  it('앱을 닫았다 열어도 바꾼 내용이 남아 있다', async () => {
    const { unmount } = render(<AppStateProvider><Probe /></AppStateProvider>)
    await userEvent.click(screen.getByText('한 번'))
    unmount()
    render(<AppStateProvider><Probe /></AppStateProvider>)
    expect(screen.getByRole('status')).toHaveTextContent('4')
  })

  it('화면이 바뀌기 전에 연달아 바꿔도 하나도 빠지지 않는다', async () => {
    render(<AppStateProvider><Probe /></AppStateProvider>)
    await userEvent.click(screen.getByText('연달아 두 번'))
    expect(screen.getByRole('status')).toHaveTextContent('5')
  })
})

describe('망가진 저장값', () => {
  const box = RUNNING.box!
  const entry = RUNNING.entries[0]
  /** 한꺼번에 정리한 기록이 있는 저장값 */
  const closed = (closing: object) => JSON.stringify({ ...RUNNING, closing: { at: entry.createdAt, teams: [], ...closing } })
  it.each<[string, string]>([
    ['글자가 잘림', '{"version":1,'],
    ['다른 버전', JSON.stringify({ ...RUNNING, version: 2 })],
    ['진행 중인데 캡슐통이 없음', JSON.stringify({ ...RUNNING, box: null })],
    ['준비 중인데 캡슐통이 있음', JSON.stringify({ ...RUNNING, status: 'preparing' })],
    ['1등이 모두 나왔는데 진행 중', JSON.stringify({ ...RUNNING, box: { ...box, remaining: { a: 0, b: 6 } } })],
    ['1등이 남았는데 새 회차 대기', JSON.stringify({ ...RUNNING, status: 'awaiting-round' })],
    ['남은 수량이 처음보다 많음', JSON.stringify({ ...RUNNING, box: { ...box, remaining: { a: 3, b: 6 } } })],
    ['남은 수량이 음수', JSON.stringify({ ...RUNNING, box: { ...box, remaining: { a: -1, b: 6 } } })],
    ['상품 하나가 빠짐', JSON.stringify({ ...RUNNING, box: { ...box, remaining: { a: 2 } } })],
    ['받은 장수보다 많이 뽑음', JSON.stringify({ ...RUNNING, entries: [{ ...entry, drawn: 6 }] })],
    ['레인 수가 음수', JSON.stringify({ ...RUNNING, setup: { ...RUNNING.setup, lanes: -1 } })],
    ['레인이 0', JSON.stringify({ ...RUNNING, entries: [{ ...entry, lane: 0 }] })],
    ['레인이 소수', JSON.stringify({ ...RUNNING, entries: [{ ...entry, lane: 1.5 }] })],
    ['새 도전을 마감한 시각이 글자가 아님', JSON.stringify({ ...RUNNING, joinClosedAt: 5 })],
    ['새 도전을 마감한 시각을 알 수 없음', JSON.stringify({ ...RUNNING, joinClosedAt: '오늘' })],
    ['어제 팀을 정리한 시각을 알 수 없음', JSON.stringify({ ...RUNNING, sweptAt: '오늘' })],
    ['영업 끝내기에 정리한 팀 목록이 없음', closed({ teams: undefined })],
    ['영업을 끝낸 시각을 알 수 없음', closed({ at: '오늘' })],
    ['저절로 정리했다는 표시가 글자', closed({ auto: '예' })],
    ['새 도전도 함께 마감했다는 표시가 글자', closed({ wasOpen: '예' })],
    ['정리한 팀의 신청 번호가 없음', closed({ teams: [{ from: 'waiting', tickets: 0 }] })],
    ['이미 끝난 팀을 정리함', closed({ teams: [{ no: 1, from: 'done', tickets: 0 }] })],
    ['취소한 뽑기권이 음수', closed({ teams: [{ no: 1, from: 'ready', tickets: -1 }] })],
    ['되돌리지 않을 팀이라는 표시가 글자', closed({ teams: [{ no: 1, from: 'ready', tickets: 1, fixed: '예' }] })],
    ['이 팀을 취소하고 접수한 팀의 신청 번호가 글자', JSON.stringify({ ...RUNNING, entries: [{ ...entry, replacedBy: '2' }] })],
    ['뽑기권을 한꺼번에 취소했다는 표시가 글자', JSON.stringify({ ...RUNNING, entries: [{ ...entry, swept: '예' }] })],
    ['신청 번호가 같은 팀이 둘', JSON.stringify({ ...RUNNING, entries: [entry, entry] })],
    ['신청할 때의 이벤트 내용이 없는 팀', JSON.stringify({ ...RUNNING, entries: [{ ...entry, pastSetup: 0 }] })],
    ['신청할 때의 이벤트 내용이 잘못됨', JSON.stringify({ ...RUNNING, pastSetups: [{ ...RUNNING.setup, baseDraws: -1 }] })],
    ['1등이 남은 지난 회차', JSON.stringify({ ...RUNNING, box: { ...box, round: 2 }, lastBox: box })],
    ['이어지지 않는 지난 회차', JSON.stringify({ ...RUNNING, lastBox: { ...box, remaining: { a: 0, b: 6 } } })],
    ['결과를 보여 줄 팀이 없음', JSON.stringify({ ...RUNNING, resultNo: 9 })],
    // 혼자 하는 히든 미션은 고르지 않아도 성공할 수 있지만, 고른 미션은 한 번만 성공한다 [확정 2026-12-21]
    ['고른 미션이 두 번 성공', JSON.stringify({ ...RUNNING, entries: [{ ...entry, players: [{ picks: ['m1'], succeeded: ['m1', 'm1'] }] }] })],
  ])('%s: 안내를 보여 주고 저장값은 건드리지 않는다', (_name, value) => {
    localStorage.setItem(STORAGE_KEY, value)
    renderApp()
    expect(screen.getByRole('heading', { name: '저장된 기록을 읽지 못했어요' })).toBeInTheDocument()
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(raw()).toBe(value)
  })
})

describe('저장 실패', () => {
  it('저장하지 못하면 바뀌지 않고, 앞의 기록도 그대로다', async () => {
    put(RUNNING)
    render(<AppStateProvider><Probe /></AppStateProvider>)
    const before = raw()
    failSaving()
    await userEvent.click(screen.getByText('한 번'))
    expect(screen.getByRole('status')).toHaveTextContent('3')
    expect(raw()).toBe(before)
  })

  it.each([1.5, -1, Number.NaN])('다시 열 수 없는 값(수량 %s)은 저장하지 않고 앞의 기록을 지킨다', (quantity) => {
    expect(saveState(RUNNING)).toBe(true)
    expect(saveState({ ...RUNNING, prizes: [{ ...RUNNING.prizes[0], quantity }] })).toBe(false)
    expect(loadState()).toEqual({ kind: 'ok', state: RUNNING })
  })

  it('기억해 두라고 하지 않은 변경은 저장에 실패하면 버린다. 나중에 다시 저장해도 몰래 저장되지 않는다', async () => {
    put(RUNNING)
    render(<AppStateProvider><Probe /><SaveAlert /></AppStateProvider>)
    const broken = failSaving()
    await userEvent.click(screen.getByText('한 번'))
    broken.mockRestore()
    await userEvent.click(screen.getByRole('button', { name: '다시 저장하기' }))
    expect(screen.getByRole('status')).toHaveTextContent('3')
    expect(loadState()).toEqual({ kind: 'ok', state: RUNNING })
  })

  it('기억해 두라고 한 변경은 다른 변경이 저장될 때 함께 저장된다', async () => {
    put(RUNNING)
    function Keeper() {
      const { update } = useAppState()
      return (
        <button onClick={() => update((s) => ({ ...s, setup: { ...s.setup, name: '바꾼 이름' } }), { keepIfFailed: true })}>
          이름 바꾸기
        </button>
      )
    }
    render(<AppStateProvider><Probe /><Keeper /></AppStateProvider>)
    const broken = failSaving()
    await userEvent.click(screen.getByText('이름 바꾸기'))
    broken.mockRestore()
    await userEvent.click(screen.getByText('한 번'))
    expect(loadState()).toMatchObject({ kind: 'ok', state: { setup: { name: '바꾼 이름', maxPicks: 4 } } })
  })

  it('기억해 둔 변경은 한 번 저장되면 잊는다. 그 뒤의 변경은 앞의 저장 위에서 이어진다', async () => {
    put(RUNNING)
    function Keeper() {
      const { update } = useAppState()
      return (
        <button onClick={() => update((s) => ({ ...s, setup: { ...s.setup, name: '바꾼 이름' } }), { keepIfFailed: true })}>
          이름 바꾸기
        </button>
      )
    }
    render(<AppStateProvider><Probe /><Keeper /></AppStateProvider>)
    const broken = failSaving()
    await userEvent.click(screen.getByText('이름 바꾸기'))
    broken.mockRestore()
    await userEvent.click(screen.getByText('한 번'))
    await userEvent.click(screen.getByText('한 번'))
    expect(loadState()).toMatchObject({ kind: 'ok', state: { setup: { name: '바꾼 이름', maxPicks: 5 } } })
  })

  it('오류 없이 저장이 무시돼도 실패로 본다', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {})
    expect(saveState(RUNNING)).toBe(false)
  })

  it('앱을 열 때부터 안내하고, 다시 저장되면 안내가 사라진다', async () => {
    const broken = failSaving()
    renderApp()
    expect(screen.getByRole('alert')).toHaveTextContent('기록을 저장하지 못해 뽑기를 멈췄어요.')
    await userEvent.click(screen.getByRole('button', { name: '다시 저장하기' }))
    expect(screen.getByRole('alert')).toBeInTheDocument()
    broken.mockRestore()
    await userEvent.click(screen.getByRole('button', { name: '다시 저장하기' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(raw()).not.toBeNull()
  })

  it('브라우저가 저장을 막아 두면 허용 방법을 안내한다', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('막힘', 'SecurityError')
    })
    renderApp()
    expect(screen.getByRole('heading', { name: '이 브라우저에는 기록을 저장할 수 없어요' })).toBeInTheDocument()
  })
})

describe('다른 창이 저장했을 때 [확정 2026-12-29]', () => {
  /** 다른 창이 저장하고, 브라우저가 이 창에 알린 것처럼 */
  const otherWindow = (value: string, tell = true) => {
    localStorage.setItem(STORAGE_KEY, value)
    if (tell) act(() => void window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY })))
  }
  const picks = (maxPicks: number) => JSON.stringify({ ...RUNNING, setup: { ...RUNNING.setup, maxPicks } })

  it('바로 읽어 화면을 바꾼다', () => {
    put(RUNNING)
    render(<AppStateProvider><Probe /></AppStateProvider>)
    otherWindow(picks(1))
    expect(screen.getByRole('status')).toHaveTextContent('1')
  })

  it('알림이 오기 전에 눌러도 다른 창이 바꾼 것 위에서 바꾼다', async () => {
    put(RUNNING)
    render(<AppStateProvider><Probe /></AppStateProvider>)
    otherWindow(picks(1), false)
    await userEvent.click(screen.getByText('한 번'))
    expect(loadState()).toMatchObject({ kind: 'ok', state: { setup: { maxPicks: 2 } } })
    expect(screen.getByRole('status')).toHaveTextContent('2')
  })

  it('잠들어 있어 알림을 못 받았어도, 다시 보이면 읽는다', () => {
    put(RUNNING)
    render(<AppStateProvider><Probe /></AppStateProvider>)
    otherWindow(picks(1), false)
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    expect(screen.getByRole('status')).toHaveTextContent('1')
  })

  it('저장하지 못해 기억해 둔 변경은 다른 창이 바꾼 것을 되돌리지 않고 그 위에 다시 한다', async () => {
    put(RUNNING)
    function Keeper() {
      const { update } = useAppState()
      return (
        <button onClick={() => update((s) => ({ ...s, setup: { ...s.setup, name: '바꾼 이름' } }), { keepIfFailed: true })}>
          이름 바꾸기
        </button>
      )
    }
    render(<AppStateProvider><Keeper /><SaveAlert /></AppStateProvider>)
    const broken = failSaving()
    await userEvent.click(screen.getByText('이름 바꾸기'))
    broken.mockRestore()
    otherWindow(picks(1))
    await userEvent.click(screen.getByRole('button', { name: '다시 저장하기' }))
    expect(loadState()).toMatchObject({ kind: 'ok', state: { setup: { name: '바꾼 이름', maxPicks: 1 } } })
  })

  it.each([['알림을 받으면', true], ['누를 때', false]])('읽을 수 없는 기록이면 %s 안내로 바꾸고 덮어쓰지 않는다', async (_, tell) => {
    put(RUNNING)
    render(<AppStateProvider><Probe /></AppStateProvider>)
    otherWindow('{"version":1,', tell)
    if (!tell) await userEvent.click(screen.getByText('한 번'))
    expect(screen.getByRole('heading', { name: '저장된 기록을 읽지 못했어요' })).toBeInTheDocument()
    expect(raw()).toBe('{"version":1,')
  })

  it('기록이 통째로 지워졌으면 가지고 있던 것을 지키고, 다음 저장 때 다시 적는다', async () => {
    put(RUNNING)
    render(<AppStateProvider><Probe /></AppStateProvider>)
    localStorage.clear()
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY })))
    expect(screen.getByRole('status')).toHaveTextContent('3')
    await userEvent.click(screen.getByText('한 번'))
    expect(loadState()).toMatchObject({ kind: 'ok', state: { entries: RUNNING.entries, setup: { maxPicks: 4 } } })
  })

  it('브라우저의 기록을 모두 지웠으면 누르지 않아도 바로 다시 적는다. 다른 창이 새로 켜지며 빈 기록을 저장하지 않게', () => {
    put(RUNNING)
    render(<AppStateProvider><Probe /></AppStateProvider>)
    localStorage.clear()
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: null })))
    expect(loadState()).toMatchObject({ kind: 'ok', state: { entries: RUNNING.entries } })
  })
})

describe('창 두 개', () => {
  /** 브라우저의 차례표를 흉내 낸다: 이름마다 한 번에 하나만, 나머지는 줄을 선다 */
  function fakeLocks() {
    const tails = new Map<string, Promise<unknown>>()
    return {
      request: (name: string, options: { signal: AbortSignal }, run: () => Promise<void>) => {
        const turn = (tails.get(name) ?? Promise.resolve()).then(() => {
          if (options.signal.aborted) throw new DOMException('그만 기다림', 'AbortError')
          return run()
        })
        tails.set(name, turn.catch(() => {}))
        return turn
      },
    }
  }
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

  beforeEach(() => {
    vi.useFakeTimers()
    Object.defineProperty(navigator, 'locks', { configurable: true, value: fakeLocks() })
  })
  afterEach(() => {
    vi.useRealTimers()
    Reflect.deleteProperty(navigator, 'locks')
  })

  it('나중에 연 창은 막히고, 먼저 연 창을 닫으면 이어서 쓸 수 있다', async () => {
    const first = render(<StrictMode><WindowGuard role="bowler">첫 창</WindowGuard></StrictMode>)
    await wait(0)
    expect(screen.getByText('첫 창')).toBeInTheDocument()

    render(<WindowGuard role="bowler">둘째 창</WindowGuard>)
    await wait(BLOCK_NOTICE_MS - 1)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await wait(1)
    expect(screen.getByRole('heading', { name: '볼러용 화면이 다른 창에 열려 있어요' })).toBeInTheDocument()
    expect(screen.queryByText('둘째 창')).not.toBeInTheDocument()
    expect(screen.getByText('첫 창')).toBeInTheDocument()

    first.unmount()
    await wait(0)
    expect(screen.getByText('둘째 창')).toBeInTheDocument()
  })

  it('볼러용과 운영자용은 함께 열린다. 막힌 창에는 어느 화면인지 적는다 [확정 2026-12-29]', async () => {
    render(<WindowGuard role="bowler">볼러 창</WindowGuard>)
    render(<WindowGuard role="operator">운영자 창</WindowGuard>)
    await wait(BLOCK_NOTICE_MS)
    expect(screen.getByText('볼러 창')).toBeInTheDocument()
    expect(screen.getByText('운영자 창')).toBeInTheDocument()
    render(<WindowGuard role="operator">둘째 운영자 창</WindowGuard>)
    await wait(BLOCK_NOTICE_MS)
    expect(screen.getByRole('heading', { name: '운영자용 화면이 다른 창에 열려 있어요' })).toBeInTheDocument()
  })

  it('창을 구분할 수 없는 오래된 브라우저에서는 열지 않고 업데이트를 안내한다', () => {
    Reflect.deleteProperty(navigator, 'locks')
    render(<WindowGuard role="bowler">앱</WindowGuard>)
    expect(screen.getByRole('heading', { name: '이 브라우저에서는 이벤트를 열 수 없어요' })).toBeInTheDocument()
  })

  // 크롬은 쿠키와 사이트 데이터를 막아 두면 차례표부터 거절한다. 업데이트하라고 하면 풀 수 없다
  it.each([
    ['SecurityError', '이 브라우저에는 기록을 저장할 수 없어요'],
    ['InvalidStateError', '이 브라우저에서는 이벤트를 열 수 없어요'],
  ])('차례표가 %s로 거절되면 "%s"라고 알린다', async (name, notice) => {
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: { request: () => Promise.reject(new DOMException('거절', name)) },
    })
    render(<WindowGuard role="bowler">앱</WindowGuard>)
    await wait(BLOCK_NOTICE_MS)
    expect(screen.getByRole('heading', { name: notice })).toBeInTheDocument()
    expect(screen.queryByText('앱')).not.toBeInTheDocument()
  })
})
