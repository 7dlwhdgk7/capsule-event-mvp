// Task 18: 기획서(PRD_B2B) 9장 '검증용 예시 데이터' 표를 한 줄씩 실제 화면에서 확인한다.
// 표의 순서와 이름을 그대로 따른다. 볼링장을 나누는 마지막 줄(B-01)은 이 시험판에 없어 21줄이다.
// 회원1은 볼러 1, 회원2는 볼러 2. 기본 뽑기권은 1인당 2장, 미션은 모두 1장이다.
import { cleanup, fireEvent } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { lookAt, openWindow } from '../tests/windows'
import {
  barText,
  capsulesLeft,
  drawOne,
  enterGuide,
  find,
  getNumber,
  goBowler,
  goStaff,
  group,
  has,
  openApp,
  press,
  pressIn,
  prizeTable,
  startJoin,
  screenText,
  title,
  wait,
  wonPrizes,
} from '../tests/drive'
import { PRIZES_500, pickFirst, pickLast } from '../tests/fixtures/capsule'
import { openEvent } from '../tests/fixtures/entry'
import type { AppState } from './domain/types'
import { saveState } from './storage/store'

const OPEN = openEvent(PRIZES_500)

/** 1등이 1개, 다른 상품이 200개 남은 통 */
function nearEnd(): AppState {
  const box = OPEN.box!
  const remaining = { ...box.remaining }
  const first = box.prizes.filter((p) => p.grade === 1)
  first.forEach((p, i) => (remaining[p.id] = i === 0 ? 1 : 0))
  let extra = 489 - 200
  for (const p of box.prizes.filter((each) => each.grade !== 1)) {
    const cut = Math.min(extra, remaining[p.id])
    remaining[p.id] -= cut
    extra -= cut
  }
  return { ...OPEN, box: { ...box, remaining } }
}
const start = (state: AppState = OPEN) => {
  expect(saveState(state)).toBe(true)
  openApp()
}
/** 다음 캡슐로 나올 것. pickFirst 는 남은 1등, pickLast 는 4등 */
const next = (pick: () => number) => vi.spyOn(Math, 'random').mockImplementation(pick)

