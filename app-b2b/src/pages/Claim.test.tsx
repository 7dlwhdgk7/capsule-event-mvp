// 볼러가 자기 레인을 골라 [확정 2026-12-30] 인증을 요청하고, 직원이 '인증 확인'을 누르면 볼러용 화면이 뽑기로 이어진다 [확정 2026-12-29].
import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { atWelcome } from '../../tests/drive'
import { PRIZES_500, pickLast } from '../../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../../tests/fixtures/entry'
import { lookAt, openBoth, openWindow, sync } from '../../tests/windows'
import { END_MS } from '../components/EndPage'
import { SECOND_PRESS_MS } from '../components/press'
import { SETTLE_MS } from '../components/useSettled'
import { closeDay, closeJoin } from '../domain/closing'
import {
  acceptEntry,
  addEntry,
  cancelEntry,
  closeResult,
  drawForEntry,
  judgeAndStart,
  judgeEntry,
  pauseEvent,
  voidTickets,
} from '../domain/entry'
import { givePrizes } from '../domain/payout'
import type { AppState } from '../domain/types'
import { IN_USE_KEY, readInUse } from '../storage/inUse'
import { STORAGE_KEY, saveState } from '../storage/store'
import indexCss from '../index.css?raw'
import { CLAIM_LEAVE_MS, CLAIM_WAIT_MS } from './Claim'

const PASS = { passed: true, succeeded: [[]], teamSucceeded: [] }
const OPEN = openEvent(PRIZES_500, { ...SETUP, scoreGuide: '2게임 합계' })
/** 오늘 이 시각 (한국 시각) */
const at = (time: string) => new Date(`2026-12-16T${time}+09:00`).toISOString()
/** 신청하고 접수해 이 레인에서 볼링 중. 레인은 앱 안에서만 쓰는 신청 번호(no)와 늘 다르게 둔다. no 가 화면에 나오면 틀린 것이다 */
const bowl = (state: AppState, lane: number, picks: string[][], when = NOW) => {
  const added = addEntry(state, picks, when)!
  return acceptEntry(added, added.entries.at(-1)!.no, lane)!
}
/** 11번 레인(1명)과 12번 레인(2명)이 볼링 중, 셋째 팀은 접수 대기. no 는 1, 2, 3 */
const BOWLING = addEntry(bowl(bowl(OPEN, 11, [['double']]), 12, [['turkey'], []]), [[]], NOW)!

