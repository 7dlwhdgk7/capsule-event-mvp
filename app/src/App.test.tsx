// Task 1 완료 확인: 11개 주소로 이동하면 각 화면 이름이 보이고, 없는 주소는 홈으로 간다.
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { HOME_HEADING, LOGIN_HEADING } from '../tests/fixtures/home'
import { AppRoutes } from './App'
import { BASIC_EVENT } from './data/events'
import { ROUTE_LIST, ROUTES } from './routes'

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

/** 화면 이름 대신 다른 큰 제목을 쓰는 화면 */
const HEADINGS: Record<string, string> = {
  [ROUTES.home.path]: HOME_HEADING,
  [ROUTES.eventDetail.path]: BASIC_EVENT.name,
  [ROUTES.info.sample]: '확률 안내',
  [ROUTES.login.path]: LOGIN_HEADING,
  // 결제는 로그인한 사람만: 로그인 전에 열면 로그인 화면이 나온다 (Task 12). 로그인한 뒤의 결제 화면은 Pay.test.tsx
  [ROUTES.pay.path]: LOGIN_HEADING,
  // 참여 신청도 로그인한 사람만 (Task 13). 로그인·결제한 뒤의 신청 화면은 Apply.test.tsx
  [ROUTES.apply.path]: LOGIN_HEADING,
  // 경기 인증·판정 결과도 로그인한 사람만 (Task 14). 로그인한 뒤의 화면은 Play.test.tsx·Result.test.tsx
  [ROUTES.play.path]: LOGIN_HEADING,
  [ROUTES.result.path]: LOGIN_HEADING,
  // 캡슐 뽑기도 로그인한 사람만 (Task 15). 로그인한 뒤의 화면은 Draw.test.tsx
  [ROUTES.draw.path]: LOGIN_HEADING,
  // 마이페이지와 상품 받기도 로그인한 사람만 (Task 20·21). 로그인한 뒤의 화면은 MyPage.test.tsx·Shipping.test.tsx
  [ROUTES.my.path]: LOGIN_HEADING,
  [ROUTES.shipping.path]: LOGIN_HEADING,
}

describe('화면 이동 (Task 1)', () => {
  it('화면은 계획서 1.2대로 11개다', () => {
    expect(ROUTE_LIST).toHaveLength(11)
  })

  it.each(ROUTE_LIST.map((r) => [r.title, r.sample ?? r.path]))('%s 화면이 열린다 (%s)', (title, path) => {
    renderAt(path)
    expect(screen.getByRole('heading', { level: 1, name: HEADINGS[path] ?? title })).toBeInTheDocument()
  })

  it('없는 주소는 홈으로 간다', () => {
    renderAt('/없는-주소')
    expect(screen.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeInTheDocument()
  })

  it('없는 주소를 거쳐 홈에 와도 뒤로 가기가 막히지 않는다', async () => {
    function Back() {
      const navigate = useNavigate()
      return <button onClick={() => void navigate(-1)}>테스트용 뒤로</button>
    }
    render(
      <MemoryRouter initialEntries={['/info/support', '/없는-주소']} initialIndex={1}>
        <AppRoutes />
        <Back />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeInTheDocument()
    await userEvent.click(screen.getByText('테스트용 뒤로'))
    expect(screen.getByRole('heading', { level: 1, name: '고객센터' })).toBeInTheDocument()
  })
})
