// 볼러마다 남자·여자를 누르고 프로면 체크하면, 앱이 팀의 달성 점수를 자동으로 더한다 [확정 2026-12-26] (B-16)
import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SHEET_SCORE_RULES } from '../data/sheetRules'
import { SECOND_PRESS_MS } from '../components/press'
import { closeJoin, reopenJoin } from '../domain/closing'
import { acceptEntry, addEntry, drawForEntry, judgeAndStart } from '../domain/entry'
import type { AppState, ScoreRules } from '../domain/types'
import { STORAGE_KEY, saveState } from '../storage/store'
import { PRIZES_500, pickFirst } from '../../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../../tests/fixtures/entry'
import { openWindow, sync } from '../../tests/windows'

beforeEach(() => localStorage.clear())

const withRules = (part: Partial<ScoreRules> = {}): AppState =>
  openEvent(PRIZES_500, { ...SETUP, scoreGuide: '2게임 합계', scoreRules: { ...SHEET_SCORE_RULES, ...part } })
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const show = async (people: number, state: AppState = withRules()) => {
  expect(saveState(state)).toBe(true)
  const view = openWindow('/join')
  await press('확인했어요')
  await press(`${people}명`)
  return view
}
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const status = () => screen.getByRole('status').textContent
const TITLE = '볼러 정보를 선택해 주세요'
const bowler = (n: number) => screen.getAllByRole('radiogroup')[n - 1]
const row = (n: number) => bowler(n).closest('li')!
/** 한 줄에서 누를 수 있는 것. 보이는 글자 그대로 */
const options = (n: number) => [...row(n).querySelectorAll('label')].map((label) => label.textContent)
const pro = (n: number) => within(row(n)).getByRole('checkbox', { name: /프로$/ })
/** '남자', '여자', '프로 남자', '프로 여자' */
const choose = async (n: number, name: string) => {
  await userEvent.click(within(bowler(n)).getByRole('radio', { name: name.replace('프로 ', '') }))
  if (name.startsWith('프로 ')) await userEvent.click(pro(n))
}
const chosen = (n: number) =>
  [...row(n).querySelectorAll('label')].filter((label) => label.querySelector('input')!.checked).map((label) => label.textContent)
/** 누른 시각은 멈춰 있는 시계(src/test-setup.ts)로 적히므로, 기다리는 대신 시계를 돌린다 */
const wait = (ms: number) => void vi.setSystemTime(Date.now() + ms)
/** 두 번 누르기로 보지 않을 만큼 기다린다 */
const calm = () => wait(SECOND_PRESS_MS + 50)
/** 막대의 점수 아래, 목록 밑에 적는 셈 */
const sum = () => document.querySelector('.kind-sum')?.textContent
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!) as AppState
/** 운영자용 창에서 한 일이 저장되고, 이 창에 전해진다 */
const byStaff = (change: (state: AppState) => AppState | null) => {
  expect(saveState(change(saved())!)).toBe(true)
  sync()
}
const skipMissions = async (people: number) => {
  for (let i = 0; i < people; i++) await press('고르지 않고 넘어가기')
}

