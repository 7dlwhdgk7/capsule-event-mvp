// 볼러마다 남자·여자·프로를 고르면 앱이 팀의 달성 점수를 계산한다 [확정 2026-12-24] (B-16)
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../App'
import { SHEET_SCORE_RULES } from '../data/sheetRules'
import { acceptEntry, addEntry, drawForEntry, judgeAndStart } from '../domain/entry'
import type { AppState, ScoreRules } from '../domain/types'
import { STORAGE_KEY, saveState } from '../storage/store'
import { PRIZES_500, pickFirst } from '../../tests/fixtures/capsule'
import { SETUP, openEvent } from '../../tests/fixtures/entry'

beforeEach(() => localStorage.clear())

const withRules = (part: Partial<ScoreRules> = {}): AppState =>
  openEvent(PRIZES_500, { ...SETUP, scoreGuide: '2게임 합계', scoreRules: { ...SHEET_SCORE_RULES, ...part } })
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const show = async (people: number, state: AppState = withRules()) => {
  expect(saveState(state)).toBe(true)
  const view = render(
    <StrictMode>
      <MemoryRouter initialEntries={['/join']}>
        <AppRoutes />
      </MemoryRouter>
    </StrictMode>,
  )
  await press('확인했어요')
  await press(`${people}명`)
  return view
}
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const status = () => screen.getByRole('status').textContent
const bowler = (n: number) => screen.getAllByRole('radiogroup')[n - 1]
const options = (n: number) => within(bowler(n)).getAllByRole('radio').map((r) => r.closest('label')!.textContent)
const choose = (n: number, name: string) => userEvent.click(within(bowler(n)).getByRole('radio', { name: new RegExp(`^${name}`) }))
const chosen = (n: number) => within(bowler(n)).queryByRole('radio', { checked: true })?.closest('label')?.textContent
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!) as AppState
const skipMissions = async (people: number) => {
  for (let i = 0; i < people; i++) await press('고르지 않고 넘어가기')
}

describe('볼러 구분 고르기', () => {
  it('인원만큼 칸이 나오고, 모두 고르면 막대에 팀의 점수와 셈이 나온다', async () => {
    await show(2)
    expect(title()).toBe('볼러마다 점수를 정할게요')
    expect(screen.getAllByRole('radiogroup').map((g) => g.getAttribute('aria-label'))).toEqual(['볼러 1 구분', '볼러 2 구분'])
    expect(options(1)).toEqual(['남자 350점', '여자 320점', '프로 남자 410점', '프로 여자 400점'])
    expect(status()).toBe('2명 중 0명 골랐어요.')
    await choose(1, '남자')
    expect(status()).toBe('2명 중 1명 골랐어요.')
    await choose(2, '여자')
    expect(status()).toBe(
      '2게임 합계 670점 이상팀 합계예요. 남자 350점 × 1명 + 여자 320점 × 1명여자 볼러는 핸디 30점을 이미 뺀 점수예요.',
    )
  })

  it('다 고르지 않으면 넘어가지 않고, 빠진 볼러의 칸으로 데려간다', async () => {
    await show(3)
    await choose(1, '여자')
    await press('다음')
    expect(title()).toBe('볼러마다 점수를 정할게요')
    expect(status()).toBe('3명 중 1명 골랐어요.볼러 2 칸에서 하나를 눌러 주세요.')
    expect(within(bowler(2)).getAllByRole('radio')[0]).toHaveFocus()
    await choose(2, '남자')
    expect(status()).toBe('3명 중 2명 골랐어요.')
  })

  it('혼자면 볼러 번호 없이 묻고, 팀 합계라고 하지 않는다', async () => {
    await show(1)
    expect(title()).toBe('달성 점수를 정할게요')
    expect(screen.queryByRole('heading', { name: '볼러 1' })).not.toBeInTheDocument()
    expect(bowler(1)).toHaveAccessibleName('볼러 구분')
    await press('다음')
    expect(status()).toBe('하나를 골라 주세요.하나를 먼저 골라 주세요.')
    await choose(1, '프로 남자')
    expect(status()).toBe('2게임 합계 410점 이상프로 남자 점수예요.')
  })

  it('핸디와 프로 점수를 쓰지 않는 이벤트면 묻지 않고 미션으로 간다', async () => {
    await show(2, withRules({ womanHandicap: 0, proMan: 0, proWoman: 0 }))
    expect(title()).toBe('볼러 1 / 2명')
  })

  it('프로 점수만 쓰지 않으면 남자와 여자만 나온다', async () => {
    await show(1, withRules({ proMan: 0, proWoman: 0 }))
    expect(options(1)).toEqual(['남자 350점', '여자 320점'])
  })

  it('이전으로 돌아가도 고른 것이 남고, 인원을 늘리면 새 볼러만 비어 있다', async () => {
    await show(2)
    await choose(1, '여자')
    await choose(2, '남자')
    await press('다음')
    expect(title()).toBe('볼러 1 / 2명')
    await press('이전')
    expect([chosen(1), chosen(2)]).toEqual(['여자 320점', '남자 350점'])
    await press('이전')
    expect(title()).toBe('몇 명이 함께 도전하나요?')
    await press('3명')
    expect([chosen(1), chosen(2), chosen(3)]).toEqual(['여자 320점', '남자 350점', undefined])
  })
})

