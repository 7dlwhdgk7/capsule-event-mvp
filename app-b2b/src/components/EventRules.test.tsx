// 도전하기 전 규칙 한 장 [확정 2026-12-24]: '도전하기' → 규칙 → '확인했어요' → 인원 (B-05, B-16)
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App'
import { MISSION_CATALOG } from '../data/missions'
import { SHEET_NOTICE, SHEET_SCORE_RULES } from '../data/sheetRules'
import type { EventSetup } from '../domain/types'
import { ASK_MS } from '../pages/Join'
import { STORAGE_KEY, saveState } from '../storage/store'
import { PRIZES_500 } from '../../tests/fixtures/capsule'
import { SETUP, openEvent } from '../../tests/fixtures/entry'
import { EventRules } from './EventRules'

beforeEach(() => localStorage.clear())
afterEach(() => vi.useRealTimers())

const SHEET: EventSetup = { ...SETUP, scoreGuide: '2게임 합계', scoreRules: SHEET_SCORE_RULES, notice: SHEET_NOTICE }
const show = (part: Partial<EventSetup> = {}, raised = 0) => render(<EventRules setup={{ ...SHEET, ...part }} raised={raised} />)
const score = () => screen.getByRole('region', { name: '달성 점수' })
const items = (region: HTMLElement) => within(region).getAllByRole('listitem').map((li) => li.textContent)
/** 이름 → 값 */
const rules = () =>
  Object.fromEntries(
    within(screen.getByRole('region', { name: '핸디와 뽑기권' }))
      .getAllByRole('term')
      .map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]),
  )

describe('달성 점수', () => {
  it('시트처럼 1명부터 6명까지의 점수와 오르는 규칙을 보여 준다', () => {
    show()
    expect(score()).toHaveTextContent('1인 기준 350점 이상2게임 합계 점수예요. 팀은 모두 더한 점수로 봐요.')
    expect(items(score())).toEqual([
      '1명 350점',
      '2명 700점',
      '3명 1,050점',
      '4명 1,400점',
      '5명 1,750점',
      '6명 2,100점',
      '1등 상품이 나올 때마다 1인당 5점씩 올라요.',
      '월요일마다 시작 점수 350점으로 돌아가요.',
      '번호를 받으면 그때 점수로 정해져요. 그 뒤에 1등이 나와도 오르지 않아요.',
    ])
  })

  it('오른 만큼 더한 지금 점수를 보여 주고, 돌아갈 점수는 시작 점수다', () => {
    show({}, 10)
    expect(score()).toHaveTextContent('1인 기준 360점 이상')
    expect(items(score()).slice(0, 2)).toEqual(['1명 360점', '2명 720점'])
    expect(score()).toHaveTextContent('월요일마다 시작 점수 350점으로 돌아가요.')
  })

  it('점수 안내 글이 비어 있으면 그 줄이 없다', () => {
    show({ scoreGuide: ' ' })
    expect(score()).not.toHaveTextContent('점수예요.')
  })

  it('점수가 오르지 않는 이벤트면 오른다는 말도, 받을 때 정해진다는 말도 없다', () => {
    show({ scoreRules: { ...SHEET_SCORE_RULES, rise: 0 } })
    expect(items(score())).toHaveLength(6)
  })
})

describe('핸디와 뽑기권, 이용 안내', () => {
  it('시트의 핸디, 프로 점수, 뽑기권 규칙', () => {
    show()
    expect(rules()).toEqual({
      '여자 핸디': '게임당 15점2게임이면 달성 점수에서 30점을 빼요',
      프로: '남자 410점 · 여자 400점점수가 오르지 않고 늘 같아요',
      // 달성 점수와 같아도 통과하므로 '넘으면'이 아니라 '이상이면' [확정 2026-12-22]
      '기본 뽑기권': '달성 점수 이상이면 1인당 2장',
      '미션 뽑기권': '달성 점수 이상이어야 성공한 미션의 뽑기권도 받아요',
      '사용 기한': '뽑기권은 받은 날 영업이 끝날 때까지만 쓸 수 있어요',
      '새 회차': '1등이 모두 나오면 캡슐통을 새로 채워 다음 회차를 열어요그때 달성 점수도 시작 점수로 돌아가요',
    })
  })

  it('핸디와 프로를 쓰지 않고 미션이 없으면 그 줄도 없다', () => {
    show({ scoreRules: { ...SHEET_SCORE_RULES, womanHandicap: 0, proMan: 0, proWoman: 0 }, missions: [], baseDraws: 0 })
    expect(Object.keys(rules())).toEqual(['기본 뽑기권', '사용 기한', '새 회차'])
    expect(rules()['기본 뽑기권']).toBe('없어요')
    expect(screen.queryByRole('button', { name: /히든 미션/ })).not.toBeInTheDocument()
  })

  it('이용 안내는 사장님이 적은 줄을 그대로, 빈 줄은 빼고 보여 준다. 다 비우면 칸도 없다', () => {
    const view = show({ notice: '참가비는 직원에게 물어봐 주세요.\n\n  한 테이블에서 함께 쳐요. \n' })
    expect(items(screen.getByRole('region', { name: '이용 안내' }))).toEqual([
      '참가비는 직원에게 물어봐 주세요.',
      '한 테이블에서 함께 쳐요.',
    ])
    view.unmount()
    show({ notice: ' \n' })
    expect(screen.queryByRole('region', { name: '이용 안내' })).not.toBeInTheDocument()
  })

  it('처음 채워 둔 이용 안내는 일곱 줄이고, 사용자가 뺀 규칙은 없다', () => {
    show()
    expect(items(screen.getByRole('region', { name: '이용 안내' }))).toEqual([
      '참가비는 1조(2게임)당 6,000원이에요. 게임비는 따로 내요.',
      '2명 이상이면 한 테이블에서 함께 쳐요.',
      '상품과 볼링공 파운드는 바꿔 드리지 않아요.',
      '매장의 다른 패키지와 함께 쓸 수 없어요.',
      '정기전과 교류전 때는 참여할 수 없어요.',
      '중간에 그만두면 참가비를 돌려드리지 않고, 게임비는 2게임 요금을 받아요.',
      '10점·20점 핸디 쿠폰은 게임을 시작한 뒤에도 쓸 수 있어요. 다음 회차까지만 쓸 수 있어요.',
    ])
    expect(screen.queryByText(/3회|실패하면/)).not.toBeInTheDocument()
  })
})

