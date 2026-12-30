// 볼러가 자기 번호로 인증을 요청하고, 직원이 '인증 확인'을 누르면 볼러용 화면이 뽑기로 이어진다 [확정 2026-12-29].
import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRIZES_500 } from '../../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../../tests/fixtures/entry'
import { lookAt, openBoth, openWindow, sync } from '../../tests/windows'
import { END_MS } from '../components/EndPage'
import { SECOND_PRESS_MS } from '../components/press'
import { SETTLE_MS } from '../components/useSettled'
import { acceptEntry, addEntry, cancelEntry, judgeAndStart, judgeEntry, pauseEvent } from '../domain/entry'
import type { AppState } from '../domain/types'
import { IN_USE_KEY, readInUse } from '../storage/inUse'
import { STORAGE_KEY, saveState } from '../storage/store'
import indexCss from '../index.css?raw'
import { CLAIM_LEAVE_MS, CLAIM_WAIT_MS } from './Claim'

const PASS = { passed: true, succeeded: [[]], teamSucceeded: [] }
const OPEN = openEvent(PRIZES_500, { ...SETUP, scoreGuide: '2게임 합계' })
const join = (state: AppState, ...picks: string[][]) => {
  const added = addEntry(state, picks, NOW)!
  return acceptEntry(added, added.entries.at(-1)!.no)!
}
/** 1번(1명)과 2번(2명)이 볼링 중, 3번은 접수 대기 */
const BOWLING = addEntry(join(join(OPEN, ['double']), ['turkey'], []), [[]], NOW)!

