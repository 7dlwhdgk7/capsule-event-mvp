// 상품 입력 칸 (Task 5, B-02): 화면에 적은 글자 ↔ 저장하는 상품
import type { Prize } from './types'

/** 상품 한 줄. 수량은 사장님이 적은 글자를 그대로 둔다 */
export type PrizeRow = Omit<Prize, 'quantity'> & { quantityText: string }

/** 저장된 상품 → 입력 칸. 수량 0은 아직 적지 않은 것이므로 빈칸으로 보여 준다 */
export function toRows(prizes: readonly Prize[]): PrizeRow[] {
  return prizes.map(({ quantity, ...rest }) => ({ ...rest, quantityText: quantity === 0 ? '' : String(quantity) }))
}

/** 아무것도 적지 않은 줄 */
export const isBlank = (row: PrizeRow) => row.name.trim() === '' && row.quantityText.trim() === ''

/**
 * 입력 칸 → 저장할 상품. 빈 줄은 없는 것으로 본다.
 * 수량을 잘못 적은 동안은 0으로 저장한다 (0이 있으면 이벤트를 열 수 없다).
 */
export function toPrizes(rows: readonly PrizeRow[]): Prize[] {
  return rows.filter((row) => !isBlank(row)).map(({ quantityText, ...rest }) => ({ ...rest, quantity: parseQuantity(quantityText) }))
}

/** 적은 글자가 0 이상의 정수일 때만 그 수, 아니면 0. "1,000"과 전각 숫자도 읽는다 */
export function parseQuantity(text: string): number {
  const plain = text.normalize('NFKC').trim()
  return /^(\d{1,6}|\d{1,3},\d{3})$/.test(plain) ? Number(plain.replace(',', '')) : 0
}
