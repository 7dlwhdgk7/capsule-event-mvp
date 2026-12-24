// Task 6 완료 확인: 미션·달성 점수 화면 (B-04 미션 고르기, B-05 안내에 쓰는 이벤트 내용)
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import type { NavigateFunction } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App'
import { EXAMPLE_PRIZES } from '../data/examplePrizes'
import { MISSION_CATALOG } from '../data/missions'
import { acceptEntry, addEntry, closeResult, drawForEntry, judgeEntry, startDrawing, voidTickets } from '../domain/entry'
import { canOpen, cancelOpen } from '../domain/event'
import { BAD_PRO } from '../domain/setup'
import type { EventSetup, Mission } from '../domain/types'
import { createInitialState, loadState, saveState } from '../storage/store'
import { NOW, openEvent } from '../../tests/fixtures/entry'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

const open = () =>
  render(
    <StrictMode>
      <MemoryRouter initialEntries={['/owner/missions']}>
        <AppRoutes />
      </MemoryRouter>
    </StrictMode>,
  )
/** 앱을 껐다 켠다 */
const reopen = (view: ReturnType<typeof open>) => {
  view.unmount()
  return open()
}
const SHEET = createInitialState().setup
const startWith = (setup: Partial<EventSetup>) => {
  saveState({ ...createInitialState(), setup: { ...SHEET, ...setup } })
  return open()
}
const saved = () => {
  const result = loadState()
  if (result.kind !== 'ok') throw new Error('저장된 기록을 읽을 수 있어야 합니다')
  return result.state.setup
}
const savedNames = () => saved().missions.map((m) => m.name)

const catalog = (name: string) => {
  const found = MISSION_CATALOG.find((m) => m.name === name)
  if (!found) throw new Error(`추천 목록에 ${name} 이 있어야 합니다`)
  return found
}
const button = (name: string) => screen.getByRole('button', { name })
const press = (name: string) => userEvent.click(button(name))
const box = (name: string) => screen.getByRole('textbox', { name })
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const section = (name: '사이드 미션' | '히든 미션 · 개인' | '히든 미션 · 팀') => screen.getByRole('region', { name })
const cellNames = (name: '사이드 미션' | '히든 미션 · 개인' | '히든 미션 · 팀') =>
  within(section(name))
    .getAllByRole('button', { pressed: undefined })
    .filter((b) => b.hasAttribute('aria-pressed'))
    .map((b) => b.querySelector('.mission-name')?.textContent)
const isOn = (name: string) => button(name).getAttribute('aria-pressed') === 'true'
const total = () => document.getElementById('mission-total')?.textContent
const dialog = () => screen.getByRole('dialog', { name: '미션 고치기' })
const inDialog = () => within(dialog())
const NEXT = '최종 확인하기'

describe('처음 값', () => {
  it('처음 값이 채워져 있고, 시트의 미션은 모두 꺼진(○) 채로 보인다', () => {
    open()
    expect(title()).toBe('미션·달성 점수')
    expect(box('이벤트 이름')).toHaveValue('캡슐 이벤트')
    expect(box('점수를 보는 방법')).toHaveValue('2게임 합계')
    expect(box('1인당 시작 점수')).toHaveValue('350')
    expect(screen.getByText(/^팀은 합계로 봐요/)).toHaveTextContent('2명 700점 · 3명 1,050점 · 4명 1,400점')
    expect(document.getElementById('setup-base-draws')).toHaveTextContent('2장')
    expect(document.getElementById('setup-max-picks')).toHaveTextContent('3개')

    expect(cellNames('사이드 미션')).toHaveLength(27)
    expect(cellNames('히든 미션 · 개인')).toEqual(['퍼펙트', '칠 텐', '도전 279', '8연속 스트라이크', '7·8·9 스페어 연속'])
    expect(cellNames('히든 미션 · 팀')).toEqual(['2인 480점 이상', '3인 720점 이상', '3인 한 줄 빙고 6개 이상'])
    expect(MISSION_CATALOG.every((m) => !isOn(m.name))).toBe(true)
    expect(total()).toBe('넣은 미션 0개 사이드 0 · 히든 0')
    expect(screen.getByText('모든 미션은 한 게임 안에서 판정해요.')).toBeInTheDocument()
  })

  it('사장님 화면에는 미션의 뜻과 난이도가 칸 안에 보이고, 뽑기권은 모두 1장이라고 칸마다 알린다', () => {
    open()
    expect(button('9/X')).toHaveAccessibleDescription('보통 9핀 스페어 다음 프레임에 스트라이크')
    for (const name of ['사이드 미션', '히든 미션 · 개인', '히든 미션 · 팀'] as const) expect(section(name)).toHaveTextContent(/1장(을|씩)/)
    expect(document.body).not.toHaveTextContent('2장짜리')
  })

  it('이 화면을 만들기 전 처음 값 그대로인 기록이면 시트 값으로 채워 저장한다', () => {
    startWith({ name: '', scoreGuide: '', basePerPerson: 0, baseDraws: 1, maxPicks: 3, missions: [] })
    expect(box('이벤트 이름')).toHaveValue('캡슐 이벤트')
    expect(saved()).toEqual(SHEET)
  })

  it('한 번이라도 고친 기록은 그대로 보여 준다', () => {
    startWith({ name: '', scoreGuide: '', basePerPerson: 0, baseDraws: 2, maxPicks: 3, missions: [] })
    expect(box('이벤트 이름')).toHaveValue('')
    expect(box('1인당 시작 점수')).toHaveValue('')
  })
})

