// Task 13 완료 확인: 새 회차 열기 (B-10). 1등이 1개 남은 구성에서 1등을 뽑으면 뽑기가 멈추고,
// 지난 구성 그대로 열면 "제2회차 500/500"이 되어 보관한 2장을 이어서 뽑는다.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRIZES_10, PRIZES_500, pickFirst, pickLast } from '../../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../../tests/fixtures/entry'
import { lookAt, openWindow } from '../../tests/windows'
import { countAll } from '../domain/capsule'
import { acceptEntry, addEntry, closeResult, drawForEntry, judgeAndStart, pauseEvent, startDrawing } from '../domain/entry'
import { openNextRound } from '../domain/event'
import { raisedScore } from '../domain/score'
import type { AppState, Prize } from '../domain/types'
import indexCss from '../index.css?raw'
import { createInitialState, loadState, saveState } from '../storage/store'

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const show = (state: AppState, path = '/owner/round') => {
  expect(saveState(state)).toBe(true)
  return openWindow(path)
}
const saved = () => {
  const result = loadState()
  if (result.kind !== 'ok') throw new Error('저장된 기록을 읽을 수 있어야 합니다')
  return result.state
}
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const press = (name: string | RegExp) => userEvent.click(button(name))
const link = (name: string) => screen.getByRole('link', { name })
const follow = (name: string) => userEvent.click(link(name))
const card = (name: string) => screen.getByRole('region', { name })
const dialog = (name: string) => within(screen.getByRole('dialog', { name }))
const OPEN = '제2회차 이대로 열기'

/** 11번 레인 팀(1명)이 tickets 장을 받아 뽑기를 시작하고 draws 장을 뽑은 상태 */
const team = (state: AppState, tickets: number, draws: number, random = pickFirst) => {
  let next: AppState = { ...state, setup: { ...state.setup, baseDraws: tickets } }
  next = acceptEntry(addEntry(next, [[]], NOW)!, 1, 11)!
  next = judgeAndStart(next, 1, { passed: true, succeeded: [[]], teamSucceeded: [] })!
  for (let i = 0; i < draws; i++) next = drawForEntry(next, NOW, random)!
  return next
}
/** 1등이 1개만 남은 18종 500개 통. 11번 레인 팀이 3장을 받아 뽑기를 시작했다 */
const ONE_LEFT = (() => {
  const opened = openEvent(PRIZES_500, SETUP)
  const [first, ...rest] = PRIZES_500.filter((p) => p.grade === 1)
  const used = Object.fromEntries([[first.id, 1], ...rest.map((p) => [p.id, 0])])
  return team({ ...opened, box: { ...opened.box!, remaining: { ...opened.box!.remaining, ...used } } }, 3, 0)
})()
/** 11번 레인 팀이 마지막 1등을 뽑아 제1회차가 끝나고, 2장을 보관했다. 결과 화면은 닫았다 */
const OVER = closeResult(drawForEntry(ONE_LEFT, NOW, pickFirst)!)
/** 보관한 장수 없이 끝난 회차 (1등 3개를 3장으로) */
const OVER_ALL_DRAWN = closeResult(team(openEvent(PRIZES_10), 3, 3))

