import { useEffect, useState } from 'react'
import { PRIZES, gradeLabel } from '../data/prizes'
import { GRADES } from '../domain/capsule'
import type { DrawRecord, Grade } from '../domain/types'
import { CapsuleTray, TRAY_POUR_MS } from '../effects/CapsuleTray'
import { CAPSULE_OPEN_MS, GachaMachine } from '../effects/GachaMachine'
import { randomCapsuleColor } from '../effects/capsuleColors'
import { CHEER_MS, JACKPOT_GRADE } from '../effects/confetti'
import { Jackpot } from '../effects/Jackpot'
import { PrizeReveal } from '../effects/PrizeReveal'
import { prefersReducedMotion } from '../effects/reducedMotion'
import { useTray } from '../effects/useTray'
import { RoundPreview } from './RoundPreview'
import './preview.css'

/** 여러 장을 볼 때 나오는 순서: 중간에 S등급이 있어 멈췄다가 이어서 열린다 */
const MIXED: readonly Grade[] = [4, 3, 2, 1, 4, 3]

/** 저장하지 않는 연습용 기록 */
const sample = (grade: Grade, id: string): DrawRecord => {
  const prize = PRIZES.find((p) => p.grade === grade)!
  return { id, prizeId: prize.id, prizeName: prize.name, grade, round: 1, drawnAt: '', shipping: 'none' }
}

type Play = { id: number; grades: readonly Grade[]; colors: readonly number[] }

/**
 * 당첨 이펙트만 골라 보는 확인용 화면 (Task 18) [확정 2026-12-22]: 이 컴퓨터의 개발 서버에서만 열리고, 배포하는 앱에는 들어가지 않는다.
 * 뽑기권과 기록은 바뀌지 않는다. 캡슐을 누른 순간부터 보여 준다.
 */
export default function EffectPreview() {
  const [play, setPlay] = useState<Play | null>(null)
  const [round, setRound] = useState(false)
  const start = (grades: readonly Grade[]) =>
    setPlay((prev) => ({ id: (prev?.id ?? 0) + 1, grades, colors: grades.map(randomCapsuleColor) }))

  if (round) return <RoundPreview onBack={() => setRound(false)} />
  return (
    <div className="page-stack draw-page preview" id="effect-preview">
      <h1 className="page-title draw-title">당첨 이펙트 보기</h1>
      <p className="draw-hint">확인용 화면이에요. 뽑기권과 기록은 바뀌지 않아요.</p>
      <div className="draw-machine">
        {play === null ? (
          <p className="preview-empty">아래에서 등급을 골라 보세요.</p>
        ) : play.grades.length === 1 ? (
          <Single key={play.id} play={play} />
        ) : (
          <Several key={play.id} play={play} />
        )}
      </div>
      <div className="preview-buttons">
        {GRADES.map((grade) => (
          <button key={grade} type="button" className="button button--line" onClick={() => start([grade])}>
            {gradeLabel(grade)}
          </button>
        ))}
        <button type="button" className="button button--accent" onClick={() => start(MIXED)}>
          여러 장 모두 열기
        </button>
        <button type="button" className="button button--line preview-wide" onClick={() => setRound(true)}>
          새 회차와 마무리 해 보기
        </button>
      </div>
    </div>
  )
}

/** 한 장 열기 */
function Single({ play }: { play: Play }) {
  const [grade] = play.grades
  const id = `preview-${play.id}`
  const [still] = useState(prefersReducedMotion)
  const [step, setStep] = useState<'opening' | 'cheering' | 'shown'>(
    !still ? 'opening' : grade === JACKPOT_GRADE ? 'cheering' : 'shown',
  )
  useEffect(() => {
    if (step === 'shown') return
    const next = step === 'opening' && grade === JACKPOT_GRADE ? 'cheering' : 'shown'
    const timer = window.setTimeout(() => setStep(next), step === 'opening' ? CAPSULE_OPEN_MS : CHEER_MS)
    return () => window.clearTimeout(timer)
  }, [step, grade])
  useShake(step === 'cheering')

  return (
    <>
      {grade === JACKPOT_GRADE && step !== 'opening' && <Jackpot />}
      <GachaMachine
        left={500}
        perIcon={10}
        run={{ id, color: play.colors[0], by: 'button', still: true }}
        phase={step === 'shown' ? 'shown' : 'opening'}
        grade={grade}
        disabled
        onTurn={() => {}}
        onOpen={() => {}}
      >
        <div className="gacha-result">
          {step === 'shown' && (
            <PrizeReveal record={sample(grade, id)} order={play.id}>
              {null}
            </PrizeReveal>
          )}
        </div>
      </GachaMachine>
    </>
  )
}

/** 여러 장을 "모두 열기"로 열기 */
function Several({ play }: { play: Play }) {
  const tray = useTray(play.grades)
  const [step, setStep] = useState<'fill' | 'pouring' | 'opening'>('fill')
  useEffect(() => {
    if (step === 'opening') return
    const timer = window.setTimeout(
      () => {
        if (step === 'fill') tray.fill(play.grades.length)
        else tray.openAll()
        setStep(step === 'fill' ? 'pouring' : 'opening')
      },
      step === 'fill' ? 0 : TRAY_POUR_MS,
    )
    return () => window.clearTimeout(timer)
  })
  useShake(tray.states.includes('cheering'))

  const records = play.grades.map((grade, i) => sample(grade, `preview-${play.id}-${i}`))
  if (step === 'fill') return null
  return (
    <>
      {tray.jackpot !== null && <Jackpot key={tray.jackpot} />}
      <CapsuleTray
        records={records}
        colors={play.colors}
        states={tray.states}
        pouring={step === 'pouring'}
        follow={false}
        onOpen={tray.open}
        afterLast={{ current: null }}
      />
    </>
  )
}

/** 뽑기 화면처럼 "대박!"이 떠 있는 동안 뒤의 화면을 흔든다 */
function useShake(cheering: boolean) {
  useEffect(() => {
    const page = document.getElementById('effect-preview')
    page?.setAttribute('data-cheering', String(cheering))
  }, [cheering])
}