const title = () => screen.getByRole('heading', { level: 1 }).textContent
/** 제목 아래의 안내 */
const leadText = () => document.querySelector('.page-lead')?.textContent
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
/** 확인 창 안의 버튼을 누른다. 창을 연 버튼과 이름이 같을 때가 있다 */
const confirm = (name: string) => {
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }))
  sync()
  wait(500)
}
const follow = (name: string | RegExp) => {
  fireEvent.click(screen.getByRole('link', { name }))
  sync()
  wait(500)
}
const lanes = () => within(screen.getByRole('list')).getAllByRole('button').map((b) => b.textContent)
const bar = () => document.querySelector('.action-bar [role="status"]')?.textContent
const card = (team: string) => screen.queryByRole('region', { name: `${team}이 인증을 기다려요` })
/** 운영자가 다른 창에서 한 일 */
const change = (next: AppState) => {
  act(() => void saveState(next))
  sync()
}
const start = (state: AppState) => {
  expect(saveState(state)).toBe(true)
  openBoth()
}
/** 볼러가 대기 화면에서 레인을 골라 인증을 요청하기까지 */
const ask = (lane: string | RegExp) => {
  lookAt('bowler')
  follow('성공 인증하기')
  press(lane)
  press('인증 요청하기')
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  // 두 번째 누름을 가리는 시계도 함께 움직인다
  vi.spyOn(performance, 'now').mockImplementation(() => Date.now())
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('볼러: 레인을 골라 인증 요청하기', () => {
  it("볼링 중인 팀이 있을 때만 첫 화면에 '성공 인증하기'가 '도전하기' 옆에 나온다", () => {
    start(addEntry(OPEN, [[]], NOW)!)
    expect(button('도전하기')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '성공 인증하기' })).not.toBeInTheDocument()
    change(acceptEntry(saved(), 1, 11)!)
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
    expect(title()).toBe('몇 번 레인인가요?')
    // '도전하기'는 화면 전체에 깔려 있다. 그 위로 올려 두지 않으면 눌러도 도전하기로 간다
    expect(indexCss).toMatch(/\.welcome-claim \{[^}]*position: relative;[^}]*z-index: 1;/)
    expect(indexCss).toMatch(/\.welcome-claim,\s*\.welcome-start,\s*\.welcome-cover \{[^}]*-webkit-touch-callout: none;/)
  })

  it('빨리 두 번 눌러도 다음 화면의 버튼까지 눌리지 않는다', () => {
    start(BOWLING)
    follow('성공 인증하기')
    fireEvent.click(button('11번 레인'), { detail: 2 })
    expect(title()).toBe('몇 번 레인인가요?')
    press('11번 레인')
    for (const name of ['레인 다시 고르기', '인증 요청하기']) {
      fireEvent.click(button(name), { detail: 2 })
      expect(title()).toBe('11번 레인이 맞나요?')
    }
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
    start(bowl(openEvent(PRIZES_500, plain), 11, [[]]))
    follow('성공 인증하기')
    press('11번 레인')
    expect(leadText()).toBe('오후 6:00에 신청한 1명이에요. 맞으면 인증을 요청해 주세요.우리 팀이 아니면 직원에게 말해 주세요.')
    expect(document.body).not.toHaveTextContent('미션')
  })

  it('볼링 중인 레인만 보이고, 고르면 달성 점수와 고른 미션으로 자기 팀인지 확인한다', () => {
    start(BOWLING)
    follow('성공 인증하기')
    expect(title()).toBe('몇 번 레인인가요?')
    expect(lanes()).toEqual(['11번 레인', '12번 레인'])
    press('12번 레인')
    expect(title()).toBe('12번 레인이 맞나요?')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    const summary = screen.getByRole('region', { name: '달성 점수와 고른 미션' })
    expect(summary).toHaveTextContent('700점')
    expect(summary).toHaveTextContent('볼러 1터키볼러 2')
    // 성공 여부는 볼러가 누르지 않는다. 점수판을 보여 달라고도 하지 않는다
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('점수판')
    expect(readInUse()).toBeNull()
    press('레인 다시 고르기')
    expect(title()).toBe('몇 번 레인인가요?')
    press('11번 레인')
    expect(title()).toBe('11번 레인이 맞나요?')
  })

  it("요청하면 그 화면에서 기다리고, 기다리는 동안 다른 팀이 쓰지 못한다. '처음으로'를 누르면 요청도 사라진다", () => {
    start(BOWLING)
    ask('12번 레인')
    expect(title()).toBe('12번 레인 직원이 확인하고 있어요')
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
    press('12번 레인')
    fireEvent.click(button('인증 요청하기'))
    for (const ms of [200, 200, 200]) {
      wait(ms)
      fireEvent.click(button('처음으로'))
    }
    expect(title()).toBe('12번 레인 직원이 확인하고 있어요')
  })

  it('자리를 비우면 첫 화면으로 돌아간다. 요청 전에는 1분, 요청한 뒤에는 5분', () => {
    start(BOWLING)
    follow('성공 인증하기')
    wait(CLAIM_LEAVE_MS)
    expect(button('도전하기')).toBeInTheDocument()
    ask('11번 레인')
    wait(CLAIM_WAIT_MS - 2000)
    expect(title()).toBe('11번 레인 직원이 확인하고 있어요')
    wait(2000)
    expect(button('도전하기')).toBeInTheDocument()
    expect(readInUse()).toBeNull()
  })

  it('고르는 사이에 직원이 그 팀을 먼저 확인했으면 레인 고르기로 돌아가고, 그 레인은 더 고를 수 없다', () => {
    start(BOWLING)
    follow('성공 인증하기')
    press('12번 레인')
    change(judgeEntry(saved(), 2, { ...PASS, succeeded: [[], []] })!)
    expect(title()).toBe('몇 번 레인인가요?')
    expect(lanes()).toEqual(['11번 레인'])
    press('11번 레인')
    change(judgeEntry(saved(), 1, PASS)!)
    expect(title()).toBe('몇 번 레인인가요?')
    expect(leadText()).toBe('지금 볼링 중인 팀이 없어요. 직원에게 레인 번호를 말해 주세요.')
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('이벤트가 멈추거나, 열려 있지 않을 때 주소로 들어오면 첫 화면이다', () => {
    start(BOWLING)
    ask('11번 레인')
    change(pauseEvent(saved())!)
    expect(screen.getByRole('region', { name: '잠시 멈췄어요' })).toHaveTextContent('볼링을 마쳤거나 받을 상품이 있으면 직원에게 레인 번호를 말해 주세요.')
    expect(readInUse()).toBeNull()
    openWindow('/claim')
    expect(screen.getByRole('region', { name: '잠시 멈췄어요' })).toBeInTheDocument()
  })

  it('기다리는 팀의 신청을 취소하면 취소됐다고 알리고, 5초 뒤 첫 화면으로 간다. 그 레인은 더 고를 수 없다', () => {
    start(BOWLING)
    ask('12번 레인')
    change(cancelEntry(saved(), 2)!)
    expect(title()).toBe('12번 레인 취소됐어요')
    wait(END_MS)
    expect(button('도전하기')).toBeInTheDocument()
    follow('성공 인증하기')
    expect(lanes()).toEqual(['11번 레인'])
  })
})

