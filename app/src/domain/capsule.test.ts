// Task 5 완료 확인 — PRD 8장 "초기 MVP 캡슐통 (실제 상품 목록 500개 기준)" 표와 캡슐 통 예시
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EXAMPLE_PRIZES, pickFirst, pickLast, seededRandom } from '../../tests/fixtures/capsule'
import { PRIZES } from '../data/prizes'
import {
  chanceText,
  countAll,
  countByGrade,
  drawCapsule,
  endsRound,
  fullRemaining,
  takeOut,
  type DrawResult,
} from './capsule'
import type { CapsuleBox, DrawRecord, Grade, Prize, Remaining } from './types'

const newBox = (prizes: readonly Prize[]): CapsuleBox => ({ round: 1, remaining: fullRemaining(prizes) })

/** 뽑기가 반드시 되는 상황에서 1번 뽑기 */
function draw(prizes: readonly Prize[], box: CapsuleBox, random: () => number, tickets = 1): DrawResult {
  const result = drawCapsule(prizes, { box, tickets }, random)
  if (!result) throw new Error('뽑기가 되어야 하는 상황입니다')
  return result
}

/** 이어서 여러 번 뽑기 */
function drawMany(prizes: readonly Prize[], box: CapsuleBox, times: number, random: () => number): DrawResult[] {
  const results: DrawResult[] = []
  for (let i = 0; i < times; i++) results.push(draw(prizes, results.at(-1)?.box ?? box, random))
  return results
}

describe('남은 수량과 확률 (F-12)', () => {
  it('가득 찬 통: 합계 500개, 등급별 20 / 18 / 154 / 308', () => {
    const full = fullRemaining(PRIZES)
    expect(countAll(PRIZES, full)).toBe(500)
    expect(countByGrade(PRIZES, full)).toEqual({ 1: 20, 2: 18, 3: 154, 4: 308 })
  })

  it('① 첫 뽑기 확률: S등급 4.0%, S사 최신형볼 0.4%', () => {
    const full = fullRemaining(PRIZES)
    const total = countAll(PRIZES, full)
    expect(chanceText(countByGrade(PRIZES, full)[1], total)).toBe('4.0%')
    expect(chanceText(full['s-latest-ball'], total)).toBe('0.4%')
  })

  it('PRD 예시: 100개 중 고가 10개면 10.0%', () => {
    const full = fullRemaining(EXAMPLE_PRIZES)
    expect(chanceText(full.first, countAll(EXAMPLE_PRIZES, full))).toBe('10.0%')
  })

  it('뽑을 때마다 확률이 남은 수량대로 바뀐다 (C등급 1개가 빠지면 S등급 10/99 = 10.1%)', () => {
    const { box } = draw(EXAMPLE_PRIZES, newBox(EXAMPLE_PRIZES), pickLast)
    expect(chanceText(box.remaining.first, countAll(EXAMPLE_PRIZES, box.remaining))).toBe('10.1%')
  })

  it('소수 둘째 자리가 5면 올린다 (23/80 = 28.75% → 28.8%)', () => {
    expect(chanceText(23, 80)).toBe('28.8%')
  })

  it('남은 것이 없으면 0.0%, 그것만 남았으면 100.0%', () => {
    expect(chanceText(0, 480)).toBe('0.0%')
    expect(chanceText(0, 0)).toBe('0.0%')
    expect(chanceText(1, 1)).toBe('100.0%')
  })
})

