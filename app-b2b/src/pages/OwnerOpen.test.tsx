// Task 7 완료 확인: 최종 확인과 이벤트 열기 (B-03 열기), 열기 취소, 연습 기록 지우기
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EXAMPLE_PRIZES } from '../data/examplePrizes'
import { acceptEntry, addEntry, drawForEntry, judgeEntry, pauseEvent, startDrawing } from '../domain/entry'
import { cancelOpen, clearRecords, openNextRound } from '../domain/event'
import type { AppState, Mission } from '../domain/types'
import { createInitialState, loadState, saveState } from '../storage/store'
import { NOW, openEvent } from '../../tests/fixtures/entry'
import { lookAt, openWindow } from '../../tests/windows'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

const openAt = openWindow
const startWith = (state: AppState) => {
  saveState(state)
  return openAt('/owner/open')
}
/** 예시 상품 18종 500개와 시트 값, 레인 수로 준비한 상태 */
const READY: AppState = {
  ...createInitialState(),
  prizes: [...EXAMPLE_PRIZES],
  setup: { ...createInitialState().setup, lanes: 24 },
}
const saved = () => {
  const result = loadState()
  if (result.kind !== 'ok') throw new Error('저장된 기록을 읽을 수 있어야 합니다')
  return result.state
}
const button = (name: string) => screen.getByRole('button', { name })
const press = (name: string) => userEvent.click(button(name))
const link = (name: string) => screen.getByRole('link', { name })
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const card = (name: string) => screen.getByRole('region', { name })
const dialog = (name: string) => screen.getByRole('dialog', { name })
const OPEN = '이벤트 열기'
const CHECK = '준비한 상품 수량이 맞나요?'

/** 11번 레인 팀이 달성 점수를 넘고 뽑기를 시작한 상태. draws 만큼 뽑았다 */
const withTeam = (state: AppState, draws = 0) => {
  const joined = acceptEntry(addEntry(state, [[]], NOW)!, 1, 11)!
  let next = startDrawing(judgeEntry(joined, 1, { passed: true, succeeded: [[]], teamSucceeded: [] })!, 1)!
  for (let i = 0; i < draws; i++) next = drawForEntry(next, NOW, () => 0.99)!
  return next
}