describe('볼러: 여러 팀이 레인을 나눠 쓸 때', () => {
  it('치는 팀만 레인 번호가 낮은 순서로 나온다. 신청한 순서가 아니다', () => {
    // 신청한 순서는 17번, 9번, 23번 레인. 30번 레인은 확인을 마쳤고, 31번 레인은 취소했고, 마지막 팀은 접수하기 전이다
    const three = bowl(bowl(bowl(OPEN, 17, [[]]), 9, [[], []]), 23, [[]])
    const judged = judgeEntry(bowl(three, 30, [[]]), 4, PASS)!
    const cancelled = cancelEntry(bowl(judged, 31, [[]]), 5)!
    start(addEntry(cancelled, [[]], NOW)!)
    follow('성공 인증하기')
    expect(leadText()).toBe('볼링을 마친 레인을 눌러 주세요. 레인을 둘 이상 썼으면 가장 낮은 번호예요.우리 레인이 없으면 직원에게 말해 주세요.')
    expect(lanes()).toEqual(['9번 레인', '17번 레인', '23번 레인'])
    // 자리를 바꿔 보여 주어도 누른 레인의 팀이 열린다. 9번 레인만 2명이다
    press('9번 레인')
    expect(title()).toBe('9번 레인이 맞나요?')
    expect(leadText()).toBe('오후 6:00에 신청한 2명이에요. 맞으면 인증을 요청해 주세요.우리 팀이 아니면 직원에게 말해 주세요.')
  })

  it('앞서 그 레인을 쓴 팀에 뽑기권이나 줄 상품이 남아 있을 때만 신청한 시각을 함께 적고, 다 끝나면 뺀다', () => {
    // 9번 레인의 앞 팀은 0장으로 끝났고, 23번 레인의 앞 팀은 줄 상품 1개가, 17번 레인의 앞 팀은 뽑기권 2장이 남아 있다
    const failed = judgeEntry(bowl(OPEN, 9, [[]], at('16:50')), 1, { ...PASS, passed: false })!
    const drawn = drawForEntry(judgeAndStart(bowl(failed, 23, [[]], at('17:00')), 2, PASS)!, at('17:20'), pickLast)!
    const toGive = closeResult(voidTickets(drawn, 2)!)
    const ready = judgeEntry(bowl(toGive, 17, [[]], at('17:10')), 3, PASS)!
    start(bowl(bowl(bowl(ready, 9, [[]], at('17:30')), 23, [[]], at('17:40')), 17, [[]], at('17:50')))
    follow('성공 인증하기')
    expect(lanes()).toEqual(['9번 레인', '17번 레인 오후 5:50 신청', '23번 레인 오후 5:40 신청'])
    change(givePrizes(saved(), 2, at('18:10'))!)
    expect(lanes()).toEqual(['9번 레인', '17번 레인 오후 5:50 신청', '23번 레인'])
    change(voidTickets(saved(), 3)!)
    expect(lanes()).toEqual(['9번 레인', '17번 레인', '23번 레인'])
  })

  it('앞 팀을 취소하며 접수한 레인에도 시각을 적고, 고르면 앞 팀의 시각까지 알려 남의 신청으로 인증하지 않게 한다', () => {
    // 17번 레인은 다음 팀을 접수하며 앞 팀을 취소했다. 23번 레인의 앞 팀은 스스로 취소하고 돌아갔다
    const before = cancelEntry(bowl(bowl(OPEN, 17, [[], []], at('17:00')), 23, [[]], at('17:10')), 2)!
    start(bowl(bowl(before, 23, [[]], at('17:30')), 17, [[], [], []], at('17:40')))
    follow('성공 인증하기')
    expect(lanes()).toEqual(['17번 레인 오후 5:40 신청', '23번 레인'])
    press(/^17번 레인/)
    expect(title()).toBe('17번 레인이 맞나요?')
    expect(leadText()).toBe('오후 5:40에 신청한 3명이에요. 맞으면 인증을 요청해 주세요.오후 5:00에 신청했거나 우리 팀이 아니면 직원에게 말해 주세요.')
    press('레인 다시 고르기')
    press('23번 레인')
    expect(title()).toBe('23번 레인이 맞나요?')
    expect(leadText()).toBe('오후 5:30에 신청한 1명이에요. 맞으면 인증을 요청해 주세요.우리 팀이 아니면 직원에게 말해 주세요.')
  })

  it('기다리는 화면에는 레인 번호를 크게 적고, 같은 레인에 할 일이 남은 팀이 있을 때만 언제 신청한 몇 명인지 더한다', () => {
    // 17번 레인의 앞 팀은 뽑기권이 남아 있다. 23번 레인의 앞 팀은 다음 팀을 접수하며 취소해 할 일이 없다
    const ready = judgeEntry(bowl(OPEN, 17, [[]], at('17:00')), 1, PASS)!
    const replaced = bowl(bowl(ready, 23, [[]], at('17:10')), 23, [[]], at('17:30'))
    start(bowl(replaced, 17, [[], []], at('17:40')))
    const big = () => document.querySelector('h1 .join-no')?.textContent
    ask(/^23번 레인/)
    expect(title()).toBe('23번 레인 직원이 확인하고 있어요')
    expect(big()).toBe('23')
    wait(SETTLE_MS)
    press('처음으로')
    ask(/^17번 레인/)
    expect(title()).toBe('17번 레인 오후 5:40에 신청한 2명 직원이 확인하고 있어요')
    expect(big()).toBe('17')
    // 직원 화면에도 같은 시각과 인원이 나와, 앞 팀과 가려서 확인한다
    lookAt('operator')
    expect(card('17번 레인(오후 5:40 신청)')).toHaveTextContent('오후 5:40에 신청한 2명이 볼러용 화면에 있어요.')
  })

  it('정리한 것을 되돌려 어제부터 치고 있는 팀은 날짜까지 적고, 오늘 온 팀 뒤에 둔다', () => {
    const yesterday = '2026-12-15T14:30:00.000Z'
    start({ ...bowl(bowl(OPEN, 9, [[]], yesterday), 12, [[]]), sweptAt: at('06:01') })
    follow('성공 인증하기')
    expect(lanes()).toEqual(['12번 레인', '9번 레인 12월 15일 오후 11:30 신청'])
    press(/^9번 레인/)
    expect(leadText()).toBe('12월 15일 오후 11:30에 신청한 1명이에요. 맞으면 인증을 요청해 주세요.우리 팀이 아니면 직원에게 말해 주세요.')
  })

  it('레인 없이 접수한 예전 팀은 인원과 신청한 시각으로 부르고, 맨 뒤에 둔다', () => {
    const { entries, ...rest } = bowl(OPEN, 11, [[], []], at('17:10'))
    start(bowl({ ...rest, entries: entries.map((e) => ({ ...e, lane: undefined })) }, 12, [[]]))
    follow('성공 인증하기')
    expect(lanes()).toEqual(['12번 레인', '2명 오후 5:10 신청'])
    press(/^2명/)
    expect(title()).toBe('2명이 맞나요?')
    expect(leadText()).toBe('오후 5:10에 신청한 2명이에요. 맞으면 인증을 요청해 주세요.우리 팀이 아니면 직원에게 말해 주세요.')
    press('인증 요청하기')
    expect(title()).toBe('2명 · 오후 5:10 직원이 확인하고 있어요')
    // 직원 화면도 같은 말로 부르고, 이름에 든 시각과 인원을 아래에 또 적지 않는다
    lookAt('operator')
    expect(card('오후 5:10에 신청한 2명')).toHaveTextContent(/^오후 5:10에 신청한 2명이 인증을 기다려요볼러용 화면에 있어요\./)
    // 다른 팀을 보는 동안 위쪽 버튼에 붙는 표시에는 적을 레인 번호가 없다
    follow(/^12번 레인/)
    expect(screen.getByRole('link', { name: /^직원 화면(?!으로)/ })).toHaveAccessibleName('직원 화면 인증 대기')
  })
})