describe('지난 구성 그대로 열기 [확정 2026-12-22]', () => {
  it('마지막 1등을 뽑으면 멈추고, 직원 화면에서 바로 가서 한 번에 열고, 보관한 2장을 이어서 뽑는다', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    show(ONE_LEFT, '/draw')
    await press('뽑으러 가기')
    await waitFor(() => expect(button('한 장 뽑기')).not.toHaveAttribute('aria-disabled'))
    await press('한 장 뽑기')
    expect(saved().status).toBe('awaiting-round')
    // 볼러가 캡슐을 열어 볼 때까지 운영자 화면에는 드러나지 않는다
    lookAt('operator')
    expect(card('이벤트 상태')).toHaveTextContent('이벤트 진행 중')
    expect(card('11번 레인 뽑는 중')).toHaveTextContent('남은 뽑기 2장 · 1장 뽑음볼러용 화면에서 뽑고 있어요.')
    // 볼러용 창을 껐다 켜면 연출은 끝나고 결과가 나온다
    lookAt('bowler')
    openWindow('/draw')
    lookAt('operator')
    const state = card('이벤트 상태')
    expect(state).toHaveTextContent('1등이 모두 나왔어요. 사장님에게 새 회차 확인을 요청해 주세요.')
    await userEvent.click(within(state).getByRole('link', { name: '새 회차 열기' }))

    expect(title()).toBe('새 회차 열기')
    expect(screen.getByText('1등이 모두 나와 제1회차가 끝났어요. 준비한 상품을 확인하고 제2회차를 열어 주세요.')).toBeInTheDocument()
    const prizes = card('제2회차 상품')
    expect(prizes).toHaveTextContent('18종 · 캡슐 500개')
    const emptied = countAll(OVER.box!.prizes, OVER.box!.remaining)
    expect(prizes).toHaveTextContent(`지난 회차와 같은 구성이에요. 지난 회차에 남은 캡슐 ${emptied}개는 비우고 새로 채워요.`)
    expect(within(prizes).getByRole('group', { name: '1등' })).toHaveTextContent('11개 · 첫 뽑기 확률 2.2%')
    expect(screen.queryByRole('button', { name: '지난 구성으로 되돌리기' })).not.toBeInTheDocument()

    await press(OPEN)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(saved()).toMatchObject({ status: 'open', box: { round: 2 }, resultNo: null })
    expect(countAll(saved().box!.prizes, saved().box!.remaining)).toBe(500)
    expect(saved().draws).toHaveLength(1)

    expect(title()).toBe('직원 화면')
    expect(await screen.findByText('제2회차를 열었어요. 뽑기 대기 팀부터 이어서 뽑아 주세요.')).toHaveAttribute('role', 'status')
    await userEvent.click(within(screen.getByRole('region', { name: /^뽑기 대기/ })).getByRole('link', { name: /^11번 레인/ }))
    await press('2장 이어서 뽑기')
    lookAt('bowler')
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    expect(document.querySelector('main')).toHaveTextContent(/남은 뽑기\s*2장/)
    expect(screen.getByRole('button', { name: /남은 캡슐/ })).toHaveTextContent('제2회차 남은 캡슐 500/500')
  })

  it('이어서 뽑을 팀이 없으면 열었다고만 알리고, 볼러용 화면은 새 회차로 바뀐다', async () => {
    show(OVER_ALL_DRAWN)
    await press(OPEN)
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText('제2회차를 열었어요.')).toHaveAttribute('role', 'status')
    lookAt('bowler')
    expect(title()).toBe(SETUP.name)
    await press('도전하기')
    expect(screen.getByText(/^제2회차 남은 캡슐/)).toHaveTextContent('10/10개')
  })

  it('점수가 오르는 이벤트면 시작 점수로 돌아갔다고 알리고, 볼러용 화면에도 시작 점수가 보인다 [확정 2026-12-30]', async () => {
    // 오른 점수는 이번 주에 나온 1등만 센다. 뽑은 날로 맞춰야 정말 올라 있던 점수에서 돌아간다
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(NOW) })
    const setup = { ...SETUP, basePerPerson: 350, scoreRules: { ...SETUP.scoreRules, rise: 5 } }
    const over = { ...OVER_ALL_DRAWN, setup }
    expect(raisedScore(over, Date.now())).toBe(15)
    show(over)
    await press(OPEN)
    expect(await screen.findByText('제2회차를 열었어요. 달성 점수는 1인당 350점부터 다시 시작해요.')).toHaveAttribute('role', 'status')
    lookAt('bowler')
    expect(document.querySelector('main')).toHaveTextContent('350점')
  })

  it('새 도전을 마감해 두었으면 새 회차를 열어도 마감한 그대로이고, 그렇다고 알린다 [제안 2026-12-30]', async () => {
    show({ ...OVER, joinClosedAt: NOW })
    await press(OPEN)
    expect(saved()).toMatchObject({ status: 'open', box: { round: 2 }, joinClosedAt: NOW })
    expect(
      await screen.findByText('제2회차를 열었어요. 뽑기 대기 팀부터 이어서 뽑아 주세요. 새 도전은 마감한 그대로예요.'),
    ).toHaveAttribute('role', 'status')
  })

  it('마감한 다음 날 아침에 열면, 바로 아래의 이벤트 상태가 하는 말을 되풀이하지 않는다', async () => {
    vi.setSystemTime('2026-12-17T10:00:00+09:00')
    show({ ...OVER_ALL_DRAWN, joinClosedAt: NOW })
    await press(OPEN)
    expect(await screen.findByText('제2회차를 열었어요.')).toHaveAttribute('role', 'status')
    expect(card('이벤트 상태')).toHaveTextContent('새 도전을 마감한 그대로예요. 오늘 도전을 받으려면 ‘다시 받기’를 눌러 주세요.')
  })

  it('저장하지 못하면 열지 않고 까닭을 알린다. 다시 저장하면 열 수 있다', async () => {
    show(OVER_ALL_DRAWN)
    const broken = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('꽉 참', 'QuotaExceededError')
    })
    await press(OPEN)
    expect(title()).toBe('새 회차 열기')
    const reason = '저장하지 못해 새 회차를 열 수 없어요. 화면 위의 ‘다시 저장하기’를 먼저 눌러 주세요.'
    expect(screen.getByText(reason)).toHaveAttribute('role', 'alert')
    expect(button(OPEN)).toHaveAccessibleDescription(reason)
    expect(saved().status).toBe('awaiting-round')
    // 저장하지 못하는 동안에는 다시 눌러도 열리지 않고, 고칠 점이 있는 것처럼 다른 버튼으로 데려가지 않는다
    await press(OPEN)
    expect(title()).toBe('새 회차 열기')
    expect(button(OPEN)).toHaveFocus()

    broken.mockRestore()
    await press('다시 저장하기')
    expect(screen.queryByText(reason)).not.toBeInTheDocument()
    await press(OPEN)
    expect(saved()).toMatchObject({ status: 'open', box: { round: 2 } })
  })
})

