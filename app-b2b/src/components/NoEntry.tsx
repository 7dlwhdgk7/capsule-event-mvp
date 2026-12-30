import { Link } from 'react-router-dom'
import { ROUTES } from '../routes'

/** 팀을 고르지 않고, 또는 없는 팀으로 연 화면 */
export function NoEntry({ title }: { title: string }) {
  return (
    <section className="page-stack">
      <h1 className="page-title">{title}</h1>
      <p className="page-lead">직원 화면에서 팀을 눌러 주세요.</p>
      <div>
        <Link to={ROUTES.staff.path} replace className="button button--accent">
          직원 화면으로
        </Link>
      </div>
    </section>
  )
}