describe('볼러 구분 고르기', () => {
  it('인원만큼 줄이 나오고, 고를 때마다 점수가 더해지고, 모두 고르면 막대에 팀의 점수와 셈이 나온다', async () => {
    await show(2)
    expect(title()).toBe(TITLE)
    expect(screen.getAllByRole('radiogroup').map((g) => g.getAttribute('aria-label'))).toEqual(['볼러 1 성별', '볼러 2 성별'])
    // 버튼에는 점수를 적지 않는다. 점수를 직접 고르는 것처럼 읽히지 않게
    expect(options(1)).toEqual(['남자', '여자', '프로'])
    expect(status()).toBe('2명 중 0명 골랐어요.')
    await choose(1, '남자')
    expect(status()).toBe('2명 중 1명 골랐어요. 지금까지 350점')
    expect(sum()).toBeUndefined()
    await choose(2, '여자')
    expect(status()).toBe('2게임 합계 670점 이상')
    expect(sum()).toBe('팀 합계예요. 남자 350점 × 1명 + 여자 320점 × 1명여자 볼러는 핸디 30점을 이미 뺀 점수예요.')
  })

  it('프로를 체크하면 프로 점수로 바뀌고, 풀면 돌아온다. 남자·여자보다 먼저 체크해도 남아 있다', async () => {
    await show(2)
    await userEvent.click(pro(2))
    expect(pro(1)).toHaveAccessibleName('볼러 1 프로')
    expect(status()).toBe('2명 중 0명 골랐어요.')
    await choose(2, '여자')
    expect(status()).toBe('2명 중 1명 골랐어요. 지금까지 400점')
    await choose(1, '프로 남자')
    expect(status()).toBe('2게임 합계 810점 이상')
    expect(sum()).toBe('팀 합계예요. 프로 남자 410점 × 1명 + 프로 여자 400점 × 1명')
    calm()
    await userEvent.click(pro(1))
    expect(status()).toBe('2게임 합계 750점 이상')
    expect(sum()).toBe('팀 합계예요. 남자 350점 × 1명 + 프로 여자 400점 × 1명')
  })

  it('프로를 세 번 이어서 두드려도 체크가 남는다', async () => {
    await show(1)
    for (let i = 0; i < 3; i++) {
      await userEvent.click(pro(1))
      // 누름 사이는 짧고, 첫 누름부터 재면 두 번 누르기로 보는 시간을 넘는다
      wait(SECOND_PRESS_MS * 0.6)
    }
    expect(chosen(1)).toEqual(['프로'])
  })

  it('프로를 두 번 빨리 눌러도 체크가 남고, 다른 볼러의 프로는 바로 누를 수 있다', async () => {
    await show(2)
    await userEvent.click(pro(1))
    await userEvent.click(pro(1))
    await userEvent.click(pro(2))
    expect([chosen(1), chosen(2)]).toEqual([['프로'], ['프로']])
  })

  it('인원 버튼을 두 번 빨리 눌러도 새로 나온 줄이 골라지지 않는다', async () => {
    await show(1)
    await press('이전')
    const at = { clientX: 300, clientY: 350 }
    fireEvent.click(screen.getByRole('button', { name: '3명' }), { ...at, detail: 1 })
    fireEvent.click(row(1).querySelectorAll('label')[2], { ...at, detail: 1 })
    fireEvent.click(row(1).querySelectorAll('label')[0], { ...at, detail: 2 })
    expect([chosen(1), chosen(2), chosen(3)]).toEqual([[], [], []])
  })

  it('프로만 체크하고 남자·여자를 고르지 않으면 넘어가지 않는다', async () => {
    await show(2)
    await choose(1, '남자')
    await userEvent.click(pro(2))
    await press('다음')
    expect(title()).toBe(TITLE)
    expect(status()).toBe('2명 중 1명 골랐어요. 지금까지 350점볼러 2의 남자나 여자를 눌러 주세요.')
  })

  it('다 고르지 않으면 넘어가지 않고, 빠진 볼러의 칸으로 데려간다', async () => {
    await show(3)
    await choose(1, '여자')
    await press('다음')
    expect(title()).toBe(TITLE)
    expect(status()).toBe('3명 중 1명 골랐어요. 지금까지 320점볼러 2의 남자나 여자를 눌러 주세요.')
    expect(within(bowler(2)).getAllByRole('radio')[0]).toHaveFocus()
    await choose(2, '남자')
    expect(status()).toBe('3명 중 2명 골랐어요. 지금까지 670점')
  })

  it('혼자면 볼러 번호 없이 묻고, 팀 합계라고 하지 않는다', async () => {
    await show(1)
    expect(title()).toBe(TITLE)
    expect(screen.queryByRole('heading', { name: '볼러 1' })).not.toBeInTheDocument()
    expect(bowler(1)).toHaveAccessibleName('볼러 성별')
    expect(pro(1)).toHaveAccessibleName('프로')
    await press('다음')
    expect(status()).toBe('남자나 여자를 골라 주세요.남자나 여자를 먼저 눌러 주세요.')
    await choose(1, '프로 남자')
    expect(status()).toBe('2게임 합계 410점 이상')
    expect(sum()).toBe('프로 남자 점수예요.')
  })

  it('핸디와 프로 점수를 쓰지 않는 이벤트면 묻지 않고 미션으로 간다', async () => {
    await show(2, withRules({ womanHandicap: 0, proMan: 0, proWoman: 0 }))
    expect(title()).toBe('볼러 1 / 2명')
  })

  it('프로 점수만 쓰지 않으면 남자와 여자만 나온다', async () => {
    await show(1, withRules({ proMan: 0, proWoman: 0 }))
    expect(options(1)).toEqual(['남자', '여자'])
  })

  it('프로 점수가 남자에게만 있으면, 여자를 골랐을 때 프로 체크가 없고 여자 점수로 센다', async () => {
    await show(1, withRules({ proWoman: 0 }))
    await choose(1, '프로 남자')
    expect(status()).toBe('2게임 합계 410점 이상')
    expect(sum()).toBe('프로 남자 점수예요.')
    await choose(1, '여자')
    expect(options(1)).toEqual(['남자', '여자'])
    expect(status()).toBe('2게임 합계 320점 이상')
    expect(sum()).toMatch(/^여자 점수예요\./)
  })

  it('이전으로 돌아가도 고른 것이 남고, 인원을 늘리면 새 볼러만 비어 있다', async () => {
    await show(2)
    await choose(1, '여자')
    await choose(2, '프로 남자')
    await press('다음')
    expect(title()).toBe('볼러 1 / 2명')
    await press('이전')
    expect([chosen(1), chosen(2)]).toEqual([['여자'], ['남자', '프로']])
    await press('이전')
    expect(title()).toBe('몇 명이 함께 도전하나요?')
    await press('3명')
    expect([chosen(1), chosen(2), chosen(3)]).toEqual([['여자'], ['남자', '프로'], []])
  })

  it('고르는 중에 새 도전을 마감했다가 다시 받으면, 앞 팀이 고른 구분이 남아 있지 않다', async () => {
    await show(2)
    await choose(1, '프로 남자')
    await choose(2, '여자')
    byStaff((s) => closeJoin(s, NOW))
    expect(title()).toBe('미션 고르기')
    expect(screen.getByText(/^오늘 도전은 끝났어요/)).toBeInTheDocument()
    byStaff(reopenJoin)
    await press('확인했어요')
    await press('2명')
    expect(title()).toBe(TITLE)
    expect([chosen(1), chosen(2)]).toEqual([[], []])
    expect(status()).toBe('2명 중 0명 골랐어요.')
  })
})

