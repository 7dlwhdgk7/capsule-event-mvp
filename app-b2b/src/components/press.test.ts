import type { MouseEvent } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { isStrayPress, pressOf } from './press'

const press = (target: Element, part: Partial<MouseEvent> = {}) =>
  ({ target, detail: 1, clientX: 200, clientY: 700, timeStamp: 1000, ...part }) as unknown as MouseEvent

describe('화면이 바뀐 뒤 새 버튼에 닿은 두 번째 누름', () => {
  let first: HTMLButtonElement
  let next: HTMLButtonElement
  beforeEach(() => {
    document.body.innerHTML = '<button><b>번호 받기</b></button><button>처음으로</button>'
    ;[first, next] = document.querySelectorAll('button')
  })
  /** 첫 버튼(안의 글자)을 누르고, gone 이면 그 버튼이 사라진다 */
  const after = (gone = true) => {
    const last = pressOf(press(first.querySelector('b')!))
    if (gone) first.remove()
    return last
  }

  it('사라진 버튼과 같은 자리를 0.4초 안에 다시 누르면 버린다', () => {
    expect(isStrayPress(press(next, { timeStamp: 1399 }), after())).toBe(true)
  })

  it.each([
    ['0.4초가 지났으면', { timeStamp: 1400 }],
    ['다른 자리면', { clientX: 240, timeStamp: 1100 }],
    ['키보드로 눌렀으면', { detail: 0, clientX: 0, clientY: 0, timeStamp: 1100 }],
  ])('%s 버리지 않는다', (_, part) => {
    expect(isStrayPress(press(next, part), after())).toBe(false)
  })

  it('브라우저가 두 번째라고 알려 주면(detail 2) 자리와 시간을 보지 않고 버린다', () => {
    expect(isStrayPress(press(next, { detail: 2, clientX: 240, timeStamp: 1450 }), after())).toBe(true)
  })

  it('먼저 누른 버튼이 그대로 있으면 이어서 누른 것으로 센다 (− + 버튼)', () => {
    expect(isStrayPress(press(first, { timeStamp: 1100 }), after(false))).toBe(false)
    expect(isStrayPress(press(first, { detail: 2, timeStamp: 1100 }), after(false))).toBe(false)
  })

  it('먼저 누른 버튼이 그대로 있어도, 그 버튼이 연 창에 닿은 두 번째 누름은 버린다 (확인 창)', () => {
    document.body.insertAdjacentHTML('beforeend', '<dialog open><button>취소하기</button><button>닫기</button></dialog>')
    const dialog = document.querySelector('dialog')!
    const [confirm, close] = dialog.querySelectorAll('button')
    const last = after(false)
    expect(isStrayPress(press(confirm, { timeStamp: 1399 }), last)).toBe(true)
    // 창 바깥의 어두운 막에 닿아도 마찬가지 (창이 열리자마자 닫히지 않게)
    expect(isStrayPress(press(dialog, { timeStamp: 1399 }), last)).toBe(true)
    // 읽고 누른 것과, 창 안에서 이어서 누른 것은 센다
    expect(isStrayPress(press(confirm, { timeStamp: 1400 }), last)).toBe(false)
    expect(isStrayPress(press(confirm, { timeStamp: 1100 }), pressOf(press(close)))).toBe(false)
  })

  it('켜고 끄는 칸(미션)은 그대로 있어도, 두 번 누른 것의 두 번째를 버린다. 다른 칸이나 잠시 뒤에 누른 것은 센다', () => {
    document.body.innerHTML = '<button aria-pressed="false"><b>터키</b></button><button aria-pressed="false">더블</button>'
    const [cell, other] = document.querySelectorAll('button')
    const last = pressOf(press(cell))
    expect(isStrayPress(press(cell.querySelector('b')!, { timeStamp: 1399 }), last)).toBe(true)
    expect(isStrayPress(press(other, { timeStamp: 1100 }), last)).toBe(false)
    expect(isStrayPress(press(cell, { timeStamp: 1400 }), last)).toBe(false)
    expect(isStrayPress(press(cell, { detail: 0, clientX: 0, clientY: 0, timeStamp: 1100 }), last)).toBe(false)
  })

  it('접어 둔 칸을 펼치거나 접으면 줄이 밀리므로, 같은 자리의 두 번째 누름은 어느 칸에 닿아도 버린다', () => {
    document.body.innerHTML = '<button aria-expanded="true">접기</button><button aria-pressed="false">더블</button>'
    const [fold, cell] = document.querySelectorAll('button')
    const last = pressOf(press(fold))
    expect(isStrayPress(press(cell, { timeStamp: 1399 }), last)).toBe(true)
    expect(isStrayPress(press(fold, { timeStamp: 1399 }), last)).toBe(true)
    // 다른 자리나 잠시 뒤에 누른 것, 키보드로 누른 것은 센다
    expect(isStrayPress(press(cell, { clientY: 600, timeStamp: 1100 }), last)).toBe(false)
    expect(isStrayPress(press(cell, { timeStamp: 1400 }), last)).toBe(false)
    expect(isStrayPress(press(fold, { detail: 0, clientX: 0, clientY: 0, timeStamp: 1100 }), last)).toBe(false)
  })

  it('처음 누른 것은 버리지 않는다', () => {
    expect(isStrayPress(press(next), null)).toBe(false)
  })
})
