// Task 7 완료 확인: 모든 화면에 헤더·체험판 띠·푸터가 보이고, "처음부터 다시 체험"은 확인 후 기록을 지우고 홈으로 간다.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HashRouter, MemoryRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOME_HEADING, LOGIN_HEADING } from '../../tests/fixtures/home'
import { AppRoutes } from '../App'
import { BASIC_EVENT } from '../data/events'
import { FULL_BOX } from '../data/prizes'
import type { AppState } from '../domain/types'
import { ROUTES, ROUTE_LIST } from '../routes'
import { AppStateProvider } from '../storage/AppStateProvider'
import { useAppState } from '../storage/appStateContext'
import { STORAGE_KEY, createInitialState } from '../storage/store'
import { Layout } from './Layout'

/** 한 번 체험한 뒤의 기록 */
const USED: AppState = {
  version: 1,
  nickname: '회원1',
  leftBy: null,
  others: [],
  participations: [
    {
      id: 'p1',
      eventId: 'basic',
      paidAt: '2026-12-15T01:00:00.000Z',
      appliedAt: '2026-12-15T01:01:00.000Z',
      alleyName: '○○볼링장',
      headcount: 3,
      resultAt: '2026-12-15T03:00:00.000Z',
      scenarioId: 'base-plus-2',
      ticketsAwarded: 3,
    },
  ],
  tickets: 2,
  box: { round: 1, remaining: { ...FULL_BOX, 'snack-voucher': FULL_BOX['snack-voucher'] - 1 } },
  filledWith: FULL_BOX,
  draws: [
    {
      id: 'd1',
      prizeId: 'snack-voucher',
      prizeName: '스낵 이용권',
      grade: 4,
      round: 1,
      drawnAt: '2026-12-15T03:01:00.000Z',
      shipping: 'none',
    },
  ],
}

/** 그 화면이 다른 곳으로 보내지 않고 열리는 기록. 여기 없으면 USED */
const OPENS_WITH: Record<string, Partial<AppState>> = {
  [ROUTES.login.path]: { nickname: null },
  [ROUTES.apply.path]: { participations: [{ ...USED.participations[0], appliedAt: null, resultAt: null }] },
  [ROUTES.play.path]: { participations: [{ ...USED.participations[0], resultAt: null }] },
}

/** USED로 연 마이페이지의 큰 제목 */
const MY_HEADING = '회원1님 마이페이지'

const saved = (): unknown => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
const heading = (name: string) => screen.getByRole('heading', { level: 1, name })

const wait = (ms: number) => act(() => new Promise<void>((done) => setTimeout(done, ms)))

function BackButton() {
  const navigate = useNavigate()
  return <button onClick={() => void navigate(-1)}>테스트용 뒤로</button>
}

function Address() {
  return <output aria-label="지금 주소">{useLocation().pathname}</output>
}

function renderAt(...history: string[]) {
  return render(
    <MemoryRouter initialEntries={history} initialIndex={history.length - 1}>
      <AppRoutes />
      <BackButton />
      <Address />
    </MemoryRouter>,
  )
}

async function openMenu() {
  await userEvent.click(screen.getByRole('button', { name: '메뉴' }))
  return screen.getByRole('dialog', { name: '메뉴' })
}

