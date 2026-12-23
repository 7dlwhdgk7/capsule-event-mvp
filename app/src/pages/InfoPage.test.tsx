// Task 10 완료 확인: 푸터 링크 6개가 각각 다른 제목으로 열리고, 확률 안내의 "지금" 수치가 이벤트 상세와 같다.
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { HOME_HEADING } from '../../tests/fixtures/home'
import { AppRoutes } from '../App'
import { FULL_BOX, PRIZES } from '../data/prizes'
import type { Remaining } from '../domain/types'
import { INFO_LINKS } from '../routes'
import { STORAGE_KEY, createInitialState } from '../storage/store'

function open(path: string) {
  cleanup()
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )
}
const saveBox = (remaining: Remaining, round: number) =>
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ ...createInitialState(FULL_BOX), box: { round, remaining } }),
  )

const main = () => screen.getByRole('main')
const title = (name: string) => screen.getByRole('heading', { level: 1, name })
const subtitles = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
/** 작은 제목 바로 아래 글: 목록이면 줄마다, 한 문장이면 하나 */
const under = (name: string) => {
  const box = screen.getByRole('heading', { level: 2, name }).nextElementSibling!
  const lines = [...box.querySelectorAll('li')]
  return lines.length > 0 ? lines.map((li) => li.textContent) : [box.textContent]
}
/** 표의 한 줄 */
const row = (name: string) =>
  [...screen.getByRole('rowheader', { name }).closest('tr')!.children].map((cell) => cell.textContent)
const DRAFT = '법률 검토 전 예시입니다. 정식 서비스를 열기 전에 다시 작성합니다.'

/** 120번 뽑은 통 (2회차) */
const USED: Remaining = { ...FULL_BOX, 's-latest-ball': 0, 'designated-ball': 10, 'snack-voucher': 26 }

beforeEach(() => localStorage.clear())

describe('푸터 안내 페이지 6개', () => {
  it('푸터에서 차례로 누르면 서로 다른 제목의 화면이 열린다', async () => {
    open('/')
    const bodies = new Set<string | null>()
    for (const { title: name } of INFO_LINKS) {
      await userEvent.click(within(screen.getByRole('contentinfo')).getByRole('link', { name }))
      expect(title(name)).toBeInTheDocument()
      bodies.add(main().textContent)
    }
    expect(bodies.size).toBe(6)
  })

  it('없는 안내 주소는 홈으로 간다', () => {
    open('/info/없는-안내')
    expect(title(HOME_HEADING)).toBeInTheDocument()
  })
})

