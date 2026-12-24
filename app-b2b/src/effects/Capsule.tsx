import { useId } from 'react'
import type { CSSProperties } from 'react'
import type { Grade } from '../domain/types'
import { Rays } from './WinEffect'
import './capsule.css'

/**
 * 나온 캡슐 한 개 (B-07). 아래쪽이 진한 색, 위쪽이 비치는 옅은 색이다 [제안]. 색은 다섯 가지 중 무작위라 열기 전까지 등급은 알 수 없다 [확정 2026-12-24].
 * 열기 시작하면 grade 를 받아 떨리다가 뚜껑이 뒤로 젖혀지고 안에서 등급 색 빛이 나온다. 걸리는 시간은 바깥의 --open.
 * 1등과 2등은 뒤에서 빛줄기가 돈다 (Task 16).
 * 자리와 크기는 닫힌 캡슐에 맞춘다. 열린 뚜껑은 그 밖으로 나온다
 */
export function Capsule({ color, grade = null }: { color: number; grade?: Grade | null }) {
  const paint = useId()
  const fill = (name: string) => `url(#${paint}${name})`
  const [cup, dark, soft] = ['', '-dark', '-soft'].map((shade) => `var(--capsule-${color}${shade})`)
  return (
    <div
      className="capsule-box"
      data-color={color}
      data-opening={grade !== null}
      data-grade={grade ?? undefined}
      style={grade === null ? undefined : ({ '--light': `var(--grade${grade})` } as CSSProperties)}
      aria-hidden="true"
    >
      {(grade === 1 || grade === 2) && <Rays />}
      <div className="capsule-light" />
      <svg className="capsule" viewBox="56 102 248 248">
        <defs>
          <linearGradient id={`${paint}cup`} x1="0" y1="0" x2="0.7" y2="1">
            <stop offset="0" stopColor={cup} />
            <stop offset="1" stopColor={dark} />
          </linearGradient>
          <linearGradient id={`${paint}lid`} x1="0" y1="0" x2="1" y2="0.8">
            <stop offset="0" stopColor="#fff" />
            <stop offset="1" stopColor={soft} />
          </linearGradient>
          <linearGradient id={`${paint}lining`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={cup} />
            <stop offset="1" stopColor={soft} />
          </linearGradient>
          <radialGradient id={`${paint}beam`}>
            <stop offset="0" stopColor="#fff" />
            <stop offset="0.34" stopColor="var(--glow)" stopOpacity="0.95" />
            <stop offset="1" stopColor="var(--glow)" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${paint}shade`}>
            <stop offset="0.72" stopColor="#1b2c6b" stopOpacity="0.5" />
            <stop offset="1" stopColor="#1b2c6b" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g className="capsule-shut">
          {/* 기계와 섞이지 않게 뒤에 까는 그늘 */}
          <circle className="capsule-shade" cx="180" cy="236" r="156" fill={fill('shade')} />
          <path className="capsule-top" d="M56 226A124 124 0 0 1 304 226A124 26 0 0 1 56 226Z" fill={fill('lid')} />
          <path d="M56 226A124 124 0 0 0 304 226A124 26 0 0 1 56 226Z" fill={fill('cup')} />
          {/* 쏟아진 캡슐에만 보이는 테두리 (tray.css) */}
          <circle className="capsule-rim" cx="180" cy="226" r="121" fill="none" />
          <path className="capsule-seam" d="M56 226A124 26 0 0 0 304 226" />
          {/* 열리기 전에 틈으로 새어 나오는 빛 */}
          <path className="capsule-leak" d="M56 226A124 26 0 0 0 304 226" />
          <ellipse cx="132" cy="158" rx="30" ry="17" transform="rotate(-36 132 158)" fill="#fff" opacity="0.95" />
          <path className="capsule-shine" d="M286 268A118 118 0 0 1 214 340" opacity="0.35" />
        </g>
        <g className="capsule-open">
          <g className="capsule-lid">
            <g transform="translate(4 30) rotate(38 236 118)">
              <path d="M118 118A118 118 0 0 1 354 118Z" fill={fill('lid')} />
              <ellipse cx="236" cy="118" rx="118" ry="64" fill={fill('lid')} />
              <ellipse cx="236" cy="120" rx="107" ry="56" fill={fill('lining')} />
              <path className="capsule-shine" d="M282 30Q318 50 332 88" opacity="0.85" />
            </g>
          </g>
          <path d="M56 252A124 122 0 0 0 304 252Z" fill={fill('cup')} />
          <ellipse cx="180" cy="252" rx="124" ry="36" fill={cup} />
          <ellipse cx="180" cy="254" rx="112" ry="29" fill={dark} />
          <ellipse className="capsule-beam" cx="180" cy="246" rx="104" ry="66" fill={fill('beam')} />
          {/* 빛이 안에서 나오는 것으로 보이게, 앞쪽 벽을 한 번 더 그린다 */}
          <path d="M56 252A124 36 0 0 0 304 252A124 122 0 0 1 56 252Z" fill={fill('cup')} />
          <path className="capsule-shine" d="M56 252A124 36 0 0 0 304 252" opacity="0.5" />
          <path className="capsule-shine" d="M80 304Q100 338 130 353" opacity="0.6" />
        </g>
      </svg>
    </div>
  )
}
