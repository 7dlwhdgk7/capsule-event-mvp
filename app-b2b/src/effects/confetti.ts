// 당첨 이펙트 조각들의 자리·크기·시간 (B-07 연출, Task 16). 볼러 앱에서 복사해 왔다. 움직이는 모습은 win.css.
// 등급이 높을수록 많고, 멀리 가고, 오래간다: 4등 반짝임 → 3등 반짝임 + 별 → 2등 작은 폭죽 → 1등 큰 폭죽 세 번 [확정 2026-12-22].
// 뽑을 때마다 같은 모양이지만 고르지 않게 흩어 놓아 규칙이 눈에 띄지 않는다.

import type { Grade } from '../domain/types'

/** 화면 가득 축하하는 등급 */
export const JACKPOT_GRADE: Grade = 1
/** 어두운 화면에 “대박!”이 떠 있는 시간. 그 뒤 상품 카드가 나온다 [확정 2026-12-22 약 1초]. win.css 의 --cheer 와 같아야 한다 */
export const CHEER_MS = 1000
/** “대박!”부터 마지막 폭죽이 끝날 때까지. 캡슐이 열린 때부터 재면 약 4초다 [확정 2026-12-22] */
export const JACKPOT_MS = CHEER_MS + 2200

export type Piece = {
  kind: 'twinkle' | 'star' | 'paper'
  /** 터지는 곳 (가운데가 0). 자리와 크기의 단위는 캡슐 지름, 큰 폭죽은 화면 크기 */
  from: readonly [x: number, y: number]
  /** 터진 곳에서 날아가는 거리 */
  to: readonly [x: number, y: number]
  /** 날아간 뒤 떨어지는 거리 */
  drop: number
  size: number
  /** 도는 각도 */
  turn: number
  /** 나타나는 때와 사라질 때까지의 시간 (ms) */
  delay: number
  life: number
  color: string
}

const LIFE = { twinkle: 600, star: 850, paper: 1200 } as const

/** 0~1 사이에서 고르지 않게 흩어지는 값. 같은 순서면 언제나 같다 */
function scatter(i: number, salt: number): number {
  const wave = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453
  return wave - Math.floor(wave)
}

const between = (from: number, to: number, at: number) => from + (to - from) * at

/** 가운데를 빙 둘러 퍼지는 조각들 */
function ring(
  kind: 'twinkle' | 'star',
  count: number,
  { near, far, size, start, last, colors }: { near: number; far: number; size: number; start: number; last: number; colors: string[] },
): Piece[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = ((i + scatter(i, 1) * 0.6) / count) * Math.PI * 2
    const reach = between(near, far, scatter(i, 2))
    return {
      kind,
      from: [0, 0],
      to: [Math.cos(angle) * reach, Math.sin(angle) * reach],
      drop: 0,
      size: size * between(0.75, 1.25, scatter(i, 3)),
      turn: between(-120, 120, scatter(i, 4)),
      delay: between(start, last, scatter(i, 5)),
      life: LIFE[kind],
      color: colors[i % colors.length],
    }
  })
}

/** 한 곳에서 위로 터져 색종이처럼 흩날리며 떨어지는 조각들. lean 만큼 옆으로 기운다 */
function pop(
  count: number,
  {
    from,
    lean = 0,
    spread,
    reach,
    drop,
    size,
    start,
    colors,
    salt = 0,
  }: {
    from: readonly [number, number]
    lean?: number
    spread: number
    reach: number
    drop: number
    size: number
    start: number
    colors: string[]
    salt?: number
  },
): Piece[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = lean + between(-spread, spread, (i + scatter(i, salt + 1)) / count)
    const far = reach * between(0.45, 1, scatter(i, salt + 2))
    return {
      kind: 'paper',
      from,
      to: [Math.sin(angle) * far, -Math.cos(angle) * far],
      drop: drop * between(0.7, 1.2, scatter(i, salt + 3)),
      size: size * between(0.8, 1.3, scatter(i, salt + 4)),
      turn: between(-540, 540, scatter(i, salt + 5)),
      delay: start + scatter(i, salt + 6) * 80,
      life: LIFE.paper,
      color: colors[i % colors.length],
    }
  })
}

