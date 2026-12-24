import { useEffect, useState } from 'react'
import { PrizeCard } from '../src/components/PrizeCard'
import { ignoreHeldEnter } from '../src/components/press'
import { EXAMPLE_PRIZES } from '../src/data/examplePrizes'
import { GRADES, countAll, fullRemaining } from '../src/domain/capsule'
import type { DrawRecord, Grade } from '../src/domain/types'
import { randomCapsuleColor } from '../src/effects/capsuleColors'
import { CHEER_MS, JACKPOT_GRADE } from '../src/effects/confetti'
import { CAPSULE_OPEN_MS, GachaMachine } from '../src/effects/GachaMachine'
import { Jackpot } from '../src/effects/Jackpot'
import { prefersReducedMotion } from '../src/effects/reducedMotion'

const TOTAL = countAll(EXAMPLE_PRIZES, fullRemaining(EXAMPLE_PRIZES))

/** 저장하지 않는 보기용 기록 */
function sample(grade: Grade): DrawRecord {
  const prize = EXAMPLE_PRIZES.find((p) => p.grade === grade)!
  return { id: 'demo', entryNo: 1, prizeId: prize.id, prizeName: prize.name, grade, round: 1, drawnAt: '', givenAt: null }
}

/** 멈춘 캡슐이 열리는 때부터 보여 준다. 순서와 시간은 뽑기 화면과 같다 */
type Play = { id: number; grade: Grade; color: number; step: 'opening' | 'cheering' | 'shown' }

const opened = (grade: Grade) => (grade === JACKPOT_GRADE ? 'cheering' : 'shown')

/** 등급을 골라 그 등급의 당첨 이펙트를 본다 */
export function EffectViewer() {
  const [play, setPlay] = useState<Play | null>(null)
  const show = (grade: Grade) =>
    setPlay((prev) => ({
      id: (prev?.id ?? 0) + 1,
      grade,
      color: randomCapsuleColor(),
      step: prefersReducedMotion() ? opened(grade) : 'opening',
    }))

  useEffect(() => {
    const fromAddress = () => {
      const grade = GRADES.find((g) => location.hash === `#${g}`)
      if (grade !== undefined) show(grade)
    }
    fromAddress()
    window.addEventListener('hashchange', fromAddress)
    return () => window.removeEventListener('hashchange', fromAddress)
  }, [])

  useEffect(() => {
    if (play === null || play.step === 'shown') return
    const opening = play.step === 'opening'
    const timer = window.setTimeout(
      () => setPlay({ ...play, step: opening ? opened(play.grade) : 'shown' }),
      opening ? CAPSULE_OPEN_MS : CHEER_MS,
    )
    return () => window.clearTimeout(timer)
  }, [play])

  return (
    <div className="app-frame app-frame--stage">
      <header className="site-header">
        <p className="brand">시연 도우미</p>
        <nav className="work-nav" aria-label="화면 이동">
          <a href="./">장면 고르기</a>
        </nav>
      </header>
      <main className="app-main">
        <Stage play={play} onShow={show} />
      </main>
    </div>
  )
}

/** 뽑기 화면과 같은 기계와, 등급을 고르는 버튼 */
function Stage({ play, onShow }: { play: Play | null; onShow: (grade: Grade) => void }) {
  const shown = play?.step === 'shown'

  return (
    <div className="page-with-bar draw-page" data-cheering={play?.step === 'cheering'}>
      {play?.grade === JACKPOT_GRADE && play.step !== 'opening' && <Jackpot key={play.id} />}
      <div className="draw-head">
        <h1 className="page-title">당첨 이펙트 보기</h1>
      </div>
      <div className="draw-machine demo-machine">
        <p className="draw-hint draw-hint--machine">
          {play === null ? '아래에서 등급을 고르면 캡슐이 열려요.' : '보기용 화면이에요. 앱의 기록과 확률은 바뀌지 않아요.'}
        </p>
        <GachaMachine
          left={TOTAL}
          total={TOTAL}
          run={play && { id: String(play.id), color: play.color, still: true }}
          phase={play === null ? 'ready' : shown ? 'shown' : 'opening'}
          grade={play?.grade ?? null}
          disabled
          onPress={() => {}}
          onOpen={() => {}}
        >
          <div className="gacha-result" role="status">
            {shown && <PrizeCard draw={sample(play.grade)} order={1} />}
          </div>
        </GachaMachine>
      </div>
      <div className="action-bar draw-bar demo-grades">
        {GRADES.map((grade) => (
          <button key={grade} type="button" className="button button--line" onClick={() => onShow(grade)} onKeyDown={ignoreHeldEnter}>
            {grade}등
          </button>
        ))}
      </div>
    </div>
  )
}
