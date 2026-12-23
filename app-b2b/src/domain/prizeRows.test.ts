// Task 5: 입력 칸에 적은 글자가 어떤 상품으로 저장되는지
import { describe, expect, it } from 'vitest'
import { EXAMPLE_PRIZES } from '../data/examplePrizes'
import { isAppState } from '../storage/validate'
import { createInitialState } from '../storage/store'
import { parseQuantity, toPrizes, toRows } from './prizeRows'
import type { PrizeRow } from './prizeRows'

const row = (name: string, quantityText: string): PrizeRow => ({ id: 'x', name, grade: 4, quantityText })

describe('수량 읽기', () => {
  it.each([
    ['16', 16],
    [' 16 ', 16],
    ['０１６', 16],
    ['1,000', 1000],
    ['999999', 999999],
  ])('%j → %i개', (text, quantity) => {
    expect(parseQuantity(text)).toBe(quantity)
  })

  it.each(['', ' ', '0', '-3', '1.5', '1e3', '10개', '많이', '1,5', '1,0000', '1 000', '9999999', 'Infinity'])(
    '%j 는 쓸 수 없는 수량이므로 0',
    (text) => {
      expect(parseQuantity(text)).toBe(0)
    },
  )
})

describe('입력 칸과 저장하는 상품', () => {
  it('예시 18종을 입력 칸으로 바꿨다가 저장해도 그대로다', () => {
    expect(toPrizes(toRows(EXAMPLE_PRIZES))).toEqual(EXAMPLE_PRIZES)
  })

  it('아무것도 적지 않은 줄은 저장하지 않고, 하나라도 적은 줄은 저장한다', () => {
    expect(toPrizes([row('', ''), row('  ', ' '), row('볼타올', ''), row('', '5'), row('', '0')])).toEqual([
      { id: 'x', name: '볼타올', grade: 4, quantity: 0 },
      { id: 'x', name: '', grade: 4, quantity: 5 },
      { id: 'x', name: '', grade: 4, quantity: 0 },
    ])
  })

  it('수량을 적지 않은 상품은 다시 열었을 때 빈칸으로 보인다', () => {
    expect(toRows([{ id: 'x', name: '볼타올', grade: 4, quantity: 0 }])).toEqual([row('볼타올', '')])
  })

  it.each(['1.5', '-3', '1e999', '많이', '9'.repeat(400)])('%j 를 적는 동안에도 저장할 수 있는 값이다', (text) => {
    expect(isAppState({ ...createInitialState(), prizes: toPrizes([row('볼타올', text)]) })).toBe(true)
  })
})
