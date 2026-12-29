// Task 5 완료 확인: 상품 입력 화면 (B-02)
import { act, createEvent, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import type { NavigateFunction } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App'
import { EXAMPLE_PRIZES } from '../data/examplePrizes'
import { GRADES } from '../domain/capsule'
import type { Grade, Prize } from '../domain/types'
import { createInitialState, loadState, saveState } from '../storage/store'
import { NOW, openEvent } from '../../tests/fixtures/entry'
import { openWindow } from '../../tests/windows'
import { acceptEntry, addEntry, closeResult, drawForEntry, judgeEntry, startDrawing, voidTickets } from '../domain/entry'
import { cancelOpen } from '../domain/event'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

const open = () =>
  openWindow('/owner/box')
/** 앱을 껐다 켠다 */
const reopen = (view: ReturnType<typeof open>) => {
  view.unmount()
  return open()
}
const startWith = (prizes: readonly Prize[]) => {
  saveState({ ...createInitialState(), prizes: [...prizes] })
  return open()
}
const saved = () => {
  const result = loadState()
  if (result.kind !== 'ok') throw new Error('저장된 기록을 읽을 수 있어야 합니다')
  return result.state.prizes
}
const savedBriefly = () => saved().map((p) => [p.grade, p.name, p.quantity])

const button = (name: string) => screen.getByRole('button', { name })
const press = (name: string) => userEvent.click(button(name))
const box = (name: string) => screen.getByRole('textbox', { name })
const section = (grade: Grade) => screen.getByRole('region', { name: `${grade}등` })
const namesIn = (grade: Grade) =>
  within(section(grade))
    .queryAllByRole('textbox', { name: /이름$/ })
    .map((el) => (el as HTMLInputElement).value)
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const NEXT = '미션 정하기'
/** 이벤트 준비에서 상품 입력으로 가는 버튼. 적어 둔 내용에 따라 이름이 다르다 */
const TO_BOX = /^(상품 입력하기|이어서 입력하기|상품 고치기)$/

const BALL: Prize = { id: 'ball', name: '볼', grade: 1, quantity: 2 }
const TOWEL: Prize = { id: 'towel', name: '볼타올', grade: 3, quantity: 30 }
const SNACK: Prize = { id: 'snack', name: '스낵', grade: 4, quantity: 68 }

describe('예시 불러오기', () => {
  it('빈 목록에서 누르면 18종 500개가 들어가고, 등급별 수량과 확률이 보인다', async () => {
    open()
    expect(screen.getByText('상품 18종, 캡슐 500개가 들어가요.', { exact: false })).toBeInTheDocument()
    await press('예시 불러오기')

    expect(saved()).toEqual(EXAMPLE_PRIZES)
    expect(screen.getByText(/^합계/)).toHaveTextContent('합계 500개 / 최대 1,000개')
    expect(GRADES.map((g) => section(g).querySelector('p')?.textContent)).toEqual([
      '11개 · 첫 뽑기 확률 2.2%',
      '18개 · 첫 뽑기 확률 3.6%',
      '154개 · 첫 뽑기 확률 30.8%',
      '317개 · 첫 뽑기 확률 63.4%',
    ])
    await press(NEXT)
    expect(title()).toBe('미션·달성 점수')
  })

  it('상품이 하나라도 있으면 버튼이 보이지 않는다', () => {
    startWith([SNACK])
    expect(screen.queryByRole('button', { name: '예시 불러오기' })).not.toBeInTheDocument()
  })

  it('잘못 눌렀으면 되돌려 빈 목록으로 돌아간다', async () => {
    open()
    await press('예시 불러오기')
    expect(screen.getByText(/^합계/)).toHaveFocus()
    await press('되돌리기')
    expect(screen.getByText(/^합계/)).toHaveFocus()
    expect(saved()).toEqual([])
    expect(button('예시 불러오기')).toBeInTheDocument()
  })
})

describe('적기', () => {
  it('추가 버튼과 Enter 만으로 18종을 모두 넣으면 예시와 같은 구성이 된다', async () => {
    open()
    const user = userEvent.setup()
    for (const grade of GRADES) {
      await user.click(button(`${grade}등 상품 추가`))
      for (const p of EXAMPLE_PRIZES.filter((x) => x.grade === grade)) {
        await user.keyboard(`${p.name}{Enter}${p.quantity}{Enter}`)
      }
    }
    // 등급마다 마지막에 생긴 빈 줄은 저장하지 않고, 다음으로 가는 것도 막지 않는다
    expect(savedBriefly()).toEqual(EXAMPLE_PRIZES.map((p) => [p.grade, p.name, p.quantity]))
    expect(new Set(saved().map((p) => p.id)).size).toBe(18)
    await user.click(button(NEXT))
    expect(title()).toBe('미션·달성 점수')
  })

  it('적는 동안 합계와 확률이 바로 바뀌고, 껐다 켜도 그대로 남는다', async () => {
    const view = startWith([BALL])
    await press('4등 상품 추가')
    expect(box('4등 1번째 상품 이름')).toHaveFocus()
    await userEvent.keyboard('스낵')
    await userEvent.type(box('스낵 수량'), '6')
    expect(section(1)).toHaveTextContent('25.0%')
    await userEvent.type(box('스낵 수량'), '8', { initialSelectionStart: 1 })
    expect(section(1)).toHaveTextContent('2.9%')
    expect(screen.getByText(/^합계/)).toHaveTextContent('70개')

    reopen(view)
    expect(box('스낵 수량')).toHaveValue('68')
    expect(namesIn(1)).toEqual(['볼'])
  })

  it('이름만 적고 나가도 남는다. 아무것도 안 적은 줄은 남지 않는다', async () => {
    const view = startWith([BALL])
    await press('2등 상품 추가')
    await userEvent.keyboard('가방')
    await press('3등 상품 추가')
    reopen(view)
    expect(namesIn(2)).toEqual(['가방'])
    expect(box('가방 수량')).toHaveValue('')
    expect(namesIn(3)).toEqual([])
  })

  it('빈 줄이 있으면 추가를 또 눌러도 줄이 늘지 않고 그 줄로 간다', async () => {
    open()
    await press('1등 상품 추가')
    await press('1등 상품 추가')
    expect(namesIn(1)).toEqual([''])
    expect(box('1등 1번째 상품 이름')).toHaveFocus()
  })

  it('Enter 는 아래에 줄이 있으면 새 줄을 만들지 않고 그 줄로 간다', async () => {
    startWith([BALL, { ...BALL, id: 'bag', name: '가방' }, SNACK])
    await userEvent.click(box('볼 수량'))
    await userEvent.keyboard('{Enter}')
    expect(box('1등 2번째 상품 이름')).toHaveFocus()
    expect(namesIn(1)).toEqual(['볼', '가방'])
    await userEvent.click(box('가방 수량'))
    await userEvent.keyboard('{Enter}')
    expect(box('1등 3번째 상품 이름')).toHaveFocus()
  })

  it('수량 칸은 숫자 자판을 띄우고, 들어가면 적힌 수를 바로 바꿔 쓸 수 있다', async () => {
    startWith([BALL])
    await userEvent.click(box('1등 1번째 상품 이름'))
    await userEvent.keyboard('{Enter}1,000')
    expect(box('볼 수량')).toHaveValue('1,000')
    expect(box('볼 수량')).toHaveAttribute('inputmode', 'numeric')
  })

  it('한글을 조합하는 중에 누른 Enter 로는 다음 칸으로 넘어가지 않는다', () => {
    startWith([BALL])
    const name = box('1등 1번째 상품 이름')
    act(() => name.focus())
    const enter = createEvent.keyDown(name, { key: 'Enter', isComposing: true })
    fireEvent(name, enter)
    expect(name).toHaveFocus()
    fireEvent.keyDown(name, { key: 'Enter' })
    expect(box('볼 수량')).toHaveFocus()
  })
})

it('다음으로 간 뒤 뒤로 가기를 눌러도 상품 입력으로 돌아오지 않는다', async () => {
  saveState({ ...createInitialState(), prizes: [BALL] })
  let navigate: NavigateFunction | undefined
  function Grab() {
    navigate = useNavigate()
    return null
  }
  render(
    <MemoryRouter initialEntries={['/owner/box']}>
      <AppRoutes role="operator" />
      <Grab />
    </MemoryRouter>,
  )
  await press(NEXT)
  await act(async () => void navigate?.(-1))
  expect(title()).toBe('미션·달성 점수')
})

describe('고칠 점 안내', () => {
  it('1등을 모두 지우면 다음으로 갈 수 없고 이유가 보인다', async () => {
    startWith([BALL, SNACK])
    await press('볼 지우기')
    expect(screen.getByText('1등 상품을 넣어야 다음으로 갈 수 있어요.')).toBeInTheDocument()
    await press(NEXT)
    expect(title()).toBe('상품 입력')
    expect(button('1등 상품 추가')).toHaveFocus()
    expect(button(NEXT)).toHaveAccessibleDescription('1등 상품을 넣어야 다음으로 갈 수 있어요.')
    await press('1등 상품 추가')
    await userEvent.keyboard('볼')
    expect(box('볼 수량')).toBeValid()
  })

  it('빈칸은 다음을 누른 뒤에 알려 주고, 첫 번째 고칠 칸으로 데려간다', async () => {
    startWith([{ ...SNACK, quantity: 0 }, BALL, { ...TOWEL, name: '' }])
    expect(screen.queryByText('수량을 적어 주세요.')).not.toBeInTheDocument()
    expect(screen.queryByText('상품 이름을 적어 주세요.')).not.toBeInTheDocument()
    expect(screen.getByText('이름이나 수량을 적어야 할 상품이 2개 있어요.')).toBeInTheDocument()
    await press(NEXT)
    expect(title()).toBe('상품 입력')
    // 저장된 순서가 아니라 화면 순서로: 4등 스낵보다 3등이 먼저
    const name = box('3등 1번째 상품 이름')
    expect(name).toHaveFocus()
    expect(name).toHaveAccessibleDescription('상품 이름을 적어 주세요.')
    expect(name).toBeInvalid()
    expect(box('스낵 수량')).toHaveAccessibleDescription('수량을 적어 주세요.')

    await userEvent.keyboard('볼타올')
    expect(name).toBeValid()
    expect(box('스낵 수량')).toHaveAccessibleDescription('수량을 적어 주세요.')
    await press(NEXT)
    expect(box('스낵 수량')).toHaveFocus()
    await userEvent.keyboard('68')
    await press(NEXT)
    expect(title()).toBe('미션·달성 점수')
  })

  it('같은 이름은 등급이 달라도 두 줄 모두 알리고, 고치면 바로 사라진다', async () => {
    startWith([BALL, TOWEL, { ...SNACK, name: '볼 타올' }])
    const same = '같은 이름의 상품이 있어요. 이름을 바꾸거나 하나를 지워 주세요.'
    expect(box('3등 1번째 상품 이름')).toHaveAccessibleDescription(same)
    expect(box('4등 1번째 상품 이름')).toHaveAccessibleDescription(same)
    expect(box('1등 1번째 상품 이름')).toBeValid()
    expect(button(NEXT)).toHaveAccessibleDescription('이름이 같은 상품이 있어요.')
    await press(NEXT)
    expect(title()).toBe('상품 입력')
    expect(box('3등 1번째 상품 이름')).toHaveFocus()
    await userEvent.type(box('4등 1번째 상품 이름'), ' 큰 것')
    expect(screen.queryByText(same)).not.toBeInTheDocument()
    await press(NEXT)
    expect(title()).toBe('미션·달성 점수')
  })

  it.each(['0', '1.5', '-3', '많이'])('수량 %j 는 적은 글자를 남겨 두고 고칠 방법을 알린다', async (text) => {
    startWith([BALL, SNACK])
    const quantity = box('볼 수량')
    await userEvent.clear(quantity)
    await userEvent.type(quantity, text)
    expect(quantity).toHaveValue(text)
    expect(quantity).toHaveAccessibleDescription('수량은 1부터 1,000까지 숫자로 적어 주세요.')
    expect(quantity).toBeInvalid()
    // 저장 공간 문제로 잘못 알리지 않는다
    expect(screen.queryByText(/기록을 저장하지 못해/)).not.toBeInTheDocument()
    await press(NEXT)
    expect(title()).toBe('상품 입력')
    expect(quantity).toHaveFocus()
  })

  it('한 칸에 1,000개를 넘게 적으면 그 칸에 알리고, 다음을 누르면 그 칸으로 데려간다', async () => {
    startWith([BALL, SNACK, TOWEL])
    await userEvent.clear(box('볼타올 수량'))
    await userEvent.type(box('볼타올 수량'), '1500')
    expect(box('볼타올 수량')).toBeInvalid()
    expect(box('볼타올 수량')).toHaveAccessibleDescription('수량은 1부터 1,000까지 숫자로 적어 주세요.')
    expect(button(NEXT)).toHaveAccessibleDescription('캡슐은 1,000개까지 넣을 수 있어요. 570개를 줄여 주세요.')
    await press(NEXT)
    expect(box('볼타올 수량')).toHaveFocus()
    // 1등이 없어도 먼저 보이는 이유(줄이기)와 같은 칸으로 간다
    await press('볼 지우기')
    await press(NEXT)
    expect(box('볼타올 수량')).toHaveFocus()
  })

  it('같은 이름이 있으면 그보다 위에 빈칸이 있어도 같은 이름의 칸으로 데려간다', async () => {
    startWith([{ ...BALL, name: '' }, TOWEL, { ...SNACK, name: '볼타올' }])
    await press(NEXT)
    expect(button(NEXT)).toHaveAccessibleDescription('이름이 같은 상품이 있어요.')
    expect(box('3등 1번째 상품 이름')).toHaveFocus()
  })

  it('합계가 1,000개를 넘으면 몇 개를 줄여야 하는지 알린다', async () => {
    startWith([BALL, { ...SNACK, quantity: 998 }])
    await press('3등 상품 추가')
    await userEvent.keyboard('볼타올{Enter}30')
    expect(screen.getByText(/^합계/)).toHaveTextContent('1,030개')
    expect(screen.getByText('캡슐은 1,000개까지 넣을 수 있어요. 30개를 줄여 주세요.')).toBeInTheDocument()
    await press(NEXT)
    expect(title()).toBe('상품 입력')
    expect(screen.getByText(/^합계/)).toHaveFocus()
    await press('볼타올 지우기')
    await press(NEXT)
    expect(title()).toBe('미션·달성 점수')
  })
})

it('고칠 점이 여러 가지면 보이는 이유와 키보드 위치가 같은 것을 가리킨다', async () => {
  // 칸마다는 1,000개 이하지만 합계가 넘고, 1등도 없는 구성
  startWith([{ ...SNACK, quantity: 700 }, { ...TOWEL, grade: 4, quantity: 500 }])
  await press(NEXT)
  expect(button(NEXT)).toHaveAccessibleDescription('캡슐은 1,000개까지 넣을 수 있어요. 200개를 줄여 주세요.')
  expect(screen.getByText(/^합계/)).toHaveFocus()
  await userEvent.clear(box('스낵 수량'))
  await userEvent.type(box('스낵 수량'), '400')
  await press(NEXT)
  expect(button(NEXT)).toHaveAccessibleDescription('1등 상품을 넣어야 다음으로 갈 수 있어요.')
  expect(button('1등 상품 추가')).toHaveFocus()
})

describe('두 번 빨리 누르기', () => {
  // 줄이 지워지면 아래 줄이 같은 자리로 올라온다. 두 번째 누름(detail 2)은 다른 상품을 지우면 안 된다
  const BAG: Prize = { id: 'bag', name: '가방', grade: 1, quantity: 5 }

  it('지우기를 두 번 눌러도 한 상품만 지워진다', () => {
    startWith([BALL, BAG, SNACK])
    fireEvent.click(button('볼 지우기'), { detail: 1 })
    fireEvent.click(button('가방 지우기'), { detail: 2 })
    expect(saved()).toEqual([BAG, SNACK])
    expect(screen.getByRole('status')).toHaveTextContent('‘볼’ 상품을 지웠어요.')
  })

  it('마지막 줄을 두 번 눌러 올라온 추가 버튼이 눌려도 빈 줄이 생기지 않고 되돌리기가 남는다', () => {
    startWith([BALL, BAG])
    fireEvent.click(button('가방 지우기'), { detail: 1 })
    fireEvent.click(button('1등 상품 추가'), { detail: 2 })
    expect(namesIn(1)).toEqual(['볼'])
    expect(button('되돌리기')).toBeInTheDocument()
  })

  it('예시 불러오기와 되돌리기를 누른 뒤의 두 번째 누름은 세지 않는다', () => {
    startWith([])
    fireEvent.click(button('예시 불러오기'), { detail: 1 })
    fireEvent.click(button('S사 최신형볼 지우기'), { detail: 2 })
    expect(saved()).toEqual(EXAMPLE_PRIZES)
    fireEvent.click(button('되돌리기'), { detail: 1 })
    expect(saved()).toEqual([])
    fireEvent.click(button('1등 상품 추가'), { detail: 2 })
    expect(namesIn(1)).toEqual([])
  })

  it('지운 뒤 두 번째 누름이 새로 나온 되돌리기나 예시 불러오기에 닿아도 세지 않는다', () => {
    startWith([BALL, BAG])
    fireEvent.click(button('볼 지우기'), { detail: 1 })
    fireEvent.click(button('되돌리기'), { detail: 2 })
    expect(saved()).toEqual([BAG])
    fireEvent.click(button('가방 지우기'), { detail: 1 })
    fireEvent.click(button('예시 불러오기'), { detail: 2 })
    expect(saved()).toEqual([])
  })

  it('키보드로 누르면(detail 0) 그대로 지워진다', () => {
    startWith([BALL, BAG])
    fireEvent.click(button('볼 지우기'), { detail: 0 })
    expect(saved()).toEqual([BAG])
  })
})

it('손으로 지우면 화면을 움직이지 않고, 키보드로 지우면 다음 칸이 보이게 옮긴다', async () => {
  startWith([BALL, { ...BALL, id: 'bag', name: '가방' }, SNACK])
  const focus = vi.spyOn(HTMLElement.prototype, 'focus')
  await press('볼 지우기')
  expect(focus).toHaveBeenLastCalledWith({ preventScroll: true })
  expect(button('1등 상품 추가')).toHaveFocus()
  fireEvent.click(button('가방 지우기'), { detail: 0 })
  expect(focus).toHaveBeenLastCalledWith({ preventScroll: false })
})

describe('지우기와 등급 옮기기', () => {
  const BAG: Prize = { id: 'bag', name: '가방', grade: 1, quantity: 5 }

  it('지운 상품은 되돌리면 있던 자리로 돌아온다', async () => {
    startWith([BALL, BAG, SNACK])
    await press('볼 지우기')
    expect(screen.getByRole('status')).toHaveTextContent('‘볼’ 상품을 지웠어요.')
    expect(saved()).toEqual([BAG, SNACK])
    await press('되돌리기')
    expect(saved()).toEqual([BALL, BAG, SNACK])
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('지운 뒤 다른 칸을 고치면, 고친 내용을 잃지 않도록 되돌리기가 사라진다', async () => {
    startWith([BALL, BAG])
    await press('볼 지우기')
    await userEvent.type(box('1등 1번째 상품 이름'), '!')
    expect(screen.queryByRole('button', { name: '되돌리기' })).not.toBeInTheDocument()
  })

  it('아무것도 적지 않은 줄은 조용히 지운다', async () => {
    startWith([BALL])
    await press('2등 상품 추가')
    await press('2등 1번째 상품 지우기')
    expect(namesIn(2)).toEqual([])
    expect(button('2등 상품 추가')).toHaveFocus()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('이름 없이 수량만 적은 줄을 지우면 되돌릴 수 있다', async () => {
    startWith([BALL, { ...SNACK, name: '' }])
    await press('4등 1번째 상품 지우기')
    expect(screen.getByRole('status')).toHaveTextContent('이름 없는 상품을 지웠어요.')
  })

  it('지운 뒤 새 줄을 넣어도 모두 저장된다', async () => {
    startWith([BALL])
    await press('4등 상품 추가')
    await userEvent.keyboard('가')
    await press('4등 상품 추가')
    await userEvent.keyboard('나')
    await press('가 지우기')
    await press('4등 상품 추가')
    await userEvent.keyboard('다')
    expect(savedBriefly()).toEqual([[1, '볼', 2], [4, '나', 0], [4, '다', 0]])
  })

  it('등급을 바꾸면 그 등급 칸의 맨 아래로 옮기고, 되돌릴 수 있다', async () => {
    startWith([BALL, BAG, TOWEL])
    await userEvent.selectOptions(screen.getByRole('combobox', { name: '볼 등급' }), '3등')
    expect([namesIn(1), namesIn(3)]).toEqual([['가방'], ['볼타올', '볼']])
    expect(saved()).toEqual([BAG, TOWEL, { ...BALL, grade: 3 }])
    expect(screen.getByRole('combobox', { name: '볼 등급' })).toHaveFocus()
    expect(screen.getByRole('status')).toHaveTextContent('‘볼’ 상품을 3등으로 옮겼어요.')
    await press('되돌리기')
    expect(saved()).toEqual([BALL, BAG, TOWEL])
  })
})

describe('저장하지 못했을 때', () => {
  const fail = () =>
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })

  it('적은 뒤 다른 화면으로 나가도 버리지 않는다. 거기서 다시 저장하면 적은 내용까지 저장된다', async () => {
    startWith([BALL])
    const full = fail()
    await press('3등 상품 추가')
    await userEvent.keyboard('볼타올{Enter}30')
    await userEvent.click(screen.getByRole('link', { name: '이벤트 준비' }))
    expect(title()).toBe('이벤트 준비')
    full.mockRestore()
    await press('다시 저장하기')
    expect(savedBriefly()).toEqual([
      [1, '볼', 2],
      [3, '볼타올', 30],
    ])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('나갔다 돌아오면 저장하지 못한 내용이 그대로 보이고, 저장되면 이어서 저장한다', async () => {
    startWith([BALL])
    const full = fail()
    await userEvent.type(box('1등 1번째 상품 이름'), ' 신형')
    await userEvent.click(screen.getByRole('link', { name: '이벤트 준비' }))
    await userEvent.click(screen.getByRole('link', { name: TO_BOX }))
    expect(namesIn(1)).toEqual(['볼 신형'])
    expect(saved()).toEqual([BALL])
    full.mockRestore()
    await userEvent.type(box('볼 신형 수량'), '3')
    expect(saved()).toEqual([{ ...BALL, name: '볼 신형', quantity: 3 }])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('저장하지 못하는 동안 지웠다가 되돌린 상품은 나갔다 와도 남고, 다른 화면에서 다시 저장해도 남는다', async () => {
    const BAG: Prize = { id: 'bag', name: '가방', grade: 1, quantity: 5 }
    startWith([BALL, BAG, SNACK, TOWEL])
    const full = fail()
    await press('가방 지우기')
    await press('되돌리기')
    await press('볼타올 지우기')
    await press('되돌리기')
    await userEvent.click(screen.getByRole('link', { name: '이벤트 준비' }))
    await userEvent.click(screen.getByRole('link', { name: TO_BOX }))
    expect([namesIn(1), namesIn(3)]).toEqual([['볼', '가방'], ['볼타올']])
    await userEvent.click(screen.getByRole('link', { name: '이벤트 준비' }))
    full.mockRestore()
    await press('다시 저장하기')
    expect(saved()).toEqual([BALL, BAG, SNACK, TOWEL])
  })

  it('저장하지 못하는 동안 적었다 지운 글자와 불렀다 되돌린 예시는 나중에 저장되지 않는다', async () => {
    const view = startWith([BALL])
    const full = fail()
    await userEvent.type(box('1등 1번째 상품 이름'), 'x{Backspace}')
    await userEvent.type(box('볼 수량'), '3{Backspace}2')
    await userEvent.click(screen.getByRole('link', { name: '이벤트 준비' }))
    await userEvent.click(screen.getByRole('link', { name: TO_BOX }))
    expect(box('1등 1번째 상품 이름')).toHaveValue('볼')
    expect(box('볼 수량')).toHaveValue('2')
    full.mockRestore()
    await press('다시 저장하기')
    expect(saved()).toEqual([BALL])

    view.unmount()
    localStorage.clear()
    open()
    const full2 = fail()
    await press('예시 불러오기')
    await press('되돌리기')
    await userEvent.click(screen.getByRole('link', { name: '이벤트 준비' }))
    full2.mockRestore()
    await press('다시 저장하기')
    expect(saved()).toEqual([])
  })

  it('저장이 다시 된 뒤에 고친 내용은 나갔다 와도 앞에 기억해 둔 내용으로 돌아가지 않는다', async () => {
    startWith([BALL])
    const full = fail()
    await userEvent.type(box('1등 1번째 상품 이름'), ' 신형')
    full.mockRestore()
    await userEvent.type(box('1등 1번째 상품 이름'), '!')
    await userEvent.click(screen.getByRole('link', { name: '이벤트 준비' }))
    await userEvent.click(screen.getByRole('link', { name: TO_BOX }))
    expect(namesIn(1)).toEqual(['볼 신형!'])
    expect(saved()).toEqual([{ ...BALL, name: '볼 신형!' }])
  })

  it('여전히 저장할 수 없으면 다시 저장하기를 눌러도 안내가 그대로 있고 버튼에서 키보드 위치를 잃지 않는다', async () => {
    startWith([BALL])
    fail()
    await userEvent.type(box('1등 1번째 상품 이름'), ' 신형')
    await press('다시 저장하기')
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(button('다시 저장하기')).toHaveFocus()
    expect(saved()).toEqual([BALL])
  })

  it('적은 글자를 화면에 두고 다음으로 가지 않는다. 다시 저장하면 이어서 저장한다', async () => {
    const view = startWith([BALL])
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    await userEvent.type(box('1등 1번째 상품 이름'), ' 신형')
    expect(box('1등 1번째 상품 이름')).toHaveValue('볼 신형')
    expect(saved()).toEqual([BALL])
    await press(NEXT)
    expect(title()).toBe('상품 입력')
    expect(button(NEXT)).toHaveAccessibleDescription(/아직 저장하지 못했어요/)

    // 아직 공간이 없으면 다시 눌러도 그대로
    await press('다시 저장하기')
    expect(box('1등 1번째 상품 이름')).toHaveValue('볼 신형')

    full.mockRestore()
    await press('다시 저장하기')
    expect(saved()).toEqual([{ ...BALL, name: '볼 신형' }])
    expect(screen.queryByText(/기록을 저장하지 못해/)).not.toBeInTheDocument()
    reopen(view)
    expect(namesIn(1)).toEqual(['볼 신형'])
  })
})

it('열기를 취소한 뒤 상품을 고쳐도 번호를 받은 팀과 이벤트 설정은 그대로다', async () => {
  const opened = openEvent([BALL, SNACK])
  const joined = acceptEntry(addEntry(opened, [[]], NOW)!, 1)!
  const state = cancelOpen(startDrawing(judgeEntry(joined, 1, { passed: true, succeeded: [[]], teamSucceeded: [] })!, 1)!)!
  saveState(state)
  open()
  await userEvent.type(box('볼 수량'), '5')
  const result = loadState()
  expect(result).toMatchObject({
    kind: 'ok',
    state: { prizes: [{ ...BALL, quantity: 5 }, SNACK], setup: state.setup, entries: state.entries, draws: [] },
  })
  expect(state.entries).toHaveLength(1)
})

describe('이벤트가 열린 동안 (Task 7)', () => {
  const drawnOnce = () => {
    const joined = acceptEntry(addEntry(openEvent([BALL, SNACK]), [[]], NOW)!, 1)!
    const drawing = startDrawing(judgeEntry(joined, 1, { passed: true, succeeded: [[]], teamSucceeded: [] })!, 1)!
    return closeResult(voidTickets(drawForEntry(drawing, NOW, () => 0.99)!, 1)!)
  }

  it('이번 회차의 상품과 남은 수량을 볼 수만 있고, 고칠 칸과 버튼이 없다', () => {
    const state = drawnOnce()
    saveState(state)
    open()
    expect(title()).toBe('남은 상품 보기')
    expect(screen.getByText('제1회차가 열려 있어 상품과 수량은 볼 수만 있어요.')).toBeInTheDocument()
    expect(screen.queryAllByRole('textbox')).toEqual([])
    expect(screen.queryByRole('button', { name: NEXT })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /상품 추가$/ })).not.toBeInTheDocument()
    const list = screen.getByRole('region', { name: '제1회차 상품' })
    // 제목 단계가 건너뛰지 않는다: 쪽 제목(h1) → 회차(h2) → 등급(h3)
    expect(screen.getByRole('heading', { level: 2, name: '제1회차 상품' })).toBeInTheDocument()
    expect(within(list).getByRole('group', { name: '1등' })).toHaveTextContent('1등')
    expect(within(list).getByText('스낵').parentElement).toHaveTextContent('스낵67 / 68개')
    expect(within(list).getByText('볼').parentElement).toHaveTextContent('볼2 / 2개')
    // 아무도 뽑기 전이 아니므로 열기 취소 안내가 없다
    expect(screen.queryByRole('link', { name: '열기 취소하러 가기' })).not.toBeInTheDocument()
    expect(loadState()).toEqual({ kind: 'ok', state })
  })

  it('아직 아무도 뽑지 않았으면 열기를 취소하고 고치라고 알리고, 취소하는 화면으로 보낸다', async () => {
    saveState(openEvent([BALL, SNACK]))
    open()
    await userEvent.click(screen.getByRole('link', { name: '열기 취소하러 가기' }))
    expect(title()).toBe('연 내용 보기·열기 취소')
    expect(screen.getByRole('button', { name: '열기 취소' })).toBeInTheDocument()
  })
})