describe('지난 회차에 나간 개수 [확정 2026-12-30]', () => {
  const rows = () => within(card('제2회차 상품')).getAllByRole('listitem').map((li) => li.textContent)

  it('상품마다 나간 개수를 넣을 개수 앞에 적고, 하나도 나가지 않은 상품도 0개라고 적는다', () => {
    show(OVER_ALL_DRAWN)
    expect(card('제2회차 상품')).toHaveTextContent('지난 회차에 나간 만큼 다시 준비해 주세요.')
    expect(rows()).toEqual([
      '볼지난 회차에 1개 나감새로 넣을 개수 1개',
      '가방지난 회차에 2개 나감새로 넣을 개수 2개',
      '스낵지난 회차에 0개 나감새로 넣을 개수 7개',
    ])
    // 글자를 크게 키우면 이름이 눌리지 않게 개수가 아랫줄로 내려간다. 실제 모양은 브라우저에서 확인한다
    expect(document.querySelectorAll('.box-summary-list--gone')).toHaveLength(2)
    expect(indexCss).toMatch(/\.box-summary-list--gone li \{\s*flex-wrap: wrap;/)
    expect(indexCss).toMatch(/@media \(max-width: 319px\) \{\s*\.box-summary-list--gone li \{[^}]*\}\s*\.box-summary-list--gone \.box-summary-name \{\s*flex-basis: 100%;/)
  })

  it('수량을 고쳐도 나간 개수는 그대로이고, 지난 회차에 없던 상품은 새 상품이라고 적는다', () => {
    const [ball, bag] = PRIZES_10
    show({ ...OVER_ALL_DRAWN, prizes: [{ ...ball, quantity: 4 }, bag, { id: 'glove', name: '장갑', grade: 4, quantity: 6 }] })
    expect(rows()).toEqual([
      '볼지난 회차에 1개 나감새로 넣을 개수 4개',
      '가방지난 회차에 2개 나감새로 넣을 개수 2개',
      '장갑새 상품새로 넣을 개수 6개',
    ])
    // 나간 만큼만 준비하면 모자란다
    expect(card('제2회차 상품')).toHaveTextContent('‘나감’은 지난 회차에 나간 개수예요. 새로 넣을 개수만큼 준비됐는지 확인해 주세요.')
    expect(card('제2회차 상품')).not.toHaveTextContent('나간 만큼')
  })

  it("상품을 모두 새것으로 바꾸면 목록에 없는 '나감'을 설명하지 않는다", () => {
    show({ ...OVER_ALL_DRAWN, prizes: [{ id: 'glove', name: '장갑', grade: 1, quantity: 6 }] })
    expect(rows()).toEqual(['장갑새 상품새로 넣을 개수 6개'])
    expect(card('제2회차 상품')).toHaveTextContent('새로 넣을 개수만큼 준비됐는지 확인해 주세요.')
    expect(card('제2회차 상품')).not.toHaveTextContent('나감')
  })

  it('처음 여는 회차의 최종 확인에는 나간 개수가 없다', () => {
    show({ ...createInitialState(), setup: SETUP, prizes: [...PRIZES_10] }, '/owner/open')
    expect(document.body).not.toHaveTextContent('나감')
    expect(document.body).not.toHaveTextContent('지난 회차')
    expect(document.body).toHaveTextContent('스낵7개')
  })
})

describe('상품·수량을 고쳐 열기', () => {
  it('지난 회차에 남은 캡슐이 없으면 비운다는 말도 없다', () => {
    const box = OVER_ALL_DRAWN.box!
    show({ ...OVER_ALL_DRAWN, box: { ...box, remaining: Object.fromEntries(box.prizes.map((p) => [p.id, 0])) } })
    expect(card('제2회차 상품')).toHaveTextContent('지난 회차와 같은 구성이에요.')
    expect(card('제2회차 상품')).not.toHaveTextContent('비우고')
  })

  it('지난 구성에서 시작해 고치고, 돌아오면 다른 구성이라고 알리고, 고친 수량으로 연다', async () => {
    show(OVER_ALL_DRAWN)
    await follow('상품·수량 고치기')
    expect(title()).toBe('제2회차 상품 고치기')
    const quantity = screen.getByRole('textbox', { name: '볼 수량' })
    await userEvent.clear(quantity)
    await userEvent.type(quantity, '2')
    await press('구성 확인하기')

    expect(title()).toBe('새 회차 열기')
    expect(card('제2회차 상품')).toHaveTextContent('3종 · 캡슐 11개')
    expect(card('제2회차 상품')).toHaveTextContent('지난 회차와 다른 구성이에요.')
    // 여기서 앱을 껐다 켜도 고친 구성이 남는다
    expect(saved().prizes[0].quantity).toBe(2)
    await press(OPEN)
    expect(countAll(saved().box!.prizes, saved().box!.remaining)).toBe(11)
  })

  it('고친 수량을 저장하지 못한 채 돌아와도 없어진 것처럼 보이지 않고, 저장하기 전에는 열리지 않는다', async () => {
    show(OVER_ALL_DRAWN)
    await follow('상품·수량 고치기')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('꽉 참', 'QuotaExceededError')
    })
    const quantity = screen.getByRole('textbox', { name: '볼 수량' })
    await userEvent.clear(quantity)
    await userEvent.type(quantity, '2')
    await follow('직원 화면')
    await userEvent.click(within(card('이벤트 상태')).getByRole('link', { name: '새 회차 열기' }))
    expect(card('제2회차 상품')).toHaveTextContent('3종 · 캡슐 11개')
    expect(card('제2회차 상품')).toHaveTextContent('지난 회차와 다른 구성이에요.')
    await press(OPEN)
    expect(saved().status).toBe('awaiting-round')
  })

  it('고친 것을 한 번 묻고 지난 구성으로 되돌린다', async () => {
    const prizes: Prize[] = [{ ...PRIZES_10[0], name: '새 볼', quantity: 9 }, ...PRIZES_10.slice(1)]
    show({ ...OVER_ALL_DRAWN, prizes })
    await press('지난 구성으로 되돌리기')
    await userEvent.click(dialog('지난 회차의 구성으로 되돌릴까요?').getByRole('button', { name: '되돌리기' }))
    expect(saved().prizes).toEqual(PRIZES_10)
    const done = screen.getByText('지난 회차의 구성으로 되돌렸어요.')
    expect(done).toHaveFocus()
    expect(card('제2회차 상품')).toHaveTextContent('지난 회차와 같은 구성이에요.')
  })

  it('되돌리거나 취소한 뒤에 다시 고치고 오면, 앞서 한 일의 알림은 남아 있지 않다', async () => {
    const editAndBack = async () => {
      await follow('상품·수량 고치기')
      const quantity = screen.getByRole('textbox', { name: '볼 수량' })
      await userEvent.clear(quantity)
      await userEvent.type(quantity, '7')
      await press('구성 확인하기')
      expect(card('제2회차 상품')).toHaveTextContent('지난 회차와 다른 구성이에요.')
      expect(screen.queryByText(/되돌렸어요|취소했어요/)).not.toBeInTheDocument()
    }
    const view = show({ ...OVER_ALL_DRAWN, prizes: PRIZES_10.map((p) => ({ ...p, quantity: 5 })) })
    await press('지난 구성으로 되돌리기')
    await userEvent.click(dialog('지난 회차의 구성으로 되돌릴까요?').getByRole('button', { name: '되돌리기' }))
    expect(screen.getByText('지난 회차의 구성으로 되돌렸어요.')).toBeInTheDocument()
    await editAndBack()
    view.unmount()

    show(openNextRound(OVER_ALL_DRAWN)!)
    await press('열기 취소')
    await userEvent.click(dialog('제2회차 열기를 취소할까요?').getByRole('button', { name: '열기 취소' }))
    expect(screen.getByText(/^열기를 취소했어요/)).toBeInTheDocument()
    await editAndBack()
  })

  it('상품을 지웠다가 똑같이 다시 적으면 지난 회차와 같은 구성이다', async () => {
    show(OVER_ALL_DRAWN, '/owner/round?edit')
    await press('볼 지우기')
    await press('1등 상품 추가')
    await userEvent.keyboard('볼')
    await userEvent.type(screen.getByRole('textbox', { name: '볼 수량' }), '1')
    await press('구성 확인하기')
    expect(saved().prizes.some((p) => p.id === 'ball')).toBe(false)
    expect(card('제2회차 상품')).toHaveTextContent('지난 회차와 같은 구성이에요.')
    expect(screen.queryByRole('button', { name: '지난 구성으로 되돌리기' })).not.toBeInTheDocument()
  })

  it('상품에 고칠 점이 있으면 열지 않고, 까닭을 알리고, 고치는 버튼으로 데려간다', async () => {
    show({ ...OVER_ALL_DRAWN, prizes: PRIZES_10.filter((p) => p.grade !== 1) })
    const reason = document.getElementById('next-reason')!.textContent!
    expect(reason).toMatch(/1등.*새 회차를 열 수 있어요/)
    await press(OPEN)
    expect(saved().status).toBe('awaiting-round')
    expect(link('상품·수량 고치기')).toHaveFocus()
    expect(link('상품·수량 고치기')).toHaveAccessibleDescription(reason)
  })

  it('상품이 하나도 없어도 화면이 열리고 고치러 갈 수 있다', () => {
    show({ ...OVER_ALL_DRAWN, prizes: [] })
    expect(card('제2회차 상품')).toHaveTextContent('아직 상품이 없어요.')
    expect(card('제2회차 상품')).not.toHaveTextContent('나감')
    expect(link('상품·수량 고치기')).toBeInTheDocument()
  })
})

