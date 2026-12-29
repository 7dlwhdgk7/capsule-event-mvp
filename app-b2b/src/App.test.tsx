// Task 1 완료 확인: 화면이 모두 열린다. 볼러용 창에는 볼러 화면만, 운영자용 창에는 직원과 사장님 화면만 있다 [확정 2026-12-29].
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App, { AppRoutes } from './App'
import { roleAt } from '../tests/windows'
import { ROUTE_LIST, ROUTES } from './routes'
import type { RouteInfo } from './routes'

function Back() {
  const navigate = useNavigate()
  return <button onClick={() => void navigate(-1)}>테스트용 뒤로</button>
}

function renderAt(...history: string[]) {
  return render(
    <MemoryRouter initialEntries={history} initialIndex={history.length - 1}>
      <AppRoutes role={roleAt(history[0])} />
      <Back />
    </MemoryRouter>,
  )
}

const heading = (name: string) => screen.queryByRole('heading', { level: 1, name })
/** 카운터 첫 화면과 상품과 확률은, 이벤트를 열기 전에는 큰 제목이 준비 중 안내다 (Task 8) */
const PREPARING = '이벤트를 준비하고 있어요'
/** 직원 화면은 이벤트를 열기 전에는 이름이 '이벤트 준비'다 [확정 2026-12-29] */
const PREPARE = '이벤트 준비'
const titleOf = ({ path, title }: RouteInfo) =>
  // 성공 인증은 이벤트가 열려 있을 때만 쓴다. 아니면 첫 화면으로 간다
  path === ROUTES.home.path || path === ROUTES.guide.path || path === ROUTES.claim.path ? PREPARING : path === ROUTES.staff.path ? PREPARE : title

/** 뽑는 팀이 없으면 뽑기 화면은 첫 화면으로 보낸다. 뽑는 때의 모습은 Draw.test 에서 본다 */
const OPENABLE = ROUTE_LIST.filter((r) => r.path !== ROUTES.draw.path)

describe('화면 이동', () => {
  it('화면은 계획서 1.3대로 12개다', () => {
    expect(ROUTE_LIST).toHaveLength(12)
  })

  it.each(OPENABLE)('$title 화면이 열린다 ($path)', (route) => {
    const { path, role } = route
    renderAt(path)
    expect(heading(titleOf(route))).toBeInTheDocument()
    const header = within(screen.getByRole('banner'))
    expect(header.getByText(role === 'bowler' ? '볼링장 캡슐 이벤트' : '운영자용')).toBeInTheDocument()
    // 볼러용에는 운영자 화면으로 가는 버튼도 링크도 없고, 운영자용에는 직원 화면으로 돌아가는 링크만 있다
    expect(header.queryAllByRole('button')).toEqual([])
    expect(header.queryAllByRole('link').map((a) => a.textContent)).toEqual(role === 'bowler' || path === '/staff' ? [] : [PREPARE])
  })

  // 창마다 자기 화면만 있다. 볼러가 주소를 바꿔도 운영자 화면은 열리지 않는다
  it.each(ROUTE_LIST)('다른 창에서 $path 주소를 열면 그 창의 첫 화면이 나온다', ({ path, role }) => {
    const other = role === 'bowler' ? 'operator' : 'bowler'
    render(
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes role={other} />
      </MemoryRouter>,
    )
    expect(heading(other === 'bowler' ? PREPARING : PREPARE)).toBeInTheDocument()
  })

  it('없는 주소는 그 창의 첫 화면으로 간다', () => {
    renderAt('/없는-주소')
    expect(heading(PREPARING)).toBeInTheDocument()
  })

  // 상품과 확률은 볼러가 대기 화면을 눌러서만, 미션 고르기는 그 화면의 '도전하기'로만, 성공 확인, 뽑기, 상품 지급은 직원이 번호를 눌러야 간다 (Staff.test, StaffPrizes.test)
  // 최종 확인과 새 회차 열기는 할 수 있을 때만 칸이 생긴다 (OwnerWork.test)
  it.each([
    ['상품 입력하기', ROUTES.box.title],
    ['미션 정하기', ROUTES.missions.title],
  ])("이벤트 준비에서 '%s'를 누르면 %s 화면으로 간다", async (name, title) => {
    renderAt('/staff')
    await userEvent.click(screen.getByRole('link', { name }))
    expect(heading(title)).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveFocus()
  })

  it('첫 화면으로 돌아온 뒤 뒤로 가기를 눌러도 끝낸 일의 화면이 나오지 않는다', async () => {
    renderAt('/staff', '/staff')
    await userEvent.click(screen.getByRole('link', { name: '상품 입력하기' }))
    await userEvent.click(screen.getByRole('link', { name: PREPARE }))
    expect(heading(PREPARE)).toBeInTheDocument()
    await userEvent.click(screen.getByText('테스트용 뒤로'))
    expect(heading(PREPARE)).toBeInTheDocument()
  })
})

describe('어느 화면으로 쓸지 고르기 [확정 2026-12-29]', () => {
  const openAt = (search: string) => {
    window.history.replaceState(null, '', `/${search}`)
    return render(<App />)
  }
  beforeEach(() => {
    // 차례표가 늘 비어 있는 브라우저
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: { request: (_name: string, _options: unknown, run: () => Promise<void>) => Promise.resolve().then(run) },
    })
  })
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'locks')
    window.history.replaceState(null, '', '/')
  })

  it.each(['', '?screen=', '?screen=owner'])("주소에 정한 화면이 없으면(%j) 볼러용과 운영자용을 고른다", (search) => {
    openAt(search)
    expect(heading('어떤 화면을 열까요?')).toBeInTheDocument()
    const links = screen.getAllByRole('link')
    expect(links.map((a) => a.querySelector('strong')!.textContent)).toEqual(['볼러용 화면', '운영자용 화면'])
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['?screen=bowler', '?screen=operator'])
  })

  it.each([
    ['?screen=bowler', '볼러용 · 볼링장 캡슐 이벤트', PREPARING],
    ['?screen=operator', '운영자용 · 볼링장 캡슐 이벤트', PREPARE],
  ])('%s 로 열면 묻지 않고 그 화면이 나온다. 창 이름으로도 가른다', async (search, name, title) => {
    openAt(search)
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(document.title).toBe(name)
  })
})