describe('볼러: 고른 팀의 신청이 취소됐을 때', () => {
  /** 12번 레인에서 오후 5:40에 신청한 2명이 치고 있고, 오후 6:00에 신청한 1명이 접수를 기다린다 */
  const NEXT = addEntry(bowl(OPEN, 12, [['turkey'], []], at('17:40')), [[]], NOW)!

  // 직원 화면은 인증을 기다리는 팀을 두고 다음 팀을 접수하거나 영업을 끝내지 못하게 한다. 그래도 두 창에서 같은 순간에 누를 수 있다
  describe.each<[string, () => void, string]>([
    [
      '맞는지 확인하는 사이에',
      () => {
        follow('성공 인증하기')
        press('12번 레인')
      },
      '12번 레인이 맞나요?',
    ],
    ['인증을 기다리는 사이에', () => ask('12번 레인'), '12번 레인 직원이 확인하고 있어요'],
  ])('%s', (_when, go, before) => {
    it.each<[string, (state: AppState) => AppState | null, string, string]>([
      ['신청을 취소하면', (s) => cancelEntry(s, 1), '12번 레인 취소됐어요', '다시 도전하려면 새로 신청해 주세요.'],
      ['새 도전을 마감한 뒤 신청을 취소하면', (s) => cancelEntry(closeJoin(s, NOW)!, 1), '12번 레인 취소됐어요', '오늘 도전은 끝났어요.'],
      // 그 레인에서는 이미 다음 팀이 치므로, 누구의 신청이 취소됐는지 알 수 있게 적는다
      ['그 레인에 다음 팀을 접수하면', (s) => acceptEntry(s, 2, 12), '12번 레인 오후 5:40에 신청한 2명 취소됐어요', '볼링을 마쳤으면 직원에게 말해 주세요.'],
      ['영업을 끝내면', (s) => closeDay(s, NOW), '12번 레인 취소됐어요', '볼링을 마쳤으면 직원에게 말해 주세요.'],
    ])('직원이 %s 취소됐다고 알리고, 까닭에 맞게 다음에 할 일을 적는다', (_how, cancel, after, next) => {
      start(NEXT)
      go()
      expect(title()).toBe(before)
      change(cancel(saved())!)
      expect(title()).toBe(after)
      expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
      expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleDescription(next)
      expect(readInUse()).toBeNull()
      wait(END_MS - 100)
      expect(title()).toBe(after)
      wait(100)
      expect(atWelcome()).toBe(true)
    })
  })

  it('직원 화면에서 다음 팀을 접수하면, 그 레인에 새로 온 팀을 자기 팀인 줄 알고 누르지 않게 레인 고르기로 돌려보내지 않는다', () => {
    start(NEXT)
    follow('성공 인증하기')
    press('12번 레인')
    lookAt('operator')
    follow(/^1명 오후 6:00/)
    press('12번 레인 볼링 중')
    press('접수하기')
    confirm('접수하기')
    expect(title()).toBe('직원 화면')
    lookAt('bowler')
    expect(title()).toBe('12번 레인 오후 5:40에 신청한 2명 취소됐어요')
    press('처음으로')
    expect(atWelcome()).toBe(true)
    // 다시 인증하러 들어와도 새로 온 팀의 시각이 적혀 있다
    follow('성공 인증하기')
    expect(lanes()).toEqual(['12번 레인 오후 6:00 신청'])
  })

  it('직원 화면에서 영업을 끝내면 취소됐다고 알리고, 첫 화면에는 오늘 도전이 끝났다고 나온다', () => {
    start(NEXT)
    follow('성공 인증하기')
    press('12번 레인')
    lookAt('operator')
    press('영업을 끝낼 때')
    press('영업 끝내기')
    confirm('영업 끝내기')
    lookAt('bowler')
    expect(title()).toBe('12번 레인 취소됐어요')
    press('처음으로')
    expect(atWelcome()).toBe(true)
    expect(document.body).toHaveTextContent('오늘 도전은 끝났어요')
    expect(screen.queryByRole('link', { name: '성공 인증하기' })).not.toBeInTheDocument()
  })
})

