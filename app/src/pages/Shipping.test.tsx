// Task 21 완료 확인: 상품 2개를 골라 신청하면 완료 화면이 나오고, 마이페이지에서 그 2개만 "신청 완료(체험)", 나머지는 "신청 전"이다.
// 현장에서 받을 상품은 직원 확인을 누르고 한 번 더 확인해야 "지급 완료(체험)"가 된다.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LOGIN_HEADING } from '../../tests/fixtures/home'
import { AppRoutes } from '../App'
import { FULL_BOX, findPrize } from '../data/prizes'
import type { AppState, DrawRecord } from '../domain/types'
import { ROUTES } from '../routes'
import { STORAGE_KEY, createInitialState } from '../storage/store'

function Address() {
  return <output aria-label="지금 주소">{useLocation().pathname}</output>
}

/** 회원1로 로그인한 휴대폰에서 상품 받기 화면을 연다 */
function open(draws: DrawRecord[], rest: Partial<AppState> = {}) {
  cleanup()
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ ...createInitialState(FULL_BOX), nickname: '회원1', draws, ...rest } satisfies AppState),
  )
  render(
    <MemoryRouter initialEntries={[ROUTES.shipping.path]}>
      <AppRoutes />
      <Address />
    </MemoryRouter>,
  )
}

const draw = (id: string, prizeId: string, shipping: DrawRecord['shipping'] = 'none'): DrawRecord => {
  const { name, grade } = findPrize(prizeId)!
  return { id, prizeId, prizeName: name, grade, round: 1, drawnAt: '2026-12-22T05:04:00.000Z', shipping }
}
const BALL = draw('d1', 'designated-ball')
const TOWEL = draw('d2', 'ball-towel')
const SHIRT = draw('d3', 'p-tshirt')
const SNACK = draw('d4', 'snack-voucher')
const CASH = draw('d5', 'cash-30000')

const shipping = () =>
  Object.fromEntries((JSON.parse(localStorage.getItem(STORAGE_KEY)!) as AppState).draws.map((d) => [d.id, d.shipping]))
const heading = (name: string, level = 1) => screen.queryByRole('heading', { level, name })
const box = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name })
const boxes = () => screen.queryAllByRole<HTMLInputElement>('checkbox')
const count = () => within(screen.getByRole('group')).getByRole('status')
/** 완료 화면의 신청한 상품 */
const sent = () => within(screen.getByRole('main')).getAllByRole('listitem').map((li) => li.textContent)
const submit = () => screen.getByRole('button', { name: '배송 신청하기' })
const onsite = () => screen.getByRole('region', { name: '현장에서 받을 상품' })
const onsiteRows = () => within(onsite()).getAllByRole('listitem').map((li) => li.textContent)
const staff = (name: string) => screen.getByRole('button', { name: `${name} 직원 확인` })

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('상품 받기 (F-16 화면만, Task 21)', () => {
  it('로그인 전에 열면 로그인을 거쳐 이 화면으로 온다', async () => {
    open([BALL], { nickname: null })
    expect(heading(LOGIN_HEADING)).toBeInTheDocument()
    await userEvent.type(screen.getByRole('textbox', { name: '닉네임' }), '회원1')
    await userEvent.click(screen.getByRole('checkbox', { name: '모두 동의' }))
    await userEvent.click(screen.getByRole('button', { name: '시작하기' }))
    expect(heading('상품 받기')).toBeInTheDocument()
  })

  it('택배로 받을 상품과 현장에서 받을 상품을 높은 등급부터 나눠 보여 주고, 끝난 상품은 뺀다', () => {
    open([TOWEL, SNACK, BALL, CASH, draw('d6', 'muller', 'requested'), draw('d7', 'cash-5000', 'handed')])
    expect(boxes().map((b) => b.labels![0].textContent)).toEqual(['전체 선택', 'S등급 지정볼', 'B등급 볼타올'])
    expect(onsiteRows()).toEqual(['A등급 현금 30,000원현금 30,000원 직원 확인', 'C등급 스낵 이용권스낵 이용권 직원 확인'])
    expect(heading('택배로 받을 상품 2개', 2)).toBeInTheDocument()
    expect(heading('현장에서 받을 상품 2개', 2)).toBeInTheDocument()
  })

  it('한 가지만 있으면 그 묶음만 나온다', () => {
    open([SNACK])
    expect(boxes()).toHaveLength(0)
    expect(screen.queryByRole('button', { name: '배송 신청하기' })).not.toBeInTheDocument()
    expect(screen.queryByText('받는 곳')).not.toBeInTheDocument()
    open([BALL])
    expect(screen.queryByRole('region', { name: '현장에서 받을 상품' })).not.toBeInTheDocument()
  })

  it.each([
    ['뽑은 상품이 없을 때', []],
    ['모두 끝났을 때', [draw('d1', 'designated-ball', 'requested'), draw('d2', 'snack-voucher', 'handed')]],
  ])('받을 상품이 없으면 알리고 내 상품함으로 보낸다: %s', async (_when, draws) => {
    open(draws)
    expect(heading('지금 받을 상품이 없어요', 2)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: '내 상품함 보기' }))
    expect(screen.getByLabelText('지금 주소')).toHaveTextContent(/^\/my$/)
  })
})