describe('세 묶음 요약 [확정 2026-12-17]', () => {
  it('상품(등급별 수량·확률), 이벤트 내용, 켠 미션을 묶음으로 보여 준다', () => {
    startWith(READY)
    expect(title()).toBe('최종 확인과 이벤트 열기')

    const prizes = card('상품')
    expect(prizes).toHaveTextContent('18종 · 캡슐 500개')
    expect(within(prizes).getByRole('group', { name: '1등' })).toHaveTextContent('11개 · 첫 뽑기 확률 2.2%')
    expect(within(prizes).getByText('지정볼').parentElement).toHaveTextContent('지정볼7개')

    const setup = card('이벤트 내용')
    expect(setup).toHaveTextContent('이벤트 이름캡슐 이벤트')
    expect(setup).toHaveTextContent('레인 수24개')
    expect(setup).toHaveTextContent('2게임 합계 1인당 350점 이상')
    expect(setup).toHaveTextContent('2명 700점 · 3명 1,050점 · 4명 1,400점')
    expect(setup).toHaveTextContent('달성 점수 이상이면 1인당 2장')
    expect(setup).toHaveTextContent('고를 수 있는 사이드 미션1인당 3개')

    expect(card('미션')).toHaveTextContent('0개 · 사이드 0 · 히든 0')
    expect(card('미션')).toHaveTextContent('켠 미션이 없어요. 미션 없이도 열 수 있어요.')
    expect(screen.getByText('열면 이번 회차의 상품과 수량을 바꿀 수 없어요. 아무도 뽑기 전에는 열기를 취소할 수 있어요.')).toBeInTheDocument()
    // 지울 기록이 없으면 기록 지우기도 없다
    expect(screen.queryByRole('button', { name: '연습 기록 지우기' })).not.toBeInTheDocument()
    expect(button(OPEN)).not.toHaveAccessibleDescription()
  })

  it('켠 미션은 칸별로 이름이 보인다', () => {
    const mission = (id: string, name: string, kind: Mission['kind']): Mission => ({
      id,
      name,
      meaning: '',
      level: '보통',
      kind,
    })
    startWith({ ...READY, setup: { ...READY.setup, missions: [mission('a', '9/X', 'personal'), mission('b', '1 1', 'personal'), mission('d', '퍼펙트', 'solo'), mission('c', '2인 480점 이상', 'team')] } })
    const missions = card('미션')
    expect(missions).toHaveTextContent('4개 · 사이드 2 · 히든 2')
    expect(within(missions).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '9/X',
      '1 1',
      '퍼펙트',
      '2인 480점 이상',
    ])
  })

  it('묶음의 고치기를 누르면 그 화면으로 간다', async () => {
    const view = startWith(READY)
    await userEvent.click(link('상품 고치기'))
    expect(title()).toBe('상품 입력')
    view.unmount()
    openAt('/owner/open')
    await userEvent.click(link('미션 고치기'))
    expect(title()).toBe('미션·달성 점수')
  })

  it('최종 확인에서 상품을 고치러 갔으면 바로 돌아와 고친 수량을 보여 준다 [확정 2026-12-29]', async () => {
    // 켠 미션이 없어도, 신청한 팀이 남아 있어도 온 자리로 돌아간다
    for (const state of [READY, cancelOpen(withTeam(openEvent()))!]) {
      const view = startWith(state)
      await userEvent.click(link('상품 고치기'))
      const quantity = screen.getAllByRole('textbox', { name: /수량/ })[0]
      await userEvent.clear(quantity)
      await userEvent.type(quantity, '3')
      await press('최종 확인하기')
      expect(title()).toBe('최종 확인과 이벤트 열기')
      expect(card('상품')).toHaveTextContent('18종 · 캡슐 501개')
      view.unmount()
    }
  })

  it('최종 확인에서 미션을 고치러 갔으면 상품이 아직이어도 온 자리로 돌아간다', async () => {
    startWith({ ...cancelOpen(withTeam(openEvent()))!, prizes: [] })
    await userEvent.click(link('미션 고치기'))
    await press('최종 확인하기')
    expect(title()).toBe('최종 확인과 이벤트 열기')
  })

  it('이용 안내는 줄 수와 참가비가 적힌 첫 줄을 보여 주고, 비웠으면 없다고 한다', () => {
    const view = startWith(READY)
    expect(card('이벤트 내용')).toHaveTextContent('이용 안내7줄참가비는 1조(2게임)당 6,000원이에요. 게임비는 따로 내요.')
    view.unmount()
    startWith({ ...READY, setup: { ...READY.setup, notice: ' \n ' } })
    expect(card('이벤트 내용')).toHaveTextContent(/이용 안내없어요$/)
  })
})