describe('직원: 확인하고 뽑기로 보내기', () => {
  it("직원 화면에 '인증을 기다려요'가 나오고, '인증 확인'을 누르면 볼러용 화면에 뽑기권이 나온다", () => {
    start(BOWLING)
    lookAt('operator')
    expect(card('12번 레인')).not.toBeInTheDocument()
    ask('12번 레인')
    lookAt('operator')
    expect(card('12번 레인')).toHaveTextContent('오후 6:00에 신청한 2명이 볼러용 화면에 있어요. 달성 점수와 성공한 미션을 포스기로 확인해 주세요.')
    const alert = document.querySelector('[data-alert="claim"]')
    expect(alert).toHaveAttribute('aria-live', 'polite')
    expect(alert?.textContent).toBe('12번 레인이 볼러용 화면에서 인증을 기다려요.')
    fireEvent.click(within(card('12번 레인')!).getByRole('link', { name: '성공 확인' }))
    sync()
    wait(500)
    expect(title()).toBe('12번 레인 성공 확인 2명 · 오후 6:00')
    expect(bar()).toBe('달성 점수부터 눌러 주세요.볼러용 화면에서 기다리고 있어요.')
    fireEvent.click(screen.getByRole('radio', { name: '통과' }))
    press('터키')
    // 볼러용 화면은 바로 이 팀의 것이므로 '저장만 해요'라고 하지 않는다
    expect(document.body).not.toHaveTextContent('저장만 해요')
    press('인증 확인')
    expect(title()).toBe('직원 화면')
    expect(screen.getByText('12번 레인의 인증을 확인했어요. 볼러용 화면에서 5장을 뽑아요.')).toBeInTheDocument()
    expect(card('12번 레인')).not.toBeInTheDocument()
    lookAt('bowler')
    expect(title()).toBe('12번 레인 성공 확인 뽑기권 5장')
    expect(button('뽑으러 가기')).toBeInTheDocument()
    expect(readInUse()).toBeNull()
  })

  it('0장이면 볼러용 화면은 말없이 첫 화면으로 가고, 직원에게 알려 주라고 한다', () => {
    start(BOWLING)
    ask('11번 레인')
    lookAt('operator')
    follow('성공 확인')
    fireEvent.click(screen.getByRole('radio', { name: '못 채움' }))
    press('0장으로 끝내기')
    expect(screen.getByText('11번 레인은 0장으로 끝냈어요. 볼러에게 알려 주세요. 잘못 눌렀다면 ‘끝난 팀’에서 고칠 수 있어요.')).toBeInTheDocument()
    lookAt('bowler')
    expect(button('도전하기')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('0장')
  })

  it('다른 팀이 인증을 기다리는 동안에는 저장만 한다. 그 화면을 빼앗지 않는다', () => {
    start(BOWLING)
    ask('12번 레인')
    lookAt('operator')
    follow(/^11번 레인/)
    expect(document.body).not.toHaveTextContent('볼러용 화면에서 기다리고 있어요.')
    fireEvent.click(screen.getByRole('radio', { name: '통과' }))
    expect(document.body).toHaveTextContent('볼러용 화면에서 12번 레인이 인증을 기다리고 있어 지금은 저장만 해요. 12번 레인이 끝난 뒤에 뽑아요.')
    press('2장 저장하기')
    expect(entry(1).status).toBe('ready')
    lookAt('bowler')
    expect(title()).toBe('12번 레인 직원이 확인하고 있어요')
  })

  it('한 팀이 인증을 기다리는 동안에는 뽑기 대기의 다른 팀도 시작할 수 없다', () => {
    start(judgeEntry(BOWLING, 1, PASS)!)
    lookAt('operator')
    // 화면이 바뀌기 전에 누른 것도 막는다
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'claim', no: 2 }))
    fireEvent.click(button('11번 레인 2장 뽑기 시작'))
    expect(entry(1).status).toBe('ready')
    ask('12번 레인')
    lookAt('operator')
    const ready = screen.getByRole('region', { name: /^뽑기 대기/ })
    expect(ready).toHaveTextContent('볼러용 화면에서 12번 레인이 인증을 기다리고 있어 아직 시작할 수 없어요. 12번 레인이 끝난 뒤에 시작해 주세요.')
    expect(within(ready).queryByRole('button')).not.toBeInTheDocument()
  })

  it('다른 팀이 캡슐을 여는 동안에도 저장만 한다', () => {
    start(BOWLING)
    openWindow('/staff/check?no=1')
    lookAt('operator')
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'opening', no: 2, from: 0 }))
    sync()
    fireEvent.click(screen.getByRole('radio', { name: '통과' }))
    expect(document.body).toHaveTextContent('12번 레인이 캡슐을 여는 중이라 지금은 저장만 해요. 다 연 뒤에 뽑아요.')
    press('2장 저장하기')
    expect(entry(1).status).toBe('ready')
  })

  it('확인하는 사이에 그 팀이 인증을 요청하거나 거두어도 위쪽 글이 그대로라 누르려던 칸이 밀리지 않는다', () => {
    start(BOWLING)
    lookAt('operator')
    follow(/^12번 레인/)
    const lead = () => document.querySelector('.page-lead')?.innerHTML
    const before = lead()
    expect(before).toContain('히든 미션은 볼링 중에도')
    expect(bar()).toBe('달성 점수부터 눌러 주세요.')
    ask('12번 레인')
    lookAt('operator')
    expect(bar()).toBe('달성 점수부터 눌러 주세요.볼러용 화면에서 기다리고 있어요.')
    expect(lead()).toBe(before)
    // 볼링을 마친 팀이므로 히든 미션만 따로 저장하지 않는다. 점수까지 눌러야 뽑기로 이어진다
    press('볼러 1 히든 미션')
    press('퍼펙트 늘리기')
    press('인증 확인')
    expect(title()).toBe('12번 레인 성공 확인 2명 · 오후 6:00')
    expect(entry(2)).toEqual(BOWLING.entries[1])
    fireEvent.click(screen.getByRole('radio', { name: '통과' }))
    expect(bar()).toBe('기본 4 + 사이드 0 + 히든 1 = 5장확인하면 볼러용 화면에서 바로 뽑아요.')
  })

  it("요청한 팀이 자리에 없으면 '처음으로'를 누르면 된다고 알린다. 누르려던 자리에 막 나온 버튼은 잠깐 눌리지 않는다", () => {
    start(BOWLING)
    lookAt('operator')
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'claim', no: 1 }))
    sync()
    expect(card('11번 레인')).toHaveTextContent('팀이 자리에 없으면 볼러용 화면에서 ‘처음으로’를 눌러 주세요.')
    const go = () => within(card('11번 레인')!).getByRole('link', { name: '성공 확인' })
    fireEvent.click(go())
    expect(title()).toBe('직원 화면')
    wait(SECOND_PRESS_MS)
    fireEvent.click(go())
    expect(title()).toBe('11번 레인 성공 확인 1명 · 오후 6:00')
  })

  it('다음 팀을 접수하며 취소한 앞 팀이 늦게 와서 그 레인을 눌러 기다려도, 직원이 앞 팀을 찾아 확인하면 그 화면에서 바로 뽑는다', () => {
    // 12번 레인에서 치던 2명을 취소하고, 오후 6:05에 신청한 1명을 접수했다
    start(bowl(bowl(OPEN, 12, [['turkey'], []], at('17:40')), 12, [[]], at('18:05')))
    ask(/^12번 레인/)
    lookAt('operator')
    follow('성공 확인')
    expect(title()).toBe('12번 레인 성공 확인 1명 · 오후 6:05')
    follow('앞 팀 확인하기')
    expect(title()).toBe('12번 레인 성공 확인 2명 · 오후 5:40')
    fireEvent.click(screen.getByRole('radio', { name: '통과' }))
    press('터키')
    expect(bar()).toBe('기본 4 + 사이드 1 = 5장확인하면 볼러용 화면에서 바로 뽑아요.')
    press('인증 확인')
    // 같은 레인의 두 팀 가운데 어느 팀을 확인했는지 시각으로 알린다
    expect(screen.getByText('12번 레인(오후 5:40 신청)의 인증을 확인했어요. 볼러용 화면에서 5장을 뽑아요.')).toBeInTheDocument()
    lookAt('bowler')
    expect(title()).toBe('12번 레인 성공 확인 오후 5:40에 신청한 2명 뽑기권 5장')
    // 다음 팀은 그대로 치고 있다
    expect(entry(2)).toMatchObject({ status: 'bowling', lane: 12 })
  })

  it('늦게 온 앞 팀을 직원이 0장으로 끝내면, 다음 팀의 레인을 눌러 기다리던 화면도 첫 화면으로 돌아간다', () => {
    start(bowl(bowl(OPEN, 12, [['turkey'], []], at('17:40')), 12, [[]], at('18:05')))
    ask(/^12번 레인/)
    lookAt('operator')
    expect(card('12번 레인')).toBeInTheDocument()
    follow('성공 확인')
    follow('앞 팀 확인하기')
    fireEvent.click(screen.getByRole('radio', { name: '못 채움' }))
    press('0장으로 끝내기')
    expect(entry(1)).toMatchObject({ status: 'done', awarded: 0 })
    // 치고 있는 다음 팀을 기다린다고 하지 않는다
    expect(card('12번 레인')).not.toBeInTheDocument()
    expect(entry(2)).toMatchObject({ status: 'bowling', lane: 12 })
    lookAt('bowler')
    expect(atWelcome()).toBe(true)
    expect(readInUse()).toBeNull()
  })

  it('끝난 요청이 남아 있어도 이미 확인한 팀은 기다린다고 하지 않는다', () => {
    start(judgeEntry(BOWLING, 1, PASS)!)
    lookAt('operator')
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'claim', no: 1 }))
    sync()
    expect(card('11번 레인')).not.toBeInTheDocument()
  })
})

