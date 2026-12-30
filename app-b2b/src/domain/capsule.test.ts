// Task 3 완료 확인: PRD_B2B 9장 캡슐통 예시와 2026-12-16에 정한 새 회차 규칙
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PRIZES_10, PRIZES_500, pickFirst, pickLast, seededRandom } from '../../tests/fixtures/capsule'
import {
  MAX_CAPSULES,
  chanceText,
  countAll,
  countByGrade,
  drawCapsule,
  findBoxProblems,
  fullRemaining,
  goneCount,
  isRoundOver,
  openRound,
  type DrawResult,
} from './capsule'
import type { CapsuleBox, EventStatus, Prize, Remaining } from './types'

type Playing = { status: EventStatus; box: CapsuleBox }

/** 열 수 있어야 하는 상황에서 회차 열기 */
function open(prizes: readonly Prize[], box: CapsuleBox | null = null): Playing {
  const opened = openRound(box, prizes)
  if (!opened) throw new Error('회차를 열 수 있어야 하는 상황입니다')
  return opened
}

/** 뽑을 수 있어야 하는 상황에서 이어서 여러 번 뽑기 */
function draw(start: Playing, times: number, random: () => number): DrawResult {
  let result: DrawResult | null = null
  for (let i = 0; i < times; i++) {
    result = drawCapsule(result ?? start, random)
    if (!result) throw new Error(`${i + 1}번째에도 뽑을 수 있어야 하는 상황입니다`)
  }
  return result!
}

const left = (box: CapsuleBox) => countAll(box.prizes, box.remaining)
const withRemaining = (remaining: Remaining): Playing => ({
  status: 'open',
  box: { round: 1, prizes: [...PRIZES_10], remaining },
})
const change = (id: string, part: Partial<Prize>) => PRIZES_10.map((p) => (p.id === id ? { ...p, ...part } : p))

afterEach(() => vi.restoreAllMocks())

describe('남은 수량과 확률', () => {
  it('① 예시 구성은 500개(11 / 18 / 154 / 317)이고 첫 뽑기의 1등 확률은 2.2%다', () => {
    const { box } = open(PRIZES_500)
    expect(left(box)).toBe(500)
    expect(box.prizes).toEqual(PRIZES_500)
    expect(countByGrade(box.prizes, box.remaining)).toEqual({ 1: 11, 2: 18, 3: 154, 4: 317 })
    expect(chanceText(11, left(box))).toBe('2.2%')
  })

  it('소수 둘째 자리에서 반올림하고, 남은 것이 없으면 0.0%다', () => {
    expect(chanceText(23, 80)).toBe('28.8%')
    expect(chanceText(0, 480)).toBe('0.0%')
    expect(chanceText(0, 0)).toBe('0.0%')
    expect(chanceText(1, 1)).toBe('100.0%')
  })

  it('한도까지 채워도 남은 상품이 0.0%로, 일부만 남은 상품이 100.0%로 보이지 않는다', () => {
    for (let total = 2; total <= MAX_CAPSULES; total++) {
      expect(chanceText(1, total)).not.toBe('0.0%')
      expect(chanceText(total - 1, total)).not.toBe('100.0%')
    }
  })
})

describe('지난 회차에 나간 개수 [확정 2026-12-30]', () => {
  const last = { prizes: [...PRIZES_10], remaining: { ...fullRemaining(PRIZES_10), ball: 0, snack: 5 } }

  it('처음 수량에서 남은 수량을 뺀다. 하나도 나가지 않았으면 0', () => {
    expect(PRIZES_10.map((p) => goneCount(last, p.name))).toEqual([1, 0, 2])
  })

  it('이름으로 찾는다: 띄어쓰기만 다르면 같은 상품이고, 그 회차에 없던 이름이면 null', () => {
    expect(goneCount(last, ' 스 낵 ')).toBe(2)
    expect(goneCount(last, '장갑')).toBeNull()
    expect(goneCount(last, '')).toBeNull()
  })
})