/** 볼러가 받은 번호를 직원이 접수해 볼링 중으로 */
const accept = (no: string) => {
  goStaff()
  pressIn('접수 대기', no)
  press('접수하기')
  wait(500)
}
/** 회원1은 더블 스타트, 회원2는 끝자리 0을 고른 팀의 성공 확인 화면까지 */
const pairAtCheck = () => {
  const no = getNumber([['더블 스타트'], ['끝자리 0']])
  accept(no)
  pressIn('볼링 중', no)
  return no
}
/** 뽑기를 시작하면 볼러 화면에 그 장수가 그대로 나온다 (버튼에 적힌 수만 보지 않는다) */
const startsWith = (tickets: number) => {
  press(`${tickets}장 뽑기 시작`)
  goBowler()
  expect(screenText()).toContain(`남은 뽑기 ${tickets}장`)
}
/** 혼자 온 볼러가 tickets 장을 받아 뽑기 화면까지. 기본 2장에 성공한 미션마다 1장 */
const soloDraws = (tickets: 2 | 3 | 4) => {
  const picks = ['더블 스타트', '끝자리 0'].slice(0, tickets - 2)
  const no = getNumber([picks])
  accept(no)
  pressIn('볼링 중', no)
  press('통과')
  picks.forEach((name) => press(name))
  press(`${tickets}장 뽑기 시작`)
  goBowler()
  return no
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ now: new Date('2026-12-22T10:00:00+09:00') })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('확률과 뽑기권', () => {
  it('첫 뽑기의 1등 확률: 11/500 = 2.2%', () => {
    start()
    expect(prizeTable().get('1등')).toEqual([11, 11, '2.2%'])
    expect(capsulesLeft()).toEqual([500, 500])
  })

  it('달성 점수를 달성하고 회원1만 미션 성공: 2 × 2 + 1 = 5장', () => {
    start()
    pairAtCheck()
    press('통과')
    press('더블 스타트')
    expect(barText()).toBe('기본 4 + 사이드 1 = 5장')
    startsWith(5)
  })

  it('달성 점수를 달성했지만 성공한 미션이 없음: 기본 뽑기권만 4장', () => {
    start()
    pairAtCheck()
    press('통과')
    expect(barText()).toContain('= 4장')
    startsWith(4)
  })

  it('달성 점수를 달성하고 팀 미션(1장)을 성공: 인원만큼 곱하지 않고 5장', () => {
    start()
    pairAtCheck()
    press('통과')
    press(/^히든 미션 · 팀/)
    press('2인 480점 이상 늘리기')
    expect(barText()).toContain('= 5장')
    startsWith(5)
  })

  it('회원2가 고르지 않은 칠 텐을 2번, 퍼펙트를 1번 성공: 2 × 2 + 2 + 1 = 7장', () => {
    start()
    pairAtCheck()
    press('통과')
    press(/^볼러 2 히든 미션/)
    press('칠 텐 늘리기')
    press('칠 텐 늘리기')
    press('퍼펙트 늘리기')
    expect(barText()).toContain('= 7장')
    startsWith(7)
  })

  it('달성 점수를 못 넘겼고 회원1은 고른 미션을 해냄: 모든 미션 실패, 0장', () => {
    start()
    const no = pairAtCheck()
    press('통과')
    press('더블 스타트')
    press('못 채움')
    expect(barText()).toBe('0장')
    expect(screenText()).toContain('달성 점수보다 낮으면 모든 미션이 실패예요.')
    press('0장으로 끝내기')
    wait(500)
    for (const name of ['접수 대기', '볼링 중', '뽑기 대기', '상품 지급']) expect(group(name).has(no)).toBe(false)
  })
})