describe('미션 켜고 끄기', () => {
  it('쉬운 미션 2개를 켜고 1개를 직접 추가하면 3개가 저장되고, 껐다 켜도 남는다', async () => {
    const view = open()
    expect([catalog('5프레임 X').level, catalog('7 2').level]).toEqual(['쉬움', '쉬움'])
    await press('5프레임 X')
    await press('7 2')
    expect(isOn('7 2')).toBe(true)
    await press('사이드 미션 직접 추가')
    expect(inDialog().getByRole('textbox', { name: '미션 이름' })).toHaveFocus()
    await userEvent.keyboard('7핀 처리{Enter}')
    expect(inDialog().getByRole('textbox', { name: '뜻 (볼러에게 보여요)' })).toHaveFocus()
    await userEvent.keyboard('7핀이 남으면 스페어')
    await userEvent.click(inDialog().getByRole('button', { name: '완료' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(button('7핀 처리')).toHaveFocus()
    // 시트 순서대로, 직접 추가한 것은 뒤에
    expect(saved().missions).toEqual([
      catalog('7 2'),
      catalog('5프레임 X'),
      expect.objectContaining({ name: '7핀 처리', meaning: '7핀이 남으면 스페어', level: '보통', kind: 'personal' }),
    ])
    expect(total()).toBe('넣은 미션 3개 사이드 3 · 히든 0')

    reopen(view)
    expect(savedNames()).toEqual(['7 2', '5프레임 X', '7핀 처리'])
    expect([isOn('7 2'), isOn('5프레임 X'), isOn('7핀 처리'), isOn('XXX')]).toEqual([true, true, true, false])
    expect(cellNames('사이드 미션').at(-1)).toBe('7핀 처리')
  })

  it('히든 미션도 눌러 켠다. 켠 칸에만 고치기 버튼이 있다', async () => {
    open()
    expect(screen.queryByRole('button', { name: '3인 720점 이상 고치기' })).not.toBeInTheDocument()
    await press('3인 720점 이상')
    expect(saved().missions).toEqual([catalog('3인 720점 이상')])
    expect(total()).toBe('넣은 미션 1개 사이드 0 · 히든 1')
    expect(button('3인 720점 이상 고치기')).toBeInTheDocument()
  })

  it('끈 미션은 되돌리면 다시 켜지고, 키보드 위치는 넣은 미션 수로 간다', async () => {
    startWith({ missions: [catalog('9/X'), catalog('XXX')] })
    await press('9/X')
    expect(screen.getByText('‘9/X’ 미션을 뺐어요.')).toBeInTheDocument()
    expect(savedNames()).toEqual(['XXX'])
    await press('되돌리기')
    expect(savedNames()).toEqual(['9/X', 'XXX'])
    expect(document.getElementById('mission-total')).toHaveFocus()
    expect(screen.queryByRole('button', { name: '되돌리기' })).not.toBeInTheDocument()
  })

  it('끈 뒤 다른 칸을 고치면, 고친 내용을 잃지 않도록 되돌리기가 사라진다', async () => {
    startWith({ missions: [catalog('9/X')] })
    await press('9/X')
    await userEvent.type(box('이벤트 이름'), ' 2')
    expect(screen.queryByRole('button', { name: '되돌리기' })).not.toBeInTheDocument()
    expect(saved()).toMatchObject({ name: '캡슐 이벤트 2', missions: [] })
  })

  it('켜기만 한 미션은 되돌리기 안내를 남기지 않는다', async () => {
    open()
    await press('XXX')
    expect(screen.queryByRole('button', { name: '되돌리기' })).not.toBeInTheDocument()
  })
})

describe('미션 고치기', () => {
  it('이름, 뜻, 칸, 난이도를 고치는 대로 저장한다. 뽑기권 장수는 고를 수 없다. 히든으로 옮기면 히든 칸에 보인다', async () => {
    startWith({ missions: [catalog('9/X')] })
    await press('9/X 고치기')
    const name = inDialog().getByRole('textbox', { name: '미션 이름' })
    await userEvent.clear(name)
    await userEvent.type(name, '9 스페어 X')
    expect(inDialog().queryByRole('group', { name: /뽑기권/ })).not.toBeInTheDocument()
    await userEvent.click(inDialog().getByRole('radio', { name: '히든 미션 (팀)' }))
    await userEvent.click(inDialog().getByRole('radio', { name: '어려움' }))
    expect(saved().missions).toEqual([{ ...catalog('9/X'), name: '9 스페어 X', kind: 'team', level: '어려움' }])
    await userEvent.click(inDialog().getByRole('button', { name: '닫기' }))

    expect(button('9 스페어 X')).toHaveFocus()
    expect(cellNames('히든 미션 · 팀')).toContain('9 스페어 X')
    expect(cellNames('사이드 미션')).not.toContain('9/X')
    expect(total()).toBe('넣은 미션 1개 사이드 0 · 히든 1')
  })

  it('추천 미션의 이름을 모두 지우고 닫으면 원래 이름으로 돌아온다', async () => {
    startWith({ missions: [catalog('9/X')] })
    await press('9/X 고치기')
    await userEvent.clear(inDialog().getByRole('textbox', { name: '미션 이름' }))
    await userEvent.click(inDialog().getByRole('button', { name: '완료' }))
    expect(savedNames()).toEqual(['9/X'])
  })

  it('혼자 하는 히든 미션은 자기 칸에서 켜고, 넣은 미션 수에는 히든으로 센다 (BQ-14)', async () => {
    open()
    expect(section('히든 미션 · 개인')).toHaveTextContent('고르지 않아도 성공한 볼러에게 줘요.')
    await userEvent.click(within(section('히든 미션 · 개인')).getByRole('button', { name: '퍼펙트' }))
    await userEvent.click(within(section('히든 미션 · 팀')).getByRole('button', { name: '2인 480점 이상' }))
    expect(saved().missions.map((m) => [m.name, m.kind])).toEqual([
      ['퍼펙트', 'solo'],
      ['2인 480점 이상', 'team'],
    ])
    expect(total()).toBe('넣은 미션 2개 사이드 0 · 히든 2')

    await press('히든 미션(개인) 직접 추가')
    await userEvent.keyboard('도전 250')
    expect(inDialog().getByRole('radio', { name: '히든 미션 (개인)' })).toBeChecked()
    await userEvent.click(inDialog().getByRole('button', { name: '완료' }))
    expect(cellNames('히든 미션 · 개인').at(-1)).toBe('도전 250')
  })

  it('직접 추가하고 아무것도 적지 않고 닫으면 남지 않고, 키보드 위치는 추가 버튼으로 간다', async () => {
    open()
    await press('히든 미션(팀) 직접 추가')
    // Esc 나 바깥 누르기로 닫힌 것과 같다
    act(() => (dialog() as HTMLDialogElement).close())
    expect(saved().missions).toEqual([])
    expect(button('히든 미션(팀) 직접 추가')).toHaveFocus()
  })

  it('직접 추가한 미션의 이름을 지우고 닫으면 지우기 전 이름으로 돌아온다 (말없이 없애지 않는다)', async () => {
    const mine: Mission = { id: 'm-1', name: '7핀 처리', meaning: '', level: '어려움', kind: 'team' }
    startWith({ missions: [mine] })
    await press('7핀 처리 고치기')
    await userEvent.clear(inDialog().getByRole('textbox', { name: '미션 이름' }))
    await userEvent.click(inDialog().getByRole('button', { name: '완료' }))
    expect(saved().missions).toEqual([mine])
    expect(button('7핀 처리')).toHaveFocus()
  })

  it('이름을 고쳐 둔 추천 미션의 이름을 지우고 닫으면, 고쳐 둔 이름으로 돌아온다', async () => {
    startWith({ missions: [{ ...catalog('9/X'), name: '9 스페어 X' }] })
    await press('9 스페어 X 고치기')
    await userEvent.clear(inDialog().getByRole('textbox', { name: '미션 이름' }))
    act(() => (dialog() as HTMLDialogElement).close())
    expect(savedNames()).toEqual(['9 스페어 X'])
  })

  it('이름을 지운 채 이 미션 빼기를 눌러도, 되돌리면 이름이 있는 채로 돌아온다', async () => {
    startWith({ missions: [catalog('9/X')] })
    await press('9/X 고치기')
    await userEvent.clear(inDialog().getByRole('textbox', { name: '미션 이름' }))
    await userEvent.click(inDialog().getByRole('button', { name: '이 미션 빼기' }))
    expect(screen.getByText('‘9/X’ 미션을 뺐어요.')).toBeInTheDocument()
    await press('되돌리기')
    expect(saved().missions).toEqual([catalog('9/X')])
    expect(button(NEXT)).not.toHaveAccessibleDescription()
  })

  it('막 추가하고 아무것도 적지 않은 미션을 빼면 되돌리기를 남기지 않는다', async () => {
    open()
    await press('사이드 미션 직접 추가')
    await userEvent.click(inDialog().getByRole('button', { name: '이 미션 빼기' }))
    expect(saved().missions).toEqual([])
    expect(screen.queryByRole('button', { name: '되돌리기' })).not.toBeInTheDocument()
    expect(button('사이드 미션 직접 추가')).toHaveFocus()
  })

  it('칸을 히든으로 바꾼 추천 미션을 키보드로 끄면, 사이드 칸으로 돌아간 그 미션에 키보드 위치가 따라간다', () => {
    startWith({ missions: [{ ...catalog('9/X'), kind: 'team' }] })
    const toggle = within(section('히든 미션 · 팀')).getByRole('button', { name: '9/X' })
    toggle.focus()
    fireEvent.click(toggle, { detail: 0 })
    expect(saved().missions).toEqual([])
    expect(within(section('사이드 미션')).getByRole('button', { name: '9/X' })).toHaveFocus()
  })

  it('이 미션 빼기를 누르면 빼고 되돌릴 수 있다', async () => {
    startWith({ missions: [catalog('9/X'), catalog('XXX')] })
    await press('XXX 고치기')
    await userEvent.click(inDialog().getByRole('button', { name: '이 미션 빼기' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(savedNames()).toEqual(['9/X'])
    expect(button('XXX')).toHaveFocus()
    await press('되돌리기')
    expect(savedNames()).toEqual(['9/X', 'XXX'])
  })

  it('직접 추가한 미션을 끄면 시트에서 지워지고, 되돌리면 돌아온다', async () => {
    const mine: Mission = { id: 'm-1', name: '7핀 처리', meaning: '', level: '보통', kind: 'personal' }
    startWith({ missions: [mine] })
    await press('7핀 처리')
    expect(screen.getByText('‘7핀 처리’ 미션을 지웠어요.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '7핀 처리' })).not.toBeInTheDocument()
    expect(button('사이드 미션 직접 추가')).toHaveFocus()
    await press('되돌리기')
    expect(saved().missions).toEqual([mine])
  })
})

describe('넘어갈 조건', () => {
  it('이벤트 이름과 달성 점수만 있으면 미션이 없어도 최종 확인으로 간다', async () => {
    open()
    expect(button(NEXT)).not.toHaveAccessibleDescription()
    await press(NEXT)
    expect(title()).toBe('최종 확인과 이벤트 열기')
  })

  it('다음으로 간 뒤 뒤로 가기를 눌러도 이 화면으로 돌아오지 않는다', async () => {
    let navigate: NavigateFunction | undefined
    function Grab() {
      navigate = useNavigate()
      return null
    }
    render(
      <MemoryRouter initialEntries={['/owner/box', '/owner/missions']} initialIndex={1}>
        <AppRoutes />
        <Grab />
      </MemoryRouter>,
    )
    await press(NEXT)
    await act(async () => void navigate?.(-1))
    expect(title()).toBe('상품 입력')
  })

  it('이벤트 이름을 지우면 이유가 보이고, 다음을 누르면 이름 칸으로 데려간다', async () => {
    open()
    await userEvent.clear(box('이벤트 이름'))
    expect(screen.queryByText('이벤트 이름을 적어 주세요.', { selector: '.field-error' })).not.toBeInTheDocument()
    expect(button(NEXT)).toHaveAccessibleDescription('이벤트 이름을 적어 주세요.')
    await press(NEXT)
    expect(title()).toBe('미션·달성 점수')
    expect(box('이벤트 이름')).toHaveFocus()
    expect(box('이벤트 이름')).toHaveAccessibleDescription('이벤트 이름을 적어 주세요.')
  })

  it('달성 점수를 지우면 다음을 누른 뒤 알리고, 잘못 적으면 바로 알린다', async () => {
    open()
    const score = box('1인당 시작 점수')
    await userEvent.clear(score)
    expect(screen.queryByText(/^팀은 합계로 봐요/)).not.toBeInTheDocument()
    expect(score).not.toHaveAccessibleDescription()
    await press(NEXT)
    expect(score).toHaveFocus()
    expect(score).toHaveAccessibleDescription('1인당 시작 점수를 적어 주세요.')

    await userEvent.type(score, '3001')
    expect(score).toHaveAccessibleDescription('시작 점수는 1부터 3,000까지 숫자로 적어 주세요.')
    expect(button(NEXT)).toHaveAccessibleDescription('시작 점수는 1부터 3,000까지 숫자로 적어 주세요.')
    expect(saved().basePerPerson).toBe(3001)

    await userEvent.clear(score)
    await userEvent.type(score, '400')
    expect(score).not.toHaveAccessibleDescription()
    expect(screen.getByText(/^팀은 합계로 봐요/)).toHaveTextContent('2명 800점 · 3명 1,200점 · 4명 1,600점')
    expect(saved().basePerPerson).toBe(400)
  })

  it.each(['0', '350.5', '많이'])('달성 점수 %j 는 적은 글자를 남겨 두고 고칠 방법을 알린다', async (text) => {
    open()
    const score = box('1인당 시작 점수')
    await userEvent.clear(score)
    await userEvent.type(score, text)
    expect(score).toHaveValue(text)
    expect(score).toHaveAccessibleDescription('시작 점수는 1부터 3,000까지 숫자로 적어 주세요.')
    await press(NEXT)
    expect(title()).toBe('미션·달성 점수')
  })

  it('같은 이름의 미션은 바로 알리고, 다음을 누르면 화면에서 먼저 보이는 미션의 고치기로 데려간다', async () => {
    startWith({ missions: [catalog('9/X')] })
    await press('히든 미션(팀) 직접 추가')
    await userEvent.keyboard('9/X')
    expect(inDialog().getByRole('textbox', { name: '미션 이름' })).toHaveAccessibleDescription(
      '같은 이름의 미션이 있어요. 이름을 바꾸거나 하나를 빼 주세요.',
    )
    await userEvent.click(inDialog().getByRole('button', { name: '완료' }))
    expect(button(NEXT)).toHaveAccessibleDescription('이름이 같은 미션이 있어요.')
    await press(NEXT)
    expect(title()).toBe('미션·달성 점수')
    const edit = within(section('사이드 미션')).getByRole('button', { name: '9/X 고치기' })
    expect(edit).toHaveFocus()
    expect(edit).toHaveAccessibleDescription('같은 이름의 미션이 있어요. 이름을 바꾸거나 하나를 빼 주세요.')
  })

  it('같은 이름이 사이드와 히든에 있으면, 저장된 순서와 관계없이 화면에서 위에 있는 사이드 미션으로 데려간다', async () => {
    const mine: Mission = { id: 'm-1', name: 'A', meaning: '', level: '보통', kind: 'personal' }
    startWith({ missions: [{ ...catalog('2인 480점 이상'), name: 'A' }, mine] })
    expect(savedNames()).toEqual(['A', 'A'])
    await press(NEXT)
    expect(within(section('사이드 미션')).getByRole('button', { name: 'A 고치기' })).toHaveFocus()
  })

  it('이름 없는 미션과 같은 이름의 미션이 함께 있으면, 이유와 키보드 위치 모두 이름 없는 미션을 가리킨다', async () => {
    const blank: Mission = { id: 'm-1', name: '', meaning: '첫 프레임 스트라이크', level: '보통', kind: 'personal' }
    startWith({ missions: [catalog('9/X'), { ...catalog('XXX'), name: '9/X' }, blank] })
    expect(button(NEXT)).toHaveAccessibleDescription('이름을 적어야 할 미션이 1개 있어요.')
    await press(NEXT)
    expect(button('이름 없는 미션 고치기')).toHaveFocus()
  })

  it('고칠 점이 그대로인 채 다음을 또 눌러도 그 칸으로 데려가고, 그 뒤 다른 칸에 적을 때 끌고 가지 않는다', async () => {
    open()
    await userEvent.clear(box('이벤트 이름'))
    await press(NEXT)
    expect(box('이벤트 이름')).toHaveFocus()
    await press(NEXT)
    expect(box('이벤트 이름')).toHaveFocus()
    await userEvent.click(box('점수를 보는 방법'))
    await userEvent.keyboard('XY')
    expect(box('점수를 보는 방법')).toHaveValue('2게임 합계XY')
    expect(box('이벤트 이름')).toHaveValue('')
  })

  it('다음을 누른 뒤에 직접 추가한 미션은 이름을 적기도 전에 잘못됐다고 하지 않는다', async () => {
    open()
    await userEvent.clear(box('1인당 시작 점수'))
    await press(NEXT)
    await userEvent.type(box('1인당 시작 점수'), '350')
    await press('사이드 미션 직접 추가')
    const name = inDialog().getByRole('textbox', { name: '미션 이름' })
    expect(name).toHaveFocus()
    expect(name).toHaveAttribute('aria-invalid', 'false')
    expect(name).not.toHaveAccessibleDescription()
  })

  it('이름 없이 뜻만 적은 미션은 남기고, 다음을 누르면 그 미션의 고치기로 데려간다', async () => {
    open()
    await press('사이드 미션 직접 추가')
    await userEvent.click(inDialog().getByRole('textbox', { name: '뜻 (볼러에게 보여요)' }))
    await userEvent.keyboard('첫 프레임 스트라이크')
    await userEvent.click(inDialog().getByRole('button', { name: '완료' }))
    expect(button(NEXT)).toHaveAccessibleDescription('이름을 적어야 할 미션이 1개 있어요.')
    await press(NEXT)
    expect(button('이름 없는 미션 고치기')).toHaveFocus()
    expect(button('이름 없는 미션')).toHaveAccessibleDescription(/미션 이름을 적어 주세요\.$/)
  })

  it('고칠 점이 여러 가지면 보이는 이유와 키보드 위치가 같은 것을 가리킨다', async () => {
    startWith({ missions: [catalog('9/X'), { ...catalog('XXX'), name: '9/X' }] })
    await userEvent.clear(box('1인당 시작 점수'))
    await press(NEXT)
    expect(button(NEXT)).toHaveAccessibleDescription('1인당 시작 점수를 적어 주세요.')
    expect(box('1인당 시작 점수')).toHaveFocus()
  })
})

describe('기본 뽑기권과 고를 수 있는 미션 수', () => {
  it('− + 로 바꾸고, 끝에 닿으면 더 바뀌지 않는다', async () => {
    open()
    const more = button('달성 점수 이상이면 1인당 뽑기권 늘리기')
    for (let i = 0; i < 4; i += 1) await userEvent.click(more)
    expect(document.getElementById('setup-base-draws')).toHaveTextContent('5장')
    expect(more).toHaveAttribute('aria-disabled', 'true')
    expect(more).toHaveFocus()
    for (let i = 0; i < 6; i += 1) await press('달성 점수 이상이면 1인당 뽑기권 줄이기')
    expect(document.getElementById('setup-base-draws')).toHaveTextContent('0장')
    await press('1인당 고를 수 있는 사이드 미션 늘리기')
    expect(saved()).toMatchObject({ baseDraws: 0, maxPicks: 4 })
    for (let i = 0; i < 5; i += 1) await press('1인당 고를 수 있는 사이드 미션 줄이기')
    expect(saved().maxPicks).toBe(1)
  })
})

describe('점수 규칙과 이용 안내 [확정 2026-12-24]', () => {
  const amount = (label: string) => screen.getByRole('group', { name: label }).querySelector('output')?.textContent

  it('시트 값이 채워져 있고, 고치면 바로 저장된다', async () => {
    open()
    expect(amount('1등이 나올 때마다 오르는 점수')).toBe('5점')
    expect(screen.getByText('1인당 점수예요. 월요일마다, 그리고 새 회차에 시작 점수로 돌아가요.')).toBeInTheDocument()
    expect(amount('여자 핸디 (게임당)')).toBe('15점')
    expect(amount('핸디를 주는 게임 수')).toBe('2게임')
    expect(screen.getByText('1인당 모두 30점이에요.')).toBeInTheDocument()
    expect(box('프로 남자')).toHaveValue('410')
    expect(box('프로 여자')).toHaveValue('400')

    await press('1등이 나올 때마다 오르는 점수 늘리기')
    await press('핸디를 주는 게임 수 늘리기')
    await userEvent.clear(box('프로 여자'))
    await userEvent.type(box('프로 여자'), '395')
    expect(saved().scoreRules).toEqual({ rise: 6, womanHandicap: 15, games: 3, proMan: 410, proWoman: 395 })
  })

  it('쓰지 않는 규칙의 칸은 숨기고, 프로 점수를 비우면 쓰지 않는다', async () => {
    startWith({ scoreRules: { ...SHEET.scoreRules, rise: 0, womanHandicap: 0 } })
    expect(screen.queryByRole('group', { name: '핸디를 주는 게임 수' })).not.toBeInTheDocument()
    await userEvent.clear(box('프로 남자'))
    expect(box('프로 남자')).not.toHaveAccessibleDescription()
    expect(saved().scoreRules.proMan).toBe(0)
    await press(NEXT)
    expect(title()).toBe('최종 확인과 이벤트 열기')
  })

  it('프로 점수에 숫자가 아닌 글자를 적으면 알리고, 다음을 누르면 그 칸으로 데려간다', async () => {
    open()
    await userEvent.clear(box('프로 여자'))
    await userEvent.type(box('프로 여자'), '사백')
    const error = '프로 점수는 1부터 3,000까지 숫자로 적거나 비워 주세요.'
    expect(box('프로 여자')).toHaveAccessibleDescription(error)
    expect(button(NEXT)).toHaveAccessibleDescription(error)
    await press(NEXT)
    expect(title()).toBe('미션·달성 점수')
    expect(box('프로 여자')).toHaveFocus()
  })

  it('프로 점수를 잘못 적은 채 다른 길로 나가도 이벤트를 열 수 없고, 돌아오면 고칠 칸이 보인다', async () => {
    const view = open()
    await userEvent.clear(box('프로 남자'))
    await userEvent.type(box('프로 남자'), '410점')
    expect(saved().scoreRules.proMan).toBe(BAD_PRO)
    const state = loadState()
    expect(state.kind === 'ok' && canOpen({ ...state.state, prizes: [...EXAMPLE_PRIZES] })).toBe(false)
    view.unmount()
    open()
    expect(box('프로 남자')).toHaveValue('?')
    expect(box('프로 남자')).toHaveAccessibleDescription(/^프로 점수는 1부터/)
    await userEvent.clear(box('프로 남자'))
    await userEvent.type(box('프로 남자'), '410')
    expect(saved().scoreRules.proMan).toBe(410)
  })

  it('핸디가 시작 점수보다 크면 넘어가지 않고 점수 규칙으로 데려간다', async () => {
    startWith({ basePerPerson: 30 })
    expect(screen.getByText('여자 핸디가 시작 점수보다 작아야 해요.', { selector: '.field-error' })).toBeInTheDocument()
    await press(NEXT)
    expect(screen.getByRole('heading', { name: '점수 규칙' })).toHaveFocus()
  })

  it('이용 안내는 여러 줄로 고치고, Enter 를 눌러도 다음 칸으로 가지 않는다', async () => {
    open()
    const notice = box('참가비, 이용 제한처럼 볼러가 알아야 할 것 (한 줄에 하나씩)')
    await userEvent.clear(notice)
    await userEvent.type(notice, '첫 줄{Enter}둘째 줄')
    expect(notice).toHaveFocus()
    expect(saved().notice).toBe('첫 줄\n둘째 줄')
  })

  it('열린 동안에는 점수 규칙은 볼 수만 있고, 이용 안내는 고칠 수 있다', async () => {
    const state = openEvent(undefined, { ...SHEET, missions: [] })
    saveState(state)
    open()
    const rules = screen.getByRole('region', { name: '점수 규칙' })
    expect(within(rules).queryByRole('button')).not.toBeInTheDocument()
    expect(within(rules).queryByRole('textbox')).not.toBeInTheDocument()
    expect(rules).toHaveTextContent('1등이 나올 때마다1인당 5점씩 올라요월요일마다, 그리고 새 회차에 시작 점수로 돌아가요.')
    expect(rules).toHaveTextContent('여자 핸디게임당 15점 × 2게임 = 30점')
    expect(rules).toHaveTextContent('프로 점수남자 410점 · 여자 400점')
    await userEvent.type(box('참가비, 이용 제한처럼 볼러가 알아야 할 것 (한 줄에 하나씩)'), '!')
    expect(saved().notice).toBe(`${state.setup.notice}!`)
    expect(saved().scoreRules).toEqual(state.setup.scoreRules)
  })
})

describe('키보드', () => {
  it('Enter 로 이름 → 점수를 보는 방법 → 1인당 시작 점수로 간다', async () => {
    open()
    await userEvent.click(box('이벤트 이름'))
    await userEvent.keyboard('{Enter}')
    expect(box('점수를 보는 방법')).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(box('1인당 시작 점수')).toHaveFocus()
  })

  it('한글을 조합하는 중에 누른 Enter 로는 다음 칸으로 넘어가지 않는다', () => {
    open()
    const name = box('이벤트 이름')
    name.focus()
    fireEvent.keyDown(name, { key: 'Enter', isComposing: true })
    expect(name).toHaveFocus()
  })
})

describe('두 번 빨리 누르기', () => {
  it('미션 칸을 두 번 빨리 눌러도 켜진 채로 있다', () => {
    open()
    fireEvent.click(button('XXX'), { detail: 1 })
    fireEvent.click(button('XXX'), { detail: 2 })
    expect(savedNames()).toEqual(['XXX'])
  })

  it('직접 추가한 미션을 두 번 눌러 끄면, 올라온 칸이나 버튼이 눌려도 세지 않는다', () => {
    const mine: Mission = { id: 'm-1', name: '7핀 처리', meaning: '', level: '보통', kind: 'personal' }
    startWith({ missions: [mine] })
    fireEvent.click(button('7핀 처리'), { detail: 1 })
    fireEvent.click(button('사이드 미션 직접 추가'), { detail: 2 })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(button('되돌리기'), { detail: 2 })
    expect(saved().missions).toEqual([])
  })

  it('고치기를 두 번 빨리 눌러 두 번째가 막 올라온 창에 닿아도, 선택지나 빼기 버튼이 눌리지 않는다', () => {
    startWith({ missions: [catalog('9/X')] })
    fireEvent.click(button('9/X 고치기'), { detail: 1 })
    fireEvent.click(inDialog().getByRole('radio', { name: '히든 미션 (팀)' }), { detail: 2 })
    fireEvent.click(inDialog().getByText('어려움'), { detail: 2 })
    fireEvent.click(inDialog().getByRole('button', { name: '이 미션 빼기' }), { detail: 2 })
    expect(saved().missions).toEqual([catalog('9/X')])
    expect(dialog()).toBeInTheDocument()
    // 한 번 누르면 그대로 바뀐다
    fireEvent.click(inDialog().getByRole('radio', { name: '히든 미션 (팀)' }), { detail: 1 })
    expect(saved().missions).toEqual([{ ...catalog('9/X'), kind: 'team' }])
  })

  it('키보드로 누르면(detail 0) 그대로 켜고 끈다', () => {
    open()
    fireEvent.click(button('XXX'), { detail: 0 })
    expect(savedNames()).toEqual(['XXX'])
  })
})

describe('저장하지 못했을 때', () => {
  const fail = () =>
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })

  it('켠 미션을 버리지 않는다. 나갔다 와도 그대로 보이고, 다시 저장하면 함께 저장된다', async () => {
    open()
    const full = fail()
    await press('XXX')
    expect(saved().missions).toEqual([])
    await press(NEXT)
    expect(title()).toBe('미션·달성 점수')
    expect(button(NEXT)).toHaveAccessibleDescription(/아직 저장하지 못했어요/)

    await userEvent.click(screen.getByRole('link', { name: '직원 화면' }))
    await userEvent.click(screen.getByRole('link', { name: '미션·달성 점수' }))
    expect(isOn('XXX')).toBe(true)
    full.mockRestore()
    await press('다시 저장하기')
    expect(savedNames()).toEqual(['XXX'])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('저장하지 못하는 동안 껐다가 되돌린 미션은 남는다', async () => {
    startWith({ missions: [catalog('XXX')] })
    const full = fail()
    await press('XXX')
    await press('되돌리기')
    await userEvent.click(screen.getByRole('link', { name: '직원 화면' }))
    full.mockRestore()
    await press('다시 저장하기')
    expect(savedNames()).toEqual(['XXX'])
  })
})

it('미션을 고쳐도 상품과 접수·뽑기 기록은 그대로다', async () => {
  const BALL = { id: 'ball', name: '볼', grade: 1 as const, quantity: 2 }
  const SNACK = { id: 'snack', name: '스낵', grade: 4 as const, quantity: 68 }
  const opened = openEvent([BALL, SNACK])
  const joined = acceptEntry(addEntry(opened, [[]], NOW)!, 1)!
  const drawing = startDrawing(judgeEntry(joined, 1, { passed: true, succeeded: [[]], teamSucceeded: [] })!, 1)!
  const state = closeResult(voidTickets(drawForEntry(drawing, NOW, () => 0)!, 1)!)
  saveState(state)
  open()
  await userEvent.type(box('이벤트 이름'), '!')
  const result = loadState()
  expect(result).toMatchObject({
    kind: 'ok',
    state: { setup: { name: `${state.setup.name}!` }, prizes: state.prizes, entries: state.entries, draws: state.draws },
  })
  expect(state.draws).toHaveLength(1)
})

describe('이벤트가 열린 동안은 글자만 고친다 [확정 2026-12-17]', () => {
  const pressedButtons = () => screen.queryAllByRole('button').filter((b) => b.hasAttribute('aria-pressed'))

  it('달성 점수·뽑기권 수는 글자로만 보이고, 켠 미션만 보이며 켜고 끄거나 더할 수 없다', () => {
    const state = openEvent()
    saveState(state)
    open()
    expect(screen.getByText(/^이벤트가 열려 있어 글자만 고칠 수 있어요/)).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: '1인당 시작 점수' })).not.toBeInTheDocument()
    const fixed = (label: string) => screen.getByText(label).parentElement?.textContent
    expect(fixed('1인당 시작 점수')).toBe('1인당 시작 점수350점 이상')
    expect(fixed('달성 점수 이상이면 1인당 뽑기권')).toBe('달성 점수 이상이면 1인당 뽑기권2장')
    expect(fixed('1인당 고를 수 있는 사이드 미션')).toBe('1인당 고를 수 있는 사이드 미션3개')
    expect(screen.queryByRole('button', { name: /^달성 점수 이상이면/ })).not.toBeInTheDocument()
    expect(pressedButtons()).toEqual([])
    expect(screen.queryByRole('button', { name: /추가$/ })).not.toBeInTheDocument()
    const names = (name: '사이드 미션' | '히든 미션 · 개인' | '히든 미션 · 팀') =>
      [...section(name).querySelectorAll('.mission-name')].map((el) => el.textContent)
    expect(names('사이드 미션')).toEqual(['더블 스타트', '터키', '끝자리 0', '5프레임 X', '1 1'])
    expect(names('히든 미션 · 개인')).toEqual(['칠 텐', '퍼펙트'])
    expect(names('히든 미션 · 팀')).toEqual(['2인 480점 이상', '팀 퍼펙트'])
    // 글자는 고칠 수 있다
    expect(box('이벤트 이름')).toBeInTheDocument()
    expect(box('점수를 보는 방법')).toBeInTheDocument()
    expect(loadState()).toEqual({ kind: 'ok', state })
  })

  it('미션 고치기 창에서는 이름과 뜻만 고치고, 칸·난이도와 빼기는 없다', async () => {
    const state = openEvent()
    saveState(state)
    open()
    await press('터키 고치기')
    expect(inDialog().queryAllByRole('radio')).toEqual([])
    expect(inDialog().queryByRole('button', { name: '이 미션 빼기' })).not.toBeInTheDocument()
    expect(dialog()).toHaveTextContent('사이드 미션 (개인) · 보통')
    expect(dialog()).toHaveTextContent('이벤트가 열린 동안에는 바꿀 수 없어요.')
    await userEvent.clear(inDialog().getByRole('textbox', { name: '미션 이름' }))
    await userEvent.type(inDialog().getByRole('textbox', { name: '미션 이름' }), '연속 3스트라이크')
    await userEvent.type(inDialog().getByRole('textbox', { name: /^뜻/ }), '!')
    await userEvent.click(inDialog().getByRole('button', { name: '완료' }))
    expect(document.getElementById('turkey-toggle')).toHaveFocus()

    const after = saved()
    expect(after.missions.map((m) => m.name)).toEqual(state.setup.missions.map((m) => (m.id === 'turkey' ? '연속 3스트라이크' : m.name)))
    expect(after.missions.find((m) => m.id === 'turkey')).toEqual({
      ...state.setup.missions.find((m) => m.id === 'turkey'),
      name: '연속 3스트라이크',
      meaning: '터키!',
    })
    expect(loadState()).toMatchObject({ kind: 'ok', state: { status: 'open', box: state.box, entries: [], draws: [] } })
  })

  it('이름을 비우고 닫으면 원래 이름으로 돌아간다', async () => {
    saveState(openEvent())
    open()
    await press('터키 고치기')
    await userEvent.clear(inDialog().getByRole('textbox', { name: '미션 이름' }))
    await userEvent.click(inDialog().getByRole('button', { name: '완료' }))
    expect(savedNames()).toContain('터키')
  })

  it('켠 미션이 없으면 칸마다 알려 준다', () => {
    saveState(openEvent(undefined, { ...openEvent().setup, missions: [] }))
    open()
    expect(within(section('사이드 미션')).getByText('켠 미션이 없어요.')).toBeInTheDocument()
    expect(within(section('히든 미션 · 팀')).getByText('켠 미션이 없어요.')).toBeInTheDocument()
  })

  it('열기를 취소하면 볼링 중인 번호가 있어도 모두 고칠 수 있고, 그 번호는 받을 때의 내용으로 확인한다고 알린다 [확정 2026-12-22]', async () => {
    const before = acceptEntry(addEntry(openEvent(), [['turkey']], NOW)!, 1)!
    saveState(cancelOpen(before)!)
    const view = open()
    expect(
      screen.getByText('아직 뽑지 않은 번호 1개는 받을 때의 미션과 달성 점수로 확인해요. 여기서 바꾼 내용은 새로 받는 번호부터 써요.'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/글자만 고칠 수 있어요/)).not.toBeInTheDocument()
    // 화면을 열기만 해서는 아무것도 남기지 않는다
    expect(loadState()).toEqual({ kind: 'ok', state: cancelOpen(before) })

    await press('터키')
    const after = loadState()
    expect(savedNames()).not.toContain('터키')
    expect(after).toMatchObject({ kind: 'ok', state: { pastSetups: [before.setup], entries: [{ no: 1, pastSetup: 0 }] } })
    view.unmount()

    // 진행 중인 번호가 없으면 안내도 없다
    saveState({ ...cancelOpen(before)!, entries: [] })
    open()
    expect(screen.queryByText(/아직 뽑지 않은 번호/)).not.toBeInTheDocument()
  })

  it('이벤트 이름을 비우면 저장하지 않고 바로 알려 준다. 볼러에게는 전 이름이 보인다', async () => {
    const state = openEvent()
    saveState(state)
    const view = open()
    await userEvent.clear(box('이벤트 이름'))
    expect(box('이벤트 이름')).toHaveAccessibleDescription(
      '이벤트 이름을 적어 주세요. 고치기 전까지 볼러에게는 전에 적은 이름이 보여요.',
    )
    expect(saved().name).toBe(state.setup.name)
    await userEvent.type(box('이벤트 이름'), '연말')
    expect(saved().name).toBe('연말')
    reopen(view)
    expect(box('이벤트 이름')).toHaveValue('연말')
  })

  it('다른 미션과 같은 이름으로 바꾸면 저장하지 않고 창 안에서 알려 준다', async () => {
    saveState(openEvent())
    open()
    await press('터키 고치기')
    const nameBox = inDialog().getByRole('textbox', { name: '미션 이름' })
    // 적는 대로 저장되므로 한 번에 붙여 넣는다 (한 글자씩 치면 '더블 스타'까지는 저장된다)
    await userEvent.clear(nameBox)
    await userEvent.paste('더블 스타트')
    expect(nameBox).toHaveAccessibleDescription(
      '같은 이름의 미션이 있어요. 이름을 바꿔 주세요. 고치기 전까지 볼러에게는 전에 적은 이름이 보여요.',
    )
    expect(savedNames().filter((n) => n === '더블 스타트')).toHaveLength(1)
    expect(savedNames()).toContain('터키')
  })

  it('점수를 보는 방법에서 Enter 를 누르면 다음 칸이 없으므로 키보드를 닫는다', async () => {
    saveState(openEvent())
    open()
    const guide = box('점수를 보는 방법')
    expect(guide).toHaveAttribute('enterkeyhint', 'done')
    await userEvent.click(guide)
    await userEvent.keyboard('{Enter}')
    expect(guide).not.toHaveFocus()
  })
})