const title = () => screen.getByRole('heading', { level: 1 }).textContent
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!) as AppState
const entry = (no: number) => saved().entries.find((e) => e.no === no)!
const wait = (ms: number) => {
  for (let left = ms; left > 0; left -= 100) {
    act(() => vi.advanceTimersByTime(Math.min(100, left)))
    sync()
  }
}
const press = (name: string | RegExp) => {
  fireEvent.click(button(name))
  sync()
  wait(500)
}
const follow = (name: string | RegExp) => {
  fireEvent.click(screen.getByRole('link', { name }))
  sync()
  wait(500)
}
const numbers = () => within(screen.getByRole('list')).getAllByRole('button').map((b) => b.textContent)
const bar = () => document.querySelector('.action-bar [role="status"]')?.textContent
const card = (no: number) => screen.queryByRole('region', { name: `${no}번이 인증을 기다려요` })
/** 운영자가 다른 창에서 한 일 */
const change = (next: AppState) => {
  act(() => void saveState(next))
  sync()
}
const start = (state: AppState) => {
  expect(saveState(state)).toBe(true)
  openBoth()
}
/** 볼러가 대기 화면에서 번호를 골라 인증을 요청하기까지 */
const ask = (no: number) => {
  lookAt('bowler')
  follow('성공 인증하기')
  press(`${no}번`)
  press('인증 요청하기')
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ now: new Date('2026-12-30T19:00:00+09:00') })
  // 두 번째 누름을 가리는 시계도 함께 움직인다
  vi.spyOn(performance, 'now').mockImplementation(() => Date.now())
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('볼러: 번호를 골라 인증 요청하기', () => {
  it("볼링 중인 팀이 있을 때만 첫 화면에 '성공 인증하기'가 '도전하기' 옆에 나온다", () => {
    start(addEntry(OPEN, [[]], NOW)!)
    expect(button('도전하기')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '성공 인증하기' })).not.toBeInTheDocument()
    change(acceptEntry(saved(), 1)!)
    expect(screen.getByRole('link', { name: '성공 인증하기' })).toBeInTheDocument()
    // 두 버튼은 한 줄에 있고, 왼쪽이 성공 인증하기다
    expect([...document.querySelector('.welcome-actions')!.children].map((el) => el.textContent)).toEqual(['성공 인증하기', '도전하기'])
  })

  it("'성공 인증하기'도 '도전하기'처럼 오래 눌러도 누른 것으로 치고, 두 번째로 닿은 누름은 세지 않는다", () => {
    start(BOWLING)
    const claim = screen.getByRole('link', { name: '성공 인증하기' })
    expect(fireEvent.click(claim, { detail: 2 })).toBe(false)
    expect(button('도전하기')).toBeInTheDocument()
    // 기기의 링크 메뉴를 막고 바로 간다
    expect(fireEvent.contextMenu(claim)).toBe(false)
    expect(title()).toBe('몇 번인가요?')
    // '도전하기'는 화면 전체에 깔려 있다. 그 위로 올려 두지 않으면 눌러도 도전하기로 간다
    expect(indexCss).toMatch(/\.welcome-claim \{[^}]*position: relative;[^}]*z-index: 1;/)
    expect(indexCss).toMatch(/\.welcome-claim,\s*\.welcome-start \{[^}]*-webkit-touch-callout: none;/)
  })

  it("상품과 확률에 들어왔어도 '처음으로'로 돌아가 인증할 수 있다", () => {
    start(BOWLING)
    press('도전하기')
    expect(screen.getByRole('heading', { name: '상품과 확률' })).toBeInTheDocument()
    follow('처음으로')
    expect(screen.getByRole('link', { name: '성공 인증하기' })).toBeInTheDocument()
  })

  it('사이드 미션이 없는 이벤트에서는 고른 미션을 말하지 않는다', () => {
    const plain = { ...SETUP, missions: SETUP.missions.filter((m) => m.kind !== 'personal') }
    start(join(openEvent(PRIZES_500, plain), []))
    follow('성공 인증하기')
    press('1번')
    expect(document.body).toHaveTextContent('아래 내용이 맞으면 인증을 요청해 주세요.')
    expect(document.body).not.toHaveTextContent('미션')
  })

  it('볼링 중인 번호만 보이고, 고르면 달성 점수와 고른 미션으로 자기 번호인지 확인한다', () => {
    start(BOWLING)
    follow('성공 인증하기')
    expect(title()).toBe('몇 번인가요?')
    expect(numbers()).toEqual(['1번', '2번'])
    press('2번')
    expect(title()).toBe('2번이 맞나요?')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    const summary = screen.getByRole('region', { name: '달성 점수와 고른 미션' })
    expect(summary).toHaveTextContent('700점')
    expect(summary).toHaveTextContent('볼러 1터키볼러 2')
    // 성공 여부는 볼러가 누르지 않는다. 점수판을 보여 달라고도 하지 않는다
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('점수판')
    expect(readInUse()).toBeNull()
    press('번호 다시 고르기')
    expect(title()).toBe('몇 번인가요?')
    press('1번')
    expect(title()).toBe('1번이 맞나요?')
  })

  it("요청하면 그 화면에서 기다리고, 기다리는 동안 다른 팀이 쓰지 못한다. '처음으로'를 누르면 요청도 사라진다", () => {
    start(BOWLING)
    ask(2)
    expect(title()).toBe('2번 직원이 확인하고 있어요')
    expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleDescription('확인이 끝나면 바로 뽑을 수 있어요.')
    expect(readInUse()).toEqual({ at: 'claim', no: 2 })
    wait(SETTLE_MS)
    press('처음으로')
    expect(button('도전하기')).toBeInTheDocument()
    expect(readInUse()).toBeNull()
    expect(entry(2)).toEqual(BOWLING.entries[1])
  })

  it("'인증 요청하기'를 계속 두드려도 요청이 바로 닫히지 않는다", () => {
    start(BOWLING)
    follow('성공 인증하기')
    press('2번')
    fireEvent.click(button('인증 요청하기'))
    for (const ms of [200, 200, 200]) {
      wait(ms)
      fireEvent.click(button('처음으로'))
    }
    expect(title()).toBe('2번 직원이 확인하고 있어요')
  })

  it('자리를 비우면 첫 화면으로 돌아간다. 요청 전에는 1분, 요청한 뒤에는 5분', () => {
    start(BOWLING)
    follow('성공 인증하기')
    wait(CLAIM_LEAVE_MS)
    expect(button('도전하기')).toBeInTheDocument()
    ask(1)
    wait(CLAIM_WAIT_MS - 2000)
    expect(title()).toBe('1번 직원이 확인하고 있어요')
    wait(2000)
    expect(button('도전하기')).toBeInTheDocument()
    expect(readInUse()).toBeNull()
  })

  it('고르는 사이에 직원이 그 번호를 먼저 확인했거나 취소했으면 번호 고르기로 돌아간다', () => {
    start(BOWLING)
    follow('성공 인증하기')
    press('2번')
    change(cancelEntry(saved(), 2)!)
    expect(title()).toBe('몇 번인가요?')
    expect(numbers()).toEqual(['1번'])
    // 확인을 마친 번호도 더는 고를 수 없다
    press('1번')
    change(judgeEntry(saved(), 1, PASS)!)
    expect(title()).toBe('몇 번인가요?')
    expect(document.body).toHaveTextContent('지금 볼링 중인 번호가 없어요. 직원에게 번호를 말해 주세요.')
  })

  it('이벤트가 멈추거나, 열려 있지 않을 때 주소로 들어오면 첫 화면이다', () => {
    start(BOWLING)
    ask(1)
    change(pauseEvent(saved())!)
    expect(screen.getByRole('region', { name: '잠시 멈췄어요' })).toHaveTextContent('볼링을 마쳤거나 받을 상품이 있으면 직원에게 번호를 말해 주세요.')
    expect(readInUse()).toBeNull()
    openWindow('/claim')
    expect(screen.getByRole('region', { name: '잠시 멈췄어요' })).toBeInTheDocument()
  })

  it('기다리는 번호를 취소하면 취소됐다고 알리고, 5초 뒤 첫 화면으로 간다', () => {
    start(BOWLING)
    ask(2)
    change(cancelEntry(saved(), 2)!)
    expect(title()).toBe('2번 취소됐어요')
    wait(END_MS)
    expect(button('도전하기')).toBeInTheDocument()
  })
})

