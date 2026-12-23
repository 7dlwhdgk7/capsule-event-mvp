import { memo, useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { MAX_ICONS, RADIUS, slot } from '../components/capsuleSlots'
import type { Grade } from '../domain/types'
import { Capsule } from './Capsule'
import { bringIntoView } from './bringIntoView'
import { CAPSULE_COLORS } from './capsuleColors'
import { Lever } from './Lever'
import { WinEffect } from './WinEffect'
import './gacha.css'
import './swap.css'

/** 레버를 돌린 때부터 캡슐이 가운데에 멈출 때까지 [확정 2026-12-21 약 2초]. gacha.css 의 시간들과 함께 바꾼다 */
export const CAPSULE_STOP_MS = 2000
/** 캡슐을 누른 때부터 상품 카드가 나올 때까지 [확정 2026-12-21 약 2초]. gacha.css 의 --open 과 함께 바꾼다 */
export const CAPSULE_OPEN_MS = 2000
/** 새 회차: 지금 통이 빠지는 시간과 새 통이 들어와 멈추는 시간 [확정 2026-12-22 합쳐서 약 2초]. swap.css 의 --out, --in 과 함께 바꾼다 */
export const SWAP_OUT_MS = 800
export const SWAP_IN_MS = 1200

/** 한 번 뽑는 연출. id가 바뀌면 처음부터 다시 움직인다 */
export type GachaRun = {
  id: string
  /** 가운데로 나오는 캡슐의 색. 여러 장을 한 번에 뽑아 캡슐을 따로 보여 줄 때는 null */
  color: number | null
  by: 'lever' | 'button'
  /** 휴대폰에서 움직임 줄이기를 켰다: 떨어지는 모습 없이 캡슐이 바로 가운데에 있다 */
  still: boolean
}

/** 새 회차의 통으로 바꾸는 중 (F-13) */
export type JarSwap = {
  /** 빠지는 통에 남은 캡슐 수 */
  from: number
  /** 들어오는 통의 캡슐 수. 아직 빠지는 중이면 null */
  to: number | null
  /** 새 회차 */
  round: number
}

/** 돌리기 전 / 캡슐이 나오는 중 / 멈춰서 열기를 기다림 / 여는 중 / 상품 카드가 나옴 */
export type GachaPhase = 'ready' | 'running' | 'waiting' | 'opening' | 'shown'

/**
 * 캡슐 기계 (F-11 연출 1~3단계). 모양은 이벤트 상세의 캡슐통 아래에 레버와 배출구를 붙인 것 [확정 2026-12-21].
 * 연출만 맡는다: 무엇이 나올지는 레버를 돌린 순간 이미 정해져 저장돼 있다.
 */
export function GachaMachine({
  left,
  perIcon,
  run,
  phase,
  grade,
  disabled,
  swap = null,
  onTurn,
  onOpen,
  children,
}: {
  left: number
  /** 그림 속 캡슐 1개가 나타내는 실제 캡슐 수 */
  perIcon: number
  run: GachaRun | null
  phase: GachaPhase
  /** 나온 상품의 등급. 열기 시작해야 빛 색으로 드러난다 [확정 2026-12-21] */
  grade: Grade | null
  /** 레버를 돌릴 수 없는 때 */
  disabled: boolean
  swap?: JarSwap | null
  /** 손가락으로 레버를 한 바퀴 돌렸을 때 */
  onTurn: () => void
  /** 멈춘 캡슐을 눌렀을 때. 키보드·화면 읽기 프로그램에는 화면의 "캡슐 열기" 버튼이 같은 일을 한다 */
  onOpen: () => void
  /** 기계 앞에 겹쳐 보여 주는 결과 카드 */
  children: ReactNode
}) {
  const [step, setStep] = useState(0)
  const running = phase === 'running' && run !== null
  const color = phase === 'ready' || run === null ? null : run.color
  // 열기 시작해야 드러나는 등급
  const opened = run !== null && (phase === 'opening' || phase === 'shown') ? grade : null
  const machine = useRef<HTMLDivElement>(null)
  // 긴 캡슐 목록을 내려 보다가 새 회차를 시작해도 통이 바뀌는 모습이 보이게
  const swapping = swap !== null
  useEffect(() => {
    if (swapping) bringIntoView(machine.current)
  }, [swapping])
  const icons = (capsules: number) => Math.min(MAX_ICONS, Math.ceil(capsules / perIcon))
  return (
    <div className={`gacha gacha--${phase}`}>
      {/* 돌리는 방법에 따라 레버가 혼자 도는지만 다르다 */}
      <div ref={machine} className="gacha-machine" data-by={running ? run.by : undefined} aria-hidden="true">
        <svg className="gacha-body" viewBox="0 0 150 256">
          {!swapping && <Jar count={icons(left)} jolt={step % 2 === 1} />}
          <rect className="gacha-base" x="6" y="170" width="138" height="84" rx="14" />
          <rect className="gacha-outlet" x="100" y="186" width="36" height="52" rx="9" />
          {run !== null && color !== null && !run.still && (
            // 안쪽 svg 는 테두리 밖을 잘라 보여 준다: 캡슐이 배출구 위에서 떨어져 들어오는 모습
            <svg x="100" y="186" width="36" height="52" viewBox="0 0 36 52">
              <g key={run.id} className="gacha-drop">
                <circle cx="18" cy="37" r="13" fill="var(--surface)" />
                <path d="M5 37a13 13 0 0 1 26 0z" fill={`var(--capsule-${color})`} />
              </g>
            </svg>
          )}
        </svg>
        {swap && (
          <>
            <div className="swap-out">
              <svg className="gacha-body" viewBox="0 0 150 256">
                <Jar count={icons(swap.from)} jolt={false} />
              </svg>
            </div>
            {swap.to !== null && (
              <div className="swap-in">
                <svg className="gacha-body" viewBox="0 0 150 256">
                  <Jar count={icons(swap.to)} jolt={false} />
                </svg>
                <p className="swap-round">제{swap.round}회차</p>
              </div>
            )}
          </>
        )}
        <Lever disabled={disabled} onTurn={onTurn} onClickStep={setStep} />
        {/* 카드가 나온 뒤에도 남겨 둔다: 갈라지며 나온 빛이 카드 뒤에서 천천히 사라진다 */}
        {run !== null && color !== null && (
          <div key={run.id} className="gacha-capsule" onClick={phase === 'waiting' ? onOpen : undefined}>
            <div className="gacha-roll">
              <Capsule color={color} grade={opened} />
            </div>
          </div>
        )}
        {phase === 'waiting' && (
          <p className="gacha-tap" onClick={onOpen}>
            눌러서 열기
          </p>
        )}
      </div>
      {/* 상품 카드 뒤에서 터져 나와 상품 이름을 가리지 않는다 */}
      {opened !== null && <WinEffect key={run?.id} grade={opened} />}
      {children}
    </div>
  )
}

/** 받침 위의 캡슐통: 유리, 안의 캡슐들, 뚜껑 */
function Jar({ count, jolt }: { count: number; jolt: boolean }) {
  return (
    <>
      <g className="gacha-glass">
        <rect className="jar-glass" x="6" y="20" width="138" height="146" rx="22" />
        <Balls count={count} jolt={jolt} />
      </g>
      <rect className="jar-lid" x="22" y="6" width="106" height="16" rx="6" />
    </>
  )
}

/** 통 안의 캡슐들. 레버가 딸깍할 때마다(jolt) 조금씩 들썩인다 */
const Balls = memo(function Balls({ count, jolt }: { count: number; jolt: boolean }) {
  return (
    <g className="gacha-balls" data-jolt={jolt}>
      {Array.from({ length: count }, (_, i) => {
        const { x, y } = slot(i)
        const angle = i * 137.5
        const reach = 1.6 + (i % 3) * 0.7
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            <g
              className="gacha-ball"
              style={
                {
                  '--hop-x': `${(Math.cos(angle) * reach).toFixed(1)}px`,
                  '--hop-y': `${(-Math.abs(Math.sin(angle)) * reach).toFixed(1)}px`,
                  '--hop-delay': `${(i % 5) * 40}ms`,
                } as CSSProperties
              }
            >
              <g transform={`rotate(${(i * 137) % 360})`}>
                <circle className="jar-capsule" r={RADIUS - 0.5} />
                <path d="M-8.5 0a8.5 8.5 0 0 1 17 0z" fill={`var(--capsule-${ballColor(i)})`} />
              </g>
            </g>
          </g>
        )
      })}
    </g>
  )
})

/** 이웃한 캡슐끼리 같은 색이 뭉치지 않게 고르게 섞은 색 (1부터) */
function ballColor(i: number): number {
  return ((i * 3 + Math.floor(i / 4)) % CAPSULE_COLORS) + 1
}