describe('미션 고르기와 번호', () => {
  it('한 사람이 미션을 4개째 고르려 함: 더 고를 수 없음', () => {
    start()
    startJoin(1)
    const picked = () => document.querySelectorAll('.mission-toggle[aria-pressed="true"]').length
    for (const name of ['더블 스타트', '터키', '끝자리 0']) press(name)
    expect(picked()).toBe(3)
    expect(find('5프레임 X').getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(find('5프레임 X'))
    expect(picked()).toBe(3)
    expect(find('5프레임 X').getAttribute('aria-pressed')).toBe('false')
  })

  it('번호를 받은 뒤 미션을 바꾸려 함: 바꿀 수 없음', () => {
    start()
    startJoin(1)
    press('더블 스타트')
    press('고른 내용 확인')
    wait(500)
    // 받기 전에는 고칠 수 있고, 번호를 받은 화면부터는 고치거나 돌아가는 버튼이 없다
    expect(has(/고치기/)).toBe(true)
    expect(has('이전')).toBe(true)
    press('번호 받기')
    expect(has(/고치기|바꾸기/)).toBe(false)
    expect(has('이전')).toBe(false)
    const no = '1번'
    expect(title()).toContain(no)
    wait(1500)
    press('처음으로')
    wait(500)
    // 볼러 첫 화면에는 받은 번호를 다시 여는 길이 없고, 직원의 접수와 성공 확인에도 고른 미션만 있다
    expect(screenText()).not.toContain(no)
    enterGuide()
    expect(screenText()).not.toContain(no)
    goStaff()
    pressIn('접수 대기', no)
    expect(screenText()).toContain('더블 스타트')
    for (const other of ['터키', '5프레임 X']) expect(screenText()).not.toContain(other)
    expect(has(/고치기|바꾸기/)).toBe(false)
    press('접수하기')
    wait(500)
    pressIn('볼링 중', no)
    press('통과')
    for (const other of ['터키', '5프레임 X']) expect(has(other)).toBe(false)
  })

  it('접수를 마치고 볼링을 치던 팀이 돌아가겠다고 함: 번호를 취소하고 다시 도전할 수 없음', () => {
    start()
    const no = getNumber([['더블 스타트'], []])
    accept(no)
    pressIn('볼링 중', no)
    press('번호 취소')
    press('번호 취소하기')
    wait(500)
    for (const name of ['접수 대기', '볼링 중', '뽑기 대기', '상품 지급']) expect(group(name).has(no)).toBe(false)
    // 끝난 번호에 남지만 다시 여는 링크는 없다
    press('끝난 번호 1개')
    expect(screenText()).toContain(`${no} 번호 취소`)
    expect(has(new RegExp(`^${no}`))).toBe(false)
    goBowler()
    expect(getNumber([[]])).toBe('2번')
  })

  it('직원이 3번 대신 2번에 5장을 눌러 뽑기를 시작함: 취소하지 않고 2번을 되돌리고 3번으로 다시 시작함', () => {
    start()
    for (const _ of [1, 2, 3]) getNumber([['더블 스타트'], []])
    for (const no of ['1번', '2번', '3번']) {
      accept(no)
      if (no !== '3번') goBowler()
    }
    const startFive = (no: string) => {
      pressIn('볼링 중', no)
      press('통과')
      press('더블 스타트')
      press('5장 뽑기 시작')
      goBowler()
      expect(title()).toContain(no)
    }
    startFive('2번')
    goStaff()
    press('성공 확인으로 돌아가기')
    wait(500)
    // 장수는 취소되지 않고 2번에 남아 있다
    press('직원 화면')
    wait(500)
    expect(group('뽑기 대기')).toEqual(new Map([['2번', '5장']]))
    pressIn('뽑기 대기', '2번')
    press('볼링 중으로 되돌리기')
    press('볼링 중으로 되돌리기')
    wait(500)
    expect([...group('볼링 중').keys()]).toEqual(['1번', '2번', '3번'])
    startFive('3번')
    expect(screenText()).toContain('남은 뽑기 5장')
    expect(capsulesLeft()).toEqual([500, 500])
    // 2번은 처음처럼 볼링 중이고, 잘못 누른 성공 확인이 남아 있지 않다
    goStaff()
    expect([...group('볼링 중').keys()]).toEqual(['1번', '2번'])
    expect(group('뽑기 대기').size).toBe(0)
    pressIn('볼링 중', '2번')
    expect(barText()).toBe('달성 점수부터 눌러 주세요.')
  })
})

describe('뽑기', () => {
  it('회원1이 4장을 받아 모두 뽑음: 남은 캡슐 496개, 남은 뽑기권 0장', () => {
    start()
    next(pickLast)
    const no = soloDraws(4)
    for (let i = 0; i < 4; i++) drawOne()
    wait(2000)
    expect(title()).toBe(`뽑기를 마쳤어요 ${no}`)
    expect(wonPrizes()).toHaveLength(4)
    press('처음으로')
    wait(500)
    expect(capsulesLeft()).toEqual([496, 500])
    goStaff()
    expect(group('뽑기 대기').size).toBe(0)
    expect(group('상품 지급').has(no)).toBe(true)
  })

  it('회원2가 3장을 받아 1장을 뽑은 뒤 나머지를 취소: 뽑은 상품 1개는 유지, 남은 뽑기권 0장', () => {
    start()
    next(pickLast)
    const no = soloDraws(3)
    drawOne()
    goStaff()
    press('남은 2장 취소')
    press('2장 취소하기')
    wait(500)
    expect(group('뽑기 대기').size).toBe(0)
    pressIn('상품 지급', no)
    expect(barText()).toBe('남은 상품 1개')
    press('직원 화면')
    wait(500)
    goBowler()
    expect(capsulesLeft()).toEqual([499, 500])
  })

  it('회원3이 뽑기 버튼을 빠르게 두 번 누름: 뽑기권 1장, 캡슐 1개만 줄어듦', () => {
    start()
    next(pickLast)
    soloDraws(3)
    const button = find('한 장 뽑기')
    fireEvent.click(button, { detail: 1 })
    fireEvent.click(button, { detail: 2 })
    wait(2000)
    press('캡슐 열기')
    wait(3600)
    expect(screenText()).toContain('남은 뽑기 2장')
    expect(capsulesLeft()).toEqual([499, 500])
  })

  it('뽑는 도중 기기를 껐다 켬: 이미 뽑은 결과와 남은 장수가 그대로 남음', () => {
    start()
    next(pickLast)
    const no = soloDraws(4)
    drawOne()
    // 두 번째 캡슐이 떨어지는 중에 꺼진다. 누른 순간 저장했으므로 이 캡슐도 뽑은 것이다
    press('한 장 뽑기')
    wait(500)
    cleanup()
    openApp()
    wait(500)
    expect(title()).toContain(no)
    expect(screenText()).toContain('남은 뽑기 2장')
    expect(capsulesLeft()).toEqual([498, 500])
    press('뽑은 상품 2개')
    expect(wonPrizes()).toHaveLength(2)
  })
})

describe('회차가 끝날 때', () => {
  /** 마지막 1등을 뽑고 2장을 남긴 번호 */
  const lastFirstPrize = () => {
    start(nearEnd())
    next(pickLast)
    const no = soloDraws(4)
    drawOne()
    next(pickFirst)
    drawOne()
    wait(5000)
    return no
  }

  it('1등 11개가 모두 나옴: 뽑기를 멈추고 사장님에게 새 회차 확인 요청', () => {
    const no = lastFirstPrize()
    expect(title()).toBe(`1등이 모두 나왔어요 ${no}`)
    expect(has(/뽑기$/)).toBe(false)
    press('처음으로')
    wait(500)
    expect(has('도전하기')).toBe(false)
    expect(prizeTable().get('1등')).toEqual([0, 11, '0.0%'])
    goStaff()
    expect(screenText()).toContain('사장님에게 새 회차 확인을 요청해 주세요.')
    pressIn('뽑기 대기', no)
    expect(has(/이어서 뽑기/)).toBe(false)
  })

  it('캡슐이 남아 있을 때 지난 구성 그대로 새 회차를 엶: 700개가 아니라 500개, 1등 확률 2.2%', () => {
    lastFirstPrize()
    // 200개에서 이번에 뽑은 4등 1개가 줄어 199개가 남아 있다
    expect(capsulesLeft()).toEqual([199, 500])
    press('처음으로')
    wait(500)
    goStaff()
    press('새 회차 열기', '.staff-state')
    expect(screenText()).toContain('지난 회차에 남은 캡슐 199개는 비우고 새로 채워요.')
    press('제2회차 이대로 열기')
    wait(500)
    goBowler()
    expect(capsulesLeft()).toEqual([500, 500])
    expect(prizeTable().get('1등')).toEqual([11, 11, '2.2%'])
  })

  it('1등이 1개 남아 있는데 새 회차를 열려 함: 열 수 없음', () => {
    start(nearEnd())
    goStaff()
    // 열 수 있을 때까지는 여는 칸이 없다. 주소로 들어가도 열 수 없다
    expect(has('새 회차 열기')).toBe(false)
    openWindow('/owner/round')
    lookAt('operator')
    expect(screenText()).toContain('1등이 모두 나오면 이 화면에서 제2회차를 열 수 있어요.')
    expect(screenText()).toMatch(/남은 1등 1 \/ 11개/)
    expect(has(/회차 이대로 열기/)).toBe(false)
  })

  it('"볼타올"을 3등과 4등에 한 번씩 넣음: 시작할 수 없고 같은 이름이 있다고 안내', () => {
    const [ball, bag] = PRIZES_500
    const towel = { name: '볼타올', quantity: 10 }
    start({
      ...OPEN,
      status: 'preparing',
      box: null,
      prizes: [ball, bag, { ...towel, id: 'towel-3', grade: 3 }, { ...towel, id: 'towel-4', grade: 4 }],
    })
    goStaff()
    press('이어서 입력하기')
    // 미션은 정해 두었으므로 다 넣으면 이벤트 준비로 돌아간다. 고칠 때까지는 가지 않는다
    press('이벤트 준비로')
    expect(title()).toBe('상품 입력')
    expect(screenText()).toContain('같은 이름의 상품이 있어요.')
    press('이벤트 준비')
    wait(500)
    // 최종 확인으로 가는 버튼이 없다. 주소로 들어가도 확인 창이 뜨지 않고 열리지 않는다
    expect(has('최종 확인하기')).toBe(false)
    openWindow('/owner/open')
    lookAt('operator')
    press('이벤트 열기')
    expect(document.querySelector('dialog[open]')).toBeNull()
    expect(screenText()).toContain('이름이 같은 상품이 있어요.')
    goBowler()
    expect(screenText()).toContain('이벤트를 준비하고 있어요')
  })

  it('그때 회원2에게 뽑기권 2장이 남아 있음: 번호로 보관하고 새 회차에서 이어서 뽑음', () => {
    const no = lastFirstPrize()
    expect(screenText()).toContain(`남은 뽑기 2장은 ${no}으로 보관했어요`)
    press('처음으로')
    wait(500)
    goStaff()
    expect(group('뽑기 대기')).toEqual(new Map([[no, '2장']]))
    press('새 회차 열기', '.staff-state')
    press('제2회차 이대로 열기')
    wait(500)
    next(pickLast)
    pressIn('뽑기 대기', no)
    press('2장 이어서 뽑기')
    goBowler()
    drawOne()
    drawOne()
    expect(title()).toBe(`뽑기를 마쳤어요 ${no}`)
    expect(capsulesLeft()).toEqual([498, 500])
  })
})

describe('멈추기와 영업 끝내기', () => {
  /** 4장 중 2장을 뽑았을 때 직원이 멈춘다 */
  const pausedMidway = () => {
    start()
    next(pickLast)
    const no = soloDraws(4)
    drawOne()
    drawOne()
    goStaff()
    press('잠시 멈추기')
    press('잠시 멈추기')
    wait(500)
    return no
  }

  it('회원2가 4장 중 2장을 뽑았을 때 직원이 이벤트를 멈춤: 뽑기 대기에 2장, 다시 시작하면 이어서 뽑음', () => {
    const no = pausedMidway()
    expect(group('뽑기 대기')).toEqual(new Map([[no, '2장']]))
    goBowler()
    expect(screenText()).toContain('잠시 멈췄어요')
    expect(has('도전하기')).toBe(false)
    goStaff()
    press('다시 시작')
    wait(500)
    pressIn('뽑기 대기', no)
    press('2장 이어서 뽑기')
    goBowler()
    drawOne()
    drawOne()
    expect(title()).toBe(`뽑기를 마쳤어요 ${no}`)
    expect(wonPrizes()).toHaveLength(4)
    expect(capsulesLeft()).toEqual([496, 500])
  })

  it('회원2의 2장이 남은 채 영업이 끝남: 남은 뽑기권을 모두 취소하고, 뽑은 상품 2개는 그대로 받음', () => {
    const no = pausedMidway()
    press('영업을 끝낼 때')
    press('남은 뽑기권 2장 모두 취소')
    press('2장 취소하기')
    wait(500)
    expect(group('뽑기 대기').size).toBe(0)
    pressIn('상품 지급', no)
    press('남은 2개 모두 지급')
    expect(barText()).toBe('모두 지급했어요')
  })
})