describe('택배로 받을 상품', () => {
  it('처음에는 아무것도 고르지 않았고, 신청 버튼은 까닭과 함께 막혀 있다', () => {
    open([BALL, TOWEL])
    expect(boxes().map((b) => b.checked)).toEqual([false, false, false])
    expect(count()).toHaveTextContent('0개 고름')
    expect(submit()).toBeDisabled()
    expect(submit()).toHaveAccessibleDescription('받을 상품을 고르면 누를 수 있어요.')
  })

  it('"전체 선택"은 모두 고르고 모두 뺀다. 일부만 고르면 가운데 상태다', async () => {
    open([BALL, TOWEL])
    await userEvent.click(box('전체 선택'))
    expect(boxes().map((b) => b.checked)).toEqual([true, true, true])
    expect(count()).toHaveTextContent('2개 고름')
    await userEvent.click(box('B등급 볼타올'))
    expect(box('전체 선택')).not.toBeChecked()
    expect(box('전체 선택').indeterminate).toBe(true)
    expect(count()).toHaveTextContent('1개 고름')
    await userEvent.click(box('전체 선택'))
    await userEvent.click(box('전체 선택'))
    expect(boxes().map((b) => b.checked)).toEqual([false, false, false])
    expect(box('전체 선택').indeterminate).toBe(false)
    expect(submit()).toBeDisabled()
  })

  it('체크 칸에서 Enter를 눌러도 고르던 중에 신청되지 않는다', async () => {
    open([BALL, TOWEL])
    await userEvent.click(box('S등급 지정볼'))
    box('B등급 볼타올').focus()
    await userEvent.keyboard('{Enter}')
    expect(shipping()).toEqual({ d1: 'none', d2: 'none' })
    expect(heading('상품 받기')).toBeInTheDocument()
    // 신청 버튼에서는 Enter로 신청한다
    submit().focus()
    await userEvent.keyboard('{Enter}')
    expect(shipping()).toEqual({ d1: 'requested', d2: 'none' })
  })

  it('받는 곳은 예시만 보이고 적을 수 있는 칸이 없다', () => {
    open([BALL])
    const place = screen.getByRole('region', { name: '받는 곳' })
    expect([...place.querySelectorAll('dd')].map((dd) => dd.textContent)).toEqual([
      '회원1',
      '010-0000-0000',
      '○○시 ○○구 ○○로 1',
    ])
    expect(place).toHaveTextContent('체험판이라 예시로 채워 뒀어요. 실제 주소는 받지 않아요.')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('2개를 골라 신청하면 그 2개가 완료 화면에 나오고, 마이페이지에서도 그 2개만 신청 완료다', async () => {
    open([TOWEL, BALL, SHIRT, SNACK])
    await userEvent.click(box('S등급 지정볼'))
    await userEvent.click(box('B등급 볼타올'))
    await userEvent.click(submit())
    expect(heading('배송 신청을 마쳤어요')).toHaveFocus()
    expect(heading('신청한 상품 2개', 2)).toBeInTheDocument()
    expect(sent()).toEqual(['S등급 지정볼', 'B등급 볼타올'])
    expect(screen.getByText('체험판이라 실제로 보내지 않아요.')).toBeInTheDocument()
    expect(shipping()).toEqual({ d1: 'requested', d2: 'requested', d3: 'none', d4: 'none' })

    await userEvent.click(screen.getByRole('link', { name: '내 상품함 보기' }))
    const rows = within(screen.getByRole('tabpanel')).getAllByRole('listitem')
    expect(rows.map((li) => [li.children[0].textContent, li.children[1].textContent])).toEqual([
      ['지정볼', '신청 완료(체험)'],
      ['P사 티셔츠', '신청 전'],
      ['볼타올', '신청 완료(체험)'],
      ['스낵 이용권', '현장 지급 전'],
    ])
  })

  it('다른 탭에서 먼저 신청한 상품은 목록과 고른 개수에서 빠진다', async () => {
    open([BALL, TOWEL])
    await userEvent.click(box('전체 선택'))
    const other = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as AppState
    other.draws[0].shipping = 'requested'
    const raw = JSON.stringify(other)
    act(() => {
      localStorage.setItem(STORAGE_KEY, raw)
      window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, newValue: raw }))
    })
    expect(boxes().map((b) => b.labels![0].textContent)).toEqual(['전체 선택', 'B등급 볼타올'])
    expect(count()).toHaveTextContent('1개 고름')
    await userEvent.click(submit())
    expect(sent()).toEqual(['B등급 볼타올'])
  })
})