describe('신청하기 전에 고치기', () => {
  const cards = () => within(screen.getByRole('list', { name: '고른 미션' })).getAllByRole('heading').map((h) => h.textContent)

  it('확인 화면에 볼러마다 고른 구분이 보이고, 고치면 바로 확인 화면으로 돌아온다', async () => {
    await show(2)
    await choose(1, '남자')
    await choose(2, '남자')
    await press('다음')
    await skipMissions(2)
    expect(cards()).toEqual(['볼러 1 남자', '볼러 2 남자'])
    expect(screen.getByText(/^달성 점수와 고른 미션이 맞는지 봐 주세요/)).toHaveTextContent('신청하면 바꿀 수 없어요.')

    await press('볼러 정보 고치기')
    expect(title()).toBe(TITLE)
    expect(screen.queryByRole('button', { name: '이전' })).not.toBeInTheDocument()
    await choose(2, '여자')
    await press('고른 내용 확인')
    expect(title()).toBe('이대로 신청할까요?')
    expect(cards()).toEqual(['볼러 1 남자', '볼러 2 여자'])
    await press('신청하기')
    expect(saved().entries[0].players.map((p) => p.kind)).toEqual(['man', 'woman'])
  })

  it('미리 고를 미션이 없어도, 신청하면 점수를 바꿀 수 없다고 알린다', async () => {
    const state = withRules()
    await show(1, { ...state, setup: { ...state.setup, missions: [] } })
    await choose(1, '프로 여자')
    await press('다음')
    expect(screen.getByText(/^달성 점수가 맞는지 봐 주세요/)).toHaveTextContent('신청하면 바꿀 수 없어요.')
    const rules = screen.getByRole('region', { name: '우리 팀 규칙' })
    expect(rules).toHaveTextContent('2게임 합계 400점 이상프로 여자 점수예요.')
    expect(rules).not.toHaveTextContent('신청할 때 정해진')
  })

  it('구분을 묻지 않는 이벤트에는 볼러 정보 고치기가 없다', async () => {
    await show(1, withRules({ womanHandicap: 0, proMan: 0, proWoman: 0 }))
    await skipMissions(1)
    expect(title()).toBe('이대로 신청할까요?')
    expect(screen.queryByRole('button', { name: '볼러 정보 고치기' })).not.toBeInTheDocument()
  })
})