describe('직원: 확인하고 뽑기로 보내기', () => {
  it("직원 화면에 '인증을 기다려요'가 나오고, '인증 확인'을 누르면 볼러용 화면에 뽑기권이 나온다", () => {
    start(BOWLING)
    lookAt('operator')
    expect(card(2)).not.toBeInTheDocument()
    ask(2)
    lookAt('operator')
    expect(card(2)).toHaveTextContent('포스기로 확인해 주세요.')
    expect(document.querySelector('[data-alert="claim"]')).toHaveTextContent('2번이 볼러용 화면에서 인증을 기다려요.')
    fireEvent.click(within(card(2)!).getByRole('link', { name: '성공 확인' }))
    sync()
    wait(500)
    expect(title()).toBe('2번 성공 확인 2명')
    expect(bar()).toBe('달성 점수부터 눌러 주세요.볼러용 화면에서 기다리고 있어요.')
    fireEvent.click(screen.getByRole('radio', { name: '통과' }))
    press('터키')
    // 볼러용 화면은 바로 이 번호의 것이므로 '저장만 해요'라고 하지 않는다
    expect(document.body).not.toHaveTextContent('저장만 해요')
    press('인증 확인')
    expect(title()).toBe('직원 화면')
    expect(screen.getByText('2번의 인증을 확인했어요. 볼러용 화면에서 5장을 뽑아요.')).toBeInTheDocument()
    expect(card(2)).not.toBeInTheDocument()
    lookAt('bowler')
    expect(title()).toBe('2번 성공 확인 뽑기권 5장')
    expect(button('뽑으러 가기')).toBeInTheDocument()
    expect(readInUse()).toBeNull()
  })

  it('0장이면 볼러용 화면은 말없이 첫 화면으로 가고, 직원에게 알려 주라고 한다', () => {
    start(BOWLING)
    ask(1)
    lookAt('operator')
    follow('성공 확인')
    fireEvent.click(screen.getByRole('radio', { name: '못 채움' }))
    press('0장으로 끝내기')
    expect(screen.getByText(/^1번은 0장으로 끝냈어요\. 볼러에게 알려 주세요\./)).toBeInTheDocument()
    lookAt('bowler')
    expect(button('도전하기')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('0장')
  })

  it('다른 번호가 인증을 기다리는 동안에는 저장만 한다. 그 화면을 빼앗지 않는다', () => {
    start(BOWLING)
    ask(2)
    lookAt('operator')
    follow(/^1번/)
    expect(document.body).not.toHaveTextContent('볼러용 화면에서 기다리고 있어요.')
    fireEvent.click(screen.getByRole('radio', { name: '통과' }))
    expect(document.body).toHaveTextContent('볼러용 화면에서 2번이 인증을 기다리고 있어 지금은 저장만 해요. 2번이 끝난 뒤에 뽑아요.')
    press('2장 저장하기')
    expect(entry(1).status).toBe('ready')
    lookAt('bowler')
    expect(title()).toBe('2번 직원이 확인하고 있어요')
  })

  it('한 팀이 인증을 기다리는 동안에는 뽑기 대기의 다른 번호도 시작할 수 없다', () => {
    start(judgeEntry(BOWLING, 1, PASS)!)
    lookAt('operator')
    // 화면이 바뀌기 전에 누른 것도 막는다
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'claim', no: 2 }))
    fireEvent.click(button('1번 2장 뽑기 시작'))
    expect(entry(1).status).toBe('ready')
    ask(2)
    lookAt('operator')
    const ready = screen.getByRole('region', { name: /^뽑기 대기/ })
    expect(ready).toHaveTextContent('볼러용 화면에서 2번이 인증을 기다리고 있어 아직 시작할 수 없어요. 2번이 끝난 뒤에 시작해 주세요.')
    expect(within(ready).queryByRole('button')).not.toBeInTheDocument()
  })

  it('다른 팀이 캡슐을 여는 동안에도 저장만 한다', () => {
    start(BOWLING)
    openWindow('/staff/check?no=1')
    lookAt('operator')
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'opening', no: 2, from: 0 }))
    sync()
    fireEvent.click(screen.getByRole('radio', { name: '통과' }))
    press('2장 저장하기')
    expect(entry(1).status).toBe('ready')
  })

  it('확인하는 사이에 그 팀이 인증을 요청하거나 거두어도 위쪽 글이 그대로라 누르려던 칸이 밀리지 않는다', () => {
    start(BOWLING)
    lookAt('operator')
    follow(/^2번/)
    const lead = () => document.querySelector('.page-lead')?.innerHTML
    const before = lead()
    expect(before).toContain('히든 미션은 볼링 중에도')
    expect(bar()).toBe('달성 점수부터 눌러 주세요.')
    ask(2)
    lookAt('operator')
    expect(bar()).toBe('달성 점수부터 눌러 주세요.볼러용 화면에서 기다리고 있어요.')
    expect(lead()).toBe(before)
    // 볼링을 마친 팀이므로 히든 미션만 따로 저장하지 않는다. 점수까지 눌러야 뽑기로 이어진다
    press('볼러 1 히든 미션')
    press('퍼펙트 늘리기')
    press('인증 확인')
    expect(title()).toBe('2번 성공 확인 2명')
    expect(entry(2)).toEqual(BOWLING.entries[1])
    fireEvent.click(screen.getByRole('radio', { name: '통과' }))
    expect(bar()).toBe('기본 4 + 사이드 0 + 히든 1 = 5장확인하면 볼러용 화면에서 바로 뽑아요.')
  })

  it("요청한 팀이 자리에 없으면 '처음으로'를 누르면 된다고 알린다. 누르려던 자리에 막 나온 버튼은 잠깐 눌리지 않는다", () => {
    start(BOWLING)
    lookAt('operator')
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'claim', no: 1 }))
    sync()
    expect(card(1)).toHaveTextContent('팀이 자리에 없으면 볼러용 화면에서 ‘처음으로’를 눌러 주세요.')
    const go = () => within(card(1)!).getByRole('link', { name: '성공 확인' })
    fireEvent.click(go())
    expect(title()).toBe('직원 화면')
    wait(SECOND_PRESS_MS)
    fireEvent.click(go())
    expect(title()).toBe('1번 성공 확인 1명')
  })

  it('끝난 요청이 남아 있어도 이미 확인한 번호는 기다린다고 하지 않는다', () => {
    start(judgeEntry(BOWLING, 1, PASS)!)
    lookAt('operator')
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'claim', no: 1 }))
    sync()
    expect(card(1)).not.toBeInTheDocument()
  })
})

