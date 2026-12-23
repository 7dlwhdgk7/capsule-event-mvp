// Task 4 — 이벤트·상품 데이터가 PRD 3.5장 표와 같은지 확인
import { describe, expect, it } from 'vitest'
import { GRADES } from '../domain/capsule'
import { FULL_BOX, GRADE_NAMES, PRIZES, findPrize, gradeLabel, isOnsite } from './prizes'
import { BASIC_EVENT, BOWLINI_EVENT, EVENTS } from './events'

const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0)
const gradeTotal = (g: number) => sum(PRIZES.filter((p) => p.grade === g).map((p) => p.quantity))

describe('상품 목록 (PRD 3.5장 표)', () => {
  it('18종, 합계 500개', () => {
    expect(PRIZES).toHaveLength(18)
    expect(sum(PRIZES.map((p) => p.quantity))).toBe(500)
  })

  it('등급별 합계 20 / 18 / 154 / 308', () => {
    expect([1, 2, 3, 4].map(gradeTotal)).toEqual([20, 18, 154, 308])
  })

  it('표의 18줄과 등급·이름·수량이 모두 같다', () => {
    expect(PRIZES.map((p) => [p.grade, p.name, p.quantity])).toEqual([
      [1, 'S사 최신형볼', 2],
      [1, 'P사 최신형볼', 2],
      [1, '지정볼', 16],
      [2, 'P사 바람막이', 5],
      [2, 'P사 티셔츠', 5],
      [2, 'E사 3 슬림 롤러백', 3],
      [2, '현금 30,000원', 5],
      [3, '싱글 토트백', 14],
      [3, '볼타올', 30],
      [3, '물러', 30],
      [3, '볼크리너', 30],
      [3, '타이밍테이프', 30],
      [3, '볼 복원 쿠폰', 10],
      [3, '현금 10,000원', 10],
      [4, '현금 5,000원', 50],
      [4, '아메리카노 교환권', 50],
      [4, '스낵 이용권', 138],
      [4, '총점 + 핸디', 70],
    ])
  })

  it('등급 이름은 S > A > B > C, 1이 가장 좋은 등급 [확정 2026-12-17]', () => {
    expect(GRADES.map((g) => GRADE_NAMES[g])).toEqual(['S', 'A', 'B', 'C'])
    expect(GRADES.map(gradeLabel)).toEqual(['S등급', 'A등급', 'B등급', 'C등급'])
  })

  it('볼은 모두 S등급', () => {
    const firsts = PRIZES.filter((p) => p.grade === 1).map((p) => p.name)
    expect(firsts).toEqual(['S사 최신형볼', 'P사 최신형볼', '지정볼'])
  })

  it('현금은 금액별 30,000원 5 / 10,000원 10 / 5,000원 50', () => {
    expect(findPrize('cash-30000')).toMatchObject({ grade: 2, quantity: 5 })
    expect(findPrize('cash-10000')).toMatchObject({ grade: 3, quantity: 10 })
    expect(findPrize('cash-5000')).toMatchObject({ grade: 4, quantity: 50 })
  })

  it('현금·교환권·이용권·쿠폰·핸디는 현장 지급, 나머지는 택배 [확정 2026-12-22]', () => {
    expect(PRIZES.filter((p) => isOnsite(p.id)).map((p) => p.name)).toEqual([
      '현금 30,000원',
      '볼 복원 쿠폰',
      '현금 10,000원',
      '현금 5,000원',
      '아메리카노 교환권',
      '스낵 이용권',
      '총점 + 핸디',
    ])
    // 목록에서 빠진 예전 상품은 택배로 본다
    expect(isOnsite('없는 상품')).toBe(false)
  })

  it('id와 이름이 겹치지 않고, 수량은 모두 1 이상', () => {
    expect(new Set(PRIZES.map((p) => p.id)).size).toBe(PRIZES.length)
    expect(new Set(PRIZES.map((p) => p.name)).size).toBe(PRIZES.length)
    expect(PRIZES.every((p) => Number.isInteger(p.quantity) && p.quantity >= 1)).toBe(true)
  })

  it('상표는 S사·P사·E사로만 표시', () => {
    const branded = PRIZES.filter((p) => /사 /.test(p.name)).map((p) => p.name.split(' ')[0])
    expect(new Set(branded)).toEqual(new Set(['S사', 'P사', 'E사']))
  })

  it('가득 찬 캡슐통은 상품 목록 수량과 같다', () => {
    expect(Object.keys(FULL_BOX)).toHaveLength(18)
    expect(FULL_BOX['designated-ball']).toBe(16)
    expect(sum(Object.values(FULL_BOX))).toBe(500)
  })
})

describe('이벤트 정보', () => {
  it('기본 이벤트: 1~6인, 미션 추가권 게임당 3장 상한', () => {
    expect(BASIC_EVENT).toMatchObject({ minPlayers: 1, maxPlayers: 6, missionTicketCapPerGame: 3 })
  })

  it('참여 전 안내 5가지 (기준 미달, 리셋, 공통 규칙 3가지)', () => {
    expect(BASIC_EVENT.notices).toHaveLength(5)
  })

  it('결제 전 확인은 참여 전 안내의 기준 미달·리셋 두 가지와 같은 글 (Task 12)', () => {
    expect(BASIC_EVENT.payNotices).toEqual(BASIC_EVENT.notices.slice(0, 2))
    expect(BASIC_EVENT.payNotices[0]).toContain('기준 점수에 못 미친')
    expect(BASIC_EVENT.payNotices[1]).toContain('다시 채워져')
  })

  it('참여권 정가 5,000원 — 결제 화면에 줄을 그어 보인다 [확정 2026-12-17, Q-19] (체험판 0원은 Pay.test.tsx)', () => {
    expect(BASIC_EVENT.ticketPrice).toBe(5000)
  })

  it('미션 id가 겹치지 않는다', () => {
    const ids = BASIC_EVENT.missions.map((m) => m.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('홈 순서: 기본 이벤트(참여 가능) → 볼린이(오픈 예정)', () => {
    expect(EVENTS.map((e) => [e.id, e.status])).toEqual([
      ['basic', 'open'],
      ['bowlini', 'coming-soon'],
    ])
    expect(BOWLINI_EVENT.status).toBe('coming-soon')
  })
})
