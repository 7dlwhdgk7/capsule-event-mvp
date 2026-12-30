// Task 9-2 완료 확인: 접수, 성공 확인, 뽑기 시작 (B-06·B-16). 세 팀이 접수된 상태에서 2번을 골라 달성 점수와 미션 1개를 누르면
// 5장이 되고 뽑기 화면에 "남은 뽑기 5장"이 보인다. 뽑는 동안 볼러는 다른 화면으로 갈 수 없다.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRIZES_10, PRIZES_500, pickFirst, pickLast } from '../../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../../tests/fixtures/entry'
import { lookAt, openWindow } from '../../tests/windows'
import indexCss from '../index.css?raw'
import { SHEET_NOTICE, SHEET_SCORE_RULES } from '../data/sheetRules'
import { acceptEntry, addEntry, cancelEntry, closeResult, drawForEntry, judgeAndStart, judgeEntry, pauseEvent, voidTickets } from '../domain/entry'
import { cancelOpen, changeSetup, openEvent as openAgain } from '../domain/event'
import { givePrizes } from '../domain/payout'
import type { AppState, Entry, PlayerKind } from '../domain/types'
import { STORAGE_KEY, saveState } from '../storage/store'

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const OPEN = openEvent(PRIZES_500, { ...SETUP, scoreGuide: '2게임 합계' })
const join = (state: AppState, ...picks: string[][]) => addEntry(state, picks, NOW)!
const accept = (state: AppState, ...nos: number[]) => nos.reduce((s, no) => acceptEntry(s, no)!, state)
/** 1번 1명, 2번 2명(더블 스타트 / 없음), 3번 2명(터키 / 끝자리 0) */
const THREE = join(join(join(OPEN, ['double']), ['double'], []), ['turkey'], ['zero'])
const BOWLING = accept(THREE, 1, 2, 3)
const PASS_ONLY = { passed: true, succeeded: [[], []], teamSucceeded: [] }
const TWO_DRAWING = judgeAndStart(BOWLING, 2, PASS_ONLY)!
/** 1등이 3개뿐인 통에서 1번이 4장 중 3장으로 1등을 모두 뽑고 1장이 남은 상태. 결과 화면은 닫았다 */
const AWAITING = closeResult(
  [1, 2, 3].reduce(
    (s) => drawForEntry(s, NOW, pickFirst)!,
    judgeAndStart(accept(join(openEvent(PRIZES_10, SETUP), [], []), 1), 1, PASS_ONLY)!,
  ),
)

let go: (to: string) => void
function Go() {
  const navigate = useNavigate()
  useEffect(() => {
    go = (to) => void navigate(to)
  }, [navigate])
  return null
}
const show = (state: AppState, path = '/staff') => {
  expect(saveState(state)).toBe(true)
  return openWindow(path, <Go />)
}
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!) as AppState
const entry = (no: number) => saved().entries.find((e) => e.no === no) as Entry
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const press = (name: string | RegExp) => userEvent.click(button(name))
const pressIn = (region: HTMLElement, name: string | RegExp) => userEvent.click(within(region).getByRole('button', { name }))
const open = (no: number) => userEvent.click(screen.getByRole('link', { name: new RegExp(`^${no}번`) }))
const choose = (name: '통과' | '못 채움') => userEvent.click(screen.getByRole('radio', { name }))
/** 아래 막대의 글. 횟수 칸(output)도 status 라서 막대 안에서 찾는다 */
const bar = () => document.querySelector('.action-bar [role="status"]')?.textContent
/** 아래 막대의 장수 계산만. 그 밑의 안내는 bar() 에 함께 있다 */
const sum = () => document.querySelector('.action-bar .action-total')?.textContent
const dialog = () => screen.getByRole('dialog')
const main = () => screen.getByRole('main')
/** 묶음에 있는 번호들: "2번 5장" */
const group = (name: string) =>
  within(screen.getByRole('region', { name: new RegExp(`^${name}`) }))
    .queryAllByRole('link')
    .map((a) => a.textContent)
/** 볼러 카드 (1부터) */
const bowler = (n: number) => screen.getByRole('list', { name: '볼러별 성공 확인' }).children[n - 1] as HTMLElement
const isOn = (region: HTMLElement, name: string) =>
  within(region).getByRole('button', { name }).getAttribute('aria-pressed') === 'true'
/** 저장이 안 되는 기기 */
const breakStorage = () =>
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('꽉 참', 'QuotaExceededError')
  })