describe('시작할 수 있는 구성인지 검사', () => {
  it('예시 구성은 고칠 점이 없다', () => {
    expect(findBoxProblems(PRIZES_500)).toEqual([])
  })

  it('1등만 있으면 2~4등이 없어도 시작할 수 있다', () => {
    expect(findBoxProblems([{ id: 'a', name: '볼', grade: 1, quantity: 1 }])).toEqual([])
  })

  it('⑤ 1등이 없거나 상품이 없으면 시작할 수 없다', () => {
    const noFirst = PRIZES_500.filter((p) => p.grade !== 1)
    expect(findBoxProblems(noFirst)).toEqual([{ kind: 'no-first-grade' }])
    expect(findBoxProblems([])).toEqual([{ kind: 'no-first-grade' }])
    expect(openRound(null, noFirst)).toBeNull()
  })

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])('수량이 %s이면 시작할 수 없다', (quantity) => {
    const prizes = change('snack', { quantity })
    expect(findBoxProblems(prizes)).toEqual([{ kind: 'bad-quantity', prizeId: 'snack' }])
    expect(openRound(null, prizes)).toBeNull()
  })

  it.each([
    ['빈칸 없음', ''],
    ['띄어쓰기만', '   '],
    ['보이지 않는 글자만', '\u200b'],
    ['한글 채움 문자만', '\u3164'],
  ])('이름이 비었으면(%s) 시작할 수 없다', (_name, name) => {
    expect(findBoxProblems(change('snack', { name }))).toEqual([{ kind: 'no-name', prizeId: 'snack' }])
  })

  it('이름이 빈 상품이 여럿이어도 같은 이름으로 보지 않는다', () => {
    const prizes = PRIZES_10.map((p) => ({ ...p, name: '' }))
    expect(findBoxProblems(prizes).map((p) => p.kind)).toEqual(['no-name', 'no-name', 'no-name'])
  })

  it.each([
    ['똑같은 이름', '가방'],
    ['앞뒤 빈칸', ' 가방 '],
    ['중간 띄어쓰기', '가 방'],
    ['복사할 때 딸려 온 보이지 않는 글자', '가방\u200b'],
    ['글자를 나눠 저장한 한글', '가방'.normalize('NFD')],
  ])('%s: 등급이 달라도 막고, 겹치는 두 상품을 모두 알려 준다', (_name, name) => {
    const prizes = change('snack', { name })
    expect(findBoxProblems(prizes)).toEqual([
      { kind: 'same-name', prizeId: 'bag' },
      { kind: 'same-name', prizeId: 'snack' },
    ])
    expect(openRound(null, prizes)).toBeNull()
  })

  it('같은 등급 안에서도 막고, 영문 대소문자만 다른 이름도 같은 상품으로 본다', () => {
    const prizes = change('bag', { name: 'S사 볼' }).map((p) => (p.id === 'ball' ? { ...p, name: 's사 볼' } : p))
    expect(findBoxProblems(prizes).map((p) => p.kind)).toEqual(['same-name', 'same-name'])
  })

  it('1,000개까지 시작할 수 있고 1,001개부터는 막는다', () => {
    expect(findBoxProblems(change('snack', { quantity: MAX_CAPSULES - 3 }))).toEqual([])
    const over = change('snack', { quantity: MAX_CAPSULES - 2 })
    expect(findBoxProblems(over)).toEqual([{ kind: 'too-many', total: 1001 }])
    expect(openRound(null, over)).toBeNull()
  })

  it('고칠 점이 여러 개면 한 번에 모두 알려 준다', () => {
    const prizes: Prize[] = [
      { id: 'a', name: '', grade: 2, quantity: 0 },
      { id: 'b', name: '스낵', grade: 4, quantity: 5000 },
    ]
    expect(findBoxProblems(prizes)).toEqual([
      { kind: 'no-name', prizeId: 'a' },
      { kind: 'bad-quantity', prizeId: 'a' },
      { kind: 'bad-quantity', prizeId: 'b' },
      { kind: 'no-first-grade' },
      { kind: 'too-many', total: 5000 },
    ])
  })

  it('한 상품의 수량은 1,000개까지다. 넘으면 그 상품도 함께 알린다', () => {
    const one = (quantity: number): Prize[] => [{ id: 'a', name: '볼', grade: 1, quantity }]
    expect(findBoxProblems(one(1000))).toEqual([])
    expect(findBoxProblems(one(1001))).toEqual([
      { kind: 'bad-quantity', prizeId: 'a' },
      { kind: 'too-many', total: 1001 },
    ])
  })
})

