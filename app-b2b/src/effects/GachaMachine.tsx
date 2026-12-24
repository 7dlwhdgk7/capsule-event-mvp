import { memo } from 'react'
import type { CSSProperties, MouseEvent, ReactNode } from 'react'
import { ICONS_WHEN_FULL, MAX_ICONS, RADIUS, slot } from '../components/capsuleSlots'
import type { Grade } from '../domain/types'
import { Capsule } from './Capsule'
import { CAPSULE_COLORS } from './capsuleColors'
import { Lever } from './Lever'
import { WinEffect } from './WinEffect'
import './gacha.css'

// 볼러 앱(app/src/effects)의 기계를 복사해 왔다 (Task 14). 볼러 앱은 고치지 않는다.

/** 레버를 누른 때부터 캡슐이 가운데에 멈출 때까지 [확정 2026-12-22 약 2초]. gacha.css 의 시간들과 함께 바꾼다 */
export const CAPSULE_STOP_MS = 2000
/** 멈춘 캡슐을 누른 때부터 상품 카드(1등은 “대박!”)가 나올 때까지 [확정 2026-12-22 약 2초]. gacha.css 의 --open 과 함께 바꾼다 */
export const CAPSULE_OPEN_MS = 2000

/** 한 번 뽑는 연출. id가 바뀌면 처음부터 다시 움직인다 */
export type GachaRun = {
  id: string
  /** 가운데로 나오는 캡슐의 색. 남은 장수를 한꺼번에 뽑으면 캡슐들을 따로 보여 주므로 null */
  color: number | null
  /** 기기에서 동작 줄이기를 켰다: 떨어지는 모습 없이 캡슐이 바로 가운데에 있다 */
  still: boolean
}

/** 누르기 전 / 캡슐이 나오는 중 / 멈춰서 열기를 기다림 / 여는 중 / 상품 카드가 앞에 있음 */
export type GachaPhase = 'ready' | 'running' | 'waiting' | 'opening' | 'shown'

/**
 * 캡슐 기계 (B-07 연출). 캡슐통 아래에 레버와 배출구를 붙인 것.
 * 연출만 맡는다: 무엇이 나올지는 누른 순간 이미 정해져 저장돼 있다.
 */
export function GachaMachine({
  left,
  total,
  run,
  phase,
  grade,
  disabled,
  onPress,
  onOpen,
  children,
}: {
  /** 남은 캡슐과 처음 캡슐. 통이 채워진 정도 */
  left: number
  total: number
  run: GachaRun | null
  phase: GachaPhase
  /** 나온 상품의 등급. 열기 시작해야 빛의 색으로 드러난다 */
  grade: Grade | null
  /** 레버를 누를 수 없는 때 */
  disabled: boolean
  onPress: () => void
  /** 캡슐을 눌렀을 때. 멈춰서 기다릴 때만 연다(아닌 때에 누른 것은 받는 쪽이 거른다). 키보드와 화면 읽기 프로그램에는 화면의 '캡슐 열기' 버튼이 같은 일을 한다 */
  onOpen: () => void
  /** 기계 앞에 겹쳐 보여 주는 상품 카드 */
  children: ReactNode
}) {
  const color = run?.color ?? null
  // 열기 시작해야 드러나는 등급
  const opened = color !== null && (phase === 'opening' || phase === 'shown') ? grade : null
  const press = {
    onClick: onOpen,
    // 오래 누르면 태블릿은 '누름'을 알려 주지 않고, 윈도우 터치 PC는 메뉴를 띄운다. 어느 쪽이든 누른 것으로 친다
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault()
      onOpen()
    },
  }
  return (
    <div className={`gacha gacha--${phase}`}>
      <div className="gacha-machine" aria-hidden="true">
        <MachineBody left={left} total={total}>
          {run !== null && color !== null && !run.still && (
            // 안쪽 svg 는 테두리 밖을 잘라 보여 준다: 캡슐이 배출구 위에서 떨어져 들어오는 모습
            <svg x="100" y="186" width="36" height="52" viewBox="0 0 36 52">
              <g key={run.id} className="gacha-drop">
                <circle cx="18" cy="37" r="13" fill="var(--surface)" />
                <path d="M5 37a13 13 0 0 1 26 0z" fill={`var(--capsule-${color})`} />
              </g>
            </svg>
          )}
        </MachineBody>
        <Lever disabled={disabled} onPress={onPress} />
        {run !== null && color !== null && (
          <div key={run.id} className="gacha-capsule" {...press}>
            <div className="gacha-roll">
              <Capsule color={color} grade={opened} />
            </div>
          </div>
        )}
        {phase === 'waiting' && (
          <p className="gacha-tap" {...press}>
            눌러서 열기
          </p>
        )}
      </div>
      {/* key: 시연용 '이펙트 보기'에서 같은 등급을 이어서 골라도 처음부터 다시 나오게 */}
      {opened !== null && <WinEffect key={run?.id} grade={opened} />}
      {children}
    </div>
  )
}

/** 레버를 뺀 기계 그림: 캡슐통, 받침, 배출구. 대기 화면의 기계(WelcomeMachine)도 함께 쓴다 */
export function MachineBody({ left, total, children }: { left: number; total: number; children?: ReactNode }) {
  // 1개라도 남았으면 보이게 올림
  const icons = total > 0 ? Math.min(MAX_ICONS, Math.ceil((left * ICONS_WHEN_FULL) / total)) : 0
  return (
    <svg className="gacha-body" viewBox="0 0 150 256">
      <g className="gacha-glass">
        <rect className="jar-glass" x="6" y="20" width="138" height="146" rx="22" />
        <Balls count={icons} />
      </g>
      <rect className="jar-lid" x="22" y="6" width="106" height="16" rx="6" />
      <rect className="gacha-base" x="6" y="170" width="138" height="84" rx="14" />
      <rect className="gacha-outlet" x="100" y="186" width="36" height="52" rx="9" />
      {children}
    </svg>
  )
}

/** 통 안의 캡슐들 */
const Balls = memo(function Balls({ count }: { count: number }) {
  return Array.from({ length: count }, (_, i) => {
    const { x, y } = slot(i)
    const angle = i * 137.5
    const reach = 2.6 + (i % 3) * 1.1
    const hop = {
      '--hop-x': `${(Math.cos(angle) * reach).toFixed(1)}px`,
      '--hop-y': `${(-Math.abs(Math.sin(angle)) * reach).toFixed(1)}px`,
      '--hop-delay': `${(i % 5) * 40}ms`,
    } as CSSProperties
    return (
      <g key={i} transform={`translate(${x} ${y})`}>
        <g className="gacha-ball" style={hop}>
          <g transform={`rotate(${(i * 137) % 360})`}>
            <circle className="jar-capsule" r={RADIUS - 0.5} />
            <path d="M-8.5 0a8.5 8.5 0 0 1 17 0z" fill={`var(--capsule-${ballColor(i)})`} />
          </g>
        </g>
      </g>
    )
  })
})

/** 이웃한 캡슐끼리 같은 색이 뭉치지 않게 고르게 섞은 색 (1부터) */
function ballColor(i: number): number {
  return ((i * 3 + Math.floor(i / 4)) % CAPSULE_COLORS) + 1
}