describe('직원 화면', () => {
  it('접수 대기, 볼링 중, 뽑기 대기, 상품 지급을 번호로 나눠 한 화면에 보여 준다', () => {
    const state = judgeEntry(accept(THREE, 2, 3), 2, PASS_ONLY)!
    show(state)
    expect(group('접수 대기 1팀')).toEqual(['1번 1명'])
    expect(group('볼링 중 1팀')).toEqual(['3번 2명'])
    expect(group('뽑기 대기 1팀')).toEqual(['2번 4장'])
    expect(group('상품 지급 0팀')).toEqual([])
    expect(screen.queryByRole('button', { name: /^끝난 번호/ })).not.toBeInTheDocument()
    // 카운터에 와 있는 팀이 먼저, 치는 중인 팀이 마지막 [확정 2026-12-29]
    expect([...document.querySelectorAll('.staff-group h2')].map((h) => h.textContent)).toEqual([
      '접수 대기 1팀',
      '뽑기 대기 1팀',
      '상품 지급 0팀',
      '볼링 중 1팀',
    ])
  })

  it('태블릿은 앞의 세 묶음을 왼쪽에, 볼링 중을 오른쪽에 둔다 [확정 2026-12-29]. 더 넓으면 세 칸, 네 칸', () => {
    show(BOWLING)
    expect([...document.querySelectorAll('.staff-groups > section')].map((s) => s.className.split('staff-group--')[1])).toEqual([
      'waiting',
      'ready',
      'prizes',
      'bowling',
    ])
    /** 그 너비부터의 규칙 가운데 묶음 자리를 정하는 것 */
    const at = (width: number) =>
      indexCss
        .replaceAll('\r\n', '\n')
        .split(`@media (min-width: ${width}px) {\n`)
        .map((rest) => rest.split('\n}\n')[0])
        .find((rules) => rules.includes('.staff-groups {'))!
    expect(at(768)).toMatch(/\.staff-groups \{\s+grid-template-columns: repeat\(2,/)
    expect(at(768)).toMatch(/--bowling \{\s+grid-area: 1 \/ 2 \/ span 3;/)
    expect(at(1024)).toMatch(/\.staff-groups \{\s+grid-template-columns: repeat\(3,/)
    expect(at(1024)).toMatch(/--bowling \{\s+grid-area: 1 \/ 3 \/ span 2;/)
    expect(at(1200)).toMatch(/\.staff-groups \{\s+grid-template-columns: repeat\(4,/)
    expect(at(1200)).toMatch(/--bowling \{\s+grid-area: 1 \/ 4;/)
  })

  it('팀이 없으면 묶음마다 없다고 알린다', () => {
    show(OPEN)
    for (const text of ['접수할 팀이 없어요.', '볼링을 치는 팀이 없어요.', '뽑기를 기다리는 팀이 없어요.', '줄 상품이 없어요.']) {
      expect(screen.getByText(text)).toBeInTheDocument()
    }
  })

  it('이벤트를 연 적이 없으면 묶음 대신 준비할 일을 보여 준다', () => {
    show({ ...OPEN, status: 'preparing', box: null })
    expect(title()).toBe('이벤트 준비')
    expect(screen.queryByRole('region', { name: /접수 대기/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: '사장님 일' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '최종 확인하기' })).toBeInTheDocument()
  })

  it('끝난 번호는 접어 두고, 한 장도 뽑지 않고 끝난 번호는 다시 열어 고친다', async () => {
    const drawn = drawForEntry(judgeAndStart(cancelEntry(BOWLING, 1)!, 2, PASS_ONLY)!, NOW, pickFirst)!
    const given = givePrizes(closeResult(voidTickets(drawn, 2)!), 2, NOW)!
    show(judgeEntry(given, 3, { ...PASS_ONLY, passed: false })!)
    expect(button('끝난 번호 3개')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('취소한 번호')).not.toBeVisible()
    await press('끝난 번호 3개')
    expect(within(screen.getByRole('region', { name: '끝난 번호' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '3번 0장 · 고치기',
      '2번 1장 뽑음 · 3장 취소 · 모두 지급',
      '1번 취소한 번호',
    ])
    // 취소한 번호는 열 수 없다
    expect(group('끝난 번호')).toHaveLength(2)
    await open(3)
    expect(title()).toBe('3번 성공 확인 2명')
    await choose('통과')
    await press('인증 확인')
    expect(entry(3)).toMatchObject({ status: 'drawing', awarded: 4 })
  })
})

describe('멈추기와 이어 하기 (Task 12)', () => {
  const eventState = () => screen.getByRole('region', { name: '이벤트 상태' })
  const PAUSE = '이벤트를 잠시 멈출까요?'
  const holding = (no: number) => pauseEvent(judgeAndStart(BOWLING, no, PASS_ONLY)!)!

  it('완료 확인: 2장이 남은 채 멈추면 뽑기 대기에 "2장"이 보이고, 다시 시작해 다 뽑으면 목록에서 사라진다', async () => {
    let state = TWO_DRAWING
    for (let i = 0; i < 2; i++) state = drawForEntry(state, NOW, pickFirst)!
    show(state, '/draw')
    lookAt('operator')
    expect(eventState()).toHaveTextContent('이벤트 진행 중')
    // 멈추기는 직원 화면 맨 위에 [확정 2026-12-21]
    expect(main().querySelector('section')).toBe(eventState())
    expect(group('뽑기 대기 0팀')).toEqual([])
    await pressIn(eventState(), '잠시 멈추기')
    expect(dialog()).toHaveAccessibleName(PAUSE)
    expect(dialog()).toHaveTextContent('2번의 남은 뽑기 2장은 뽑기 대기로 옮겨요. 멈춘 동안에는 도전과 뽑기를 할 수 없어요. 접수, 성공 확인, 상품 지급은 할 수 있어요.')
    await pressIn(dialog(), '잠시 멈추기')
    expect(screen.getByRole('status')).toHaveTextContent(
      '이벤트를 멈췄어요. 2번의 남은 뽑기 2장은 뽑기 대기로 옮겼어요. 볼러에게 번호와 장수를 알려 주세요.',
    )
    expect(screen.getByRole('status')).toHaveFocus()
    expect(saved().status).toBe('paused')
    expect(group('뽑기 대기 1팀')).toEqual(['2번 2장'])
    expect(screen.queryByRole('region', { name: '2번 뽑는 중' })).not.toBeInTheDocument()

    // 뽑기 화면에 있던 볼러용 화면은 저절로, 번호 없이 멈춤 안내만 보이는 첫 화면이 된다
    lookAt('bowler')
    expect(screen.getByRole('region', { name: '잠시 멈췄어요' })).toBeInTheDocument()
    expect(main()).not.toHaveTextContent('2번')
    expect(screen.queryByRole('link', { name: '도전하기' })).not.toBeInTheDocument()

    lookAt('operator')
    await pressIn(eventState(), '다시 시작')
    expect(screen.getByRole('status')).toHaveTextContent('이벤트를 다시 시작했어요. 뽑기 대기 번호부터 이어서 뽑아 주세요.')
    expect(screen.getByRole('status')).toHaveFocus()
    expect(saved().status).toBe('open')
    await userEvent.click(screen.getByRole('link', { name: '2번 2장' }))
    await press('2장 이어서 뽑기')
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText('2번의 뽑기를 시작했어요. 볼러용 화면에서 2장을 뽑아요.')).toHaveAttribute('role', 'status')
    expect(group('뽑기 대기 0팀')).toEqual([])
    lookAt('bowler')
    expect(title()).toBe('2번 캡슐 뽑기')
    await waitFor(() => expect(button(/한꺼번에/)).not.toHaveAttribute('aria-disabled'), { timeout: 3000 })
    await press(/한꺼번에|모두/)
    expect(entry(2)).toMatchObject({ status: 'done', drawn: 4, voided: 0 })
    lookAt('operator')
    expect(group('뽑기 대기 0팀')).toEqual([])
  })

  it('뽑는 팀이 없을 때는 번호 이야기 없이 멈추고, 창을 닫으면 그대로다', async () => {
    show(BOWLING)
    await press('잠시 멈추기')
    expect(dialog()).not.toHaveTextContent('뽑기 대기')
    await pressIn(dialog(), '닫기')
    expect(saved().status).toBe('open')
    await press('잠시 멈추기')
    await pressIn(dialog(), '잠시 멈추기')
    expect(screen.getByRole('status')).toHaveTextContent(/^이벤트를 멈췄어요\.$/)
    expect(saved()).toEqual({ ...BOWLING, status: 'paused' })
  })

  it('뽑기를 마친 결과를 보여 주는 중에 멈춰도 결과 화면은 남는다', async () => {
    let state = TWO_DRAWING
    for (let i = 0; i < 4; i++) state = drawForEntry(state, NOW, pickFirst)!
    show(state, '/draw')
    lookAt('operator')
    await press('잠시 멈추기')
    await pressIn(dialog(), '잠시 멈추기')
    lookAt('bowler')
    expect(title()).toBe('뽑기를 마쳤어요 2번')
  })

  it('새 회차를 기다리거나 아직 열지 않은 이벤트에는 멈추기도 다시 시작도 없다', () => {
    // 열기를 취소해 준비 중으로 돌아갔지만 번호가 있는 때도 마찬가지
    for (const [state, text] of [
      [AWAITING, '1등이 모두 나왔어요.'],
      [{ ...BOWLING, status: 'preparing', box: null }, '이벤트가 열려 있지 않아요.'],
    ] as [AppState, string][]) {
      const view = show(state)
      expect(eventState()).toHaveTextContent(text)
      expect(within(eventState()).queryByRole('button')).not.toBeInTheDocument()
      // 새 회차로 바로 가는 버튼은 1등이 모두 나왔을 때만 [확정 2026-12-22]
      const next = within(eventState()).queryByRole('link', { name: '새 회차 열기' })
      expect(next !== null).toBe(state.status === 'awaiting-round')
      view.unmount()
    }
    localStorage.clear()
    openWindow('/staff')
    expect(screen.queryByRole('region', { name: '이벤트 상태' })).not.toBeInTheDocument()
  })

  it('저장하지 못하면 멈추거나 다시 시작하거나 취소하지 않고 알린다', async () => {
    const open = show(BOWLING)
    const broken = breakStorage()
    await press('잠시 멈추기')
    await pressIn(dialog(), '잠시 멈추기')
    expect(eventState()).toHaveTextContent('이벤트 진행 중')
    expect(eventState()).toHaveTextContent('저장하지 못했어요. 화면 위의')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    open.unmount()
    broken.mockRestore()

    const paused = holding(2)
    show(paused)
    breakStorage()
    await press('다시 시작')
    expect(eventState()).toHaveTextContent('이벤트가 멈춰 있어요.')
    expect(eventState()).toHaveTextContent('저장하지 못했어요. 화면 위의')
    await press('영업을 끝낼 때')
    await press('남은 뽑기권 4장 모두 취소')
    await pressIn(dialog(), '4장 취소하기')
    expect(screen.getAllByText(/^저장하지 못했어요\. 화면 위의/)).toHaveLength(2)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(group('뽑기 대기 1팀')).toEqual(['2번 4장'])
    expect(saved()).toEqual(paused)
  })

  it('맨 위에 남은 1등 수를 늘 적는다. 1등이 나오면 줄고, 멈춘 동안에도 보인다 [확정 2026-12-30]', () => {
    show(TWO_DRAWING)
    expect(eventState()).toHaveTextContent('이벤트 진행 중남은 1등 11 / 11개')
    // 글자를 크게 키우면 글이 눌리지 않게 버튼이 아랫줄로 내려간다. 실제 모양은 브라우저에서 확인한다
    expect(document.querySelector('.staff-state:not(.staff-notice) > .staff-state-now')).toHaveTextContent('이벤트 진행 중')
    expect(indexCss).toMatch(/\.staff-state:not\(\.staff-notice\) > \.staff-state-now \{\s*flex-basis: auto;/)
    show(drawForEntry(TWO_DRAWING, NOW, pickLast)!)
    expect(eventState()).toHaveTextContent('남은 1등 11 / 11개')
    show(drawForEntry(TWO_DRAWING, NOW, pickFirst)!)
    expect(eventState()).toHaveTextContent('남은 1등 10 / 11개')
    show(pauseEvent(drawForEntry(TWO_DRAWING, NOW, pickFirst)!)!)
    expect(eventState()).toHaveTextContent('이벤트가 멈춰 있어요.')
    expect(eventState()).toHaveTextContent('남은 1등 10 / 11개')
    // 멈춘 것을 1등이 모두 나온 것으로 읽어 주지 않는다
    expect(document.querySelector('[data-alert="round"]')).toBeEmptyDOMElement()
  })

  it('다시 시작을 못 했다는 알림은 그 뒤에 저장이 되면 사라진다', async () => {
    show(holding(2))
    const broken = breakStorage()
    await press('다시 시작')
    expect(within(eventState()).getByRole('alert')).toBeInTheDocument()
    broken.mockRestore()
    await press('다시 저장하기')
    expect(within(eventState()).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('영업을 끝낼 때 남은 뽑기권을 한꺼번에 취소한다. 뽑은 상품은 상품 지급에 남는다', async () => {
    // 1번 2장 그대로, 2번 4장 중 1장 뽑고 보관, 3번 볼링 중
    const one = judgeEntry(BOWLING, 1, { ...PASS_ONLY, succeeded: [[]] })!
    show(pauseEvent(drawForEntry(judgeAndStart(one, 2, PASS_ONLY)!, NOW, pickFirst)!)!)
    const closing = screen.getByRole('region', { name: '영업을 끝낼 때' })
    // 바쁜 시간에 잘못 누르지 않게 접어 둔다 [확정 2026-12-29]
    expect(within(closing).getByText(/^뽑기권은 그날까지만 쓸 수 있어요/)).not.toBeVisible()
    expect(within(closing).queryByRole('button', { name: /모두 취소/ })).not.toBeInTheDocument()
    // 접혀 있어도 화면 읽기 프로그램이 제목으로 찾을 수 있다
    expect(within(closing).getByRole('heading', { level: 2, name: '영업을 끝낼 때' })).toBeInTheDocument()
    await pressIn(closing, '영업을 끝낼 때')
    expect(within(closing).getByText(/^뽑기권은 그날까지만 쓸 수 있어요/)).toBeVisible()
    await pressIn(closing, '남은 뽑기권 5장 모두 취소')
    expect(dialog()).toHaveTextContent('뽑기 대기 2팀의 뽑기권이에요. 오늘 영업이 끝났는지 확인해 주세요. 이미 뽑은 상품은 그대로 남아요.')
    // 한 장도 뽑지 않은 번호는 실제로 되살릴 수 있으므로 나누어 알린다
    expect(dialog()).toHaveTextContent('한 장이라도 뽑은 번호의 뽑기권은 되살릴 수 없고, 한 장도 뽑지 않은 번호는 ‘끝난 번호’에서 고칠 수 있어요.')
    await pressIn(dialog(), '닫기')
    expect(group('뽑기 대기 2팀')).toEqual(['1번 2장', '2번 3장'])
    await pressIn(closing, '남은 뽑기권 5장 모두 취소')
    await pressIn(dialog(), '5장 취소하기')
    expect(screen.getByRole('status')).toHaveTextContent('남은 뽑기권 5장을 모두 취소했어요.')
    expect(screen.getByRole('status')).toHaveFocus()
    expect(screen.queryByRole('region', { name: '영업을 끝낼 때' })).not.toBeInTheDocument()
    expect(group('뽑기 대기 0팀')).toEqual([])
    expect(group('볼링 중 1팀')).toEqual(['3번 2명'])
    expect(group('상품 지급 1팀')).toEqual(['2번 1개 남음'])
    expect(entry(2)).toMatchObject({ status: 'done', drawn: 1, voided: 3 })

    // 한 장도 뽑지 않은 1번은 창에 적힌 대로 '끝난 번호'에서 되살린다
    await press(/^끝난 번호/)
    await userEvent.click(screen.getByRole('link', { name: '1번 2장 취소 · 고치기' }))
    await press('2장 저장하기')
    expect(entry(1)).toMatchObject({ status: 'ready', awarded: 2, voided: 0 })
  })

  it.each([
    ['진행 중에', judgeEntry(BOWLING, 2, PASS_ONLY)!, 4],
    ['새 회차를 기다리는 동안', AWAITING, 1],
  ])('영업을 끝낼 때 칸은 %s도 나온다', async (_, state, tickets) => {
    show(state)
    await press('영업을 끝낼 때')
    await press(`남은 뽑기권 ${tickets}장 모두 취소`)
    await pressIn(dialog(), `${tickets}장 취소하기`)
    expect(saved().status).toBe(state.status)
    expect(group('뽑기 대기 0팀')).toEqual([])
  })

  it('남은 뽑기권이 없으면 영업을 끝낼 때 칸이 없고, 뽑는 중인 팀의 장수는 넣지 않는다', () => {
    show(TWO_DRAWING)
    expect(screen.queryByRole('region', { name: '영업을 끝낼 때' })).not.toBeInTheDocument()
  })
})

describe('뽑기 대기에서 바로 시작하기 [확정 2026-12-29]', () => {
  const starts = () => within(screen.getByRole('region', { name: /^뽑기 대기/ })).queryAllByRole('button').map((b) => b.getAttribute('aria-label'))

  it('기다리는 순서와 관계없이 번호 옆에서 한 번에 시작하고, 끝나면 시작했다는 말을 거둔다', async () => {
    show(judgeEntry(judgeEntry(BOWLING, 2, PASS_ONLY)!, 3, PASS_ONLY)!)
    expect(starts()).toEqual(['2번 4장 뽑기 시작', '3번 4장 뽑기 시작'])
    // 장수는 번호 옆에 있어 버튼에는 짧게 적는다
    expect(button('3번 4장 뽑기 시작')).toHaveTextContent(/^뽑기 시작$/)
    await press('3번 4장 뽑기 시작')
    expect(title()).toBe('직원 화면')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(entry(3).status).toBe('drawing')
    expect(screen.getByRole('status')).toHaveTextContent('3번의 뽑기를 시작했어요. 볼러용 화면에서 4장을 뽑아요.')
    expect(screen.getByRole('status')).toHaveFocus()
    expect(screen.getByRole('region', { name: '3번 뽑는 중' })).toBeInTheDocument()
    // 뽑는 팀이 있으면 다른 팀은 시작할 수 없다. 번호는 그대로 보인다
    expect(starts()).toEqual([])
    expect(group('뽑기 대기 1팀')).toEqual(['2번 4장'])
    lookAt('bowler')
    expect(title()).toBe('3번 성공 확인 뽑기권 4장')

    lookAt('operator')
    await press('남은 4장 취소')
    await pressIn(dialog(), '4장 취소하기')
    expect(screen.getByRole('status')).toHaveTextContent('3번의 남은 뽑기권 4장을 취소했어요.')
    expect(starts()).toEqual(['2번 4장 뽑기 시작'])
  })

  it('시작했다는 말은 그 팀이 다 뽑으면 사라진다', async () => {
    show(judgeEntry(BOWLING, 2, PASS_ONLY)!)
    await press('2번 4장 뽑기 시작')
    expect(screen.getByRole('status')).toHaveTextContent('2번의 뽑기를 시작했어요.')
    // 볼러용 화면에서 다 뽑아 저장했다
    act(() => {
      saveState(closeResult([1, 2, 3, 4].reduce((s) => drawForEntry(s, NOW, pickFirst)!, saved())))
      window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }))
    })
    expect(screen.getByRole('region', { name: '2번 뽑기 끝' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('뽑다가 멈춘 팀은 이어서 뽑는다. 멈춰 있는 동안에는 버튼이 없다', async () => {
    show(pauseEvent(drawForEntry(TWO_DRAWING, NOW, pickFirst)!)!)
    expect(group('뽑기 대기 1팀')).toEqual(['2번 3장'])
    expect(starts()).toEqual([])
    await press('다시 시작')
    expect(starts()).toEqual(['2번 3장 이어서 뽑기'])
    // 막 나온 버튼은 잠깐 받지 않는다
    await act(() => new Promise((done) => setTimeout(done, 450)))
    expect(button('2번 3장 이어서 뽑기')).toHaveTextContent(/^이어서 뽑기$/)
    await press('2번 3장 이어서 뽑기')
    expect(entry(2)).toMatchObject({ status: 'drawing', drawn: 1 })
    lookAt('bowler')
    expect(title()).toBe('2번 캡슐 뽑기')
  })

  it('새 회차를 기다리는 동안에는 버튼이 없다', () => {
    show(AWAITING)
    expect(group('뽑기 대기 1팀')).toEqual(['1번 1장'])
    expect(starts()).toEqual([])
  })

  it('저장하지 못하면 시작하지 않고 그 번호 아래에 알린다', async () => {
    const ready = judgeEntry(BOWLING, 2, PASS_ONLY)!
    show(ready)
    const broken = breakStorage()
    await press('2번 4장 뽑기 시작')
    const waiting = screen.getByRole('region', { name: /^뽑기 대기/ })
    expect(within(waiting).getByRole('alert')).toHaveTextContent('저장하지 못했어요. 화면 위의')
    expect(screen.queryByRole('region', { name: '2번 뽑는 중' })).not.toBeInTheDocument()
    expect(saved()).toEqual(ready)
    broken.mockRestore()
    await press('다시 저장하기')
    expect(within(waiting).queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('접수', () => {
  it('접수 대기 번호를 누르면 고른 미션의 이름만 보이고 [확정 2026-12-29], 접수하면 볼링 중으로 간다', async () => {
    show(THREE)
    await open(2)
    expect(title()).toBe('2번 접수 2명')
    expect([...screen.getByRole('list', { name: '고른 미션' }).children].map((li) => li.textContent)).toEqual([
      '볼러 1더블 스타트',
      '볼러 2고른 미션 없음',
    ])
    // 번호를 받으면 미션을 바꿀 수 없다 (낙장불입)
    expect(screen.queryByRole('button', { name: /고치기|바꾸기/ })).not.toBeInTheDocument()
    await press('접수하기')
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText('2번을 접수했어요.')).toBeInTheDocument()
    expect(group('볼링 중 1팀')).toEqual(['2번 2명'])
    expect(entry(2).status).toBe('bowling')
  })

  it('결과 한 줄은 빈 칸을 먼저 둔 뒤 채워, 화면 읽기 프로그램도 읽게 한다', async () => {
    show(THREE)
    await open(1)
    /** 이미 화면에 있는 status 칸에 새로 들어온 글 */
    const announced: string[] = []
    const watch = new MutationObserver((records) => {
      for (const { target, addedNodes } of records) {
        if ((target as Element).getAttribute('role') === 'status' && addedNodes.length > 0) announced.push(target.textContent!)
      }
    })
    watch.observe(document.body, { childList: true, subtree: true })
    await press('접수하기')
    await screen.findByText('1번을 접수했어요.')
    await Promise.resolve()
    watch.disconnect()
    expect(announced).toEqual(['1번을 접수했어요.'])
  })

  it('번호 취소를 빨리 두 번 눌러도 확인 창을 건너뛰지 않는다', async () => {
    show(THREE)
    await open(1)
    // 두 번째 누름에도 detail 1을 주는 태블릿: 창이 뜨자마자 같은 자리의 '번호 취소하기'에 닿는다
    const tap = { detail: 1, clientX: 180, clientY: 700 }
    fireEvent.click(button('번호 취소'), tap)
    fireEvent.click(within(dialog()).getByRole('button', { name: '번호 취소하기' }), tap)
    expect(dialog()).toBeInTheDocument()
    expect(entry(1).status).toBe('waiting')
  })

  it.each([
    ['접수하기 전', THREE],
    ['볼링 중', BOWLING],
  ])('%s에 확인 창을 한 번 거쳐 번호를 취소한다', async (_, state) => {
    show(state)
    await open(1)
    await press('번호 취소')
    expect(within(dialog()).getByRole('heading', { name: '1번을 취소할까요?' })).toBeInTheDocument()
    await pressIn(dialog(), '닫기')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(button('번호 취소')).toHaveFocus()
    expect(entry(1).status).toBe(state.entries[0].status)

    await press('번호 취소')
    await pressIn(dialog(), '번호 취소하기')
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText('1번을 취소했어요.')).toBeInTheDocument()
    expect(entry(1).status).toBe('cancelled')
    expect(main()).toHaveFocus()
  })

  it('저장하지 못하면 접수하거나 취소하지 않고 알린다', async () => {
    show(THREE)
    await open(1)
    breakStorage()
    await press('접수하기')
    expect(title()).toBe('1번 접수 1명')
    await press('번호 취소')
    await pressIn(dialog(), '번호 취소하기')
    expect(title()).toBe('1번 접수 1명')
    expect(screen.getAllByText(/^저장하지 못했어요\. 화면 위의/)).toHaveLength(2)
    expect(entry(1).status).toBe('waiting')
  })
})

describe('성공 확인과 뽑기 시작 (Task 9-2 완료 확인)', () => {
  it('세 팀 가운데 2번을 골라 달성 점수와 미션 1개를 누르면 5장이 되고, 뽑기 화면에 남은 뽑기 5장이 보인다', async () => {
    show(BOWLING)
    await open(2)
    expect(title()).toBe('2번 성공 확인 2명')
    expect(document.querySelector('#check-score-rule')).toHaveTextContent('700점 이상 팀 2게임 합계 1인당 350점 × 2명')
    await choose('통과')
    expect(sum()).toBe('기본 4 + 사이드 0 = 4장')
    await pressIn(bowler(1), '더블 스타트')
    expect(isOn(bowler(1), '더블 스타트')).toBe(true)
    expect(sum()).toBe('기본 4 + 사이드 1 = 5장')
    await press('인증 확인')

    // 운영자용 화면은 직원 화면에 남고, 볼러용 화면이 뽑기 화면으로 바뀐다 [확정 2026-12-29]
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText('2번의 인증을 확인했어요. 볼러용 화면에서 5장을 뽑아요.')).toBeInTheDocument()
    // 볼러용 화면은 뽑기권부터 알린다 [확정 2026-12-29]
    lookAt('bowler')
    expect(title()).toBe('2번 성공 확인 뽑기권 5장')
    expect(main()).toHaveTextContent('볼러 1 3장 기본 2장 + 더블 스타트볼러 2 2장 기본 2장')
    expect(saved().entries.map((e) => [e.status, e.awarded])).toEqual([
      ['bowling', 0],
      ['drawing', 5],
      ['bowling', 0],
    ])
    expect(entry(2)).toMatchObject({ passed: true, players: [{ succeeded: ['double'] }, { succeeded: [] }] })
  })

  it('달성 점수를 누르기 전에는 미션을 누를 수 없고, 무엇을 먼저 할지 알린다', async () => {
    show(BOWLING, '/staff/check?no=2')
    expect(bar()).toBe('달성 점수부터 눌러 주세요.')
    await pressIn(bowler(1), '더블 스타트')
    expect(isOn(bowler(1), '더블 스타트')).toBe(false)
    // 히든 미션은 지금도 누를 수 있으므로 사이드 미션만 말한다
    expect(bar()).toBe('달성 점수부터 눌러 주세요.사이드 미션은 달성 점수를 통과한 뒤에 누를 수 있어요.')
    await press('인증 확인')
    expect(screen.getByRole('radio', { name: '통과' })).toHaveFocus()
    expect(title()).toBe('2번 성공 확인 2명')
    expect(entry(2)).toEqual(BOWLING.entries[1])
    await choose('통과')
    expect(sum()).toBe('기본 4 + 사이드 0 = 4장')
  })

  it('히든 미션은 통과를 누르기 전에도 펼칠 수 있고, 못 채움으로 바꾸면 접힌다', async () => {
    show(BOWLING, '/staff/check?no=2')
    const folded = () => button('볼러 1 히든 미션').getAttribute('aria-expanded') === 'false'
    expect(folded()).toBe(true)
    // 직원 화면에서는 펼쳐도 화면을 옮기지 않는다 (뽑기 화면만 옮긴다)
    const into = vi.spyOn(Element.prototype, 'scrollIntoView')
    await press('볼러 1 히든 미션')
    expect(into).not.toHaveBeenCalled()
    expect(folded()).toBe(false)
    await choose('못 채움')
    expect(folded()).toBe(true)
    // 못 채움을 잘못 누른 직원도 왜 안 눌리는지 알 수 있어야 한다
    expect(bar()).toBe('0장')
    await press('볼러 1 히든 미션')
    expect(folded()).toBe(true)
    expect(bar()).toContain('달성 점수를 통과해야 미션 성공을 누를 수 있어요.')
    await choose('통과')
    await choose('못 채움')
    expect(bar()).toBe('0장')
    await pressIn(bowler(1), '더블 스타트')
    expect(bar()).toContain('달성 점수를 통과해야 미션 성공을 누를 수 있어요.')
  })

  it('미션이 없는 이벤트에서는 달성 점수만 묻고, 없는 미션을 말하지 않는다', async () => {
    const plain = openEvent(PRIZES_500, { ...SETUP, missions: [] })
    show(accept(join(plain, [], []), 1), '/staff/check?no=1')
    expect(main()).not.toHaveTextContent('미션')
    expect(main()).not.toHaveTextContent('볼러 1')
    await press('인증 확인')
    expect(screen.getByRole('radio', { name: '통과' })).toHaveFocus()
    expect(bar()).toBe('달성 점수부터 눌러 주세요.')
    await choose('못 채움')
    expect(main()).not.toHaveTextContent('미션')
    await choose('통과')
    expect(sum()).toBe('기본 뽑기권 4장')
    await press('인증 확인')
    expect(entry(1)).toMatchObject({ status: 'drawing', awarded: 4 })
  })

  it('히든 미션만 켠 이벤트에서는 고른 미션이 없다고 말하지 않는다', async () => {
    const hiddenOnly = openEvent(PRIZES_500, { ...SETUP, missions: SETUP.missions.filter((m) => m.kind !== 'personal') })
    const state = accept(join(join(hiddenOnly, [], []), []), 1, 2)
    const view = show(state, '/staff/check?no=1')
    expect(main()).not.toHaveTextContent('고른 미션')
    await choose('통과')
    expect(sum()).toBe('기본 뽑기권 4장')
    await press('볼러 2 히든 미션')
    await pressIn(bowler(2), '칠 텐 늘리기')
    expect(sum()).toBe('기본 4 + 히든 1 = 5장')
    view.unmount()

    show(state, '/staff/check?no=2')
    expect(main()).not.toHaveTextContent('고른 미션')
    expect(button('히든 미션')).toBeInTheDocument()
  })

  it('달성 점수를 못 채우면 0장이고 뽑기를 시작하지 않고 끝낸다. 누른 미션은 다시 통과를 누르면 돌아온다', async () => {
    show(BOWLING, '/staff/check?no=2')
    await choose('통과')
    await pressIn(bowler(1), '더블 스타트')
    await choose('못 채움')
    expect(bar()).toBe('0장')
    expect(isOn(bowler(1), '더블 스타트')).toBe(false)
    await choose('통과')
    expect(sum()).toBe('기본 4 + 사이드 1 = 5장')
    await choose('못 채움')
    await press('0장으로 끝내기')
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText(/^2번은 0장으로 끝냈어요/)).toBeInTheDocument()
    expect(entry(2)).toMatchObject({ status: 'done', passed: false, awarded: 0, players: [{ succeeded: [] }, { succeeded: [] }] })
  })

  it('미션은 이름만 적고, 뜻은 i 를 누르면 창으로 보여 준다 [확정 2026-12-29]', async () => {
    const missions = BOWLING.setup.missions.map((m) => ({ ...m, meaning: m.id === 'perfect' ? '' : `${m.name}의 뜻` }))
    show({ ...BOWLING, setup: { ...BOWLING.setup, missions } }, '/staff/check?no=2')
    expect(main()).not.toHaveTextContent('의 뜻')
    // 뽑기권은 모두 1장이라 줄마다 적지 않는다
    expect(within(bowler(1)).getByRole('button', { name: '더블 스타트' }).closest('li')).toHaveTextContent(/^더블 스타트$/)
    // 달성 점수를 누르기 전에도 뜻은 볼 수 있고, 성공으로 눌리지 않는다
    await pressIn(bowler(1), '더블 스타트 설명 보기')
    expect(screen.getByRole('dialog', { name: '더블 스타트' })).toHaveTextContent('더블 스타트의 뜻')
    await pressIn(dialog(), '닫기')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await choose('통과')
    expect(isOn(bowler(1), '더블 스타트')).toBe(false)
    await press('볼러 2 히든 미션')
    expect(bowler(2)).toHaveTextContent('성공할 때마다 뽑기권 1장이에요.')
    await pressIn(bowler(2), '칠 텐 설명 보기')
    expect(screen.getByRole('dialog', { name: '칠 텐' })).toHaveTextContent('칠 텐의 뜻')
    await pressIn(dialog(), '닫기')
    // 뜻을 적지 않은 미션에는 i 가 없다
    expect(within(bowler(2)).queryByRole('button', { name: '퍼펙트 설명 보기' })).not.toBeInTheDocument()
    await press('히든 미션 · 팀')
    await press('2인 480점 이상 설명 보기')
    expect(screen.getByRole('dialog', { name: '2인 480점 이상' })).toHaveTextContent('팀에 뽑기권 1장')
    await pressIn(dialog(), '닫기')
    expect(sum()).toBe('기본 4 + 사이드 0 = 4장')
  })

  it('혼자 하는 히든 미션은 접혀 있고, 고르지 않은 볼러에게도 성공한 횟수만큼 1장씩 준다', async () => {
    show(BOWLING, '/staff/check?no=2')
    await choose('통과')
    expect(within(bowler(2)).getByRole('button', { name: '볼러 2 히든 미션' })).toHaveAttribute('aria-expanded', 'false')
    expect(within(bowler(2)).queryByRole('button', { name: '칠 텐 늘리기' })).not.toBeInTheDocument()
    await press('볼러 2 히든 미션')
    await pressIn(bowler(2), '칠 텐 늘리기')
    await pressIn(bowler(2), '칠 텐 늘리기')
    expect(sum()).toBe('기본 4 + 사이드 0 + 히든 2 = 6장')
    await pressIn(bowler(2), '퍼펙트 늘리기')
    expect(sum()).toBe('기본 4 + 사이드 0 + 히든 3 = 7장')
    // 다시 접어도 무엇을 눌렀는지 보인다
    await press('볼러 2 히든 미션')
    expect(within(bowler(2)).getByText('칠 텐 2번, 퍼펙트 1번')).toBeVisible()
    await press('인증 확인')
    expect(entry(2).players.map((p) => p.succeeded)).toEqual([[], ['seven-ten', 'seven-ten', 'perfect']])
  })

  it('팀 히든 미션은 2명 이상인 팀에만 보이고, 성공한 횟수만큼 팀에 한 번씩 준다', async () => {
    show(BOWLING, '/staff/check?no=2')
    await choose('통과')
    await press('히든 미션 · 팀')
    await press('2인 480점 이상 늘리기')
    await press('2인 480점 이상 늘리기')
    await press('2인 480점 이상 줄이기')
    await press('팀 퍼펙트 늘리기')
    expect(sum()).toBe('기본 4 + 사이드 0 + 히든 2 = 6장')
    await press('인증 확인')
    expect(entry(2).teamSucceeded).toEqual(['two-480', 'team-perfect'])
  })

  it('혼자 온 볼러에게는 팀 히든 미션이 보이지 않고, 팀 합계도 말하지 않는다', async () => {
    show(BOWLING, '/staff/check?no=1')
    expect(title()).toBe('1번 성공 확인 1명')
    expect(screen.getByText('350점 이상')).toBeInTheDocument()
    expect(screen.queryByText(/팀 합계/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '히든 미션 · 팀' })).not.toBeInTheDocument()
    expect(button('히든 미션')).toBeInTheDocument()
  })

  it('다른 번호를 열면 앞 번호에서 누르던 것이 남지 않는다', async () => {
    show(BOWLING, '/staff/check?no=2')
    await choose('통과')
    await pressIn(bowler(1), '더블 스타트')
    act(() => go('/staff/check?no=3'))
    expect(title()).toBe('3번 성공 확인 2명')
    expect(bar()).toBe('달성 점수부터 눌러 주세요.')
  })

  it('저장하지 못하면 뽑기 화면으로 넘기지 않고 알린다', async () => {
    show(BOWLING, '/staff/check?no=2')
    await choose('통과')
    breakStorage()
    await press('인증 확인')
    expect(title()).toBe('2번 성공 확인 2명')
    expect(bar()).toContain('저장하지 못했어요.')
    expect(entry(2).status).toBe('bowling')
  })

  it.each<[string, AppState, string, string | RegExp]>([
    ['접수', THREE, '/staff/check?no=1', '접수하기'],
    ['성공 확인', BOWLING, '/staff/check?no=2', '인증 확인'],
    [
      '이어서 뽑기',
      { ...pauseEvent(drawForEntry(TWO_DRAWING, NOW, pickFirst)!)!, status: 'open' },
      '/staff/check?no=2',
      '3장 이어서 뽑기',
    ],
    ['뽑는 중', TWO_DRAWING, '/staff', '뽑기 대기로 되돌리기'],
    ['뽑는 중에 성공 확인 고치기', TWO_DRAWING, '/staff', '성공 확인 고치기'],
  ])('%s: 저장하지 못했다는 알림은 그 뒤에 저장이 되면 사라진다', async (_, state, path, name) => {
    show(state, path)
    if (screen.queryByRole('radio', { name: '통과' })) await choose('통과')
    const broken = breakStorage()
    await press(name)
    expect(main()).toHaveTextContent('저장하지 못했어요. 화면 위의')
    broken.mockRestore()
    await press('다시 저장하기')
    expect(main()).not.toHaveTextContent('저장하지 못했어요')
    expect(button(name)).toBeInTheDocument()
  })

  it.each([
    ['이벤트가 멈춰 있으면', pauseEvent(BOWLING)!, '이벤트가 멈춰 있어 지금은 저장만 해요. 다시 시작한 뒤에 뽑아요.'],
    ['이벤트가 열려 있지 않으면', { ...BOWLING, status: 'preparing' as const, box: null }, '이벤트가 열려 있지 않아 지금은 저장만 해요. 이벤트를 연 뒤에 뽑아요.'],
  ])('%s 저장만 하고 뽑기 대기로 간다', async (_, state, why) => {
    show(state)
    await open(3)
    await choose('통과')
    expect(bar()).toContain(why)
    await press('4장 저장하기')
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText('3번의 뽑기권 4장을 저장했어요.')).toBeInTheDocument()
    expect(group('뽑기 대기 1팀')).toEqual(['3번 4장'])
  })

  it('없는 번호나 취소한 번호를 주소로 열면 성공 확인을 할 수 없다', () => {
    show(cancelEntry(BOWLING, 1)!, '/staff/check?no=9')
    expect(screen.getByText('직원 화면에서 번호를 눌러 주세요.')).toBeInTheDocument()
    act(() => go('/staff/check?no=1'))
    expect(title()).toBe('1번 취소됨 1명')
    expect(screen.queryByRole('link', { name: '뽑은 상품 보기' })).not.toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })
})

describe('뽑는 동안', () => {
  it.each(['/', '/guide', '/join', '/없는-주소'])('볼러가 주소를 %s 로 바꿔도 뽑기 화면으로 돌아온다', (path) => {
    show(TWO_DRAWING, path)
    expect(title()).toBe('2번 성공 확인 뽑기권 4장')
    act(() => go(path))
    expect(title()).toBe('2번 성공 확인 뽑기권 4장')
    expect(saved().entries).toEqual(TWO_DRAWING.entries)
  })

  it('운영자용 화면은 그대로 쓴다. 다른 번호의 성공 확인은 저장만 한다', async () => {
    show(TWO_DRAWING)
    expect(title()).toBe('직원 화면')
    const card = screen.getByRole('region', { name: '2번 뽑는 중' })
    expect(card).toHaveTextContent('남은 뽑기 4장')
    // 볼러가 뽑기권 안내를 읽는 중일 수 있으므로 뽑고 있다고 하지 않는다
    expect(card).toHaveTextContent('아직 뽑지 않았어요.')
    expect(card).not.toHaveTextContent('뽑고 있어요')
    await open(3)
    await choose('통과')
    expect(bar()).toContain('2번이 뽑는 중이라 지금은 저장만 해요. 2번이 끝난 뒤에 뽑아요.')
    await press('4장 저장하기')
    expect(title()).toBe('직원 화면')
  })

  it('남은 장수는 확인 창을 한 번 거쳐 취소한다. 뽑은 상품은 남는다', async () => {
    show(drawForEntry(TWO_DRAWING, NOW, pickFirst)!)
    expect(screen.getByRole('region', { name: '2번 뽑는 중' })).toHaveTextContent('남은 뽑기 3장 · 1장 뽑음볼러용 화면에서 뽑고 있어요.')
    await press('남은 3장 취소')
    expect(dialog()).toHaveTextContent(
      '2번의 남은 3장을 취소할까요?이미 뽑은 상품 1개는 그대로 남아요. 취소한 뽑기권은 되살릴 수 없어요. 팀이 돌아와 뽑을 거라면 닫고 ‘나중에 이어 뽑기’를 눌러 주세요.',
    )
    await pressIn(dialog(), '닫기')
    expect(entry(2).status).toBe('drawing')
    await press('남은 3장 취소')
    await pressIn(dialog(), '3장 취소하기')
    expect(screen.getByRole('status')).toHaveTextContent('2번의 남은 뽑기권 3장을 취소했어요.')
    expect(screen.getByRole('status')).toHaveFocus()
    expect(screen.queryByRole('region', { name: '2번 뽑는 중' })).not.toBeInTheDocument()
    expect(entry(2)).toMatchObject({ status: 'done', drawn: 1, voided: 3 })
    expect(saved().draws).toHaveLength(1)
    // 볼러용 화면은 이미 뽑은 상품을 보여 준다
    lookAt('bowler')
    expect(title()).toBe('뽑기를 마쳤어요 2번')
    expect(screen.getByRole('heading', { name: '뽑은 상품 1개' })).toBeInTheDocument()
  })

  it("자리를 비운 팀은 '나중에 이어 뽑기'로 뽑기 대기에 옮기고, 이벤트를 멈추지 않은 채 다른 팀이 뽑는다 [확정 2026-12-29]", async () => {
    show(judgeEntry(drawForEntry(TWO_DRAWING, NOW, pickFirst)!, 3, PASS_ONLY)!)
    await press('나중에 이어 뽑기')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('2번의 남은 뽑기 3장을 뽑기 대기로 옮겼어요.')
    expect(screen.getByRole('status')).toHaveFocus()
    expect(screen.queryByRole('region', { name: '2번 뽑는 중' })).not.toBeInTheDocument()
    expect(group('뽑기 대기 2팀')).toEqual(['2번 3장', '3번 4장'])
    expect(entry(2)).toMatchObject({ status: 'ready', drawn: 1, voided: 0 })
    expect(saved().status).toBe('open')

    await open(3)
    await press('인증 확인')
    lookAt('bowler')
    expect(title()).toBe('3번 성공 확인 뽑기권 4장')
  })

  it('한 장도 뽑지 않은 팀은 뽑기 대기로 되돌리면 되므로 나중에 이어 뽑기가 없다', () => {
    show(TWO_DRAWING)
    expect(screen.queryByRole('button', { name: '나중에 이어 뽑기' })).not.toBeInTheDocument()
  })

  it('저장하지 못하면 나중으로 미루지 않고 알린다', async () => {
    show(drawForEntry(TWO_DRAWING, NOW, pickFirst)!)
    breakStorage()
    await press('나중에 이어 뽑기')
    expect(main()).toHaveTextContent('저장하지 못했어요. 화면 위의')
    expect(entry(2).status).toBe('drawing')
  })

  it('다른 번호의 뽑기 시작을 눌렀으면 한 번에 뽑기 대기로 되돌린다. 장수와 성공 확인은 그대로다', async () => {
    const started = judgeAndStart(BOWLING, 2, { ...PASS_ONLY, succeeded: [['double'], []] })!
    show(started)
    await press('뽑기 대기로 되돌리기')
    expect(title()).toBe('직원 화면')
    expect(screen.getByRole('status')).toHaveTextContent('2번을 뽑기 대기로 되돌렸어요.')
    expect(screen.getByRole('status')).toHaveFocus()
    expect(screen.queryByRole('region', { name: '2번 뽑는 중' })).not.toBeInTheDocument()
    expect(entry(2)).toEqual({ ...started.entries[1], status: 'ready' })
    expect(button('2번 5장 뽑기 시작')).toBeInTheDocument()
    lookAt('bowler')
    expect(title()).toBe('연습 이벤트')
  })

  it('누르는 사이 볼러가 한 장을 뽑았으면 되돌리지 않고, 되돌렸다고 하지도 않는다', async () => {
    show(TWO_DRAWING)
    const drawn = drawForEntry(TWO_DRAWING, NOW, pickFirst)!
    localStorage.setItem(STORAGE_KEY, JSON.stringify(drawn))
    await press('뽑기 대기로 되돌리기')
    expect(title()).toBe('직원 화면')
    expect(main()).not.toHaveTextContent('되돌렸어요')
    expect(entry(2)).toMatchObject({ status: 'drawing', drawn: 1 })
  })

  it('장수가 틀렸으면 성공 확인 고치기로 돌아가고, 아직 치는 팀이었으면 볼링 중으로 되돌린다', async () => {
    show(judgeAndStart(BOWLING, 2, { ...PASS_ONLY, succeeded: [['double'], []] })!)
    await press('성공 확인 고치기')
    expect(title()).toBe('2번 성공 확인 2명')
    // 앞에서 누른 것이 그대로 있으므로, 이미 저장된 것이고 어떻게 지우는지 맨 위에서 알린다
    expect(main()).toHaveTextContent('이미 저장한 성공 확인이에요. 아직 볼링을 치는 팀이면 맨 아래 ‘볼링 중으로 되돌리기’를 눌러 주세요.')
    expect(isOn(bowler(1), '더블 스타트')).toBe(true)
    expect(sum()).toBe('기본 4 + 사이드 1 = 5장')
    expect(entry(2)).toMatchObject({ status: 'ready', awarded: 5, voided: 0 })

    // 아직 치고 있는 팀이었으면 누른 것을 지우고 볼링 중으로 되돌린다
    expect(screen.queryByRole('button', { name: '번호 취소' })).not.toBeInTheDocument()
    await press('볼링 중으로 되돌리기')
    await pressIn(dialog(), '볼링 중으로 되돌리기')
    expect(await screen.findByText('2번을 볼링 중으로 되돌렸어요.')).toBeInTheDocument()
    expect(entry(2)).toEqual(BOWLING.entries[1])
    await open(3)
    expect(main()).not.toHaveTextContent('이미 저장한')
    await choose('통과')
    await press('인증 확인')
    lookAt('bowler')
    expect(title()).toBe('3번 성공 확인 뽑기권 4장')
  })

  it('한 장이라도 뽑았으면 뽑기 대기로 되돌리거나 성공 확인을 고칠 수 없다', () => {
    show(drawForEntry(TWO_DRAWING, NOW, pickFirst)!)
    expect(screen.queryByRole('button', { name: /^(뽑기 대기로 되돌리기|성공 확인 고치기)$/ })).not.toBeInTheDocument()
    act(() => go('/staff/check?no=2'))
    expect(title()).toBe('2번 뽑기 2명')
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('저장하지 못하면 취소하거나 돌아가지 않고 알린다', async () => {
    show(TWO_DRAWING)
    breakStorage()
    await press('성공 확인 고치기')
    expect(title()).toBe('직원 화면')
    await press('남은 4장 취소')
    await pressIn(dialog(), '4장 취소하기')
    expect(screen.getAllByText(/^저장하지 못했어요\. 화면 위의/)).toHaveLength(2)
    expect(entry(2).status).toBe('drawing')
  })

  it('뽑는 팀이 없으면 뽑기 화면을 열어도 첫 화면으로 간다', () => {
    show(BOWLING, '/draw')
    expect(title()).toBe('연습 이벤트')
  })

  it('멈춰서 남은 장수를 보관한 번호는 다시 열리면 이어서 뽑는다', async () => {
    const paused = pauseEvent(drawForEntry(TWO_DRAWING, NOW, pickFirst)!)!
    show(paused)
    expect(group('뽑기 대기 1팀')).toEqual(['2번 3장'])
    await userEvent.click(screen.getByRole('link', { name: '2번 3장' }))
    expect(screen.getByText('이벤트가 멈춰 있어 지금은 뽑을 수 없어요. 다시 시작한 뒤에 이어서 뽑아요.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /이어서 뽑기/ })).not.toBeInTheDocument()
  })

  it('이벤트가 열려 있으면 보관한 장수로 바로 이어서 뽑는다', async () => {
    const paused = pauseEvent(drawForEntry(TWO_DRAWING, NOW, pickFirst)!)!
    show({ ...paused, status: 'open' }, '/staff/check?no=2')
    await press('3장 이어서 뽑기')
    lookAt('bowler')
    expect(title()).toBe('2번 캡슐 뽑기')
    expect(entry(2)).toMatchObject({ status: 'drawing', drawn: 1, awarded: 4 })
  })
})

describe('미션이 바뀌기 전에 받은 번호 [확정 2026-12-22]', () => {
  const NOTE = '미션이나 달성 점수를 바꾸기 전에 받은 번호예요. 이 번호는 받을 때의 내용으로 확인해 주세요.'
  /** 더블 스타트·터키를 고른 1번(볼링 중)과 2번(접수 대기) 뒤에 터키를 끄고 400점·4장으로 바꿔 다시 열고, 3번이 새로 받았다 */
  const CHANGED = (() => {
    const before = cancelOpen(accept(join(join(OPEN, ['double', 'turkey']), ['turkey']), 1))!
    const missions = SETUP.missions.filter((m) => m.id !== 'turkey')
    const reopened = openAgain(changeSetup(before, { ...before.setup, basePerPerson: 400, baseDraws: 4, missions }))!
    return accept(join(reopened, ['double']), 3)
  })()

  it('성공 확인 화면은 받을 때의 미션·달성 점수·뽑기권 수를 보여 주고 그렇게 센다', async () => {
    show(CHANGED)
    await open(1)
    expect(screen.getByText(NOTE)).toBeInTheDocument()
    expect(main()).toHaveTextContent('350점')
    expect(main()).not.toHaveTextContent('400점')
    await choose('통과')
    await userEvent.click(within(main()).getByRole('button', { name: /^터키/ }))
    // 기본 2장 + 터키 1장
    await press('인증 확인')
    expect(entry(1)).toMatchObject({ status: 'drawing', awarded: 3 })
  })

  it('접수 화면도 받을 때 고른 미션을 이름으로 보여 준다', async () => {
    show(CHANGED)
    await open(2)
    expect(screen.getByText(NOTE)).toBeInTheDocument()
    expect(main()).toHaveTextContent('터키')
  })

  it('사이드 미션이 없을 때 받은 번호를 접수할 때, 지금 이벤트에 미션이 없다고 하지 않는다', async () => {
    const before = cancelOpen(join(openEvent(PRIZES_500, { ...SETUP, missions: [] }), []))!
    show(openAgain(changeSetup(before, SETUP))!)
    await open(1)
    expect(screen.getByText('달성 점수를 확인하고 접수해 주세요. 미리 고른 미션은 없어요.')).toBeInTheDocument()
    expect(screen.getByText(NOTE)).toBeInTheDocument()
  })

  it('바뀐 뒤에 받은 번호에는 안내가 없고 새 내용으로 센다', async () => {
    show(CHANGED)
    await open(3)
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument()
    expect(main()).toHaveTextContent('400점')
    expect(main()).not.toHaveTextContent('터키')
    await choose('통과')
    await press('인증 확인')
    expect(entry(3).awarded).toBe(4)
  })
})

describe('번호마다 정해진 달성 점수 [확정 2026-12-24]', () => {
  const SHEET = openEvent(PRIZES_10, { ...SETUP, scoreGuide: '2게임 합계', scoreRules: SHEET_SCORE_RULES })
  const score = () => screen.getByRole('region', { name: '달성 점수' })
  /** i 를 눌러 나온 설명. 한 줄에 하나 */
  const notes = async () => {
    await press('달성 점수 설명 보기')
    const lines = within(screen.getByRole('dialog', { name: '달성 점수' })).getAllByRole('listitem').map((li) => li.textContent)
    await pressIn(dialog(), '닫기')
    return lines
  }
  const AS_SEEN = '포스기에 나온 점수 그대로 봐 주세요.'
  const HANDICAP = '여자 볼러는 핸디 30점을 이미 뺀 점수예요.'
  const COUPON = '핸디 쿠폰을 쓴 팀은 쿠폰 점수를 더해 주세요.'
  const FIXED = '번호를 받을 때 정해진 점수예요. 그 뒤에 1등이 나와도 바뀌지 않아요.'

  it('접수와 성공 확인에 팀 점수와 셈 한 줄만 나오고, 나머지 설명은 i 를 눌러야 보인다 [확정 2026-12-29]', async () => {
    const target = '670점 이상 팀 2게임 합계 남자 350점 + 여자 320점'
    show(addEntry(SHEET, [[], []], NOW, ['man', 'woman'])!, '/staff/check?no=1')
    expect(score()).toHaveTextContent(`달성 점수${target}`)
    expect(main()).not.toHaveTextContent('핸디')
    expect(await notes()).toEqual([AS_SEEN, HANDICAP, FIXED])
    await press('접수하기')
    await open(1)
    expect(screen.getByRole('radiogroup', { name: '달성 점수' })).toHaveAccessibleDescription(target)
    expect(main()).not.toHaveTextContent('핸디')
    expect(await notes()).toEqual([AS_SEEN, HANDICAP, FIXED])
  })

  it.each<[string, PlayerKind[], string]>([
    ['같은 구분이 여럿이면 사람 수를 곱한다', ['man', 'woman', 'man', 'pro-man'], '1,430점 이상 팀 2게임 합계 남자 350점 × 2명 + 여자 320점 + 프로 남자 410점'],
    ['혼자면 누구의 점수인지 적는다', ['woman'], '320점 이상 2게임 합계 여자 점수'],
  ])('%s', (_, kinds, target) => {
    show(accept(addEntry(SHEET, kinds.map(() => []), NOW, kinds)!, 1), '/staff/check?no=1')
    expect(screen.getByRole('radiogroup', { name: '달성 점수' })).toHaveAccessibleDescription(target)
  })

  it('구분을 묻지 않는 이벤트면 1인당 점수로 적고, 점수 안내가 비어 있어도 팀 합계라고 알린다', () => {
    const plain = openEvent(PRIZES_10, { ...SETUP, scoreGuide: '' })
    show(accept(join(plain, [], [], []), 1), '/staff/check?no=1')
    expect(screen.getByRole('radiogroup', { name: '달성 점수' })).toHaveAccessibleDescription('1,050점 이상 팀 합계 1인당 350점 × 3명')
  })

  it("점수 안내에 이미 '팀'이 있으면 두 번 적지 않는다", () => {
    const worded = openEvent(PRIZES_10, { ...SETUP, scoreGuide: '2게임 팀 합계' })
    show(accept(join(worded, [], []), 1), '/staff/check?no=1')
    expect(screen.getByRole('radiogroup', { name: '달성 점수' })).toHaveAccessibleDescription('700점 이상 2게임 팀 합계 1인당 350점 × 2명')
  })

  it('이용 안내에 핸디 쿠폰이 있는 이벤트에서만 쿠폰 점수를 더하라고 한다', async () => {
    show(accept(addEntry({ ...SHEET, setup: { ...SHEET.setup, notice: SHEET_NOTICE } }, [[]], NOW, ['man'])!, 1), '/staff/check?no=1')
    expect(await notes()).toEqual([AS_SEEN, COUPON, FIXED])
  })

  it('번호를 받은 뒤에 1등이 나와도 그 번호의 점수는 오르지 않는다', () => {
    const waiting = accept(addEntry(addEntry(SHEET, [[]], NOW, ['man'])!, [[]], NOW, ['man'])!, 1, 2)
    const drawn = drawForEntry(judgeAndStart(waiting, 1, { passed: true, succeeded: [[]], teamSucceeded: [] })!, NOW, pickFirst)!
    expect(drawn.draws[0].grade).toBe(1)
    show(closeResult(voidTickets(drawn, 1)!), '/staff/check?no=2')
    expect(document.querySelector('#check-score-rule')).toHaveTextContent('350점 이상 2게임 합계')
  })
})