describe('미션과 달성 점수 바꾸기 [확정 2026-12-22]', () => {
  /** 12번 레인 팀은 볼링 중, 나중에 신청한 2명은 접수 대기인데 1등이 모두 나왔다 */
  const WITH_TEAMS = (() => {
    const joined = [[['turkey']], [['double'], []]].reduce((s, picks) => addEntry(s, picks, NOW)!, team(openEvent(PRIZES_10), 3, 0))
    let next = acceptEntry(joined, 2, 12)!
    for (let i = 0; i < 3; i++) next = drawForEntry(next, NOW, pickFirst)!
    return closeResult(next)
  })()

  it('이용 안내를 적었으면 줄 수와 첫 줄을 보여 준다', () => {
    show({ ...OVER, setup: { ...OVER.setup, notice: '참가비는 직원에게 내요.\n둘째 줄' } })
    expect(card('미션과 달성 점수')).toHaveTextContent('이용 안내2줄참가비는 직원에게 내요.')
  })

  it('지금 내용을 보여 주고, 고치고 나면 새 회차 열기로 돌아온다. 먼저 신청한 팀에는 신청할 때의 내용이 남는다', async () => {
    show(WITH_TEAMS)
    const setup = card('미션과 달성 점수')
    expect(setup).toHaveTextContent('시작 점수2게임 합산 1인당 350점 이상 1인당 350점 이상')
    expect(setup).toHaveTextContent('기본 뽑기권1인당 3장')
    expect(setup).toHaveTextContent('미션9개사이드 5 · 히든 4')
    // 쓰지 않는 규칙도 적어, 꺼진 채 여는 것을 알 수 있게 한다
    expect(setup).toHaveTextContent('1등이 나올 때마다점수가 오르지 않아요')
    expect(setup).toHaveTextContent('여자 핸디없어요프로 점수쓰지 않아요')
    expect(setup).toHaveTextContent('이용 안내없어요')
    expect(setup).toHaveTextContent('아직 뽑지 않은 2팀은 미션을 바꿔도 신청할 때의 미션과 달성 점수로 확인해요.')

    await follow('미션과 달성 점수 고치기')
    expect(title()).toBe('미션·달성 점수')
    expect(screen.getByText(/^아직 뽑지 않은 2팀은 신청할 때의 미션과 달성 점수로 확인해요/)).toBeInTheDocument()
    const score = screen.getByRole('textbox', { name: '1인당 시작 점수' })
    await userEvent.clear(score)
    await userEvent.type(score, '400')
    await press('새 회차 확인하기')

    expect(title()).toBe('새 회차 열기')
    expect(card('미션과 달성 점수')).toHaveTextContent('400점 이상')
    expect(saved().setup.basePerPerson).toBe(400)
    expect(saved().pastSetups).toEqual([WITH_TEAMS.setup])
    expect(saved().entries.map((e) => e.pastSetup)).toEqual([0, 0, 0])
  })

  it('볼링 중이거나 접수를 기다리는 팀만 있으면, 이어서 뽑으라는 말 없이 열었다고만 알린다', async () => {
    show(WITH_TEAMS)
    await press(OPEN)
    expect(saved().box?.round).toBe(2)
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText('제2회차를 열었어요.')).toBeInTheDocument()
  })

  it('진행 중인 팀이 없으면 그 안내도 없다', () => {
    show(OVER)
    expect(screen.queryByText(/아직 뽑지 않은/)).not.toBeInTheDocument()
  })

  it('달성 점수를 비워 두었으면 열지 않고 미션 고치기로 데려간다', async () => {
    show({ ...OVER_ALL_DRAWN, setup: { ...SETUP, basePerPerson: 0 } })
    expect(card('미션과 달성 점수')).toHaveTextContent('시작 점수고쳐야 해요')
    await press(OPEN)
    expect(saved().status).toBe('awaiting-round')
    expect(link('미션과 달성 점수 고치기')).toHaveFocus()
  })

  it('레인 수가 생기기 전에 연 이벤트면 열지 않고 적으러 데려간다. 적고 돌아오면 연다', async () => {
    show({ ...OVER_ALL_DRAWN, setup: { ...SETUP, lanes: 0 } })
    const reason = '레인 수를 적어 주세요.'
    expect(button(OPEN)).toHaveAccessibleDescription(reason)
    await press(OPEN)
    expect(saved().status).toBe('awaiting-round')
    expect(link('미션과 달성 점수 고치기')).toHaveFocus()
    expect(link('미션과 달성 점수 고치기')).toHaveAccessibleDescription(reason)

    await follow('미션과 달성 점수 고치기')
    expect(title()).toBe('미션·달성 점수')
    await userEvent.type(screen.getByRole('textbox', { name: '레인 수' }), '24')
    await press('새 회차 확인하기')
    expect(title()).toBe('새 회차 열기')
    expect(button(OPEN)).not.toHaveAccessibleDescription()
    await press(OPEN)
    expect(saved()).toMatchObject({ status: 'open', box: { round: 2 }, setup: { lanes: 24 } })
  })
})