describe('뽑기', () => {
  it('② 4번 뽑으면 496개가 남는다', () => {
    const result = draw(open(PRIZES_500), 4, seededRandom(1))
    expect(left(result.box)).toBe(496)
    expect(result.round).toBe(1)
  })

  it('뽑은 상품만 1개 줄고, 받은 값은 바꾸지 않는다', () => {
    const start = open(PRIZES_10)
    const original = structuredClone(start)
    expect(drawCapsule(start, pickLast)).toEqual({
      prize: PRIZES_10[2],
      round: 1,
      box: { ...start.box, remaining: { ball: 1, bag: 2, snack: 6 } },
      status: 'open',
    })
    expect(start).toEqual(original)
  })

  it.each([
    ['가득 찬 통', () => open(PRIZES_500).box],
    ['10번 뽑은 통', () => draw(open(PRIZES_500), 10, seededRandom(1)).box],
  ])('%s: 캡슐을 하나씩 모두 골라 보면 남은 수량 비율과 똑같다', (_name, makeBox) => {
    const box = makeBox()
    const total = left(box)
    const picked: Remaining = Object.fromEntries(box.prizes.map((p) => [p.id, 0]))
    for (let i = 0; i < total; i++) picked[drawCapsule({ status: 'open', box }, () => (i + 0.5) / total)!.prize.id]++
    expect(picked).toEqual(box.remaining)

    // 캡슐 1개에 무작위 값을 한 번만 써야 위에서 확인한 비율이 실제 확률이 된다
    const random = vi.fn(() => 0.5)
    drawCapsule({ status: 'open', box }, random)
    expect(random).toHaveBeenCalledTimes(1)
  })

  it('다 나온 상품은 다시 나오지 않는다', () => {
    const start = withRemaining({ ball: 0, bag: 1, snack: 0 })
    expect(drawCapsule(start, pickFirst)?.prize.id).toBe('bag')
    expect(drawCapsule(start, pickLast)?.prize.id).toBe('bag')
  })

  it.each<EventStatus>(['preparing', 'paused', 'awaiting-round'])('진행 중이 아니면(%s) 뽑을 수 없다', (status) => {
    expect(drawCapsule({ status, box: open(PRIZES_10).box }, pickFirst)).toBeNull()
  })

  it('이벤트를 열기 전에는 뽑을 수 없다', () => {
    expect(drawCapsule({ status: 'preparing', box: null }, pickFirst)).toBeNull()
    expect(drawCapsule({ status: 'open', box: null }, pickFirst)).toBeNull()
  })

  it('무작위 값을 따로 주지 않으면 Math.random 을 쓴다', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(pickLast())
    expect(drawCapsule(open(PRIZES_10))?.prize.id).toBe('snack')
    random.mockReturnValue(pickFirst())
    expect(drawCapsule(open(PRIZES_10))?.prize.id).toBe('ball')
  })

  it('무작위 값이 범위를 벗어나면 아무 상품이나 주지 않고 오류를 낸다', () => {
    expect(() => drawCapsule(open(PRIZES_10), () => 1)).toThrow('뽑을 캡슐이 없습니다')
  })
})

