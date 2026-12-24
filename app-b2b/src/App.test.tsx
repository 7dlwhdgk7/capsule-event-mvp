// Task 1 완료 확인: 화면이 모두 열리고, '직원' 버튼은 2초 눌러야 열리며, 뒤로 가기로 직원 화면에 들어갈 수 없다.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from './App'
import { HOLD_MS } from './components/HoldButton'
import { ROUTE_LIST, ROUTES } from './routes'
import type { RouteInfo } from './routes'

function Back() {
  const navigate = useNavigate()
  return <button onClick={() => void navigate(-1)}>테스트용 뒤로</button>
}

function renderAt(...history: string[]) {
  return render(
    <MemoryRouter initialEntries={history} initialIndex={history.length - 1}>
      <AppRoutes />
      <Back />
    </MemoryRouter>,
  )
}

const heading = (name: string) => screen.queryByRole('heading', { level: 1, name })
/** 카운터 첫 화면과 이벤트 안내의 큰 제목은 이벤트 이름이고, 열기 전에는 준비 중 안내다 (Task 8) */
const PREPARING = '이벤트를 준비하고 있어요'
const titleOf = ({ path, title }: RouteInfo) => (path === ROUTES.home.path || path === ROUTES.guide.path ? PREPARING : title)
const staffButton = () => screen.getByRole('button', { name: /^직원/ })
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

describe('화면 이동', () => {
  it('화면은 계획서 1.3대로 11개다', () => {
    expect(ROUTE_LIST).toHaveLength(11)
  })

  it.each(ROUTE_LIST)('$title 화면이 열린다 ($path)', (route) => {
    const { path, area } = route
    renderAt(path)
    expect(heading(titleOf(route))).toBeInTheDocument()
    const header = within(screen.getByRole('banner'))
    const name = { bowler: '볼링장 캡슐 이벤트', staff: '직원용', owner: '사장님용' }[area]
    expect(header.getByText(name)).toBeInTheDocument()
    // 직원 버튼은 볼러 화면에만, 이동 링크는 직원·사장님 화면에만 있다
    expect(header.queryAllByRole('button')).toHaveLength(area === 'bowler' ? 1 : 0)
    expect(header.queryAllByRole('link').length > 0).toBe(area !== 'bowler')
  })

  it('없는 주소는 카운터 첫 화면으로 간다', () => {
    renderAt('/없는-주소')
    expect(heading(PREPARING)).toBeInTheDocument()
  })

  // 이벤트 안내는 볼러가 대기 화면을 눌러서만, 미션 고르기는 이벤트 안내의 '도전하기'로만, 성공 확인, 뽑기, 상품 지급은 직원이 번호를 눌러야 간다 (Staff.test, StaffPrizes.test)
  const NOT_FROM_STAFF: string[] = [ROUTES.home, ROUTES.guide, ROUTES.staff, ROUTES.join, ROUTES.check, ROUTES.draw, ROUTES.prizes].map((r) => r.path)
  it.each(ROUTE_LIST.filter((r) => !NOT_FROM_STAFF.includes(r.path)))(
    '직원 화면에서 $title 화면으로 간다',
    async ({ title }) => {
      renderAt('/staff')
      await userEvent.click(screen.getByRole('link', { name: title }))
      expect(heading(title)).toBeInTheDocument()
      expect(screen.getByRole('main')).toHaveFocus()
    },
  )

  it('볼러 화면으로 돌아온 뒤 뒤로 가기를 눌러도 직원·사장님 화면이 나오지 않는다', async () => {
    renderAt('/', '/staff')
    await userEvent.click(screen.getByRole('link', { name: ROUTES.box.title }))
    await userEvent.click(screen.getByRole('link', { name: '볼러 화면' }))
    expect(heading(PREPARING)).toBeInTheDocument()
    await userEvent.click(screen.getByText('테스트용 뒤로'))
    expect(heading(PREPARING)).toBeInTheDocument()
  })
})

describe("'직원' 버튼", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it.each(['/', '/draw'])('%s 에서 2초 누르면 직원 화면이 열린다', (path) => {
    renderAt(path)
    fireEvent.pointerDown(staffButton(), { button: 0 })
    wait(HOLD_MS - 1)
    expect(heading('직원 화면')).not.toBeInTheDocument()
    wait(1)
    expect(heading('직원 화면')).toBeInTheDocument()
  })

  it.each(['pointerUp', 'pointerLeave', 'pointerCancel', 'blur'] as const)(
    '2초가 되기 전에 떼거나 벗어나면 열리지 않는다 (%s)',
    (event) => {
      renderAt('/')
      fireEvent.pointerDown(staffButton(), { button: 0 })
      wait(HOLD_MS - 100)
      fireEvent[event](staffButton())
      wait(HOLD_MS)
      expect(heading('직원 화면')).not.toBeInTheDocument()
    },
  )

  it('짧게 여러 번 눌러도 시간이 더해지지 않는다', () => {
    renderAt('/')
    for (let i = 0; i < 5; i++) {
      fireEvent.pointerDown(staffButton(), { button: 0 })
      wait(600)
      fireEvent.pointerUp(staffButton())
      fireEvent.click(staffButton())
    }
    wait(HOLD_MS)
    expect(heading('직원 화면')).not.toBeInTheDocument()
  })

  it.each(['Enter', ' '])('키보드(%j)도 2초 누르고 있어야 열린다', (key) => {
    renderAt('/')
    fireEvent.keyDown(staffButton(), { key })
    wait(500)
    fireEvent.keyUp(staffButton(), { key })
    wait(HOLD_MS)
    expect(heading('직원 화면')).not.toBeInTheDocument()

    fireEvent.keyDown(staffButton(), { key })
    wait(1000)
    fireEvent.keyDown(staffButton(), { key, repeat: true })
    wait(1000)
    expect(heading('직원 화면')).toBeInTheDocument()
  })
})
