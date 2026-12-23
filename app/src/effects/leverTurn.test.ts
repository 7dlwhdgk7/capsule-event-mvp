import { describe, expect, it } from 'vitest'
import { FULL_TURN, fingerAngle, leverTurn, turnedBy } from './leverTurn'

describe('레버를 돌린 각도 (F-11)', () => {
  it('손가락의 방향: 오른쪽 0도, 아래 90도 (화면에서는 아래가 +)', () => {
    expect(fingerAngle(10, 0, 5)).toBe(0)
    expect(fingerAngle(0, 10, 5)).toBe(90)
    expect(fingerAngle(-10, 0, 5)).toBe(180)
    expect(fingerAngle(0, -10, 5)).toBe(-90)
  })

  it('가운데에 너무 가까우면 방향을 알 수 없다', () => {
    expect(fingerAngle(3, 4, 5)).toBeNull()
    expect(fingerAngle(0, 0, 0)).toBeNull()
  })

  it('시계 방향은 +, 반대는 -, 180도 자리를 지나도 이어진다', () => {
    expect(turnedBy(0, 30)).toBe(30)
    expect(turnedBy(30, 0)).toBe(-30)
    expect(turnedBy(170, -170)).toBe(20)
    expect(turnedBy(-170, 170)).toBe(-20)
  })

  it('거꾸로는 처음 자리까지만, 앞으로는 한 바퀴까지만 돌아간다', () => {
    expect(leverTurn(50, 30)).toBe(80)
    expect(leverTurn(50, -30)).toBe(20)
    expect(leverTurn(10, -90)).toBe(0)
    expect(leverTurn(350, 40)).toBe(FULL_TURN)
  })

  it('어디를 잡고 시작하든 한 바퀴를 돌면 360도', () => {
    for (const from of [-170, -90, 0, 45, 179]) {
      let turn = 0
      for (let d = 0; d < 360; d += 24) {
        const at = (x: number) => fingerAngle(Math.cos((x * Math.PI) / 180), Math.sin((x * Math.PI) / 180), 0)!
        turn = leverTurn(turn, turnedBy(at(from + d), at(from + d + 24)))
      }
      expect(turn).toBeCloseTo(360)
    }
  })
})