describe('이벤트 열기', () => {
  it('확인 창에서 열면 직원 화면으로 가고, 볼러용 화면에는 이벤트 이름이, 누르면 제1회차 500/500이 보이고, 상품 입력은 볼 수만 있다', async () => {
    const view = startWith(READY)
    await press(OPEN)
    const check = dialog(CHECK)
    expect(within(check).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '1등 11개',
      '2등 18개',
      '3등 154개',
      '4등 317개',
      '모두 500개',
    ])
    expect(check).toHaveTextContent('한 명이라도 뽑으면 수량을 바꿀 수 없어요.')
    // 하는 일이 위, 닫기가 맨 아래
    expect(within(check).getAllByRole('button').map((b) => b.textContent)).toEqual([OPEN, '닫기'])
    expect(saved().status).toBe('preparing')

    await userEvent.click(within(check).getByRole('button', { name: OPEN }))
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText('이벤트를 열었어요. 볼러용 화면에서 바로 도전할 수 있어요.')).toHaveAttribute('role', 'status')
    lookAt('bowler')
    expect(title()).toBe(READY.setup.name)
    await press('도전하기')
    expect(screen.getByText(/^제1회차 남은 캡슐/)).toHaveTextContent('제1회차 남은 캡슐 500/500개')
    expect(saved()).toMatchObject({ status: 'open', box: { round: 1 }, prizes: READY.prizes, setup: READY.setup })

    view.unmount()
    openAt('/owner/box')
    expect(screen.queryAllByRole('textbox')).toEqual([])
    expect(screen.getByText('제1회차가 열려 있어 상품과 수량은 볼 수만 있어요.')).toBeInTheDocument()
  })

  it('확인 창은 넣지 않은 등급을 빼고, 천 단위로 끊어 적는다', async () => {
    startWith({
      ...READY,
      prizes: [
        { id: 'a', name: '최신형볼', grade: 1, quantity: 1 },
        { id: 'b', name: '스낵 이용권', grade: 4, quantity: 999 },
      ],
    })
    await press(OPEN)
    expect(within(dialog(CHECK)).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['1등 1개', '4등 999개', '모두 1,000개'])
  })

  it('지운 기록도 신청한 팀도 없으면 연습으로 열어 봐도 된다고 알린다. 하나라도 있으면 말하지 않는다', async () => {
    const PRACTICE = '연습으로 열어 봐도 돼요. 연습 기록은 지우고 다시 열 수 있어요.'
    let view = startWith(READY)
    await press(OPEN)
    expect(dialog(CHECK)).toHaveTextContent(PRACTICE)
    view.unmount()
    view = startWith(clearRecords(withTeam(openEvent(), 1)))
    await press(OPEN)
    expect(dialog(CHECK)).not.toHaveTextContent('연습으로')
    view.unmount()
    startWith(cancelOpen(withTeam(openEvent()))!)
    await press(OPEN)
    expect(dialog(CHECK)).not.toHaveTextContent('연습으로')
  })

  it('닫기를 누르면 열지 않는다', async () => {
    startWith(READY)
    await press(OPEN)
    await userEvent.click(within(dialog(CHECK)).getByRole('button', { name: '닫기' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(saved()).toEqual(READY)
  })

  it('열기를 두 번 빨리 눌러 두 번째가 확인 창의 버튼에 닿아도 열리지 않는다', () => {
    startWith(READY)
    fireEvent.click(button(OPEN), { detail: 1 })
    fireEvent.click(within(dialog(CHECK)).getByRole('button', { name: OPEN }), { detail: 2 })
    expect(saved().status).toBe('preparing')
    expect(dialog(CHECK)).toBeInTheDocument()
  })

  it('상품이 없으면 이유를 알리고, 열기를 누르면 상품 고치기로 데려간다', async () => {
    startWith(createInitialState())
    expect(card('상품')).toHaveTextContent('아직 상품이 없어요.')
    expect(button(OPEN)).toHaveAccessibleDescription('1등 상품을 넣어야 이벤트를 열 수 있어요.')
    await press(OPEN)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(link('상품 고치기')).toHaveFocus()
    expect(link('상품 고치기')).toHaveAccessibleDescription('1등 상품을 넣어야 이벤트를 열 수 있어요.')
  })

  it('이벤트 이름이 없으면 이벤트 내용 고치기로, 이름이 같은 미션이 있으면 미션 고치기로 데려간다', async () => {
    const view = startWith({ ...READY, setup: { ...READY.setup, name: ' ' } })
    expect(button(OPEN)).toHaveAccessibleDescription('이벤트 이름을 적어 주세요.')
    await press(OPEN)
    expect(link('이벤트 내용 고치기')).toHaveFocus()
    view.unmount()

    const twin = (id: string): Mission => ({ id, name: '9/X', meaning: '', level: '보통', kind: 'personal' })
    startWith({ ...READY, setup: { ...READY.setup, missions: [twin('a'), twin('b')] } })
    expect(button(OPEN)).toHaveAccessibleDescription('이름이 같은 미션이 있어요.')
    await press(OPEN)
    expect(link('미션 고치기')).toHaveFocus()
    expect(link('미션 고치기')).toHaveAccessibleDescription('이름이 같은 미션이 있어요.')
  })

  it('저장하지 못하면 열지 않고 알려 준다', async () => {
    startWith(READY)
    await press(OPEN)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    await userEvent.click(within(dialog(CHECK)).getByRole('button', { name: OPEN }))
    expect(title()).toBe('최종 확인과 이벤트 열기')
    expect(screen.getByRole('status')).toHaveTextContent('저장하지 못해 이벤트를 열지 못했어요.')
    expect(screen.getByRole('alert')).toHaveTextContent('기록을 저장하지 못해')
    vi.restoreAllMocks()
    expect(saved()).toEqual(READY)
  })
})

// 적지 않으면 열 수 없는 것이 [확정]이다. 1부터 99까지인 것과 연 뒤에도 고치는 것은 [제안]
describe('레인 수 [확정 2026-12-30]', () => {
  const withLanes = (lanes: number): AppState => ({ ...READY, setup: { ...READY.setup, lanes } })

  it('적지 않았으면 열 수 없고, 이벤트 내용 고치기로 데려간다. 적고 돌아오면 열 수 있다', async () => {
    const reason = '레인 수를 적어 주세요.'
    startWith(withLanes(0))
    expect(card('이벤트 내용')).toHaveTextContent('레인 수적지 않았어요')
    expect(button(OPEN)).toHaveAccessibleDescription(reason)
    await press(OPEN)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(saved().status).toBe('preparing')
    expect(link('이벤트 내용 고치기')).toHaveFocus()
    expect(link('이벤트 내용 고치기')).toHaveAccessibleDescription(reason)

    await userEvent.click(link('이벤트 내용 고치기'))
    expect(title()).toBe('미션·달성 점수')
    await userEvent.type(screen.getByRole('textbox', { name: '레인 수' }), '24')
    await press('최종 확인하기')
    expect(title()).toBe('최종 확인과 이벤트 열기')
    expect(card('이벤트 내용')).toHaveTextContent('레인 수24개')
    expect(button(OPEN)).not.toHaveAccessibleDescription()
    await press(OPEN)
    await userEvent.click(within(dialog(CHECK)).getByRole('button', { name: OPEN }))
    expect(saved()).toMatchObject({ status: 'open', setup: { lanes: 24 } })
  })

  it('적을 수 있는 수를 넘겼으면 어디까지 되는지 알리고, 고치러 데려간다', async () => {
    const reason = '레인 수는 1부터 99까지 숫자로 적어 주세요.'
    startWith(withLanes(100))
    expect(button(OPEN)).toHaveAccessibleDescription(reason)
    await press(OPEN)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(link('이벤트 내용 고치기')).toHaveFocus()
    expect(link('이벤트 내용 고치기')).toHaveAccessibleDescription(reason)
  })

  it('적을 수 있는 수를 넘겼으면 시작 점수처럼 적은 숫자를 보여 주고, 적지 않았다고 하지 않는다', () => {
    startWith(withLanes(100))
    expect(card('이벤트 내용')).toHaveTextContent('레인 수100개 (쓸 수 없는 수예요)')
    expect(card('이벤트 내용')).not.toHaveTextContent('적지 않았어요')
  })

  it.each<[string, AppState, string]>([
    ['열린', openEvent(), '이벤트가 열려 있어요.'],
    ['멈춘', pauseEvent(openEvent())!, '이벤트가 잠시 멈춰 있어요.'],
  ])('%s 동안에도 레인 수가 보이고, 고칠 수 있다고 알린다', async (_when, state, now) => {
    startWith(state)
    expect(screen.getByText(`${now} 이벤트 내용과 미션은 글자와 레인 수만 고칠 수 있어요.`)).toBeInTheDocument()
    expect(card('이벤트 내용')).toHaveTextContent('레인 수60개')
    await userEvent.click(link('이벤트 내용 고치기'))
    expect(title()).toBe('글자·레인 수 고치기')
    expect(screen.getByRole('textbox', { name: '레인 수' })).toHaveValue('60')
  })
})

describe('열기 취소: 첫 뽑기 전까지만 [확정 2026-12-17]', () => {
  it('아무도 뽑지 않았으면 열기를 취소하고 준비 중으로 돌아간다. 신청한 팀은 남는다', async () => {
    const state = withTeam(openEvent())
    startWith(state)
    expect(card('제1회차 · 진행 중')).toHaveTextContent('남은 캡슐 500 / 500개')
    expect(screen.queryByRole('button', { name: OPEN })).not.toBeInTheDocument()
    await press('열기 취소')
    const check = dialog('열기를 취소할까요?')
    expect(check).toHaveTextContent('신청 기록 1개는 그대로 남아요.')
    await userEvent.click(within(check).getByRole('button', { name: '열기 취소' }))

    expect(saved()).toMatchObject({ status: 'preparing', box: null, prizes: state.prizes })
    expect(saved().entries).toEqual([{ ...state.entries[0], status: 'ready' }])
    expect(screen.getByRole('status')).toHaveTextContent('열기를 취소했어요. 상품을 고친 뒤 다시 열어 주세요.')
    expect(link('상품 고치기')).toHaveFocus()
    expect(button(OPEN)).toBeInTheDocument()
    // 남은 신청이 있으니 기록 지우기는 보인다
    expect(button('연습 기록 지우기')).toBeInTheDocument()
  })

  it('한 명이라도 뽑으면 취소할 수 없고, 상품 묶음은 남은 수량과 지금 확률을 보여 준다', () => {
    startWith(withTeam(openEvent(), 1))
    expect(screen.queryByRole('button', { name: '열기 취소' })).not.toBeInTheDocument()
    expect(screen.getByText(/^뽑기가 시작되어 이번 회차의 상품과 수량은 바꿀 수 없어요/)).toBeInTheDocument()
    expect(card('제1회차 · 진행 중')).toHaveTextContent('남은 캡슐 499 / 500개')
    expect(card('상품')).toHaveTextContent('지금 확률')
    expect(screen.queryByRole('link', { name: '상품 고치기' })).not.toBeInTheDocument()
  })

  it('1등이 모두 나와 새 회차를 기다리면 새 회차 열기로 안내한다', async () => {
    const BALL = { id: 'ball', name: '볼', grade: 1 as const, quantity: 1 }
    const SNACK = { id: 'snack', name: '스낵', grade: 4 as const, quantity: 9 }
    const opened = openEvent([BALL, SNACK])
    startWith({ ...opened, status: 'awaiting-round', box: { ...opened.box!, remaining: { ball: 0, snack: 9 } } })
    expect(card('제1회차 · 새 회차 대기')).toHaveTextContent('1등이 모두 나와 이번 회차가 끝났어요.')
    await userEvent.click(link('새 회차 열기'))
    expect(title()).toBe('새 회차 열기')
  })
})

describe('연습 기록 지우기 [확정 2026-12-17]', () => {
  it('확인 창에서 지우면 신청·뽑기 기록·회차가 지워지고 준비 중으로 돌아간다. 상품과 미션은 남는다', async () => {
    const state = withTeam(openEvent(), 1)
    startWith(state)
    await press('연습 기록 지우기')
    const check = dialog('연습 기록을 지울까요?')
    expect(check).toHaveTextContent(
      '신청 기록 1개와 뽑기 기록 1개를 지우고 준비 중으로 돌아가요. 뽑고 아직 주지 않은 상품 1개도 기록에서 사라져요. 아직 뽑지 않은 뽑기권 1장도 사라져요. 상품과 미션은 그대로 남아요. 이벤트를 새로 열기 전까지는 되돌릴 수 있어요.',
    )
    expect(within(check).getAllByRole('button').map((b) => b.textContent)).toEqual(['기록 지우기', '닫기'])
    await userEvent.click(within(check).getByRole('button', { name: '기록 지우기' }))

    expect(saved()).toEqual({ ...state, status: 'preparing', box: null, entries: [], draws: [], cleared: state })
    expect(screen.getByRole('status')).toHaveTextContent('연습 기록을 지웠어요. 잘못 지웠으면 아래에서 되돌릴 수 있어요.')
    expect(screen.getByRole('status')).toHaveFocus()
    expect(screen.queryByRole('button', { name: '연습 기록 지우기' })).not.toBeInTheDocument()
    // 같은 구성으로 바로 다시 열 수 있다
    expect(button(OPEN)).not.toHaveAccessibleDescription()
  })

  it('닫기를 누르면 지우지 않는다', async () => {
    const state = withTeam(openEvent(), 1)
    startWith(state)
    await press('연습 기록 지우기')
    await userEvent.click(within(dialog('연습 기록을 지울까요?')).getByRole('button', { name: '닫기' }))
    expect(saved()).toEqual(state)
  })
})

describe('지운 기록 되돌리기 [확정 2026-12-22]', () => {
  const RESTORE = '지운 기록 되돌리기'
  const clear = async () => {
    await press('연습 기록 지우기')
    await userEvent.click(within(dialog('연습 기록을 지울까요?')).getByRole('button', { name: '기록 지우기' }))
  }
  const restore = async () => {
    await press(RESTORE)
    await userEvent.click(within(dialog('지운 기록을 되돌릴까요?')).getByRole('button', { name: '되돌리기' }))
  }

  it('지운 뒤 새로고침해도 되돌릴 수 있고, 되돌리면 이벤트가 지우기 전 그대로 이어진다', async () => {
    const state = withTeam(openEvent(), 1)
    const view = startWith(state)
    expect(screen.queryByRole('button', { name: RESTORE })).not.toBeInTheDocument()
    await clear()
    view.unmount()
    startWith(saved())
    expect(card('지운 기록')).toHaveTextContent('신청 기록 1개와 뽑기 기록 1개를 지웠어요. 이벤트를 새로 열기 전까지 되돌릴 수 있어요.')
    await press(RESTORE)
    expect(dialog('지운 기록을 되돌릴까요?')).toHaveTextContent(/신청 기록 1개와 뽑기 기록 1개가 지우기 전 그대로 돌아와요\.되돌리기/)
    await userEvent.click(within(dialog('지운 기록을 되돌릴까요?')).getByRole('button', { name: '되돌리기' }))
    expect(saved().entries).toHaveLength(1)
    expect(saved().draws).toEqual(state.draws)
    expect(saved().box).toEqual(state.box)
    expect(saved()).not.toHaveProperty('cleared')
    expect(screen.getByRole('status')).toHaveTextContent('지운 기록을 되돌렸어요.')
    expect(screen.getByRole('status')).toHaveFocus()
    expect(card('제1회차 · 진행 중')).toHaveTextContent('남은 캡슐 499 / 500개')
    expect(screen.queryByRole('button', { name: RESTORE })).not.toBeInTheDocument()
  })

  it.each<[string, (s: AppState) => Partial<AppState>]>([
    ['상품을', (s) => ({ prizes: s.prizes.slice(1) })],
    ['달성 점수만', (s) => ({ setup: { ...s.setup, basePerPerson: 300 } })],
  ])('지운 뒤 %s 고쳤으면 고친 것도 되돌아간다고 알린다', async (_, change) => {
    const view = startWith(withTeam(openEvent(), 1))
    await clear()
    const cleared = saved()
    view.unmount()
    startWith({ ...cleared, ...change(cleared) })
    await press(RESTORE)
    expect(dialog('지운 기록을 되돌릴까요?')).toHaveTextContent('지운 뒤에 고친 상품, 이벤트 내용, 미션도 지우기 전으로 돌아가요.')
  })

  it('이벤트를 새로 열 때 지운 기록을 더는 되돌릴 수 없다고 알린다. 지운 것이 없으면 말하지 않는다', async () => {
    const view = startWith(READY)
    await press(OPEN)
    expect(dialog(CHECK)).not.toHaveTextContent('되돌릴 수 없어요')
    view.unmount()
    startWith(withTeam(openEvent(), 1))
    await clear()
    await press(OPEN)
    expect(dialog(CHECK)).toHaveTextContent('이벤트를 열면 앞에서 지운 기록은 되돌릴 수 없어요.')
    await userEvent.click(within(dialog(CHECK)).getByRole('button', { name: OPEN }))
    expect(saved().status).toBe('open')
    expect(saved()).not.toHaveProperty('cleared')
  })

  it('저장하지 못하면 되돌리지 않고 알린다', async () => {
    startWith(withTeam(openEvent(), 1))
    await clear()
    const before = saved()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    await restore()
    expect(card('지운 기록')).toHaveTextContent('저장하지 못했어요. 화면 위의 ‘다시 저장하기’를 누른 뒤 다시 해 주세요.')
    vi.restoreAllMocks()
    expect(saved()).toEqual(before)
  })
})

describe('검토 뒤 고친 것', () => {
  it('확인 창을 닫기로 닫으면 창을 연 버튼으로 키보드 위치가 돌아간다', async () => {
    startWith(withTeam(openEvent()))
    await press('열기 취소')
    await userEvent.click(within(dialog('열기를 취소할까요?')).getByRole('button', { name: '닫기' }))
    expect(button('열기 취소')).toHaveFocus()
    await press('연습 기록 지우기')
    await userEvent.click(within(dialog('연습 기록을 지울까요?')).getByRole('button', { name: '닫기' }))
    expect(button('연습 기록 지우기')).toHaveFocus()
  })

  it('열기 확인 창을 닫으면 이벤트 열기 버튼으로 돌아간다', async () => {
    startWith(READY)
    await press(OPEN)
    await userEvent.click(within(dialog(CHECK)).getByRole('button', { name: '닫기' }))
    expect(button(OPEN)).toHaveFocus()
  })

  it('저장하지 못해 열지 못하거나 취소하지 못하면 그 알림으로 키보드 위치를 옮기고, 실패 색으로 보인다', async () => {
    const view = startWith(READY)
    await press(OPEN)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    await userEvent.click(within(dialog(CHECK)).getByRole('button', { name: OPEN }))
    const note = document.getElementById('open-feedback')!
    expect(note).toHaveFocus()
    expect(note).toHaveClass('open-feedback--failed')
    vi.restoreAllMocks()
    view.unmount()
    localStorage.clear()

    startWith(openEvent())
    await press('열기 취소')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    await userEvent.click(within(dialog('열기를 취소할까요?')).getByRole('button', { name: '열기 취소' }))
    expect(document.getElementById('open-feedback')).toHaveFocus()
    expect(screen.getByRole('status')).toHaveTextContent('저장하지 못해 열기를 취소하지 못했어요.')

    // 다시 저장이 되면 알림을 거둔다. 없어진 '다시 저장하기'를 누르라고 하지 않게
    vi.restoreAllMocks()
    await press('다시 저장하기')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('결과 알림 칸은 비어 있어도 화면에 있다 (글이 생기면 읽어 주도록)', async () => {
    startWith(openEvent())
    const note = screen.getByRole('status')
    expect(note).toBeEmptyDOMElement()
    await press('열기 취소')
    await userEvent.click(within(dialog('열기를 취소할까요?')).getByRole('button', { name: '열기 취소' }))
    expect(screen.getByRole('status')).toBe(note)
    expect(note).not.toHaveClass('open-feedback--failed')
  })

  it('닫기를 두 번 빨리 눌러 두 번째가 이벤트 열기에 닿아도 창이 다시 열리지 않는다', () => {
    startWith(READY)
    fireEvent.click(button(OPEN), { detail: 2 })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('이미 준비 중이면 기록 지우기 창은 준비 중으로 돌아간다고 하지 않는다', async () => {
    const BALL = { id: 'ball', name: '볼', grade: 1 as const, quantity: 2 }
    const opened = openEvent([BALL])
    const state = { ...acceptEntry(addEntry(opened, [[]], NOW)!, 1, 11)!, status: 'preparing' as const, box: null }
    startWith(state)
    await press('연습 기록 지우기')
    expect(dialog('연습 기록을 지울까요?')).toHaveTextContent(
      '신청 기록 1개를 지워요. 상품과 미션은 그대로 남아요. 이벤트를 새로 열기 전까지는 되돌릴 수 있어요.',
    )
  })

  it('범위 밖 시작 점수는 적은 숫자를 보여 준다', () => {
    startWith({ ...READY, setup: { ...READY.setup, basePerPerson: 3001 } })
    expect(card('이벤트 내용')).toHaveTextContent('시작 점수1인당 3,001점 (쓸 수 없는 점수예요)')
    expect(card('이벤트 내용')).not.toHaveTextContent('적지 않았어요')
  })

  it('연 뒤 상품 묶음의 합계는 처음 수량이라고 밝힌다', () => {
    startWith(openEvent())
    expect(card('상품')).toHaveTextContent('18종 · 처음 캡슐 500개')
  })

  it('이름을 비운 상품은 이름 없는 상품으로 보인다', () => {
    startWith({ ...READY, prizes: [{ ...READY.prizes[0], name: ' ' }, ...READY.prizes.slice(1)] })
    expect(within(card('상품')).getByText('이름 없는 상품').parentElement).toHaveTextContent('이름 없는 상품2개')
  })

  it('2회차부터는 여기서 취소하지 않고, 아직 뽑지 않았으면 취소하는 화면으로 보낸다', async () => {
    const opened = openEvent()
    const lastBox = { ...opened.box!, remaining: { ...opened.box!.remaining, ...Object.fromEntries(EXAMPLE_PRIZES.filter((p) => p.grade === 1).map((p) => [p.id, 0])) } }
    startWith({ ...opened, box: { ...opened.box!, round: 2 }, lastBox })
    expect(card('제2회차 · 진행 중')).toHaveTextContent('상품이나 수량이 틀렸다면 열기를 취소하고 고칠 수 있어요.')
    expect(card('제2회차 · 진행 중')).not.toHaveTextContent('뽑기가 시작되어')
    expect(screen.queryByRole('button', { name: '열기 취소' })).not.toBeInTheDocument()
    // 이 화면에서 취소하는 것이 아니므로 이름에 넣지 않는다
    expect(title()).toBe('연 내용 보기·연습 기록 지우기')
    await userEvent.click(link('열기 취소하러 가기'))
    expect(title()).toBe('새 회차 열기 취소')
    expect(button('열기 취소')).toBeInTheDocument()
  })

  it('2회차에서 한 장이라도 뽑았으면 뽑기가 시작되어 바꿀 수 없다고 한다', () => {
    const opened = openEvent()
    const remaining = { ...opened.box!.remaining, ...Object.fromEntries(EXAMPLE_PRIZES.filter((p) => p.grade === 1).map((p) => [p.id, 0])) }
    startWith(withTeam(openNextRound({ ...opened, status: 'awaiting-round', box: { ...opened.box!, remaining } })!, 1))
    expect(card('제2회차 · 진행 중')).toHaveTextContent('뽑기가 시작되어 이번 회차의 상품과 수량은 바꿀 수 없어요.')
    expect(screen.queryByRole('link', { name: '열기 취소하러 가기' })).not.toBeInTheDocument()
  })

  it('남은 상품 보기에서도 열기를 취소할 자리로 보낸다: 1회차는 최종 확인, 2회차부터는 새 회차 열기', () => {
    const opened = openEvent()
    const lastBox = { ...opened.box!, remaining: { ...opened.box!.remaining, ...Object.fromEntries(EXAMPLE_PRIZES.filter((p) => p.grade === 1).map((p) => [p.id, 0])) } }
    saveState(opened)
    const view = openAt('/owner/box')
    expect(link('열기 취소하러 가기')).toHaveAttribute('href', '/owner/open')
    view.unmount()
    saveState({ ...opened, box: { ...opened.box!, round: 2 }, lastBox })
    openAt('/owner/box')
    expect(screen.getByText(/수량이 틀렸다면 열기를 취소하고/)).toBeInTheDocument()
    expect(link('열기 취소하러 가기')).toHaveAttribute('href', '/owner/round')
  })

  it('1등이 나온 만큼 오른 점수를 알리고, 1등이 모두 나온 뒤에는 다음 회차가 시작 점수부터라 말하지 않는다', () => {
    const opened = openEvent(EXAMPLE_PRIZES, { ...READY.setup })
    const now = new Date().toISOString()
    const firsts = EXAMPLE_PRIZES.filter((p) => p.grade === 1)
    const draws = firsts.map((p, i) => ({
      id: `d${i}`, entryNo: 1, prizeId: p.id, prizeName: p.name, grade: 1 as const, round: 1, drawnAt: now, givenAt: null,
    }))
    const line = `지금 달성 점수는 ${firsts.length * 5}점 올라 1인당 ${350 + firsts.length * 5}점이에요.`
    const remaining = { ...opened.box!.remaining, ...Object.fromEntries(firsts.map((p) => [p.id, 0])) }
    const partly = { ...opened, box: { ...opened.box!, remaining: { ...remaining, [firsts[0].id]: 1 } }, draws }
    const view = startWith(partly)
    expect(card('이벤트 내용')).toHaveTextContent(line)
    view.unmount()
    startWith({ ...partly, status: 'awaiting-round', box: { ...opened.box!, remaining } })
    expect(card('다음 회차 이벤트 내용')).not.toHaveTextContent('지금 달성 점수는')
  })

  it('팀 합계 점수는 한 사람 몫씩 묶여 줄 중간에서 끊기지 않는다', () => {
    startWith(READY)
    expect([...card('이벤트 내용').querySelectorAll('.team-score')].map((el) => el.textContent)).toEqual([
      '2명 700점',
      '3명 1,050점',
      '4명 1,400점',
    ])
  })
})