describe('첫 뽑기 전까지 열기 취소 [확정 2026-12-22]', () => {
  it('새 회차를 열고 아무도 뽑지 않았으면 한 번 묻고 준비로 돌아가, 고친 뒤 다시 연다', async () => {
    const second = openNextRound(OVER)!
    show(second)
    const status = card('제2회차가 열려 있어요')
    expect(status).toHaveTextContent('남은 1등 11 / 11개')
    // 취소하러 온 화면에서 다음 회차 이야기부터 하지 않는다
    expect(screen.queryByText(/이 화면에서 제3회차를 열 수 있어요/)).not.toBeInTheDocument()
    await press('열기 취소')
    const ask = screen.getByRole('dialog', { name: '제2회차 열기를 취소할까요?' })
    expect(ask).toHaveTextContent('신청과 뽑기 기록은 그대로 남아요.')
    await userEvent.click(within(ask).getByRole('button', { name: '열기 취소' }))

    expect(saved()).toEqual({ ...OVER, resultNo: null })
    expect(screen.getByText('열기를 취소했어요. 상품을 고친 뒤 다시 열어 주세요.')).toHaveFocus()
    // 취소하고 돌아와도 지난 회차에 나간 개수가 그대로 보인다. 끝난 회차의 1등은 모두 나갔다
    for (const row of within(within(card('제2회차 상품')).getByRole('group', { name: '1등' })).getAllByRole('listitem')) {
      expect(row.textContent).toMatch(/지난 회차에 (\d+)개 나감새로 넣을 개수 \1개$/)
    }
    await press(OPEN)
    expect(saved().box?.round).toBe(2)
  })

  it('멈춘 동안에도, 제3회차에서도 취소할 수 있다', async () => {
    const cancel = async (round: number) => {
      await press('열기 취소')
      await userEvent.click(dialog(`제${round}회차 열기를 취소할까요?`).getByRole('button', { name: '열기 취소' }))
      expect(saved()).toMatchObject({ status: 'awaiting-round', box: { round: round - 1 } })
    }
    const view = show(pauseEvent(openNextRound(OVER)!)!)
    await cancel(2)
    view.unmount()

    const second = openNextRound(OVER)!
    const gone = Object.fromEntries(second.box!.prizes.filter((p) => p.grade === 1).map((p) => [p.id, 0]))
    const secondOver: AppState = { ...second, status: 'awaiting-round', box: { ...second.box!, remaining: { ...second.box!.remaining, ...gone } } }
    show(openNextRound(secondOver)!)
    await cancel(3)
  })

  it('저장하지 못하면 취소하거나 되돌리지 않고, 했다고 하지도 않는다', async () => {
    const fail = () =>
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('꽉 참', 'QuotaExceededError')
      })
    const view = show(openNextRound(OVER)!)
    fail()
    await press('열기 취소')
    await userEvent.click(dialog('제2회차 열기를 취소할까요?').getByRole('button', { name: '열기 취소' }))
    expect(card('제2회차가 열려 있어요')).toHaveTextContent('저장하지 못했어요.')
    expect(screen.queryByText(/열기를 취소했어요/)).not.toBeInTheDocument()
    expect(saved().box?.round).toBe(2)
    view.unmount()
    vi.restoreAllMocks()

    show({ ...OVER_ALL_DRAWN, prizes: OVER_ALL_DRAWN.prizes.slice(0, 2) })
    fail()
    await press('지난 구성으로 되돌리기')
    await userEvent.click(dialog('지난 회차의 구성으로 되돌릴까요?').getByRole('button', { name: '되돌리기' }))
    expect(card('제2회차 상품')).toHaveTextContent('저장하지 못했어요.')
    expect(screen.queryByText(/되돌렸어요/)).not.toBeInTheDocument()
    expect(saved().prizes).toHaveLength(2)
  })

  it('한 장이라도 뽑았으면 취소 버튼이 없다', () => {
    const drawn = drawForEntry(startDrawing(openNextRound(OVER)!, 1)!, NOW, pickLast)!
    show(drawn)
    expect(title()).toBe('새 회차 열기')
    expect(card('제2회차가 열려 있어요')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '열기 취소' })).not.toBeInTheDocument()
  })

  it('제1회차는 여기서 취소하지 않는다 (연 자리인 최종 확인에서 취소한다)', () => {
    show(openEvent())
    expect(card('제1회차가 열려 있어요')).toHaveTextContent('남은 1등 11 / 11개')
    expect(screen.getByText('1등이 모두 나오면 이 화면에서 제2회차를 열 수 있어요.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '열기 취소' })).not.toBeInTheDocument()
  })
})

describe('새 회차를 열 때가 아니면', () => {
  it('아직 이벤트를 열지 않았으면 최종 확인으로 보낸다', async () => {
    show(createInitialState())
    expect(screen.getByText('아직 이벤트를 열지 않았어요. 제1회차는 최종 확인에서 열어 주세요.')).toBeInTheDocument()
    await follow('최종 확인으로 가기')
    expect(title()).toBe('최종 확인과 이벤트 열기')
  })

  it('회차가 열린 동안 상품 고치기 주소로 들어와도 상품을 고칠 수 없다', () => {
    show(openEvent(), '/owner/round?edit')
    expect(title()).toBe('새 회차 열기')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })
})
