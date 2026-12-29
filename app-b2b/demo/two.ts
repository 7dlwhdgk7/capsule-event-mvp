// 볼러용 화면과 운영자용 화면을 나란히 띄워, 한쪽에서 누르면 다른 쪽이 바로 바뀌는 것을 보는 페이지 [확정 2026-12-29].
// 개발 서버에서만 열리고 앱 빌드에는 들어가지 않는다. 실제로 쓸 때는 화면마다 창이나 기기를 따로 켠다.
// 주소에 ?operator=/owner/open 처럼 적으면 운영자용 화면이 그 화면부터 열린다.
import '@fontsource/noto-sans-kr/400.css'
import '@fontsource/noto-sans-kr/700.css'
import '@fontsource/noto-sans-kr/900.css'
import '../src/styles/theme.css'
import '../src/index.css'
import './demo.css'
import { ROLE_NAME, roleSearch } from '../src/role'
import type { Role } from '../src/role'
import { homeOf } from '../src/routes'

const operator = new URLSearchParams(location.search).get('operator')
const START: Record<Role, string> = { bowler: homeOf('bowler'), operator: operator ?? homeOf('operator') }

const root = document.getElementById('two')!
root.className = 'two'
root.innerHTML = `
  <header class="two-head">
    <h1>두 화면 나란히 보기</h1>
    <a href="./">시연 도우미</a>
  </header>
`
for (const role of ['bowler', 'operator'] as const) {
  const section = document.createElement('section')
  section.className = 'two-screen'
  const title = document.createElement('h2')
  title.textContent = `${ROLE_NAME[role]} 화면`
  const frame = document.createElement('iframe')
  frame.title = `${ROLE_NAME[role]} 화면`
  frame.src = `/${roleSearch(role)}#${START[role]}`
  section.append(title, frame)
  root.append(section)
}