/** 캡슐이 열린 때부터 재는, 캡슐 둘레의 이펙트. 1등은 화면 가득(JACKPOT_PIECES) 터진다 */
export const WIN_PIECES: Record<Grade, readonly Piece[]> = {
  4: ring('twinkle', 6, {
    near: 0.62,
    far: 0.85,
    size: 0.2,
    start: 150,
    last: 380,
    colors: ['var(--paper-gray)', 'var(--paper-gray-dark)'],
  }),
  3: [
    ...ring('twinkle', 8, {
      near: 0.6,
      far: 0.95,
      size: 0.22,
      start: 150,
      last: 500,
      colors: ['var(--paper-green)', 'var(--grade3)'],
    }),
    ...ring('star', 8, {
      near: 1,
      far: 1.35,
      size: 0.19,
      start: 200,
      last: 330,
      colors: ['var(--grade3)', 'var(--paper-green)'],
    }),
  ],
  2: [
    ...ring('twinkle', 6, {
      near: 0.7,
      far: 1.05,
      size: 0.22,
      start: 150,
      last: 700,
      // 파란 기계 앞에서도 보이게 진한 보라를 섞는다
      colors: ['var(--paper-violet)', 'var(--grade2-text)'],
    }),
    ...pop(22, {
      from: [0, 0],
      spread: 1.9,
      reach: 1.55,
      drop: 0.9,
      size: 0.1,
      start: 700,
      colors: ['var(--grade2)', 'var(--paper-violet)', 'var(--grade2-text)'],
    }),
  ],
  1: [],
}

/**
 * 한꺼번에 뽑았을 때의 이펙트. 칸을 꽉 채운 상품 카드의 이름을 가리지 않게, 반짝임은 카드 가장자리에, 별은 바로 바깥에 둔다.
 * 이 둘의 to 는 칸의 가운데가 0, 가장자리가 1이다. 폭죽은 카드 뒤에서 터지고, 마지막 캡슐이면 결과 화면으로 넘어가기 전에 끝나게 조금 이르다.
 */
export const TRAY_PIECES: Record<Grade, readonly Piece[]> = {
  4: WIN_PIECES[4].map(toEdge),
  3: WIN_PIECES[3].map(toEdge),
  2: WIN_PIECES[2].map(toEdge),
  1: [],
}

function toEdge(piece: Piece): Piece {
  if (piece.kind === 'paper') return { ...piece, delay: piece.delay - 300 }
  const [x, y] = piece.to
  const out = (piece.kind === 'star' ? 1.12 : 1.04) / Math.max(Math.abs(x), Math.abs(y))
  return { ...piece, to: [x * out, y * out] }
}

/** 어두워진 1초에 터지는 조각은 흰색과 금색, 다시 밝아진 뒤의 조각은 밝은 바탕에서도 보이는 색으로 */
const GOLD = ['var(--grade1)', 'var(--grade1-soft)', 'var(--surface)']
const FESTIVE = ['var(--grade1)', 'var(--paper-gold)', 'var(--paper-blue)', 'var(--grade1)', 'var(--capsule-1)', 'var(--capsule-2)', 'var(--capsule-4)', 'var(--capsule-5)']

/** 1등의 큰 폭죽 세 번: 가운데에서 “대박!”과 함께 → 상품 카드와 함께 양쪽 아래에서 → 다시 가운데에서 */
export const JACKPOT_PIECES: readonly Piece[] = [
  ...pop(28, { from: [0, 0], spread: Math.PI, reach: 0.62, drop: 0.45, size: 0.026, start: 280, colors: GOLD }),
  ...pop(14, { from: [-0.5, 0.55], lean: 0.45, spread: 0.5, reach: 1.15, drop: 0.7, size: 0.028, start: CHEER_MS + 20, colors: FESTIVE, salt: 10 }),
  ...pop(14, { from: [0.5, 0.55], lean: -0.45, spread: 0.5, reach: 1.15, drop: 0.7, size: 0.028, start: CHEER_MS + 80, colors: FESTIVE, salt: 20 }),
  ...pop(24, { from: [0, -0.1], spread: 2.2, reach: 0.75, drop: 0.65, size: 0.028, start: CHEER_MS + 850, colors: FESTIVE, salt: 30 }),
]

/** 조각이 모두 사라지는 때 (ms) */
export const endOf = (pieces: readonly Piece[]) => Math.max(0, ...pieces.map((p) => p.delay + p.life))