describe('히든 미션 안내', () => {
  const group = (name: string) => screen.getByRole('group', { name })

  it('켠 히든 미션만 접어 두고, 펼치면 이름·뜻·난이도·뽑기권을 보여 준다', async () => {
    const extra = MISSION_CATALOG.find((m) => m.id === 'hidden-7-10')!
    const blank = { ...SETUP.missions[5], id: 'blank', name: '  ' }
    show({ missions: [...SETUP.missions, { ...extra, id: 'extra', name: '7-10 스플릿' }, blank] })
    // 이름을 비운 미션은 세지 않는다
    const fold = screen.getByRole('button', { name: '히든 미션 5개' })
    expect(fold).toHaveAttribute('aria-expanded', 'false')
    expect(fold).toHaveAccessibleDescription('고르지 않아도 성공하면 뽑기권을 줘요')
    await userEvent.click(fold)
    expect(group('히든 미션 · 개인')).toHaveTextContent(
      '고르지 않아도 성공하면 줘요. 성공할 때마다 주고, 2장짜리는 한 사람에게 한 번만 줘요.',
    )
    expect(group('히든 미션 · 개인')).toHaveTextContent('7-10 스플릿')
    expect(group('히든 미션 · 개인')).toHaveTextContent(/퍼펙트중급뽑기권 2장/)
    expect(group('히든 미션 · 팀')).toHaveTextContent('고르지 않아도 2명 이상인 팀이 함께 성공하면 줘요.')
    // 히든(팀) 미션 뽑기권은 인원만큼 곱하지 않고 팀에 준다
    expect(group('히든 미션 · 팀')).toHaveTextContent(/팀 퍼펙트중급팀에 뽑기권 2장$/)
    expect(screen.queryByText('이름 없는 미션')).not.toBeInTheDocument()
    expect(screen.getByText('모든 미션은 한 게임 안에서 판정해요.')).toBeInTheDocument()
  })
})

describe('규칙을 확인해야 도전할 수 있다', () => {
  const open = () => {
    saveState(openEvent(PRIZES_500, SHEET))
    return render(
      <StrictMode>
        <MemoryRouter initialEntries={['/join']}>
          <AppRoutes />
        </MemoryRouter>
      </StrictMode>,
    )
  }
  const title = () => screen.getByRole('heading', { level: 1 }).textContent

  it("'확인했어요'를 눌러야 인원을 고른다. '처음으로'를 누르면 대기 화면으로", async () => {
    open()
    expect(title()).toBe('도전하기 전에 확인해 주세요')
    expect(screen.queryByRole('button', { name: '2명' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '확인했어요' }))
    expect(title()).toBe('몇 명이 함께 도전하나요?')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    await userEvent.click(screen.getByRole('button', { name: '처음으로' }))
    expect(screen.getByRole('button', { name: '화면을 누르면 시작해요' })).toBeInTheDocument()
  })

  it('빠르게 두 번 눌러도 인원까지 골라지지 않는다', () => {
    open()
    const at = { clientX: 180, clientY: 700 }
    fireEvent.click(screen.getByRole('button', { name: '확인했어요' }), { ...at, detail: 1 })
    fireEvent.click(screen.getByRole('button', { name: '5명' }), { ...at, detail: 2 })
    expect(title()).toBe('몇 명이 함께 도전하나요?')
  })

  it('규칙만 읽다 가면 묻지 않고 대기 화면으로 돌아간다. 번호는 나가지 않는다', () => {
    vi.useFakeTimers()
    open()
    act(() => vi.advanceTimersByTime(ASK_MS))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '화면을 누르면 시작해요' })).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).entries).toEqual([])
  })
})