describe('1등 소진과 새 회차', () => {
  it('③ 1등 11개가 모두 나오면 새 회차를 기다리고, 더 뽑을 수 없다', () => {
    const tenth = draw(open(PRIZES_500), 10, pickFirst)
    expect(tenth.status).toBe('open')

    const last = draw(tenth, 1, pickFirst)
    expect(last).toMatchObject({ prize: { grade: 1 }, round: 1, status: 'awaiting-round' })
    // 자동으로 채우지 않고 남은 489개 그대로 멈춘다
    expect(last.box.round).toBe(1)
    expect(left(last.box)).toBe(489)
    expect(drawCapsule(last, pickFirst)).toBeNull()
    // 상태 표시가 잘못 남아 있어도 끝난 회차에서는 뽑지 못한다
    expect(drawCapsule({ ...last, status: 'open' }, pickLast)).toBeNull()
  })

  it('1등이 여러 종류면 모두 나와야 회차가 끝난다', () => {
    const afterBall = draw(open(PRIZES_10), 1, pickFirst)
    expect(afterBall).toMatchObject({ prize: { id: 'ball' }, status: 'open' })
    expect(draw(afterBall, 2, pickFirst)).toMatchObject({ prize: { id: 'bag' }, status: 'awaiting-round' })
  })

  it('④ 사장님이 확인한 새 구성으로 2회차가 가득 차고, 남은 캡슐은 넘기지 않는다', () => {
    const last = draw(open(PRIZES_500), 11, pickFirst)
    const next = open(PRIZES_10, last.box)
    expect(last.box.round).toBe(1) // 저장에 실패해 다시 열어도 회차가 두 번 오르지 않는다
    expect(next).toEqual({
      status: 'open',
      box: { round: 2, prizes: PRIZES_10, remaining: fullRemaining(PRIZES_10) },
    })
    expect(drawCapsule(next, pickFirst)).toMatchObject({ round: 2, prize: { id: 'ball' } })
  })

  it('지난 구성을 그대로 열면 다시 500개, 1등 2.2%가 된다', () => {
    const last = draw(open(PRIZES_500), 11, pickFirst)
    const { box } = open(last.box.prizes, last.box)
    expect(box.round).toBe(2)
    expect(left(box)).toBe(500)
    expect(chanceText(countByGrade(box.prizes, box.remaining)[1], left(box))).toBe('2.2%')
  })

  it('1등이 남아 있으면 새 회차를 열 수 없다', () => {
    expect(openRound(open(PRIZES_10).box, PRIZES_10)).toBeNull()
    expect(openRound(draw(open(PRIZES_10), 2, pickFirst).box, PRIZES_10)).toBeNull()
    expect(openRound(withRemaining({ ball: 1, bag: 0, snack: 7 }).box, PRIZES_10)).toBeNull()
  })

  it('새 구성에 고칠 점이 있으면 새 회차를 열 수 없다', () => {
    const last = draw(open(PRIZES_10), 3, pickFirst)
    expect(openRound(last.box, change('ball', { quantity: 0 }))).toBeNull()
  })

  it('회차를 연 뒤 입력 중인 구성을 고쳐도 이번 회차는 바뀌지 않는다', () => {
    const typing = PRIZES_10.map((p) => ({ ...p }))
    const { box } = open(typing)
    typing[0].name = '다른 볼'
    typing[0].quantity = 99
    typing.pop()
    expect(box.prizes).toEqual(PRIZES_10)
    expect(left(box)).toBe(10)
  })

  it('상품 이름의 앞뒤 빈칸은 지우고 연다', () => {
    expect(open(change('ball', { name: ' 볼 ' })).box.prizes[0].name).toBe('볼')
  })

  it('1등이 마지막 캡슐이어도 통이 빈 채로 뽑는 일은 없다', () => {
    const start = withRemaining({ ball: 0, bag: 1, snack: 0 })
    const last = draw(start, 1, pickLast)
    expect(last).toMatchObject({ prize: { id: 'bag' }, status: 'awaiting-round' })
    expect(left(last.box)).toBe(0)
    expect(open(PRIZES_10, last.box).box.round).toBe(2)
  })

  it('5,000번 이어서 뽑아도 규칙이 깨지지 않는다', () => {
    const random = seededRandom(20261216)
    let now: Playing = open(PRIZES_500)
    let finished = 0
    for (let i = 0; i < 5000; i++) {
      const before = now.box
      const result = draw(now, 1, random)
      expect(left(result.box)).toBe(left(before) - 1)
      expect(result.box.remaining).toEqual({
        ...before.remaining,
        [result.prize.id]: before.remaining[result.prize.id] - 1,
      })
      expect(Object.values(result.box.remaining).every((n) => n >= 0)).toBe(true)
      expect(result.status === 'awaiting-round').toBe(isRoundOver(result.box))
      if (result.status === 'awaiting-round') {
        finished++
        expect(drawCapsule(result, random)).toBeNull()
        now = open(PRIZES_500, result.box)
      } else {
        expect(openRound(result.box, PRIZES_500)).toBeNull()
        now = result
      }
    }
    expect(finished).toBeGreaterThan(5)
    expect(now.box.round).toBe(1 + finished)
  })
})