describe('확률 안내 (F-12)', () => {
  it('처음에는 처음 확률과 지금 확률이 같다', () => {
    open('/info/probability')
    expect(main()).toHaveTextContent('지금은 제1회차예요. 캡슐 500개 중 500개가 남아 있어요.')
    expect(row('S등급')).toEqual(['S등급', '20', '4.0%', '20', '4.0%'])
    expect(row('A등급')).toEqual(['A등급', '18', '3.6%', '18', '3.6%'])
    expect(row('B등급')).toEqual(['B등급', '154', '30.8%', '154', '30.8%'])
    expect(row('C등급')).toEqual(['C등급', '308', '61.6%', '308', '61.6%'])
    expect(row('S사 최신형볼')).toEqual(['S사 최신형볼', '2', '0.4%', '2', '0.4%'])
    expect(screen.getAllByRole('columnheader').map((th) => th.textContent)).toEqual([
      ...['상품', '처음', '지금'],
      ...['수량', '확률', '수량', '확률'],
    ])
  })

  it('뽑은 뒤에는 "지금"만 바뀌고, 모두 나간 상품은 흐리게 보인다', () => {
    saveBox(USED, 2)
    open('/info/probability')
    expect(main()).toHaveTextContent('지금은 제2회차예요. 캡슐 500개 중 380개가 남아 있어요.')
    expect(row('S등급')).toEqual(['S등급', '20', '4.0%', '12', '3.2%'])
    expect(row('S사 최신형볼')).toEqual(['S사 최신형볼', '2', '0.4%', '0', '0.0%'])
    expect(row('지정볼')).toEqual(['지정볼', '16', '3.2%', '10', '2.6%'])
    expect(row('스낵 이용권')).toEqual(['스낵 이용권', '138', '27.6%', '26', '6.8%'])
    expect([...document.querySelectorAll('.prize-gone th')].map((th) => th.textContent)).toEqual(['S사 최신형볼'])
  })

  it('"지금" 수량과 확률이 상품 18종과 등급 4개 모두 이벤트 상세와 같다', () => {
    saveBox(USED, 2)
    const names = ['S등급', 'A등급', 'B등급', 'C등급', ...PRIZES.map((p) => p.name)]
    open('/event/basic')
    const order = screen.getAllByRole('rowheader').map((th) => th.textContent)
    // 상세의 수량은 "남은/처음"
    const detail = names.map((name) => {
      const [label, count, chance] = row(name)
      const [left, full] = count!.split('/')
      return [label, full, left, chance]
    })
    open('/info/probability')
    const guide = names.map((name) => {
      const [label, full, , left, chance] = row(name)
      return [label, full, left, chance]
    })
    expect(guide).toEqual(detail)
    // 같은 상품이 같은 등급 아래, 같은 순서로
    expect(screen.getAllByRole('rowheader').map((th) => th.textContent)).toEqual(order)
    expect(order).toHaveLength(22)
  })

  it('확률을 계산하는 방법과 캡슐통을 다시 채우는 규칙을 설명한다', () => {
    open('/info/probability')
    expect(under('상품별 확률')[0]).toMatch(/^처음은 캡슐통이 가득 찼을 때, 지금은 남은 캡슐로 계산한 확률이에요\./)
    expect(under('확률이 바뀌는 방식')).toEqual([
      '뽑기권 1장으로 캡슐 1개를 뽑아요. 모든 캡슐에 상품이 있어요.',
      '확률은 그 상품의 남은 수량을 캡슐통에 남은 캡슐 수로 나눈 값이에요.',
      '뽑은 캡슐은 통에 다시 넣지 않아서, 뽑을 때마다 확률이 조금씩 바뀌어요.',
      'S등급 상품이 모두 나오면 캡슐이 남아 있어도 통을 새로 채우고 다음 회차를 시작해요. 체험판은 처음과 같은 구성으로 채워요.',
      '경기하는 동안 통을 새로 채웠다면, 참여할 때 본 통이 아니라 새로 채운 통에서 뽑아요.',
      '체험판의 캡슐통은 기기마다 따로 있어요. 한 기기에서 닉네임을 바꿔 뽑으면 같은 통에서 줄어들어요.',
      '확률은 소수 첫째 자리까지 반올림해서, 모두 더하면 100%와 조금 다를 수 있어요.',
    ])
  })
})

