import type { MouseEvent, ReactNode } from 'react'
import type { Grade } from '../domain/types'
import { Capsule } from './Capsule'
import { Lever } from './Lever'
import { MachineBody } from './MachineBody'
import { WinEffect } from './WinEffect'
import './gacha.css'

// 볼러 앱(app/src/effects)의 기계를 복사해 온 것에서 시작했고(Task 14), 그림은 2026-12-24에 바꿨다. 볼러 앱은 고치지 않는다.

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
 * 캡슐 기계 (B-07 연출). 기계 그림(MachineBody) 위에 누르는 레버와 나온 캡슐을 겹친 것.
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
        <MachineBody left={left} total={total} drop={run !== null && color !== null && !run.still ? { id: run.id, color } : null} />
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