async function openReset() {
  const menu = await openMenu()
  await userEvent.click(within(menu).getByRole('button', { name: '처음부터 다시 체험' }))
  return screen.getByRole('dialog', { name: '처음부터 다시 체험할까요?' })
}

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('공통 틀 (Task 7)', () => {
  it.each(ROUTE_LIST.map((r) => [r.title, r.sample ?? r.path]))(
    '%s 화면에 헤더·체험판 띠·푸터가 한 번씩 보인다 (%s)',
    (_title, path) => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...USED, ...OPENS_WITH[path] }))
      renderAt(path)
      // 다른 화면으로 보내지지 않고 그 화면에서 확인한다
      expect(screen.getByLabelText('지금 주소')).toHaveTextContent(path)
      const header = screen.getByRole('banner')
      expect(within(header).getByRole('link', { name: '볼링 캡슐 미션' })).toHaveAttribute('href', '/')
      expect(within(header).getByRole('button', { name: '메뉴' })).toBeInTheDocument()
      expect(screen.getByText('체험판 — 실제 결제·발송 없음')).toBeInTheDocument()
      expect(within(screen.getByRole('contentinfo')).getAllByRole('link')).toHaveLength(6)
    },
  )

  it('푸터 링크 6개는 와이어프레임 순서이고 서로 다른 안내 페이지로 간다', () => {
    renderAt('/')
    const links = within(screen.getByRole('contentinfo')).getAllByRole('link')
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['이용약관', '/info/terms'],
      ['운영정책', '/info/policy'],
      ['개인정보처리방침', '/info/privacy'],
      ['확률 안내', '/info/probability'],
      ['배송 안내', '/info/shipping'],
      ['고객센터', '/info/support'],
    ])
  })

  it('푸터 링크를 누르면 안내 페이지가 열린다', async () => {
    renderAt('/')
    await userEvent.click(screen.getByRole('link', { name: '고객센터' }))
    expect(heading('고객센터')).toBeInTheDocument()
  })

  it('서비스 이름을 누르면 홈으로 간다', async () => {
    renderAt('/info/support')
    await userEvent.click(screen.getByRole('link', { name: '볼링 캡슐 미션' }))
    expect(heading(HOME_HEADING)).toBeInTheDocument()
  })

  it('체험판 띠는 밝은 화면에서 본문 앞, 뽑기 무대에서는 맨 끝에 있다', () => {
    const frame = () => document.querySelector('.app-frame')!
    const order = () => [...frame().children].map((el) => el.tagName)
    const { unmount } = renderAt('/')
    expect(order()).toEqual(['HEADER', 'ASIDE', 'MAIN', 'FOOTER'])
    expect(frame()).not.toHaveClass('app-frame--stage')
    unmount()
    // 캡슐 뽑기는 로그인해야 열린다 (Task 15)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(USED))
    renderAt('/draw')
    expect(order()).toEqual(['HEADER', 'MAIN', 'FOOTER', 'ASIDE'])
    expect(frame()).toHaveClass('app-frame--stage')
  })

  it('화면이 바뀌면 본문으로 위치가 옮겨지고, 처음 열 때는 그대로 둔다', async () => {
    renderAt('/')
    expect(document.body).toHaveFocus()
    await userEvent.click(screen.getByRole('link', { name: '로그인' }))
    expect(screen.getByRole('main')).toHaveFocus()
  })

  it('화면이 바뀔 때마다 맨 위에서 시작한다 (처음 화면으로 돌아올 때도)', async () => {
    const scroll = vi.spyOn(window, 'scrollTo')
    renderAt('/')
    expect(scroll).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('link', { name: '고객센터' }))
    expect(scroll).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByText('테스트용 뒤로'))
    expect(heading(HOME_HEADING)).toBeInTheDocument()
    expect(scroll).toHaveBeenCalledTimes(2)
    expect(scroll).toHaveBeenLastCalledWith(0, 0)
  })
})