describe("화면 위 '직원 화면' 버튼에 붙는 표시", () => {
  const badge = () => screen.getByRole('link', { name: /^직원 화면(?!으로)/ })

  it('멈춤, 인증 대기, 접수 대기 순서로 붙고, 그 팀을 확인하는 화면에서는 인증 대기를 뺀다 [확정 2026-12-29]', () => {
    start(BOWLING)
    ask('12번 레인')
    openWindow('/owner/box')
    lookAt('operator')
    expect(badge()).toHaveAccessibleName('직원 화면 인증 대기 12번 레인 접수 대기 1팀')
    // 휴대폰에서는 둘이 한 줄에 들어가지 않아 접수 대기를 뺀다. 실제 모양은 브라우저에서 확인한다
    expect(indexCss).toMatch(/@media \(max-width: 479px\) \{\s*\.work-count--claim ~ \.work-count--teams \{\s*display: none;/)
    expect([...badge().querySelectorAll('.work-count--claim ~ .work-count--teams')].map((el) => el.textContent)).toEqual(['접수 대기 1팀'])
    openWindow('/staff/check?no=1')
    expect(badge()).toHaveAccessibleName('직원 화면 인증 대기 12번 레인 접수 대기 1팀')
    openWindow('/staff/check?no=2')
    expect(badge()).toHaveAccessibleName('직원 화면 접수 대기 1팀')
    openWindow('/owner/box')
    change(pauseEvent(saved())!)
    expect(badge()).toHaveAccessibleName('직원 화면 멈춤 접수 대기 1팀')
  })

  it('접수를 기다리는 팀이 없어도 멈춤과 인증 대기는 보인다', () => {
    start({ ...BOWLING, entries: BOWLING.entries.slice(0, 2) })
    ask('12번 레인')
    openWindow('/owner/box')
    lookAt('operator')
    expect(badge()).toHaveAccessibleName('직원 화면 인증 대기 12번 레인')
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
