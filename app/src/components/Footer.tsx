import { Link } from 'react-router-dom'
import { INFO_LINKS, infoPath } from '../routes'

// 푸터: 안내 링크 6개 (와이어프레임 순서). 글은 data/infoTexts.ts
export function Footer() {
  return (
    <footer className="site-footer">
      <nav aria-label="서비스 안내">
        <ul className="footer-links">
          {INFO_LINKS.map(({ kind, title }) => (
            <li key={kind}>
              <Link to={infoPath(kind)}>{title}</Link>
            </li>
          ))}
        </ul>
      </nav>
    </footer>
  )
}