describe('화면을 옮기는 버튼을 두 번 눌렀을 때', () => {
  const policy = () => screen.getByRole('link', { name: '운영정책' })
  /** 고객센터에서 서비스 이름을 눌러 홈으로 온다 */
  const goHome = () => {
    renderAt('/info/support')
    fireEvent.click(screen.getByRole('link', { name: '볼링 캡슐 미션' }), { detail: 1, clientX: 100, clientY: 700 })
    expect(heading(HOME_HEADING)).toBeInTheDocument()
  }

  it.each([
    ['PC', 2],
    ['휴대폰', 1],
  ])('두 번째 누름이 새 화면의 다른 버튼에 닿아도 이동하지 않는다 (%s 방식: detail %i)', (_device, detail) => {
    goHome()
    // false = 브라우저가 링크를 여는 것까지 막았다
    expect(fireEvent.click(policy(), { detail, clientX: 103, clientY: 702 })).toBe(false)
    expect(heading(HOME_HEADING)).toBeInTheDocument()
    // 링크가 아닌 버튼에 닿아도 마찬가지다
    fireEvent.click(screen.getByRole('button', { name: '메뉴' }), { detail, clientX: 103, clientY: 702 })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('잠시 뒤에 다시 누르면 같은 자리라도 이동한다', async () => {
    goHome()
    await wait(450)
    fireEvent.click(policy(), { detail: 1, clientX: 103, clientY: 702 })
    expect(heading('운영정책')).toBeInTheDocument()
  })

  it('바로 눌러도 다른 자리이거나 키보드로 누른 것이면 이동한다', () => {
    goHome()
    fireEvent.click(policy(), { detail: 1, clientX: 200, clientY: 300 })
    expect(heading('운영정책')).toBeInTheDocument()
    cleanup()
    goHome()
    fireEvent.click(policy(), { detail: 0, clientX: 100, clientY: 700 })
    expect(heading('운영정책')).toBeInTheDocument()
  })

  it('같은 화면이라도 누른 것이 옮겨 가고 그 자리에 올라온 링크에 닿으면 이동하지 않는다 (이어서 눌러도)', async () => {
    goHome()
    await wait(450)
    const menu = screen.getByRole('button', { name: '메뉴' })
    const press = (el: Element) => fireEvent.click(el, { detail: 1, clientX: 100, clientY: 700 })
    const place = vi.spyOn(menu, 'getBoundingClientRect').mockReturnValue(new DOMRect(80, 690, 50, 50))
    press(menu)
    press(menu)
    // 화면이 짧아져 누르던 버튼이 위로 올라갔다
    place.mockReturnValue(new DOMRect(80, 300, 50, 50))
    press(policy())
    expect(heading(HOME_HEADING)).toBeInTheDocument()
    // 처음 누른 때부터는 0.4초가 넘었어도, 링크 사이의 빈 곳에 닿았다가 와도 이어서 누르는 중이다
    await wait(250)
    press(policy().closest('ul')!)
    await wait(250)
    press(policy())
    expect(heading(HOME_HEADING)).toBeInTheDocument()
    // 잠시 쉬었다가 누르면 이동한다
    await wait(450)
    press(policy())
    expect(heading('운영정책')).toBeInTheDocument()
  })

  it('같은 화면에서 두 번 누르는 것은 막지 않는다 (화면을 옮긴 뒤에도)', async () => {
    goHome()
    await wait(450)
    fireEvent.click(policy().closest('li')!, { detail: 1, clientX: 100, clientY: 700 })
    fireEvent.click(policy(), { detail: 2, clientX: 100, clientY: 700 })
    expect(heading('운영정책')).toBeInTheDocument()
  })
})

describe('헤더의 로그인 표시', () => {
  it('로그인 전에는 "로그인"을 눌러 로그인 화면으로 간다', async () => {
    renderAt('/')
    await userEvent.click(within(screen.getByRole('banner')).getByRole('link', { name: '로그인' }))
    expect(heading(LOGIN_HEADING)).toBeInTheDocument()
  })

  it('로그인했으면 "회원1님"이 보이고 누르면 마이페이지로 간다', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(USED))
    renderAt('/')
    const header = within(screen.getByRole('banner'))
    expect(header.queryByRole('link', { name: '로그인' })).not.toBeInTheDocument()
    const account = header.getByRole('link', { name: '회원1님 마이페이지' })
    expect(account).toHaveTextContent(/^회원1님$/)
    await userEvent.click(account)
    expect(heading(MY_HEADING)).toBeInTheDocument()
  })
})

