import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { TodoStep } from '../domain/progress'
import { ROUTES, openStepPath } from '../routes'

/** 개수로 보여 주는 할 일 */
function CountCard({
  card,
  name,
  count,
  unit,
  children,
}: {
  card: string
  name: string
  count: number
  unit: string
  children: ReactNode
}) {
  return (
    <section className={card} aria-label={name}>
      <div>
        <p className="resume-label">{name}</p>
        <p className="resume-tickets">
          {count}
          <span>{unit}</span>
        </p>
      </div>
      {children}
    </section>
  )
}

// 이어서 할 일 하나: 뽑기권이 있으면 뽑기로, 참여 중이면 남은 단계로, 받을 상품이 있으면 상품 받기로 보낸다.
// 지금 할 일 하나만 진한 카드로 보이고, 함께 보여 주는 다른 일은 quiet(흰 카드)로 둔다 (홈, 마이페이지)
export function ResumeCard({ resume, quiet = false }: { resume: TodoStep; quiet?: boolean }) {
  const card = quiet ? 'resume-card resume-card--quiet' : 'resume-card'
  const button = quiet ? 'button button--line' : 'button button--accent'
  if (resume.step === 'draw') {
    return (
      <CountCard card={card} name="내 뽑기권" count={resume.tickets} unit="장">
        <Link to={ROUTES.draw.path} className={button}>
          뽑으러 가기
        </Link>
      </CountCard>
    )
  }
  if (resume.step === 'receive') {
    return (
      <CountCard card={card} name="받을 상품" count={resume.count} unit="개">
        <Link to={ROUTES.shipping.path} className={button}>
          {ROUTES.shipping.title}
        </Link>
      </CountCard>
    )
  }

  const { alleyName, headcount } = resume.participation
  const applied = resume.step === 'play'
  // \u00a0 은 줄이 바뀌지 않는 빈칸: 볼링장 이름이 길어도 "·"가 다음 줄 맨 앞에 오거나 "참여 중"이 갈라지지 않게
  const status = applied ? `${alleyName}\u00a0· ${headcount}명\u00a0참여\u00a0중` : '참여권 결제 완료'
  return (
    <section className={card} aria-label="이어서 하기">
      <div>
        <p className="resume-label">이어서 하기</p>
        <p className="resume-status">{status}</p>
      </div>
      <Link to={openStepPath(resume)} className={button}>
        {applied ? '인증하기' : '신청하기'}
      </Link>
    </section>
  )
}
