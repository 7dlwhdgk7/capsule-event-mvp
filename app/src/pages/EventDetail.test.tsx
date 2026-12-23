// Task 9 완료 확인: 로그인 없이 캡슐통·상품별 남은 수량과 확률·규칙·참여 전 안내가 보이고,
// "참여하기"는 로그인 전이면 로그인으로, 로그인했으면 결제로 간다.
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '../App'
import { CapsuleJar } from '../components/CapsuleJar'
import { FULL_BOX } from '../data/prizes'
import type { AppState, Participation, Remaining } from '../domain/types'
import { STORAGE_KEY, createInitialState } from '../storage/store'

const initial = createInitialState(FULL_BOX)

/** 신청까지 마치고 아직 끝나지 않은 참여 */
const playing: Participation = {
  id: 'p1',
  eventId: 'basic',
  paidAt: '2026-12-15T01:00:00.000Z',
  appliedAt: '2026-12-15T01:01:00.000Z',
  alleyName: '○○볼링장',
  headcount: 2,
  resultAt: null,
  scenarioId: null,
  ticketsAwarded: 0,
}

function Address() {
  return <output aria-label="지금 주소">{useLocation().pathname}</output>
}

/** 저장된 기록이 있는 휴대폰에서 이벤트 상세를 연다 */
function openDetail(saved?: Partial<AppState>) {
  if (saved) localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...initial, ...saved }))
  render(
    <MemoryRouter initialEntries={['/event/basic']}>
      <AppRoutes />
      <Address />
    </MemoryRouter>,
  )
}
const withBox = (remaining: Remaining, round = 1) => openDetail({ box: { round, remaining } })
/** 18종 중 적은 것만 남은 통 */
const only = (left: Remaining): Remaining => ({ ...Object.fromEntries(Object.keys(FULL_BOX).map((id) => [id, 0])), ...left })

const part = (name: string) => screen.getByRole('region', { name })
/** 표의 한 줄: [이름, 남은 수량, 확률] */
const row = (name: string) =>
  [...screen.getByRole('rowheader', { name }).closest('tr')!.children].map((cell) => cell.textContent)
const items = (name: string) =>
  within(part(name))
    .getAllByRole('listitem')
    .map((li) => li.textContent)
/** 규칙 이름 → 내용 */
const rule = (name: string) => within(part('이벤트 규칙')).getByText(name).nextElementSibling!.textContent
/** 그림 속 캡슐 수를 등급별로 */
const icons = () => [1, 2, 3, 4].map((g) => document.querySelectorAll(`.capsule-jar .jar-cap--${g}`).length)
/** 그림 속 캡슐의 자리, 아래에 놓인 것부터 */
const spots = () =>
  [...document.querySelectorAll('.capsule-jar g')].map((g) => {
    const [, x, y] = /translate\((\S+) (\S+)\)/.exec(g.getAttribute('transform')!)!
    return { x: Number(x), y: Number(y) }
  })