describe('뽑기 (F-11)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('고른 상품만 1개 줄고, 뽑기권도 1장 준다', () => {
    const result = draw(EXAMPLE_PRIZES, newBox(EXAMPLE_PRIZES), pickLast, 3)
    expect(result).toEqual({
      prize: EXAMPLE_PRIZES[3],
      round: 1,
      box: { round: 1, remaining: { first: 10, second: 20, third: 30, fourth: 39 } },
      tickets: 2,
      reset: false,
    })
  })

  it('② 7번 뽑으면 남은 캡슐 493개', () => {
    const last = drawMany(PRIZES, newBox(PRIZES), 7, seededRandom(1)).at(-1)!
    expect(countAll(PRIZES, last.box.remaining)).toBe(493)
    expect(last.box.round).toBe(1)
  })

  it.each([
    ['가득 찬 통', newBox(PRIZES)],
    ['100번 뽑은 통', drawMany(PRIZES, newBox(PRIZES), 100, seededRandom(1)).at(-1)!.box],
  ])('남은 수량 비율 그대로 나온다 — %s의 캡슐을 하나씩 모두 골라 보면 남은 수량과 똑같다', (_name, box) => {
    const total = countAll(PRIZES, box.remaining)
    const picked: Remaining = Object.fromEntries(PRIZES.map((p) => [p.id, 0]))
    for (let i = 0; i < total; i++) picked[draw(PRIZES, box, () => (i + 0.5) / total).prize.id]++
    expect(picked).toEqual(box.remaining)
  })

  it('다 나온 상품은 다시 나오지 않는다', () => {
    const box: CapsuleBox = { round: 1, remaining: { first: 1, second: 0, third: 2, fourth: 0 } }
    const grades = [0, 0.4, 0.9].map((r) => draw(EXAMPLE_PRIZES, box, () => r).prize.grade)
    expect(grades).toEqual([1, 3, 3])
    expect(draw(EXAMPLE_PRIZES, box, pickLast).prize.grade).toBe(3)
  })

  it('⑤ 무작위 값이 같으면 같은 상품이 같은 순서로 나온다', () => {
    const ids = (seed: number) =>
      drawMany(PRIZES, newBox(PRIZES), 30, seededRandom(seed)).map((r) => r.prize.id)
    expect(ids(7)).toEqual(ids(7))
    expect(ids(7)).not.toEqual(ids(8))
  })

  it('무작위 값을 따로 주지 않으면 Math.random 을 쓴다', () => {
    const state = { box: newBox(EXAMPLE_PRIZES), tickets: 1 }
    const random = vi.spyOn(Math, 'random')
    random.mockReturnValue(pickFirst())
    expect(drawCapsule(EXAMPLE_PRIZES, state)?.prize.id).toBe('first')
    random.mockReturnValue(pickLast())
    expect(drawCapsule(EXAMPLE_PRIZES, state)?.prize.id).toBe('fourth')
  })

  it('무작위 값이 범위를 벗어나면 아무 상품이나 주지 않고 오류를 낸다', () => {
    expect(() => draw(EXAMPLE_PRIZES, newBox(EXAMPLE_PRIZES), () => 1)).toThrow('뽑을 캡슐이 없습니다')
  })

  it('뽑기권이 없으면 뽑을 수 없다', () => {
    expect(drawCapsule(PRIZES, { box: newBox(PRIZES), tickets: 0 }, pickFirst)).toBeNull()
  })

  it.each([
    ['보통 뽑기', 10],
    ['마지막 S등급을 뽑아 리셋', 1],
    ['S등급이 없는 통', 0],
  ])('%s: 뽑기권은 1장만 줄고, 받은 값은 바꾸지 않는다', (_name, first) => {
    const state = { box: { round: 1, remaining: { first, second: 2, third: 2, fourth: 2 } }, tickets: 3 }
    const original = structuredClone(state)
    expect(drawCapsule(EXAMPLE_PRIZES, state, pickFirst)?.tickets).toBe(2)
    expect(state).toEqual(original)
  })
})

