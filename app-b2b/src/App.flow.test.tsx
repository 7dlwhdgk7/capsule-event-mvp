// Task 18 완료 확인: 준비부터 새 회차까지 실제 앱을 눌러 한 번에 진행한다 (캡슐 500개 통 [확정 2026-12-22]).
// 화면에 보이는 상품을 손으로 세듯 따로 세고, 남은 캡슐, 장수, 지급 기록이 그 값과 같은지 본다.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { lookAt } from '../tests/windows'
import {
  accept,
  askClaim,
  atWelcome,
  barText,
  capsulesLeft,
  drawAll,
  drawOne,
  enterGuide,
  goBowler,
  goStaff,
  group,
  has,
  openApp,
  press,
  pressIn,
  prizeTable,
  screenText,
  signUp,
  textOf,
  title,
  typeIn,
  wait,
  wonPrizes,
} from '../tests/drive'
import { PRIZES_500, pickLast, seededRandom } from '../tests/fixtures/capsule'
import { END_MS } from './components/EndPage'

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ now: new Date('2026-12-22T10:00:00+09:00') })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('상품 입력부터 1등이 모두 나온 뒤 새 회차에서 이어 뽑기까지, 화면의 수가 손으로 센 값과 같다', () => {
  let random = seededRandom(13)
  vi.spyOn(Math, 'random').mockImplementation(() => random())
  openApp()

  // ── 사장님: 상품을 넣고 미션을 켜고 연다
  expect(screenText()).toContain('이벤트를 준비하고 있어요')
  goStaff()
  press('상품 입력하기')
  press('예시 불러오기')
  // 예시는 이름만 들어온다. 수량은 하나씩 적는다
  expect(barText()).toContain('합계 0개')
  for (const p of PRIZES_500) typeIn(`${p.name} 수량`, String(p.quantity))
  expect(barText()).toContain('합계 500개')
  press('미션 정하기')
  // 레인이 24개인 볼링장. 접수할 때 1번부터 24번까지 나온다
  typeIn('레인 수', '24')
  for (const name of ['9/X', '더블 스타트', '5프레임 X', '끝자리 0', '칠 텐', '2인 480점 이상']) press(name)
  press('최종 확인하기')
  expect(title()).toBe('최종 확인과 이벤트 열기')
  press('이벤트 열기')
  expect(screenText()).toContain('준비한 상품 수량이 맞나요?1등 11개2등 18개3등 154개4등 317개모두 500개')
  press('이벤트 열기')
  goBowler()

  // ── 손으로 세는 표
  /** 이번 회차에 나온 상품 이름들 */
  let out: string[] = []
  let firstGrade = 0
  /** 팀마다 아직 주지 않은 상품 */
  const toGive = new Map<string, string[]>()
  const countOf = (names: readonly string[], name: string) => names.filter((n) => n === name).length

  /** 첫 화면의 상품 18종과 등급 4줄의 남은 수량, 처음 수량, 확률이 손으로 센 값과 모두 같은지 */
  const checkHome = () => {
    const left = 500 - out.length
    // 달성 점수는 1등이 나올 때마다 1인당 5점씩 오른다. 진행 중에만 대기 화면이 나온다
    if (atWelcome()) expect(textOf('.welcome-score')).toBe(`달성 점수: 1인 기준 ${350 + 5 * firstGrade}점`)
    expect(capsulesLeft()).toEqual([left, 500])
    const row = (remaining: number, total: number) => [remaining, total, `${((remaining / left) * 100).toFixed(1)}%`]
    const rows = PRIZES_500.map((p) => ({ ...p, left: p.quantity - countOf(out, p.name) }))
    const byGrade = ([[1, 11], [2, 18], [3, 154], [4, 317]] as const).map(
      ([grade, total]) => [`${grade}등`, row(rows.filter((p) => p.grade === grade).reduce((sum, p) => sum + p.left, 0), total)] as const,
    )
    expect(prizeTable()).toEqual(new Map([...byGrade, ...rows.map((p) => [p.name, row(p.left, p.quantity)] as const)]))
  }
  /** 결과 화면에 새로 나온 상품을 표에 적고, 남은 캡슐을 견준다. before 는 이 팀이 앞서 뽑은 상품 */
  const writeDown = (team: string, before: readonly string[] = []) => {
    const won = wonPrizes()
    const fresh = [...won]
    for (const name of before) fresh.splice(fresh.findIndex((p) => p.name === name), 1)
    out.push(...fresh.map((p) => p.name))
    firstGrade += fresh.filter((p) => p.grade === '1등').length
    toGive.set(team, [...(toGive.get(team) ?? []), ...fresh.map((p) => p.name)])
    expect(textOf('.draw-drawn h2')).toBe(`뽑은 상품 ${won.length}개`)
    expect(capsulesLeft()).toEqual([500 - out.length, 500])
    return fresh.length
  }
  /** 지금까지 접수한 팀 수. 팀마다 다른 레인을 배정한다. 24팀이 지나면 앞 팀이 쓴 레인을 다시 쓴다 */
  let teams = 0
  const nextLane = () => ((teams++ * 7) % 24) + 1
  /** 직원이 접수하고, 볼링을 친 볼러가 인증을 요청하면, 직원이 '통과'까지 누른다 */
  const passScore = (signedUp: string): string => {
    const lane = nextLane()
    const team = accept(signedUp, lane)
    lookAt('bowler')
    wait(END_MS)
    askClaim(team)
    expect(title()).toBe(`${team} 직원이 확인하고 있어요`)
    goStaff()
    expect(screenText()).toContain(`${team}이 인증을 기다려요`)
    press('성공 확인')
    wait(500)
    expect(title()).toContain(`${team} 성공 확인`)
    press('통과')
    return team
  }
  /** 직원: 그 팀의 상품을 모두 준다. 화면의 상품과 개수가 손으로 센 값과 같아야 한다 */
  const giveOut = (team: string) => {
    const mine = toGive.get(team)!
    pressIn('상품 지급', team)
    const rows = [...document.querySelectorAll('.give-row')].map((row) => [
      row.querySelector('.give-name span:nth-child(2)')!.textContent,
      row.querySelector('.give-name strong')!.textContent,
    ])
    expect(new Map(rows as [string, string][])).toEqual(new Map(mine.map((name) => [name, `${countOf(mine, name)}개`])))
    press(mine.length === 1 ? '남은 1개 지급' : `남은 ${mine.length}개 모두 지급`)
    expect(barText()).toBe('모두 지급했어요')
    wait(1000)
    press('직원 화면으로')
    wait(500)
    expect(group('상품 지급').has(team)).toBe(false)
    toGive.delete(team)
  }

  checkHome()
  expect(prizeTable().get('1등')).toEqual([11, 11, '2.2%'])

  // ── 첫 팀: 2명이 1개씩 고르고 한 사람만 성공, 2 × 2 + 1 = 5장
  const one = passScore(signUp([['더블 스타트'], ['끝자리 0']], ['남자', '여자']))
  expect(one).toBe('1번 레인')
  // 700점에서 여자 핸디 15점 × 2게임을 뺀다
  expect(textOf('#check-score-rule')).toContain('670점 이상 팀 2게임 합계')
  press('더블 스타트')
  expect(barText()).toContain('기본 4 + 사이드 1 = 5장')
  press('인증 확인')
  goBowler()
  drawOne()
  drawOne()
  drawOne()
  drawAll()
  expect(writeDown(one)).toBe(5)
  press('처음으로')
  wait(500)
  checkHome()
  expect(capsulesLeft()).toEqual([495, 500])
  goStaff()
  giveOut(one)
  goBowler()

  // ── 둘째 팀: 달성 점수보다 낮아 0장. 캡슐은 줄지 않는다
  const two = accept(signUp([['9/X'], []]), nextLane())
  expect(two).toBe('8번 레인')
  pressIn('볼링 중', two)
  press('못 채움')
  expect(barText()).toBe('0장')
  press('0장으로 끝내기')
  wait(500)
  expect(group('뽑기 대기').size + group('상품 지급').size).toBe(0)
  goBowler()
  checkHome()

  // ── 그다음 팀들: 1등이 하나 남을 때까지 6명씩 와서 12장을 뽑는다
  while (firstGrade < 10) {
    const team = passScore(signUp([[], [], [], [], [], []]))
    // 신청할 때의 점수. 이 팀이 뽑는 동안에는 오르지 않는다
    expect(textOf('#check-score-rule strong')).toBe(`${(6 * (350 + 5 * firstGrade)).toLocaleString('ko-KR')}점 이상`)
    expect(barText()).toBe('기본 12 + 사이드 0 = 12장')
    press('인증 확인')
    goBowler()
    if (firstGrade < 6) drawAll()
    else {
      // 마지막 1등은 뒤의 장면에서 나와야 하므로, 얼마 안 남으면 한 장씩 뽑으며 하나가 남는지 본다
      const seeded = random
      let grade1 = firstGrade
      for (let i = 0; i < 12; i++) {
        if (grade1 === 10) random = pickLast
        drawOne()
        // 마지막 장은 결과 화면에서 한 번에 센다
        if (i < 11 && textOf('.gacha-result .grade-badge') === '1등') grade1 += 1
      }
      random = seeded
      wait(5000)
    }
    expect(writeDown(team)).toBe(12)
    press('처음으로')
    wait(500)
    checkHome()
    // 앞 팀의 상품은 몇 팀에 한 번씩 몰아서 준다
    if (teams % 5 === 0) {
      goStaff()
      for (const each of [...toGive.keys()]) giveOut(each)
      goBowler()
    }
  }

  // ── 마지막 1등: 4장 중 2장째에 나와 2장이 남는다
  const last = passScore(signUp([[], []]))
  press('인증 확인')
  goBowler()
  random = pickLast
  drawOne()
  random = () => 0
  drawOne()
  wait(5000)
  expect(title()).toBe(`1등이 모두 나왔어요 ${last}`)
  expect(screenText()).toContain(`남은 뽑기 2장은 보관했어요. 새 회차가 열리면 직원에게 ‘${last}, 오전`)
  expect(writeDown(last)).toBe(2)
  const before = toGive.get(last)!
  expect(firstGrade).toBe(11)
  press('처음으로')
  wait(500)
  expect(screenText()).toContain('1등이 모두 나왔어요')
  expect(has('도전하기')).toBe(false)
  checkHome()

  // ── 직원과 사장님: 상품을 모두 주고 지난 구성 그대로 새 회차를 연다
  goStaff()
  expect(group('뽑기 대기')).toEqual(new Map([[last, '2장']]))
  for (const each of [...toGive.keys()]) giveOut(each)
  expect(group('상품 지급').size).toBe(0)
  // 맨 위 안내의 버튼으로. 아래 ‘사장님 일’에도 같은 이름이 있다
  press('새 회차 열기', '.staff-state')
  expect(screenText()).toContain(`지난 회차에 남은 캡슐 ${500 - out.length}개는 비우고 새로 채워요.`)
  expect(barText()).toBe('캡슐 500개')
  press('제2회차 이대로 열기')
  wait(500)
  out = []
  firstGrade = 0
  goBowler()
  enterGuide()
  expect(screenText()).toContain('제2회차')
  checkHome()
  expect(prizeTable().get('1등')).toEqual([11, 11, '2.2%'])

  // ── 보관한 2장을 이어서 뽑는다
  random = seededRandom(7)
  goStaff()
  pressIn('뽑기 대기', last)
  press('2장 이어서 뽑기')
  goBowler()
  drawAll()
  // 1회차에 뽑아 이미 받은 2개도 함께 나온다. 새로 나온 것은 2개
  expect(writeDown(last, before)).toBe(2)
  press('처음으로')
  wait(500)
  checkHome()
  expect(capsulesLeft()).toEqual([498, 500])
  goStaff()
  expect(group('뽑기 대기').size).toBe(0)
  pressIn('상품 지급', last)
  expect(barText()).toBe('4개 중 2개 지급 · 남은 상품 2개')
  press('남은 2개 모두 지급')
  expect(barText()).toBe('모두 지급했어요')
}, 120_000)
