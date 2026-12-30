// 영업하는 하루 (B-06 [확정 2026-12-30]): 새벽 6시에 날이 바뀐다
import { describe, expect, it } from 'vitest'
import { dayStart, isBeforeToday, isYesterday } from './day'

/** 기기의 시간대로 적은 시각 */
const at = (text: string) => new Date(text).getTime()
const iso = (text: string) => new Date(text).toISOString()

describe('영업하는 하루', () => {
  it('새벽 6시에 시작하고, 자정을 넘겨도 6시 전이면 앞날로 본다', () => {
    const today = at('2026-12-30T06:00')
    expect(dayStart(at('2026-12-30T06:00'))).toBe(today)
    expect(dayStart(at('2026-12-30T23:59:59'))).toBe(today)
    expect(dayStart(at('2026-12-31T05:59:59'))).toBe(today)
    expect(dayStart(at('2026-12-31T06:00'))).toBe(at('2026-12-31T06:00'))
  })

  it('달과 해가 바뀌는 새벽에도 앞날로 본다', () => {
    expect(dayStart(at('2027-01-01T02:00'))).toBe(at('2026-12-31T06:00'))
  })

  it('밤 11시와 새벽 1시에 온 팀은 같은 날이고, 다음 날 아침에는 모두 지난 팀이다', () => {
    for (const time of ['2026-12-29T23:00', '2026-12-30T01:00', '2026-12-30T05:59']) {
      expect(isBeforeToday(iso(time), at('2026-12-30T05:59'))).toBe(false)
      expect(isBeforeToday(iso(time), at('2026-12-30T11:00'))).toBe(true)
      expect(isYesterday(iso(time), at('2026-12-30T11:00'))).toBe(true)
    }
    expect(isBeforeToday(iso('2026-12-30T06:00'), at('2026-12-30T11:00'))).toBe(false)
  })

  it('그저께의 일은 어제의 일이 아니다', () => {
    expect(isYesterday(iso('2026-12-29T06:00'), at('2026-12-30T11:00'))).toBe(true)
    expect(isYesterday(iso('2026-12-29T05:59'), at('2026-12-30T11:00'))).toBe(false)
    expect(isYesterday(iso('2026-12-30T11:00'), at('2026-12-30T11:00'))).toBe(false)
  })
})
