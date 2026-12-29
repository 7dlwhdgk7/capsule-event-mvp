import { ROLE_NAME, roleSearch } from '../role'
import type { Role } from '../role'

const SCREENS: readonly { role: Role; text: string }[] = [
  { role: 'bowler', text: '볼러가 미션을 골라 번호를 받고, 캡슐을 뽑아요.' },
  { role: 'operator', text: '직원과 사장님이 번호를 접수하고, 성공을 확인하고, 상품을 줘요.' },
]

// 앱을 처음 열면 이 창을 어느 화면으로 쓸지 고른다 [확정 2026-12-29]. 서버를 붙이면 이 자리가 계정 로그인이 된다.
// 고르면 주소에 남아, 새로고침하거나 껐다 켜도 다시 묻지 않는다.
export function ChooseScreen() {
  return (
    <main className="notice-page">
      <div className="notice-card">
        <h1 className="page-title">어떤 화면을 열까요?</h1>
        <ul className="choose-list">
          {SCREENS.map(({ role, text }) => (
            <li key={role}>
              <a className="choose-screen" href={roleSearch(role)}>
                <strong>{ROLE_NAME[role]} 화면</strong>
                <span>{text}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </main>
  )
}
