// 실제 앱을 띄우고, 사람이 보는 글자로만 찾아 누르는 도우미 (Task 18).
// 볼러용 창과 운영자용 창을 함께 켜 두고, goBowler 와 goStaff 로 번갈아 본다 (2026-12-29).
// 기록이나 계산 규칙을 들여다보지 않는다. 테스트는 화면에 보이는 값만 읽어 손으로 센 값과 견준다.
import { act, fireEvent } from '@testing-library/react'
import { vi } from 'vitest'
import { SETTLE_MS } from '../src/components/useSettled'
import { lookAt, openBoth, sync } from './windows'

/** 두 창을 연다. 껐다 켜기는 cleanup 한 뒤 다시 부른다. 시간은 vi.useFakeTimers 로 멈춰 둔다 */
export const openApp = openBoth
/**
 * 두 창의 시간을 함께 보낸다. 캡슐이 떨어지고 열리는 단계는 화면이 다시 그려져야 다음 시계가 시작되므로,
 * 한 번에 건너뛰지 않고 잘게 나눠 보낸다
 */
export function wait(ms: number) {
  for (let left = ms; left > 0; left -= STEP) {
    act(() => vi.advanceTimersByTime(Math.min(STEP, left)))
    sync()
  }
}
const STEP = 100
/** 기기가 잠들었다가 이 시각에 깨어난다. 그사이 멈춰 있던 화면은 다시 보일 때 시각을 새로 읽는다 */
export function sleepUntil(when: string) {
  vi.setSystemTime(when)
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  sync()
  wait(STEP)
}