describe('리셋 (F-13)', () => {
  it('③ S등급 20개를 모두 뽑으면 그 즉시 2회차·500개', () => {
    const results = drawMany(PRIZES, newBox(PRIZES), 20, pickFirst)
    expect(results.every((r) => r.prize.grade === 1)).toBe(true)

    // 19번째까지는 1회차 그대로
    expect(results.slice(0, 19).some((r) => r.reset)).toBe(false)
    expect(results[18].box.round).toBe(1)
    expect(countAll(PRIZES, results[18].box.remaining)).toBe(481)

    // 20번째 — 뽑은 S등급은 1회차 상품으로 남고, 통은 2회차로 가득
    expect(results[19]).toMatchObject({ round: 1, reset: true })
    expect(results[19].box).toEqual({ round: 2, remaining: fullRemaining(PRIZES) })
  })

  it('S등급 세 종류가 모두 나와야 리셋한다 (지정볼이 다 나와도 최신형볼이 남아 있으면 그대로)', () => {
    const remaining = { ...fullRemaining(PRIZES), 's-latest-ball': 1, 'p-latest-ball': 0, 'designated-ball': 1 }
    const total = countAll(PRIZES, remaining)
    const designated = draw(PRIZES, { round: 1, remaining }, () => 1.5 / total)
    expect(designated).toMatchObject({ prize: { id: 'designated-ball' }, reset: false, box: { round: 1 } })
    const latest = draw(PRIZES, designated.box, pickFirst)
    expect(latest).toMatchObject({ prize: { id: 's-latest-ball' }, round: 1, reset: true, box: { round: 2 } })
  })

  it('④ S등급이 남아 있으면 C등급을 뽑아도 리셋하지 않는다', () => {
    const box: CapsuleBox = { round: 1, remaining: { first: 1, second: 0, third: 0, fourth: 1 } }
    const result = draw(EXAMPLE_PRIZES, box, pickLast)
    expect(result.prize.grade).toBe(4)
    expect(result.reset).toBe(false)
    expect(result.box).toEqual({ round: 1, remaining: { first: 1, second: 0, third: 0, fourth: 0 } })
  })

  it('리셋된 뒤에는 새 회차 통에서 뽑는다', () => {
    const box: CapsuleBox = { round: 3, remaining: { first: 1, second: 5, third: 5, fourth: 5 } }
    const [last, next] = drawMany(EXAMPLE_PRIZES, box, 2, pickFirst)
    expect(last).toMatchObject({ round: 3, reset: true })
    expect(next).toMatchObject({ round: 4, reset: false })
    expect(countAll(EXAMPLE_PRIZES, next.box.remaining)).toBe(99)
  })

  it('S등급이 없는 통이 저장돼 있어도 새로 채운 다음 회차에서 뽑는다', () => {
    for (const fourth of [0, 5]) {
      const box: CapsuleBox = { round: 1, remaining: { first: 0, second: 0, third: 0, fourth } }
      const result = draw(EXAMPLE_PRIZES, box, pickLast)
      expect(result).toMatchObject({ round: 2, reset: false })
      expect(countAll(EXAMPLE_PRIZES, result.box.remaining)).toBe(99)
    }
  })

  it('5,000번 이어서 뽑아도 규칙이 깨지지 않는다', () => {
    const random = seededRandom(20261215)
    const full = fullRemaining(PRIZES)
    let box = newBox(PRIZES)
    let resets = 0
    for (let i = 0; i < 5000; i++) {
      const result = draw(PRIZES, box, random)
      const lastFirstPrize = result.prize.grade === 1 && countByGrade(PRIZES, box.remaining)[1] === 1
      expect(result.reset).toBe(lastFirstPrize)
      if (result.reset) {
        resets++
        expect(result.box).toEqual({ round: box.round + 1, remaining: full })
      } else {
        expect(result.box).toEqual({
          round: box.round,
          remaining: { ...box.remaining, [result.prize.id]: box.remaining[result.prize.id] - 1 },
        })
      }
      expect(Object.values(result.box.remaining).every((n) => n >= 0)).toBe(true)
      box = result.box
    }
    expect(resets).toBeGreaterThan(5)
    expect(box.round).toBe(1 + resets)
  })
})

describe('회차가 끝났는지 알아보기 (F-13, Task 19)', () => {
  const drawn = (id: string, grade: Grade, round: number, prizeId = 'first'): DrawRecord => ({
    id,
    prizeId,
    prizeName: '상품',
    grade,
    round,
    drawnAt: '2026-12-22T01:00:00.000Z',
    shipping: 'none',
  })
  const box = (round: number): CapsuleBox => ({ round, remaining: {} })

  it('그 회차의 마지막 S등급을 뽑은 기록이면 끝났다', () => {
    const draws = [drawn('a', 1, 1), drawn('b', 4, 1), drawn('c', 1, 1), drawn('d', 4, 2)]
    expect(endsRound(box(2), draws, ['c'])).toBe(true)
    expect(endsRound(box(2), draws, ['b', 'c', 'd'])).toBe(true)
    // 앞서 뽑은 S등급이나 다른 등급은 회차를 끝낸 것이 아니다
    expect(endsRound(box(2), draws, ['a', 'b'])).toBe(false)
    expect(endsRound(box(2), draws, ['d'])).toBe(false)
  })

  it('아직 같은 회차면 끝나지 않았다', () => {
    expect(endsRound(box(1), [drawn('a', 1, 1)], ['a'])).toBe(false)
    expect(endsRound(box(1), [], [])).toBe(false)
  })

  it('끝난 통의 수량은 같은 회차에서 나온 것만 빼고, 0보다 작아지지 않는다', () => {
    const before: CapsuleBox = { round: 1, remaining: { first: 1, snack: 5 } }
    const after = takeOut(before, [drawn('a', 1, 1), drawn('b', 1, 1), drawn('c', 4, 1, 'snack'), drawn('d', 4, 2, 'snack')])
    expect(after).toEqual({ round: 1, remaining: { first: 0, snack: 4 } })
    expect(before.remaining).toEqual({ first: 1, snack: 5 })
  })
})
