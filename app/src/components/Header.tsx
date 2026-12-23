import { Link, useLocation } from 'react-router-dom'
import { ROUTES, loginState } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { Menu } from './Menu'

// 위쪽 막대: 서비스 이름(누르면 홈) · 로그인 또는 닉네임님 · 메뉴
export function Header() {
  const { nickname } = useAppState().state
  const { key, pathname, search, state } = useLocation()
  // 로그인하면 지금 보던 화면(바로 앞 기록)으로 돌아온다. 로그인 화면에서 또 누르면 처음 넘겨받은 화면을 그대로 둔다
  const back = pathname === ROUTES.login.path ? state : loginState(pathname + search, true)

  return (
    <header className="site-header">
      <Link to={ROUTES.home.path} className="brand">
        <span className="brand-mark" aria-hidden="true" />
        볼링 캡슐 미션
      </Link>
      {nickname ? (
        <Link to={ROUTES.my.path} className="account" aria-label={`${nickname}님 마이페이지`}>
          <span className="account-name">{nickname}</span>님
        </Link>
      ) : (
        <Link to={ROUTES.login.path} state={back} className="account">
          로그인
        </Link>
      )}
      {/* 화면이 바뀌면(뒤로 가기 포함) 열려 있던 메뉴는 닫힌 상태로 새로 시작 */}
      <Menu key={key + pathname} />
    </header>
  )
}