describe("화면 위 '직원 화면' 버튼에 붙는 표시", () => {
  const badge = () => screen.getByRole('link', { name: /^직원 화면(?!으로)/ })

  it('멈춤, 인증 대기, 접수 대기 순서로 붙고, 그 번호를 확인하는 화면에서는 인증 대기를 뺀다 [확정 2026-12-29]', () => {
    start(BOWLING)
    ask(2)
    openWindow('/owner/box')
    lookAt('operator')
    expect(badge()).toHaveAccessibleName('직원 화면 인증 대기 2번 접수 대기 1팀')
    // 휴대폰에서는 둘이 한 줄에 들어가지 않아 접수 대기를 뺀다. 실제 모양은 브라우저에서 확인한다
    expect(indexCss).toMatch(/@media \(max-width: 479px\) \{\s*\.work-count--claim ~ \.work-count--teams \{\s*display: none;/)
    expect([...badge().querySelectorAll('.work-count--claim ~ .work-count--teams')].map((el) => el.textContent)).toEqual(['접수 대기 1팀'])
    openWindow('/staff/check?no=1')
    expect(badge()).toHaveAccessibleName('직원 화면 인증 대기 2번 접수 대기 1팀')
    openWindow('/staff/check?no=2')
    expect(badge()).toHaveAccessibleName('직원 화면 접수 대기 1팀')
    openWindow('/owner/box')
    change(pauseEvent(saved())!)
    expect(badge()).toHaveAccessibleName('직원 화면 멈춤 접수 대기 1팀')
  })

  it('접수를 기다리는 팀이 없어도 멈춤과 인증 대기는 보인다', () => {
    start({ ...BOWLING, entries: BOWLING.entries.slice(0, 2) })
    ask(2)
    openWindow('/owner/box')
    lookAt('operator')
    expect(badge()).toHaveAccessibleName('직원 화면 인증 대기 2번')
    change(pauseEvent(saved())!)
    expect(badge()).toHaveAccessibleName('직원 화면 멈춤')
  })

  it('1등이 모두 나오면 어느 운영자 화면에서도 새 회차 대기가 보이고, 새 회차 열기 화면에서는 뺀다', () => {
    const box = BOWLING.box!
    const gone = Object.fromEntries(box.prizes.filter((p) => p.grade === 1).map((p) => [p.id, 0]))
    start({ ...BOWLING, status: 'awaiting-round', box: { ...box, remaining: { ...box.remaining, ...gone } } })
    openWindow('/owner/box')
    lookAt('operator')
    expect(badge()).toHaveAccessibleName('직원 화면 새 회차 대기 접수 대기 1팀')
    // 휴대폰에서는 접수 대기만 남긴다. 접수를 기다리는 팀 수는 늘 보여야 한다. 실제 모양은 브라우저에서 확인한다
    expect(indexCss).toMatch(/@media \(max-width: 479px\) \{[^}]*\}[^}]*\.work-count--round:has\(~ \.work-count--teams\) \{\s*display: none;/)
    expect([...badge().querySelectorAll('.work-count--round ~ .work-count--teams')].map((el) => el.textContent)).toEqual(['접수 대기 1팀'])
    // 휴대폰에서 표시를 뺀 때에도, 화면 읽기 프로그램은 어느 화면에서나 글로 읽는다
    const read = () => document.querySelector('[data-alert="round"]')?.textContent
    expect(read()).toBe('1등이 모두 나왔어요. 새 회차를 기다려요.')
    openWindow('/staff/check?no=1')
    expect(badge()).toHaveAccessibleName('직원 화면 새 회차 대기 접수 대기 1팀')
    expect(read()).toBe('1등이 모두 나왔어요. 새 회차를 기다려요.')
    openWindow('/owner/round')
    expect(badge()).toHaveAccessibleName('직원 화면 접수 대기 1팀')
    expect(read()).toBe('1등이 모두 나왔어요. 새 회차를 기다려요.')
  })

  it('뽑는 중에 멈추면 어느 운영자 화면에서도 멈춤이 보이고, 다시 시작하면 사라진다', () => {
    start(pauseEvent(judgeAndStart(BOWLING, 1, PASS)!)!)
    openWindow('/staff/prizes?no=1')
    lookAt('operator')
    expect(badge()).toHaveAccessibleName('직원 화면 멈춤 접수 대기 1팀')
    follow(/^직원 화면(?!으로)/)
    press('다시 시작')
    openWindow('/owner/box')
    expect(badge()).toHaveAccessibleName('직원 화면 접수 대기 1팀')
  })
})