describe('번호를 받기 전에 고치기', () => {
  const cards = () => within(screen.getByRole('list', { name: '고른 미션' })).getAllByRole('heading').map((h) => h.textContent)

  it('확인 화면에 볼러마다 고른 구분이 보이고, 고치면 바로 확인 화면으로 돌아온다', async () => {
    await show(2)
    await choose(1, '남자')
    await choose(2, '남자')
    await press('다음')
    await skipMissions(2)
    expect(cards()).toEqual(['볼러 1 남자', '볼러 2 남자'])
    expect(screen.getByText(/^달성 점수와 고른 미션이 맞는지 봐 주세요/)).toHaveTextContent('번호를 받으면 바꿀 수 없어요.')

    await press('점수 고치기')
    expect(title()).toBe('볼러마다 점수를 정할게요')
    expect(screen.queryByRole('button', { name: '이전' })).not.toBeInTheDocument()
    await choose(2, '여자')
    await press('고른 내용 확인')
    expect(title()).toBe('이대로 번호를 받을까요?')
    expect(cards()).toEqual(['볼러 1 남자', '볼러 2 여자'])
    await press('번호 받기')
    expect(cards()).toEqual(['볼러 1 남자', '볼러 2 여자'])
    expect(saved().entries[0].players.map((p) => p.kind)).toEqual(['man', 'woman'])
  })

  it('미리 고를 미션이 없어도, 번호를 받으면 점수를 바꿀 수 없다고 알린다', async () => {
    const state = withRules()
    await show(1, { ...state, setup: { ...state.setup, missions: [] } })
    await choose(1, '프로 여자')
    await press('다음')
    expect(screen.getByText(/^달성 점수가 맞는지 봐 주세요/)).toHaveTextContent('번호를 받으면 바꿀 수 없어요.')
    const rules = screen.getByRole('region', { name: '우리 팀 규칙' })
    expect(rules).toHaveTextContent('2게임 합계 400점 이상프로 여자 점수예요.')
    expect(rules).not.toHaveTextContent('번호를 받을 때 정해진')
  })

  it('구분을 묻지 않는 이벤트에는 점수 고치기가 없다', async () => {
    await show(1, withRules({ womanHandicap: 0, proMan: 0, proWoman: 0 }))
    await skipMissions(1)
    expect(title()).toBe('이대로 번호를 받을까요?')
    expect(screen.queryByRole('button', { name: '점수 고치기' })).not.toBeInTheDocument()
  })
})

describe('팀의 달성 점수', () => {
  it('확인 화면과 번호 화면에 같은 점수가 나오고, 구분이 번호와 함께 저장된다', async () => {
    const view = await show(2)
    await choose(1, '남자')
    await choose(2, '여자')
    await press('다음')
    await skipMissions(2)
    expect(screen.getByRole('region', { name: '우리 팀 규칙' })).toHaveTextContent('2게임 합계 670점 이상')
    expect(screen.getByRole('region', { name: '우리 팀 규칙' })).toHaveTextContent('달성 점수 이상이면 4장')
    await press('번호 받기')
    expect(title()).toBe('우리 팀 번호 1번')
    expect(screen.getByRole('region', { name: '우리 팀 달성 점수' })).toHaveTextContent('2게임 합계 670점 이상')
    expect(saved().entries[0].players.map((p) => p.kind)).toEqual(['man', 'woman'])
    // 이름과 연락처는 저장하지 않는다
    expect(Object.keys(saved().entries[0].players[0]).sort()).toEqual(['kind', 'picks', 'succeeded'])
    view.unmount()
  })

  it('1등이 나온 뒤에 온 팀은 오른 점수로, 받은 번호의 점수는 그대로다', async () => {
    const now = new Date().toISOString()
    let state = addEntry(withRules(), [[]], now, ['man'])!
    state = judgeAndStart(acceptEntry(state, 1)!, 1, { passed: true, succeeded: [[]], teamSucceeded: [] })!
    state = drawForEntry(state, now, pickFirst)!
    // 남은 한 장은 나중에. 볼러 화면은 도전할 수 있는 상태로 둔다
    state = { ...state, entries: state.entries.map((e) => ({ ...e, status: 'ready' })) }
    await show(1, state)
    expect(options(1)).toEqual(['남자 355점', '여자 325점', '프로 남자 410점', '프로 여자 400점'])
    await choose(1, '남자')
    await press('다음')
    await skipMissions(1)
    await press('번호 받기')
    expect(screen.getByRole('region', { name: '우리 팀 달성 점수' })).toHaveTextContent(
      '2게임 합계 355점 이상남자 점수예요.번호를 받을 때 정해진 점수예요. 그 뒤에 1등이 나와도 바뀌지 않아요.',
    )
    expect(saved().entries.map((e) => e.raised)).toEqual([undefined, 5])
    act(() => undefined)
  })
})