describe('팀의 달성 점수', () => {
  /** 신청한 화면과 접수된 화면에 적힌 점수 */
  const scoreOnApplied = () => screen.getByRole('region', { name: /^달성 점수/ }).querySelector('dd')!.textContent

  it('확인 화면, 신청한 화면, 접수된 화면에 같은 점수가 나오고, 구분이 신청과 함께 저장된다', async () => {
    const view = await show(2)
    await choose(1, '남자')
    await choose(2, '여자')
    await press('다음')
    await skipMissions(2)
    expect(screen.getByRole('region', { name: '우리 팀 규칙' })).toHaveTextContent('2게임 합계 670점 이상')
    expect(screen.getByRole('region', { name: '우리 팀 규칙' })).toHaveTextContent('달성 점수 이상이면 4장')
    await press('신청하기')
    expect(title()).toBe('신청했어요 2명 · 오후 6:10')
    expect(scoreOnApplied()).toBe('2게임 합계 670점 이상')
    expect(saved().entries[0].players.map((p) => p.kind)).toEqual(['man', 'woman'])
    // 이름과 연락처는 저장하지 않는다
    expect(Object.keys(saved().entries[0].players[0]).sort()).toEqual(['kind', 'picks', 'succeeded'])
    byStaff((s) => acceptEntry(s, 1, 11))
    expect(title()).toBe('11번 레인 접수됐어요')
    expect(scoreOnApplied()).toBe('2게임 합계 670점 이상')
    view.unmount()
  })

  it('프로로 체크한 볼러는 프로로 저장되고, 신청한 화면의 점수도 프로 점수다', async () => {
    await show(2)
    await choose(1, '프로 남자')
    await choose(2, '프로 여자')
    await press('다음')
    await skipMissions(2)
    await press('신청하기')
    expect(scoreOnApplied()).toBe('2게임 합계 810점 이상')
    expect(saved().entries[0].players.map((p) => p.kind)).toEqual(['pro-man', 'pro-woman'])
  })

  it('1등이 나온 뒤에 온 팀은 오른 점수로, 먼저 신청한 팀의 점수는 그대로다', async () => {
    const now = new Date().toISOString()
    let state = addEntry(withRules(), [[]], now, ['man'])!
    state = judgeAndStart(acceptEntry(state, 1, 11)!, 1, { passed: true, succeeded: [[]], teamSucceeded: [] })!
    state = drawForEntry(state, now, pickFirst)!
    // 남은 한 장은 나중에. 볼러 화면은 도전할 수 있는 상태로 둔다
    state = { ...state, entries: state.entries.map((e) => ({ ...e, status: 'ready' })) }
    const view = await show(2, state)
    await choose(1, '남자')
    expect(status()).toBe('2명 중 1명 골랐어요. 지금까지 355점')
    await choose(2, '여자')
    expect(status()).toBe('2게임 합계 680점 이상')
    expect(sum()).toMatch(/^팀 합계예요\. 남자 355점 × 1명 \+ 여자 325점 × 1명/)
    view.unmount()

    await show(1, state)
    await choose(1, '남자')
    expect(status()).toBe('2게임 합계 355점 이상')
    await press('다음')
    await skipMissions(1)
    await press('신청하기')
    // 셈과 점수가 굳는 때는 적지 않는다. 굳는 때는 도전 전 규칙에 있다 [확정 2026-12-29]
    expect(scoreOnApplied()).toBe('2게임 합계 355점 이상')
    expect(saved().entries.map((e) => e.raised)).toEqual([undefined, 5])
    act(() => undefined)
  })
})
