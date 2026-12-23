import { Navigate, useParams } from 'react-router-dom'
import { ChanceTable } from '../components/ChanceTable'
import { ClauseSections, InfoItems } from '../components/ClauseSections'
import { CHANCE_NOTES, DRAFT_NOTICE, INFO_TEXTS } from '../data/infoTexts'
import type { InfoText } from '../data/infoTexts'
import { FULL_BOX, PRIZES } from '../data/prizes'
import { countAll } from '../domain/capsule'
import { INFO_LINKS, ROUTES } from '../routes'
import { useAppState } from '../storage/appStateContext'

// 푸터 안내 페이지 6개 (F-02, Task 10). 글은 data/infoTexts.ts
export default function InfoPage() {
  const { kind } = useParams()
  const link = INFO_LINKS.find((l) => l.kind === kind)
  // 없는 안내 주소는 다른 없는 주소처럼 홈으로
  if (!link) return <Navigate to={ROUTES.home.path} replace />

  if (link.kind === 'probability') return <ChanceGuide title={link.title} />
  const text = INFO_TEXTS[link.kind]
  return text.clauses ? <Clauses title={link.title} text={text} /> : <Guide title={link.title} text={text} />
}

/** 이용약관·운영정책·개인정보처리방침: 법률 검토 전 예시 조항 */
function Clauses({ title, text }: { title: string; text: InfoText }) {
  return (
    <div className="page-stack">
      <h1 className="page-title">{title}</h1>
      <p className="draft-note">{DRAFT_NOTICE}</p>
      <div className="card clause-card">
        <ClauseSections text={text} level={2} />
      </div>
    </div>
  )
}

/** 배송 안내·고객센터 */
function Guide({ title, text }: { title: string; text: InfoText }) {
  return (
    <div className="page-stack">
      <h1 className="page-title">{title}</h1>
      {text.sections.map((section) => (
        <section key={section.title} className="page-stack">
          <h2 className="section-title">{section.title}</h2>
          <div className="card">
            <InfoItems items={section.items} />
          </div>
        </section>
      ))}
    </div>
  )
}

/** 확률 안내: 처음 확률과 지금 확률, 확률이 바뀌는 방식 */
function ChanceGuide({ title }: { title: string }) {
  const { round, remaining } = useAppState().state.box

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">{title}</h1>
        <p className="page-lead">
          지금은 제{round}회차예요. 캡슐 {countAll(PRIZES, FULL_BOX)}개 중 {countAll(PRIZES, remaining)}개가 남아 있어요.
        </p>
      </div>

      <h2 className="section-title">상품별 확률</h2>
      <section className="card prize-card" aria-label="상품별 확률">
        <p className="card-note">처음은 캡슐통이 가득 찼을 때, 지금은 남은 캡슐로 계산한 확률이에요.</p>
        <ChanceTable remaining={remaining} />
      </section>

      <h2 className="section-title">확률이 바뀌는 방식</h2>
      <section className="card" aria-label="확률이 바뀌는 방식">
        <InfoItems items={CHANCE_NOTES} />
      </section>
    </div>
  )
}