describe('이용약관·운영정책·개인정보처리방침', () => {
  it.each([
    ['terms', ['목적', '용어의 뜻', '체험판의 범위', '이용 방법', '함께 적용하는 안내', '정식 서비스 전에 정할 내용']],
    [
      'policy',
      [
        ...['목적', '참여', '점수 판정', '뽑기권 지급', '캡슐통 다시 채우기', '참여 무효', '상품 교환'],
        '정식 서비스 전에 정할 내용',
      ],
    ],
    [
      'privacy',
      [
        ...['저장하는 정보', '저장하는 곳', '이용 목적', '저장하지 않는 정보', '삭제 방법'],
        '정식 서비스 전에 정할 내용',
      ],
    ],
  ])('%s: 법률 검토 전 예시라고 알리고 조항을 차례로 보여 준다', (kind, names) => {
    open(`/info/${kind}`)
    expect(screen.getByText(DRAFT)).toBeInTheDocument()
    expect(subtitles()).toEqual(names.map((name, i) => `제${i + 1}조 (${name})`))
  })

  it('개인정보처리방침은 이 기기에 저장하는 것을 모두 적는다', () => {
    open('/info/privacy')
    expect(under('제1조 (저장하는 정보)')).toEqual([
      '닉네임',
      '참여 기록: 볼링장 이름, 참가 인원, 선택한 경기 결과, 결제·신청·결과 선택을 마친 시각',
      '뽑기 기록: 뽑기권 수, 뽑은 상품과 회차, 뽑은 시각, 배송 신청과 현장 지급 여부',
      '캡슐통: 회차와 상품별 남은 수량',
    ])
    expect(under('제2조 (저장하는 곳)')).toContain(
      '참여 기록과 뽑기 기록은 닉네임마다 따로 저장하고, 캡슐통은 한 기기에서 함께 씁니다.',
    )
    expect(under('제5조 (삭제 방법)')[0]).toContain('모든 닉네임의 기록이 지워집니다.')
    expect(under('제5조 (삭제 방법)')).toContain('오래 열지 않은 사이트의 기록은 브라우저가 스스로 지울 수도 있습니다.')
    expect(under('제4조 (저장하지 않는 정보)')).toEqual([
      '카드 번호와 계좌 번호는 입력받지 않습니다.',
      '받는 사람과 연락처, 주소는 입력받지 않습니다. 상품 받기 화면에는 예시만 적혀 있습니다.',
    ])
  })

  it('운영정책은 이벤트 정보의 이름·인원·미션 상한을 그대로 쓴다', () => {
    open('/info/policy')
    expect(under('제2조 (참여)')[0]).toBe('기본 캡슐 이벤트에는 1명부터 6명까지 참여할 수 있습니다.')
    expect(under('제4조 (뽑기권 지급)')).toEqual([
      '팀 기준 점수를 채운 게임마다 팀원 모두에게 1장씩 지급합니다.',
      '그 게임에서 미션을 달성한 사람에게는 미션 1개에 1장씩, 한 게임에 1인당 최대 3장을 더 지급합니다.',
      '한 게임에서 같은 미션을 여러 번 달성해도 1장만 지급합니다.',
      '팀 기준 점수를 채우지 못한 게임에서는 미션을 달성해도 뽑기권을 지급하지 않습니다.',
    ])
  })
})

describe('배송 안내·고객센터', () => {
  it('배송 안내: 체험판은 발송 없음, 정식은 택배 예정 [확정 2026-12-17], 현금·쿠폰은 현장 지급 [확정 2026-12-22]', () => {
    open('/info/shipping')
    expect(subtitles()).toEqual(['체험판', '정식 서비스'])
    expect(under('체험판')).toEqual([
      '체험판에서 뽑은 상품은 실제로 보내거나 전달하지 않아요.',
      '배송 신청과 직원 확인은 체험으로 해 볼 수 있어요. 받는 곳에는 예시가 적혀 있고, 실제 주소는 받지 않아요.',
    ])
    expect(under('정식 서비스')).toEqual([
      '정식 서비스에서 당첨된 상품은 택배로 보낼 예정이에요.',
      '현금, 아메리카노 교환권, 스낵 이용권, 볼 복원 쿠폰, 총점 + 핸디는 택배로 보내지 않고, 현장에서 직원 확인을 받은 뒤 드릴 예정이에요.',
      '배송비와 배송 기간은 정해지면 이 화면에서 안내할게요.',
    ])
    expect(screen.queryByText(DRAFT)).not.toBeInTheDocument()
  })

  it('배송 안내의 현장 지급 상품은 상품 목록의 현장 지급 표시와 같다 (금액별 현금은 "현금"으로 묶음)', () => {
    open('/info/shipping')
    const line = under('정식 서비스').find((text) => text!.includes('현장에서'))!
    const names = new Set(PRIZES.filter((p) => p.onsite).map((p) => p.name.replace(/^현금 .*/, '현금')))
    expect(new Set(line.split('는 택배로')[0].split(', '))).toEqual(names)
  })

  it('고객센터: 연락처를 정하기 전까지 준비 중이라고 알린다', () => {
    open('/info/support')
    expect(under('문의 방법')).toEqual(['문의 방법을 준비하고 있어요. 정해지면 이 화면에서 알려 드릴게요.'])
  })
})
