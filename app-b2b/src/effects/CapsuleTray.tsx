import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, RefObject } from 'react'
import { ignoreHeldEnter } from '../components/press'
import type { DrawRecord } from '../domain/types'
import { Capsule } from './Capsule'
import { bringIntoView } from './bringIntoView'
import { randomCapsuleColor } from './capsuleColors'
import type { TrayState } from './useTray'
import { WinEffect } from './WinEffect'
import './tray.css'

/** 캡슐이 모두 떨어져 들어올 때까지. tray.css 의 tray-fall(0.45초) + 가장 늦은 캡슐 + 여유 */
export const TRAY_POUR_MS = 900
/** 첫 캡슐과 가장 늦게 떨어지는 캡슐의 차이 */
export const TRAY_SPREAD_MS = 350

/** 남은 장수를 한꺼번에 뽑았을 때 쏟아져 나온 캡슐들 (B-07). 하나씩 눌러 열거나 '모두 열기'로 차례로 연다 [확정 2026-12-22] */
export function CapsuleTray({
  records,
  firstOrder,
  states,
  pouring,
  follow,
  onOpen,
  afterLast,
}: {
  records: readonly DrawRecord[]
  /** 첫 캡슐이 이 번호의 몇 번째 캡슐인지. 앞에 한 장씩 뽑은 것이 있으면 그다음부터 */
  firstOrder: number
  states: readonly TrayState[]
  /** 캡슐이 떨어져 들어오는 중: 아직 열 수 없다 */
  pouring: boolean
  /** '모두 열기'로 여는 중: 화면 밖의 캡슐이 열릴 차례면 그쪽으로 따라 내려간다 */
  follow: boolean
  onOpen: (index: number) => void
  /** 마지막 캡슐을 연 뒤 키보드 위치가 갈 곳 */
  afterLast: RefObject<HTMLElement | null>
}) {
  const list = useRef<HTMLUListElement>(null)
  const [colors] = useState(() => records.map(randomCapsuleColor))
  // 키보드로 연 캡슐. 열리면 그 버튼이 사라지므로 다음 캡슐로 키보드 위치를 옮긴다
  const byKey = useRef<number | null>(null)

  useEffect(() => {
    const at = byKey.current
    if (at === null || states[at] !== 'open') return
    byKey.current = null
    // 그사이 다른 곳으로 옮겨 갔으면 그대로 둔다
    if (document.activeElement !== document.body) return
    const closed = states.flatMap((state, i) => (state === 'closed' ? [i] : []))
    const next = closed.find((i) => i > at) ?? closed[0]
    const cell = next === undefined ? null : list.current?.children[next].querySelector('button')
    ;(cell ?? afterLast.current)?.focus()
  }, [states, afterLast])

  // 크게 확대했거나 아주 낮은 화면에서도 캡슐이 떨어지는 모습이 보이게. 그 밖에는 위의 기계가 보이는 그대로 둔다
  useEffect(() => bringIntoView(list.current?.children[0]), [])

  // 이번에 열리기 시작한 마지막 캡슐
  const latest = states.lastIndexOf('opening')
  useEffect(() => {
    if (follow && latest >= 0) bringIntoView(list.current?.children[latest])
  }, [follow, latest])

  // “대박!”이 떠 있는 1초 동안은 열지 않는다. 어두운 화면 뒤에서 열려 못 보고 지나간다
  const canOpen = (i: number) => !pouring && !states.includes('cheering') && states[i] === 'closed'

  return (
    <ul ref={list} className="tray" data-pouring={pouring}>
      {records.map((record, i) => (
        <li
          key={record.id}
          className="tray-cell"
          style={{ '--fall-delay': `${Math.round((i / records.length) * TRAY_SPREAD_MS)}ms` } as CSSProperties}
        >
          <div className="tray-capsule">
            <Capsule color={colors[i]} grade={states[i] === 'closed' ? null : record.grade} />
          </div>
          {states[i] === 'open' ? (
            <div className="tray-prize">
              <span className={`grade-badge grade-badge--${record.grade}`}>{record.grade}등</span>{' '}
              <span className="tray-name">{record.prizeName}</span>
            </div>
          ) : (
            <button
              type="button"
              className="tray-open"
              aria-label={`${firstOrder + i}번째 캡슐 열기`}
              aria-disabled={!canOpen(i) || undefined}
              onClick={(e) => {
                if (!canOpen(i)) return
                // 키보드로 누른 것은 detail 이 0
                if (e.detail === 0) byKey.current = i
                onOpen(i)
              }}
              // 오래 누르면 태블릿은 '누름'을 알려 주지 않고, 윈도우 터치 PC는 메뉴를 띄운다
              onContextMenu={(e) => {
                e.preventDefault()
                if (canOpen(i)) onOpen(i)
              }}
              // 누르고 있는 엔터가 다음 캡슐로 옮겨 가 이어서 열지 않게
              onKeyDown={ignoreHeldEnter}
            />
          )}
          {states[i] !== 'closed' && <WinEffect grade={record.grade} inTray />}
        </li>
      ))}
    </ul>
  )
}