/** 확인 창이 떠 있으면 그 안에서만 찾는다 */
const scope = () => document.querySelector('dialog[open]') ?? document.body
const nameOf = (el: Element) => (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim()
/** 접혀 있어 보이지 않는 것은 뺀다 */
const controls = (inside = '') =>
  [...scope().querySelectorAll('button, a[href], label.choice')].filter(
    (el) => !el.closest('[hidden]') && (!inside || el.closest(inside)),
  )
const matches = (name: string | RegExp) => (el: Element) => (typeof name === 'string' ? nameOf(el) === name : name.test(nameOf(el)))

/** 이 이름의 버튼이나 링크가 화면에 있는지 */
export const has = (name: string | RegExp) => controls().some(matches(name))
/** 같은 이름이 두 곳에 있으면 inside 로 어느 칸의 것인지 정한다 */
export function find(name: string | RegExp, inside = ''): Element {
  const found = controls(inside).filter(matches(name))
  if (found.length === 1) return found[0]
  throw new Error(`'${String(name)}'이(가) ${found.length}개 있다. 화면: ${title()} / 누를 수 있는 것: ${controls().map(nameOf).join(' | ')}`)
}
/** 이름이 꼭 하나로 정해지는 버튼을 누른다. 아직 눌리지 않는 버튼을 누르려 하면 실패한다 */
export function press(name: string | RegExp, inside = '') {
  const target = find(name, inside)
  if (target.getAttribute('aria-disabled') === 'true') throw new Error(`'${String(name)}'은(는) 아직 눌리지 않는다`)
  fireEvent.click(target)
  sync()
}

/** 이 이름의 칸에 적는다. 이름은 칸 위에 적힌 글이거나, 화면 읽기 프로그램이 읽는 이름이다 */
export function typeIn(name: string, value: string) {
  const found = [...scope().querySelectorAll('input')].filter((el) => nameOf(el) === name || el.labels?.[0]?.textContent === name)
  if (found.length !== 1) throw new Error(`'${name}' 칸이 ${found.length}개 있다. 화면: ${title()}`)
  fireEvent.change(found[0], { target: { value } })
  sync()
}

export const textOf = (selector: string) => (document.querySelector(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim()
export const title = () => textOf('h1')
export const screenText = () => (scope().textContent ?? '').replace(/\s+/g, ' ')
/** 화면 아래 막대의 글 */
export const barText = () => textOf('.action-bar .action-total')

/** 운영자용 창을 본다. 다른 화면을 열어 둔 채였으면 직원 화면으로 돌아간다 */
export function goStaff() {
  lookAt('operator')
  // 이벤트를 열기 전에는 이름이 '이벤트 준비'다
  for (const home of ['직원 화면', '이벤트 준비']) if (has(home)) press(home)
  wait(500)
}
/**
 * 볼러용 창을 본다. 화면은 저절로 바뀌어 있다. 막 바뀐 화면은 SETTLE_MS 동안 눌리지 않는다.
 * 뽑기권을 알리는 화면이면 읽고 뽑기 화면으로 간다. 무엇을 알렸는지 보려면 goAward 를 쓴다
 */
export const goBowler = () => {
  goAward()
  if (!has('뽑으러 가기')) return
  press('뽑으러 가기')
  // 한 번 더 누른 손이 뽑기 버튼에 닿지 않게 0.5초 동안 막아 둔다
  wait(600)
}
/** 볼러용 창을 보고, 뽑기권을 알리는 화면이 나와 있으면 거기서 멈춘다 */
export const goAward = () => {
  lookAt('bowler')
  wait(SETTLE_MS + 100)
}

/** 대기 화면이면 눌러서 상품과 확률로 간다. 대기 화면에는 상품 표와 남은 캡슐이 없다. 새 도전을 마감했으면 '도전하기'가 없고 화면을 누른다 */
export function enterGuide() {
  if (!atWelcome()) return
  press(has('도전하기') ? '도전하기' : '상품과 확률 보기')
  wait(500)
}
/** 대기 화면인지. '도전하기'는 상품과 확률 화면에도 있어, 캡슐 기계와 1등 상품만 있는 화면의 틀로 안다 */
export const atWelcome = () => document.querySelector('.welcome') !== null

/** 볼링을 마친 팀이 볼러용 화면에서 자기 레인을 골라 인증을 요청한다. 직원이 확인할 때까지 그 화면에 있다 */
export function askClaim(lane: string) {
  lookAt('bowler')
  if (!atWelcome()) throw new Error(`대기 화면이 아니다: ${title()}`)
  press('성공 인증하기')
  wait(500)
  press(lane)
  wait(500)
  press('인증 요청하기')
  wait(500)
}

/** 상품과 확률 화면의 표: 이름 → [남은 수량, 처음 수량, 확률]. 등급 줄은 '1등'처럼 적힌다 */
export function prizeTable(): Map<string, [left: number, total: number, chance: string]> {
  enterGuide()
  const rows = [...document.querySelectorAll('.prize-table tbody tr')]
  const toNumber = (text: string) => Number(text.replaceAll(',', ''))
  return new Map(
    rows.map((row) => {
      const [name, amount, chance] = [...row.children].map((cell) => cell.textContent!.trim())
      const [left, total] = amount.split('/').map(toNumber)
      return [name, [left, total, chance]] as const
    }),
  )
}
/** "제1회차 남은 캡슐 496/500" 에서 수만 */
export const capsulesLeft = (): [left: number, total: number] => {
  enterGuide()
  const found = /남은 캡슐\s*([\d,]+)\s*\/\s*([\d,]+)/.exec(screenText())
  if (!found) throw new Error(`남은 캡슐이 보이지 않는다: ${title()}`)
  return [Number(found[1].replaceAll(',', '')), Number(found[2].replaceAll(',', ''))]
}
/** 결과 화면이나 접어 둔 칸의 뽑은 상품. 결과 화면에는 같은 상품이 한 줄에 개수로 나오므로, 그 수만큼 하나씩 늘어놓는다 */
export const wonPrizes = () =>
  [...document.querySelectorAll('.draw-list > li')].flatMap((li) => {
    const [, name, count = '1'] = /^(.+?)(?: (\d+)개)?$/.exec(li.querySelector('.draw-list-name, .draw-prize-name')!.textContent!)!
    return Array.from({ length: Number(count) }, () => ({ grade: li.querySelector('.grade-badge')!.textContent!, name }))
  })

/**
 * 직원 화면의 묶음에 있는 팀. 직원이 부르는 말로 적는다: "7번 레인", 시각이 함께 적혀 있으면 "7번 레인(오후 7:40 신청)",
 * 접수하기 전에는 볼러용 화면에 크게 적힌 말과 같은 "2명 · 오후 7:40"
 */
function teamsIn(name: string) {
  const box = [...document.querySelectorAll('.staff-group')].find((s) => s.querySelector('h2')!.textContent!.startsWith(name))
  if (!box) throw new Error(`'${name}' 묶음이 없다: ${title()}`)
  const teams = [...box.querySelectorAll('a')].map((link) => {
    const big = link.querySelector('strong')!.textContent!
    const time = link.querySelector('.entry-time')?.textContent?.replace('\u00a0', ' ')
    const rest = nameOf(link).replace(big, '').trim()
    if (name === '접수 대기') return { link, team: `${big} · ${rest.replace(/ 새 신청$/, '')}`, rest }
    return { link, team: time ? `${big}(${time})` : big, rest: time ? rest.replace(time, '').trim() : rest }
  })
  // 같은 이름이 둘이면 직원도 어느 팀인지 모른다
  const names = teams.map((t) => t.team)
  if (new Set(names).size < names.length) throw new Error(`'${name}'에 같은 이름의 팀이 있다: ${names.join(', ')}`)
  return teams
}
/** 직원 화면의 묶음: 팀 → 옆에 적힌 글 */
export const group = (name: string): Map<string, string> => new Map(teamsIn(name).map(({ team, rest }) => [team, rest]))
/** 묶음에서 팀을 누른다 */
export function pressIn(name: string, team: string) {
  const found = teamsIn(name).find((t) => t.team === team)
  if (!found) throw new Error(`'${name}'에 ${team}이 없다. 있는 것: ${[...group(name).keys()].join(', ')}`)
  fireEvent.click(found.link)
  sync()
  wait(500)
}

/** 규칙을 확인하고 인원과 볼러 구분을 고른다. 구분을 묻지 않는 이벤트면 인원까지만. 미션 고르기 앞에서 멈춘다 */
export function startJoin(people: number, kinds: readonly string[] = Array.from({ length: people }, () => '남자')) {
  enterGuide()
  press('도전하기')
  wait(500)
  press('확인했어요')
  wait(500)
  press(`${people}명`)
  wait(500)
  if (title() !== '볼러 정보를 선택해 주세요') return
  kinds.forEach((kind, i) => {
    const row = `.kind-row:nth-child(${i + 1})`
    press(kind.replace('프로 ', ''), row)
    if (kind.startsWith('프로 ')) press('프로', row)
  })
  press('다음')
  wait(500)
}
/**
 * 볼러가 첫 화면에서 미션을 고르고 신청한다. picks 는 볼러마다 고른 미션 이름, kinds 는 볼러마다 '남자', '여자', '프로 남자', '프로 여자'.
 * 접수하기 전에 이 팀을 부르는 말("2명 · 오후 7:40")을 돌려준다
 */
export function signUp(picks: readonly (readonly string[])[], kinds?: readonly string[]): string {
  startJoin(picks.length, kinds)
  picks.forEach((names, i) => {
    for (const name of names) press(name)
    press(names.length === 0 ? '고르지 않고 넘어가기' : i + 1 < picks.length ? `볼러 ${i + 2} 고르기` : '고른 내용 확인')
    wait(500)
  })
  press('신청하기')
  const [, team] = /^신청했어요 (\d명 · .+)$/.exec(title())!
  wait(1500)
  press('처음으로')
  wait(500)
  return team
}
/** 직원이 접수 대기에서 그 팀을 열고, 배정해 둔 레인 번호를 눌러 접수한다. 이때부터 팀을 부르는 레인("7번 레인")을 돌려준다 */
export function accept(team: string, lane: number): string {
  goStaff()
  pressIn('접수 대기', team)
  press(`${lane}번 레인`)
  press('접수하기')
  wait(500)
  return `${lane}번 레인`
}

/** 뽑기 화면에서 한 장을 뽑고 열어, 다음 장을 뽑을 수 있을 때까지. 1등이면 “대박!”이 지나가는 시간까지 */
export function drawOne() {
  press('한 장 뽑기')
  wait(2000)
  press('캡슐 열기')
  wait(3600)
}
/** 남은 장수를 한꺼번에 뽑고 모두 연다. 결과 화면까지 간다 */
export function drawAll() {
  press(/한꺼번에 뽑기$/)
  wait(3000)
  press('모두 열기')
  wait(20_000)
}
