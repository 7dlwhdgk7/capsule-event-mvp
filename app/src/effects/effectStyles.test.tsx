// 이펙트의 스타일 확인 (Task 18): 이펙트가 누르는 것을 막지 않고, 스타일에 적힌 시간이 코드와 같다
import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { CapsuleTray } from './CapsuleTray'
import { CAPSULE_OPEN_MS, GachaMachine, SWAP_IN_MS, SWAP_OUT_MS } from './GachaMachine'
import { Jackpot } from './Jackpot'
import { Rays, WinEffect } from './WinEffect'
import { CHEER_MS } from './confetti'
import { TRAY_OPEN_MS } from './useTray'

const style = (selector: string) => getComputedStyle(document.querySelector(selector)!)
const seconds = (selector: string, name: string) => parseFloat(style(selector).getPropertyValue(name)) * 1000

it('화면을 덮는 이펙트를 그대로 통과해 버튼을 누를 수 있다', () => {
  render(
    <>
      <Jackpot />
      <WinEffect grade={2} />
      <Rays />
    </>,
  )
  // 스타일을 정말 읽었는지: 화면 전체를 덮는 이펙트
  expect(style('.jackpot').position).toBe('fixed')
  for (const selector of ['.jackpot', '.win', '.win-rays']) expect(style(selector).pointerEvents).toBe('none')
})

it('캡슐을 여는 시간과 "대박!"이 떠 있는 시간이 코드와 같다', () => {
  render(
    <>
      <GachaMachine left={1} perIcon={10} run={null} phase="ready" grade={null} disabled onTurn={() => {}} onOpen={() => {}}>
        {null}
      </GachaMachine>
      <CapsuleTray
        records={[{ id: 'd1', prizeId: 'a', prizeName: '상품', grade: 4, round: 1, drawnAt: '', shipping: 'none' }]}
        colors={[1]}
        states={['closed']}
        pouring={false}
        follow={false}
        onOpen={() => {}}
        afterLast={{ current: null }}
      />
    </>,
  )
  expect(seconds('.gacha', '--open')).toBe(CAPSULE_OPEN_MS)
  expect(seconds('.tray-cell', '--open')).toBe(TRAY_OPEN_MS)
  expect(seconds(':root', '--cheer')).toBe(CHEER_MS)
})

it('새 회차에 통이 빠지고 들어오는 시간이 코드와 같다', () => {
  render(
    <GachaMachine
      left={500}
      perIcon={10}
      run={null}
      phase="ready"
      grade={null}
      disabled
      swap={{ from: 480, to: 500, round: 2 }}
      onTurn={() => {}}
      onOpen={() => {}}
    >
      {null}
    </GachaMachine>,
  )
  expect(seconds('.swap-out', '--out')).toBe(SWAP_OUT_MS)
  expect(seconds('.swap-in', '--in')).toBe(SWAP_IN_MS)
})
