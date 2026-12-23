import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { Grade } from '../domain/types'
import { CHEER_MS, JACKPOT_GRADE, JACKPOT_MS } from './confetti'
import { prefersReducedMotion } from './reducedMotion'

/** 여러 장을 뽑아 나온 캡슐 하나의 상태: 아직 닫힘 / 여는 중 / S등급이라 "대박!"이 떠 있음 / 열림 */
export type TrayState = 'closed' | 'opening' | 'cheering' | 'open'

/** 캡슐 하나를 누른 때부터 상품이 보일 때까지. tray.css 의 --open 과 같아야 한다 */
export const TRAY_OPEN_MS = 800
/** "모두 열기"에서 다음 캡슐로 넘어가는 간격과, 마지막 캡슐이 열리기 시작할 때까지의 상한(S등급에서 멈추는 시간은 빼고) — 많으면 더 빨리 넘어간다 */
const STEP_MS = 350
const LAST_START_MS = 4000

/** 한 번에 뽑은 캡슐들(grades: 나온 순서대로의 등급)을 하나씩, 또는 모두 차례로 여는 순서 (F-11) */
export function useTray(grades: readonly Grade[]) {
  const [all, setAll] = useState<readonly TrayState[]>([])
  // "모두 열기"로 다음 캡슐까지 기다리는 시간. 누르기 전에는 null
  const [step, setStep] = useState<number | null>(null)
  // 화면 읽기 프로그램에 알릴 캡슐들: 손으로 연 것과 S등급. 다음 것을 열 때 이미 읽은 것은 뺀다
  const [announced, setAnnounced] = useState<readonly number[]>([])
  // 화면 가득 축하하는 S등급 캡슐: "대박!"부터 마지막 폭죽까지
  const [jackpot, setJackpot] = useState<number | null>(null)
  const timers = useRef<number[]>([])
  const states = all.slice(0, grades.length)

  const clearTimers = () => {
    for (const timer of timers.current) window.clearTimeout(timer)
    timers.current = []
  }
  const later = (ms: number, run: () => void) => {
    timers.current.push(window.setTimeout(run, ms))
  }
  useEffect(() => clearTimers, [])

  /** 닫힌 캡슐 count개로 새로 채운다 */
  const fill = (count: number) => {
    clearTimers()
    setAll(Array.from({ length: count }, () => 'closed' as const))
    setStep(null)
    setAnnounced([])
    setJackpot(null)
  }

  const change = (index: number, to: TrayState) =>
    setAll((prev) => prev.map((state, i) => (i === index ? to : state)))

  /** 이미 열려서 읽은 것은 뺀다. 남겨 두면 다음 알림과 함께 한 번 더 읽는다 */
  const forgetRead = () => setAnnounced((prev) => prev.filter((i) => states[i] !== 'open'))
  const announce = (index: number) => {
    forgetRead()
    setAnnounced((prev) => [...prev.filter((i) => i !== index), index])
  }

  const start = (index: number) => {
    if (states[index] !== 'closed') return
    const still = prefersReducedMotion()
    const opened = still ? 0 : TRAY_OPEN_MS
    if (!still) change(index, 'opening')
    if (grades[index] !== JACKPOT_GRADE) {
      forgetRead()
      if (still) change(index, 'open')
      else later(opened, () => change(index, 'open'))
      return
    }
    announce(index)
    const cheer = () => {
      change(index, 'cheering')
      // 앞의 S등급 이펙트가 남아 있으면, 이 캡슐의 "대박!"이 뜨는 지금 이어받는다
      setJackpot(index)
    }
    if (still) cheer()
    else later(opened, cheer)
    later(opened + CHEER_MS, () => change(index, 'open'))
    later(opened + (still ? CHEER_MS : JACKPOT_MS), () => setJackpot((prev) => (prev === index ? null : prev)))
  }

  const open = (index: number) => {
    announce(index)
    start(index)
  }

  // S등급이 열리기 시작한 때부터 이펙트가 끝날 때까지 "모두 열기"는 다음 캡슐로 넘어가지 않는다
  const paused =
    jackpot !== null ||
    states.some((state, i) => grades[i] === JACKPOT_GRADE && (state === 'opening' || state === 'cheering'))

  /**
   * 아직 닫힌 것을 앞에서부터 차례로 연다. S등급이 나오면 멈추고, 이펙트가 끝난 뒤 이어서 연다 [확정 2026-12-22].
   * 움직임 줄이기면 한 번에
   */
  const openAll = () => {
    const closed = states.flatMap((state, i) => (state === 'closed' ? [i] : []))
    setStep(Math.min(STEP_MS, LAST_START_MS / closed.length))
    forgetRead()
    if (prefersReducedMotion()) closed.forEach(start)
    else if (!paused) start(closed[0])
  }

  const openingAll = step !== null
  const next = openingAll && !paused ? states.indexOf('closed') : -1
  const startNext = useEffectEvent(() => start(next))
  useEffect(() => {
    if (next < 0 || step === null) return
    const timer = window.setTimeout(startNext, step)
    return () => window.clearTimeout(timer)
  }, [next, step])

  return { states, openingAll, announced, jackpot, fill, open, openAll }
}