/** 모든 캡슐이 바닥부터, 통 안에, 겹치지 않게 놓였는지 */
function expectPiled() {
  const all = spots()
  expect(all[0].y).toBeGreaterThan(150)
  for (const [i, a] of all.entries()) {
    expect(a.x).toBeGreaterThan(15)
    expect(a.x).toBeLessThan(135)
    expect(a.y).toBeGreaterThan(31)
    expect(a.y).toBeLessThan(157)
    for (const b of all.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(17.9)
  }
}

beforeEach(() => localStorage.clear())

describe('캡슐통과 상품 (F-02, F-12)', () => {
  it('처음에는 제1회차 500/500, S등급 20/20 · 4.0%, C등급 합계 308개', () => {
    openDetail()
    expect(screen.getByRole('heading', { level: 1, name: '기본 캡슐 이벤트' })).toBeInTheDocument()
    expect(part('캡슐통')).toHaveTextContent(
      '제1회차 남은 캡슐500/500모든 캡슐에 상품이 있어요.그림은 10개를 1개로 줄여 그렸고, 색은 등급이에요.',
    )
    expect(row('S등급')).toEqual(['S등급', '20/20', '4.0%'])
    expect(row('A등급')).toEqual(['A등급', '18/18', '3.6%'])
    expect(row('B등급')).toEqual(['B등급', '154/154', '30.8%'])
    expect(row('C등급')).toEqual(['C등급', '308/308', '61.6%'])
    expect(icons()).toEqual([2, 2, 16, 31])
  })

  it('상품 18종이 등급별로 묶여 정해진 순서로 보인다', () => {
    openDetail()
    const names = within(screen.getByRole('table'))
      .getAllByRole('rowheader')
      .map((th) => th.textContent)
    expect(names).toEqual([
      ...['S등급', 'S사 최신형볼', 'P사 최신형볼', '지정볼'],
      ...['A등급', 'P사 바람막이', 'P사 티셔츠', 'E사 3 슬림 롤러백', '현금 30,000원'],
      ...['B등급', '싱글 토트백', '볼타올', '물러', '볼크리너', '타이밍테이프', '볼 복원 쿠폰', '현금 10,000원'],
      ...['C등급', '현금 5,000원', '아메리카노 교환권', '스낵 이용권', '총점 + 핸디'],
    ])
    expect(screen.getAllByRole('columnheader').map((th) => th.textContent)).toEqual(['상품', '남은 수량', '확률'])
    expect(row('S사 최신형볼')).toEqual(['S사 최신형볼', '2/2', '0.4%'])
  })

  it('뽑은 뒤에는 남은 수량과 확률, 그림이 함께 바뀐다', () => {
    withBox({ ...FULL_BOX, 's-latest-ball': 0, 'snack-voucher': 40 }, 2)
    expect(part('캡슐통')).toHaveTextContent('제2회차 남은 캡슐400/500')
    expect(row('S등급')).toEqual(['S등급', '18/20', '4.5%'])
    expect(row('S사 최신형볼')).toEqual(['S사 최신형볼', '0/2', '0.0%'])
    expect(row('스낵 이용권')).toEqual(['스낵 이용권', '40/138', '10.0%'])
    expect(icons()).toEqual([2, 2, 16, 21])
    // 모두 나간 상품만 흐리게
    expect([...document.querySelectorAll('.prize-gone th')].map((th) => th.textContent)).toEqual(['S사 최신형볼'])
  })

  it('1개만 남은 등급도 그림에 보이고, 다 나간 등급은 보이지 않는다', () => {
    withBox(only({ 'designated-ball': 1, 'snack-voucher': 11 }))
    expect(icons()).toEqual([1, 0, 0, 2])
  })

  it('그림 속 캡슐은 서로 겹치지 않고 통 바닥부터 쌓인다', () => {
    openDetail()
    expect(spots()).toHaveLength(51)
    expectPiled()
  })

  it('등급별 수량이 바뀌어 캡슐이 더 그려져도 통 밖으로 나가지 않는다', () => {
    render(<CapsuleJar leftByGrade={{ 1: 21, 2: 12, 3: 153, 4: 314 }} perIcon={10} />)
    expect(spots()).toHaveLength(52)
    expectPiled()
  })
})

describe('규칙·미션·참여 전 안내', () => {
  it('인원·게임 수·기준 점수·뽑기권 규칙이 이벤트 정보대로 보인다', () => {
    openDetail()
    expect(rule('참가 인원')).toBe('1~6명')
    expect(rule('게임 수')).toBe('3게임')
    expect(rule('기준 점수')).toBe('1인당 150점 (3명이면 팀 합계 450점)')
    expect(rule('기본 뽑기권')).toBe('기준 점수를 채운 게임마다 팀원 모두 1장씩')
    expect(rule('미션 뽑기권')).toBe('게임마다 달성한 사람만 미션 1개에 1장씩, 한\u00a0게임에 1인당 최대 3장')
    expect(rule('인증 방법')).toBe('체험판은 실제 인증 없이 결과를 직접 선택')
    expect(part('상품과 확률')).toHaveTextContent('뽑기권 1장으로 캡슐 1개를 뽑아요.')
    expect(part('이벤트 규칙')).toHaveTextContent('게임 수와 기준 점수는 체험판 예시예요.')
  })

  it('미션 8개가 수준 구분 없이 한 목록으로 보인다', () => {
    openDetail()
    expect(screen.getByRole('heading', { level: 2, name: '미션 8개' })).toBeInTheDocument()
    expect(items('미션')).toEqual([
      '스페어 3개',
      '1프레임 스트라이크',
      '거터 없는 게임',
      '더블 (연속 스트라이크 2번)',
      '클린 게임 (오픈 프레임 없음)',
      '9·10프레임 연속 스트라이크',
      '터키 (연속 스트라이크 3번)',
      '200점 이상',
    ])
    expect(part('미션')).not.toHaveTextContent(/초보|중급|고급/)
  })

  it('참여 전 안내 5가지가 보인다', () => {
    openDetail()
    expect(items('참여 전 안내')).toEqual([
      '팀 합계가 기준 점수에 못 미친 게임은 미션을 달성해도 뽑기권이 없어요.',
      'S등급 상품이 모두 나오면 캡슐통이 다시 채워져 상품과 확률이 바뀔 수 있어요.',
      '부정행위가 적발되거나 중도에 포기하면 참여가 무효 처리돼요.',
      '점수는 볼링장 기계에 찍힌 대로 인정하며, 점수 수정은 안 돼요.',
      '당첨 상품은 다른 상품으로 바꿀 수 없어요.',
    ])
  })
})

describe('참여하기', () => {
  it.each<[string, string | null, string]>([
    ['로그인 전이면 로그인으로', null, '/login'],
    ['로그인했으면 결제로', '회원1', '/event/basic/pay'],
  ])('%s 간다', async (_when, nickname, path) => {
    openDetail({ nickname })
    await userEvent.click(screen.getByRole('link', { name: '참여하기' }))
    expect(screen.getByLabelText('지금 주소')).toHaveTextContent(path)
  })

  it.each([
    ['결제만 했으면 참여 신청으로', null, '/event/basic/apply'],
    ['신청까지 했으면 경기 인증으로', '2026-12-15T01:01:00.000Z', '/event/basic/play'],
  ])('이미 참여 중이면 "이어서 하기"로 바뀌고, %s 바로 간다 [확정 2026-12-22]', async (_when, appliedAt, path) => {
    openDetail({ nickname: '회원1', participations: [{ ...playing, appliedAt }] })
    expect(screen.queryByRole('link', { name: '참여하기' })).not.toBeInTheDocument()
    const link = screen.getByRole('link', { name: '이어서 하기' })
    expect(link).toHaveAccessibleDescription('이미 참여 중이에요.')
    await userEvent.click(link)
    expect(screen.getByLabelText('지금 주소')).toHaveTextContent(path)
  })

  it('로그아웃했거나 지난 참여가 끝났으면 다시 "참여하기"다', () => {
    openDetail({ nickname: null, participations: [playing] })
    expect(screen.getByRole('link', { name: '참여하기' })).toBeInTheDocument()
    cleanup()
    openDetail({ nickname: '회원1', participations: [{ ...playing, resultAt: '2026-12-15T03:00:00.000Z' }] })
    expect(screen.getByRole('link', { name: '참여하기' })).toBeInTheDocument()
  })
})
