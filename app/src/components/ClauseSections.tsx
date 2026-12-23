import type { InfoText } from '../data/infoTexts'

// 조항 글 (이용약관·운영정책·개인정보처리방침). 안내 페이지와 로그인 화면의 "보기" 창이 함께 쓴다.
// 제목 단계는 놓이는 곳에 맞춘다: 안내 페이지에서는 h2, 창 안에서는 창 제목(h2) 아래라 h3.
export function ClauseSections({ text, level }: { text: InfoText; level: 2 | 3 }) {
  const Title = level === 2 ? 'h2' : 'h3'
  return text.sections.map((section, i) => (
    <section key={section.title}>
      <Title className="clause-title">
        제{i + 1}조 ({section.title})
      </Title>
      <InfoItems items={section.items} numbered />
    </section>
  ))
}

/** 한 줄이면 문장으로, 여러 줄이면 목록으로 */
export function InfoItems({ items, numbered = false }: { items: readonly string[]; numbered?: boolean }) {
  if (items.length === 1) return <p className="info-text">{items[0]}</p>
  const List = numbered ? 'ol' : 'ul'
  return (
    <List className="bullet-list">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </List>
  )
}
