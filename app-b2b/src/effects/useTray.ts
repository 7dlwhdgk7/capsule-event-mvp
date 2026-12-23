import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { Grade } from '../domain/types'
import { CHEER_MS, JACKPOT_GRADE, JACKPOT_MS } from './confetti'
import { prefersReducedMotion } from './reducedMotion'

/** 한꺼번에 뽑아 나온 캡슐 하나의 상태: 닫힘 / 여는 중 / 1등이라 “대박!”이 떠 있음 / 열림 */
export type TrayState = 'closed' | 'opening' | 'cheering' | 'open'

/** 캡슐 하나를 누른 때부터 상품(1등은 “대박!”)이 보일 때까지. tray.css 의 --open 과 같아야 한다 */
export const TRAY_OPEN_MS = 800
/** '모두 열기'에서 다음 캡슐로 넘어가는 간격과, 마지막 캡슐이 열리기 시작할 때까지의 상한. 많으면 더 빨리 넘어가 5초쯤에 끝난다 (1등에서 멈추는 시간은 빼고) */
const STEP_MS = 350
const LAST_START_MS = 4000
/** '모두 열기'가 1등에서 멈춰, 상품 카드가 나온 뒤 더 머무는 시간. 1등 하나에 2.5초쯤 길어진다 */
const HOLD_MS = 700

/** 한꺼번에 뽑은 캡슐들(grades: 나온 순서대로의 등급)을 하나씩, 또는 모두 차례로 여는 순서 (B-07) */
export function useTray(grades: readonly Grade[]) {
  const [states, setStates] = useState<readonly TrayState[]>(() => grades.map(() => 'closed'))
  // '모두 열기'로 다음 캡슐까지 기다리는 시간. 누르기 전에는 null
  const [step, setStep] = useState<number | null>(null)
  // 화면 읽기 프로그램에 알릴 캡슐들: 손으로 연 것과 1등. 다음 것을 열 때 이미 읽은 것은 뺀다
  const [announced, setAnnounced] = useState<readonly number[]>([])
  // '모두 열기'를 멈춰 세운 1등 캡슐: 열리기 시작한 때부터 상품을 잠깐 보여 줄 때까지
  const [holding, setHolding] = useState<number | null>(null)
  // 화면 가득 축하하는 1등 캡슐: “대박!”부터 마지막 폭죽까지
  const [jackpot, setJackpot] = useState<number | null>(null)
  const timers = useRef(new Set<number>())
  useEffect(() => {
    const running = timers.current
    return () => running.forEach((timer) => window.clearTimeout(timer))
  }, [])
  const later = (ms: number, run: () => void) => {
    const timer = window.setTimeout(() => {
      timers.current.delete(timer)
      run()
    }, ms)
    timers.current.add(timer)
  }

  const change = (index: number, to: TrayState) => setStates((prev) => prev.map((s, i) => (i === index ? to : s)))
  const announce = (index: number) => setAnnounced((prev) => [...prev.filter((i) => i !== index), index])

  const start = (index: number) => {
    if (states[index] !== 'closed') return
    // 이미 열려서 읽은 것을 남겨 두면 다음 알림과 함께 한 번 더 읽는다
    setAnnounced((prev) => prev.filter((i) => states[i] !== 'open'))
    const still = prefersReducedMotion()
    const opened = still ? 0 : TRAY_OPEN_MS
    if (!still) change(index, 'opening')
    if (grades[index] !== JACKPOT_GRADE) {
      if (still) change(index, 'open')
      else later(opened, () => change(index, 'open'))
      return
    }
    announce(index)
    setHolding(index)
    const cheer = () => {
      change(index, 'cheering')
      // 앞의 1등 이펙트가 남아 있으면, 이 캡슐의 “대박!”이 뜨는 지금 이어받는다
      setJackpot(index)
    }
    const end = (prev: number | null) => (prev === index ? null : prev)
    if (still) cheer()
    else later(opened, cheer)
    later(opened + CHEER_MS, () => change(index, 'open'))
    later(opened + CHEER_MS + HOLD_MS, () => setHolding(end))
    later(opened + (still ? CHEER_MS : JACKPOT_MS), () => setJackpot(end))
  }

  const open = (index: number) => {
    announce(index)
    start(index)
  }

  /** 아직 닫힌 것을 앞에서부터 차례로 연다. 1등이 나오면 멈춰서 축하하고 이어서 연다 [확정 2026-12-22]. 동작 줄이기면 한 번에 */
  const openAll = () => {
    const closed = states.flatMap((s, i) => (s === 'closed' ? [i] : []))
    setStep(Math.min(STEP_MS, LAST_START_MS / closed.length))
    if (prefersReducedMotion()) closed.forEach(start)
    else if (holding === null) start(closed[0])
  }

  const next = step === null || holding !== null ? -1 : states.indexOf('closed')
  const startNext = useEffectEvent(() => start(next))
  useEffect(() => {
    if (next < 0 || step === null) return
    const timer = window.setTimeout(startNext, step)
    return () => window.clearTimeout(timer)
  }, [next, step])

  return { states, openingAll: step !== null, announced, jackpot, open, openAll }
}