describe('현장에서 받을 상품', () => {
  it('직원 확인을 누르면 상품 이름과 함께 한 번 더 묻고, 확인해야 지급 완료가 된다', async () => {
    open([SNACK, CASH])
    await userEvent.click(staff('스낵 이용권'))
    const sheet = screen.getByRole('dialog', { name: '상품을 지급할까요?' })
    expect(sheet).toHaveTextContent('C등급 스낵 이용권')
    expect(sheet).toHaveTextContent('정식 서비스에서는 직원이 상품을 건넨 뒤에 눌러요. 누르면 되돌릴 수 없어요.')
    expect(shipping()).toEqual({ d4: 'none', d5: 'none' })

    await userEvent.click(within(sheet).getByRole('button', { name: '지급 완료' }))
    expect(shipping()).toEqual({ d4: 'handed', d5: 'none' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    // 줄은 그 자리에 남아 끝났다고 알리고, 남은 개수가 준다
    expect(onsiteRows()).toEqual(['A등급 현금 30,000원현금 30,000원 직원 확인', 'C등급 스낵 이용권지급 완료(체험)'])
    expect(heading('현장에서 받을 상품 1개', 2)).toBeInTheDocument()
    await waitFor(() => expect(within(onsite()).getAllByRole('listitem')[1]).toHaveFocus())
  })

  it('체험판에서는 직접 눌러 보라고 하고, 실제로 지급하지 않는다고 알린다 (확인해 줄 직원이 없다)', () => {
    open([SNACK])
    expect(onsite()).toHaveTextContent(
      '정식 서비스에서는 직원이 확인해요. 체험판에서는 직접 눌러 보세요. 실제로 지급하지는 않아요.',
    )
  })

  it('차례로 모두 받으면 끝난 줄이 모두 남고, 다 받았다고 알린다', async () => {
    open([SNACK, CASH])
    for (const name of ['현금 30,000원', '스낵 이용권']) {
      // 받을 상품이 남아 있는 동안에는 나가는 버튼을 두지 않는다
      expect(screen.queryByRole('link', { name: '내 상품함 보기' })).not.toBeInTheDocument()
      await userEvent.click(staff(name))
      await userEvent.click(screen.getByRole('button', { name: '지급 완료' }))
    }
    expect(shipping()).toEqual({ d4: 'handed', d5: 'handed' })
    expect(onsiteRows()).toEqual(['A등급 현금 30,000원지급 완료(체험)', 'C등급 스낵 이용권지급 완료(체험)'])
    expect(onsite()).toHaveTextContent('현장에서 받을 상품을 모두 받았어요.')
    expect(screen.getByRole('link', { name: '내 상품함 보기' })).toHaveAttribute('href', ROUTES.my.path)
  })

  it('"닫기"를 누르면 그대로이고, 누르던 버튼으로 돌아간다', async () => {
    open([SNACK, CASH])
    await userEvent.click(staff('스낵 이용권'))
    await userEvent.click(screen.getByRole('button', { name: '닫기' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(shipping()).toEqual({ d4: 'none', d5: 'none' })
    await waitFor(() => expect(staff('스낵 이용권')).toHaveFocus())
  })

  it.each([
    ['PC', 2],
    ['휴대폰', 1],
  ])('"직원 확인"을 빠르게 두 번 눌러도 지급되지 않는다 (%s 방식: detail %i)', (_device, detail) => {
    open([SNACK])
    fireEvent.click(staff('스낵 이용권'), { detail: 1, clientX: 180, clientY: 700 })
    fireEvent.click(screen.getByRole('button', { name: '지급 완료' }), { detail, clientX: 180, clientY: 700 })
    expect(shipping()).toEqual({ d4: 'none' })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('현장 상품을 받아도 택배로 고른 것은 그대로 남는다', async () => {
    open([BALL, SNACK])
    await userEvent.click(box('S등급 지정볼'))
    await userEvent.click(staff('스낵 이용권'))
    await userEvent.click(screen.getByRole('button', { name: '지급 완료' }))
    expect(box('S등급 지정볼')).toBeChecked()
    expect(submit()).toBeEnabled()
  })
})