describe('메뉴', () => {
  it('홈·마이페이지·캡슐 뽑기·처음부터 다시 체험이 있다', async () => {
    renderAt('/')
    const menu = await openMenu()
    expect(within(menu).getAllByRole('link').map((a) => a.textContent)).toEqual(['홈', '마이페이지', '캡슐 뽑기'])
    expect(within(menu).getByRole('button', { name: '처음부터 다시 체험' })).toBeInTheDocument()
  })

  it('로그인했으면 캡슐 뽑기를 눌러 뽑기 화면이 열리고 메뉴는 닫힌다 (Task 15)', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(USED))
    renderAt('/')
    await userEvent.click(within(await openMenu()).getByRole('link', { name: '캡슐 뽑기' }))
    expect(heading('캡슐 뽑기')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it.each(['홈', '마이페이지'])('%s을(를) 누르면 그 화면이 열리고 메뉴는 닫힌다', async (title) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(USED)) // 마이페이지는 로그인해야 열린다 (Task 20)
    renderAt('/info/support')
    const menu = await openMenu()
    await userEvent.click(within(menu).getByRole('link', { name: title }))
    expect(heading(title === '홈' ? HOME_HEADING : MY_HEADING)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('지금 보고 있는 화면 하나만 표시되고, 눌러도 메뉴가 닫힌다', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(USED))
    renderAt('/my/shipping', '/my')
    const menu = await openMenu()
    const current = within(menu).getAllByRole('link', { current: 'page' })
    expect(current.map((a) => a.textContent)).toEqual(['마이페이지'])
    await userEvent.click(current[0])
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('뒤 화면이 눌리지 않는 창으로 열리고, 메뉴 버튼이 열림·닫힘을 알린다', async () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal')
    renderAt('/')
    const button = screen.getByRole('button', { name: '메뉴' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    const menu = await openMenu()
    expect(showModal).toHaveBeenCalledTimes(1)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    await userEvent.click(menu)
    expect(button).toHaveAttribute('aria-expanded', 'false')
  })

  it('상품 받기처럼 메뉴에 없는 화면에서는 아무것도 "지금 화면"으로 표시하지 않는다', async () => {
    renderAt('/my/shipping')
    const menu = await openMenu()
    expect(within(menu).queryByRole('link', { current: 'page' })).not.toBeInTheDocument()
  })

  it.each([
    ['PC', 2],
    ['휴대폰', 1],
  ])('메뉴 버튼을 두 번 눌러도 열린 채로 있다 (두 번째는 어두운 막에 닿는다, %s 방식: detail %i)', async (_device, detail) => {
    renderAt('/')
    const menu = await openMenu()
    fireEvent.click(menu, { detail, clientX: 340, clientY: 36 })
    expect(menu).toBeInTheDocument()
    await wait(450)
    fireEvent.click(menu, { detail: 1, clientX: 340, clientY: 36 })
    expect(menu).not.toBeInTheDocument()
  })

  it('✕를 누르면 닫히고 메뉴 버튼으로 돌아온다', async () => {
    renderAt('/')
    const menu = await openMenu()
    await userEvent.click(within(menu).getByRole('button', { name: '닫기' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '메뉴' })).toHaveFocus()
  })

  it('바깥을 누르면 닫히고, 안쪽 빈 곳을 누르면 그대로다', async () => {
    renderAt('/')
    const menu = await openMenu()
    await userEvent.click(within(menu).getByRole('heading', { name: '메뉴' }))
    expect(menu).toBeInTheDocument()
    await userEvent.click(menu)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('메뉴를 연 채 뒤로 가면 메뉴가 닫힌다', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(USED))
    renderAt('/my', '/draw')
    await openMenu()
    await userEvent.click(screen.getByText('테스트용 뒤로'))
    expect(heading(MY_HEADING)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('메뉴를 연 채 주소를 직접 바꿔도 메뉴가 닫히고 새 화면에서 시작한다', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(USED)) // 캡슐 뽑기는 로그인해야 열린다 (Task 15)
    window.location.hash = '#/my'
    render(
      <HashRouter>
        <AppRoutes />
      </HashRouter>,
    )
    await openMenu()
    act(() => {
      window.location.hash = '#/draw'
    })
    expect(await screen.findByRole('heading', { level: 1, name: '캡슐 뽑기' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveFocus()
    window.location.hash = ''
  })
})

describe('처음부터 다시 체험 (F-20)', () => {
  beforeEach(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(USED)))

  it('메뉴에서 누르기만 해서는 지워지지 않고, 확인 창이 먼저 열린다', async () => {
    renderAt('/my')
    const confirm = await openReset()
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(within(confirm).getByRole('heading')).toHaveFocus()
    expect(saved()).toEqual(USED)
  })

  it('확인 창은 되돌릴 수 없다고 알리고, 두 번 눌러도 지워지지 않게 "닫기"가 맨 아래에 바로 나온다', async () => {
    renderAt('/my')
    const confirm = await openReset()
    expect(confirm).toHaveTextContent('되돌릴 수 없어요')
    expect(within(confirm).getAllByRole('button').at(-1)).toHaveTextContent('닫기')
    // 움직이는 동안 지우기 버튼이 손가락 밑을 지나가지 않게, 올라오는 움직임이 없는 창이어야 한다
    expect(confirm).toHaveClass('sheet--still')
  })

  it.each([
    ['바깥을 누르면', (confirm: HTMLElement) => fireEvent.click(confirm)],
    ['Esc 로 닫으면', (confirm: HTMLElement) => act(() => (confirm as HTMLDialogElement).close())],
  ])('확인 창에서 %s 아무것도 지우지 않고 닫힌다', async (_how, leave) => {
    renderAt('/my')
    leave(await openReset())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(saved()).toEqual(USED)
    expect(heading(MY_HEADING)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '메뉴' })).toHaveFocus()
  })

  it('"닫기"를 두 번 눌러도 뒤에 있던 버튼이 눌리지 않는다 (뽑기 화면에서 뽑기권을 쓰지 않는다)', async () => {
    renderAt('/draw')
    const confirm = await openReset()
    const press = (el: Element) => fireEvent.click(el, { detail: 1, clientX: 100, clientY: 740 })
    press(within(confirm).getByRole('button', { name: '닫기' }))
    const all = screen.getByRole('button', { name: '2장 한 번에' })
    press(all)
    expect(saved()).toEqual(USED)
    // 잠시 쉬었다가 누르면 뽑는다
    await wait(450)
    press(all)
    expect(saved()).toMatchObject({ tickets: 0 })
  })

  it('"닫기"를 누르면 기록과 화면이 그대로다', async () => {
    renderAt('/my')
    const confirm = await openReset()
    await userEvent.click(within(confirm).getByRole('button', { name: '닫기' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(saved()).toEqual(USED)
    expect(heading(MY_HEADING)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '회원1님 마이페이지' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '메뉴' })).toHaveFocus()
  })

  it.each(['/my', '/', '/draw'])('확인하면 기록이 모두 지워지고 홈으로 간다 (%s에서)', async (path) => {
    renderAt(path)
    const confirm = await openReset()
    await userEvent.click(within(confirm).getByRole('button', { name: '모두 지우고 다시 체험' }))
    expect(saved()).toEqual(createInitialState(FULL_BOX))
    expect(heading(HOME_HEADING)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(within(screen.getByRole('banner')).getByRole('link', { name: '로그인' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveFocus()
  })

  it('지운 뒤 뒤로 가도 지우기 전 화면으로 돌아가지 않는다', async () => {
    renderAt('/event/basic', '/my')
    const confirm = await openReset()
    await userEvent.click(within(confirm).getByRole('button', { name: '모두 지우고 다시 체험' }))
    await userEvent.click(screen.getByText('테스트용 뒤로'))
    expect(heading(BASIC_EVENT.name)).toBeInTheDocument()
  })

  it('로그인해야 보이는 화면에서 지워도 로그인이 아니라 홈으로 간다 (Task 22 대비)', async () => {
    function MembersOnly() {
      return useAppState().state.nickname ? <h1>회원 화면</h1> : <Navigate to="/login" replace />
    }
    render(
      <MemoryRouter initialEntries={['/my']}>
        <AppStateProvider>
          <Layout>
            <Routes>
              <Route path="/" element={<h1>홈</h1>} />
              <Route path="/login" element={<h1>로그인 화면</h1>} />
              <Route path="/my" element={<MembersOnly />} />
            </Routes>
          </Layout>
        </AppStateProvider>
      </MemoryRouter>,
    )
    expect(heading('회원 화면')).toBeInTheDocument()
    const confirm = await openReset()
    await userEvent.click(within(confirm).getByRole('button', { name: '모두 지우고 다시 체험' }))
    expect(heading('홈')).toBeInTheDocument()
  })

  it('저장이 막힌 브라우저에서도 앱이 열리고 다시 체험을 누를 수 있다', async () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('막힘', 'SecurityError')
    })
    renderAt('/my')
    const confirm = await openReset()
    await userEvent.click(within(confirm).getByRole('button', { name: '모두 지우고 다시 체험' }))
    expect(heading(HOME_HEADING)).toBeInTheDocument()
  })
})
