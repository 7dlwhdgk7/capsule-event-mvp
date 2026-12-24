import { memo, useId } from 'react'
import type { CSSProperties } from 'react'
import { CAPSULE_COLORS } from './capsuleColors'

// 비스듬히 본 캡슐 기계 그림 [확정 2026-12-24]. 사진 파일 없이 여기서 모두 그린다.
// 자리는 상자처럼 생각한다: x 는 앞면의 가로, z 는 깊이, y 는 바닥에서의 높이. 모든 숫자의 단위는 그림(400×492) 안의 길이다.

type Point = readonly [x: number, y: number]

/** 앞면의 너비와 기계의 깊이 */
const WIDTH = 190
const DEPTH = 150
/** 앞면에 붙은 것(레버, 배출구)을 앞면과 같은 기울기로 */
const ON_FRONT = 'matrix(0.98 0.17 0 1'
/** 통의 바닥과 천장 높이 */
const FLOOR = 148
const CEILING = 326

const at = (x: number, z: number, y: number): Point => [58 + 0.98 * x + 0.7 * z, 396 + 0.17 * x - 0.31 * z - y]
const text = ([x, y]: Point) => `${x.toFixed(1)},${y.toFixed(1)}`
const line = (...points: Point[]) => `M${points.map(text).join('L')}`

const [OUTLET_X, OUTLET_Y] = at(143, 0, 74)

/** 모서리가 둥근 면 하나 */
function Face({ points, fill, round }: { points: Point[]; fill: string; round: number }) {
  return (
    <polygon points={points.map(text).join(' ')} fill={fill} stroke={fill} strokeWidth={round} strokeLinejoin="round" />
  )
}

/** 상자 하나의 보이는 면들. grow 만큼 기계보다 넓다 */
function Slab({
  grow = 0,
  from,
  to,
  front,
  side,
  top,
  round,
}: {
  grow?: number
  from: number
  to: number
  front: string
  side: string
  top?: string
  round: number
}) {
  const [left, right, near, far] = [-grow, WIDTH + grow, -grow, DEPTH + grow]
  return (
    <>
      <Face fill={side} round={round} points={[at(right, near, from), at(right, far, from), at(right, far, to), at(right, near, to)]} />
      <Face fill={front} round={round} points={[at(left, near, from), at(right, near, from), at(right, near, to), at(left, near, to)]} />
      {top && <Face fill={top} round={round} points={[at(left, near, to), at(right, near, to), at(right, far, to), at(left, far, to)]} />}
    </>
  )
}

/** 통 안의 캡슐 반지름 */
const RADIUS = 27
/** 층마다 가로 몇 개, 깊이 몇 개. 모두 합친 것이 가득 찬 통이다 */
const LAYERS = [
  [4, 3],
  [4, 3],
  [3, 2],
] as const

/** 통 안의 자리. order: 적게 남으면 순서가 앞인 자리만 채운다. 아래층부터, 한쪽에 몰리지 않게. 배열은 그리는 차례(뒤에서 앞으로)다 */
const SLOTS = LAYERS.flatMap(([across, deep], layer) =>
  Array.from({ length: across * deep }, (_, i) => {
    const [column, row] = [Math.floor(i / deep), i % deep]
    const below = LAYERS.slice(0, layer).reduce((sum, [a, d]) => sum + a * d, 0)
    // 줄을 맞춰 세운 것처럼 보이지 않게 조금씩 흩는다
    const loose = (n: number) => ((((column * 31 + row * 17 + layer * 13) * n) % 11) - 5) * 0.9
    const z = 22 + row * 46 + layer * 9 + loose(5)
    const y = FLOOR + 10 + layer * 38 + loose(7)
    return { n: below + i, order: below + ((i * 5) % (across * deep)), z, y, spot: at(24 + column * 47 + layer * 8 + loose(3), z, y) }
  }),
).sort((a, b) => b.z - a.z || a.y - b.y)
/** 가득 찬 통에 그릴 캡슐 수. 처음 합계가 몇 개든 이만큼으로 늘리거나 줄여 그린다 */
const BALLS_WHEN_FULL = SLOTS.length

/** 작은 캡슐 하나: 반은 색, 반은 흰색. 색과 빛은 바깥의 Paints 에서 */
function Ball({ paint, r, color, turn }: { paint: string; r: number; color: number; turn: number }) {
  const flat = r * 0.32
  return (
    <>
      <g transform={`rotate(${turn})`}>
        <circle r={r} fill={`url(#${paint}white)`} />
        <path d={`M${-r} 0A${r} ${r} 0 0 1 ${r} 0A${r} ${flat} 0 0 1 ${-r} 0Z`} fill={`url(#${paint}color${color})`} />
        <path d={`M${-r} 0A${r} ${flat} 0 0 0 ${r} 0`} fill="none" stroke="#0a1a55" strokeOpacity="0.22" strokeWidth={r * 0.05} />
      </g>
      <circle r={r} fill={`url(#${paint}round)`} />
      <ellipse rx={r * 0.24} ry={r * 0.15} transform={`translate(${-r * 0.34} ${-r * 0.46}) rotate(-32)`} fill="#fff" opacity="0.85" />
    </>
  )
}

/** 통 안의 캡슐들 */
const Balls = memo(function Balls({ count, paint }: { count: number; paint: string }) {
  return SLOTS.filter(({ order }) => order < count).map(({ n, spot }) => (
    <g key={n} transform={`translate(${text(spot)})`}>
      <g
        className="gacha-ball"
        style={
          {
            '--hop-x': `${((n * 7) % 9) - 4}px`,
            '--hop-y': `${-3 - ((n * 5) % 7)}px`,
            '--hop-delay': `${(n % 5) * 40}ms`,
          } as CSSProperties
        }
      >
        {/* 이웃한 캡슐끼리 같은 색이 뭉치지 않게 고르게 섞는다 */}
        <Ball paint={paint} r={RADIUS} color={((n * 3 + 1) % CAPSULE_COLORS) + 1} turn={(n * 67 + 15) % 360} />
      </g>
    </g>
  ))
})

/** 레버를 뺀 기계 그림: 캡슐통, 몸통, 배출구. 대기 화면의 기계(WelcomeMachine)도 함께 쓴다. drop: 배출구로 떨어지는 캡슐 */
export function MachineBody({ left, total, drop }: { left: number; total: number; drop?: { id: string; color: number } | null }) {
  const paint = useId()
  const fill = (name: string) => `url(#${paint}${name})`
  // 1개라도 남았으면 보이게 올림
  const balls = total > 0 ? Math.min(BALLS_WHEN_FULL, Math.ceil((left * BALLS_WHEN_FULL) / total)) : 0
  const [topX, topY] = at(0, 0, CEILING)
  const [lowX, lowY] = at(0, 0, FLOOR)
  const corner = [at(WIDTH, 0, FLOOR), at(WIDTH, DEPTH, FLOOR), at(WIDTH, DEPTH, CEILING), at(WIDTH, 0, CEILING)] as const

  return (
    <svg className="gacha-body" viewBox="0 -22 400 492">
      <Paints id={paint} />
      <ellipse cx="208" cy="430" rx="190" ry="34" fill={fill('ground')} />
      <Slab grow={8} from={0} to={20} front={fill('base')} side={fill('baseSide')} top={fill('base')} round={12} />
      {/* 유리 너머로 보이는 뒷면 */}
      <Face fill={fill('back')} round={6} points={[at(0, DEPTH, 130), at(WIDTH, DEPTH, 130), at(WIDTH, DEPTH, 330), at(0, DEPTH, 330)]} />
      <Face
        fill={fill('side')}
        round={6}
        points={[at(WIDTH, DEPTH - 20, 130), at(WIDTH, DEPTH, 130), at(WIDTH, DEPTH, 330), at(WIDTH, DEPTH - 20, 330)]}
      />
      {/* 캡슐이 앞으로 나오면 흐려지는 것은 유리통뿐이다. 뚜껑, 몸통, 레버는 그대로 또렷하다 */}
      <g className="gacha-glass">
        <Balls count={balls} paint={paint} />
        <path
          d={`M${topX} ${topY}C${topX - 44} ${topY + 24} ${lowX - 44} ${lowY - 22} ${lowX} ${lowY}L${corner.map(text).join('L')}Z`}
          fill={fill('glass')}
          stroke="#5f86d8"
          strokeOpacity="0.6"
          strokeWidth="1.5"
        />
      </g>
      {/* 뚜껑 아래로 지는 그늘 */}
      <path
        d={`${line(at(0, 0, CEILING), at(WIDTH, 0, CEILING), at(WIDTH, DEPTH, CEILING), at(WIDTH, DEPTH, 306), at(WIDTH, 0, 306), at(-14, 0, 306))}Z`}
        fill="#1b2c6b"
        opacity="0.16"
      />
      {/* 유리에 비친 빛 */}
      <path
        d={`M${topX - 17} ${topY + 38}C${topX - 29} ${topY + 70} ${topX - 29} ${topY + 92} ${topX - 22} ${topY + 118}`}
        fill="none"
        stroke="#fff"
        strokeOpacity="0.9"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path d={line(at(WIDTH, 4, 160), at(WIDTH, 4, 300))} stroke="#fff" strokeOpacity="0.4" strokeWidth="3" strokeLinecap="round" />
      <Slab from={26} to={144} front={fill('front')} side={fill('side')} round={14} />
      <path
        d={line(at(0, -5, FLOOR), at(WIDTH, -5, FLOOR), at(WIDTH + 3, DEPTH, FLOOR))}
        fill="none"
        stroke="#cfe1ff"
        strokeOpacity="0.9"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g transform={`${ON_FRONT} ${OUTLET_X} ${OUTLET_Y})`}>
        <rect x="-32" y="-36" width="64" height="72" rx="13" fill="#2a54e4" />
        <rect x="-24" y="-28" width="48" height="60" rx="8" fill="#0f226f" />
        {drop && (
          // 안쪽 svg 는 테두리 밖을 잘라 보여 준다: 캡슐이 배출구 위에서 떨어져 들어오는 모습
          <svg x="-24" y="-28" width="48" height="60" viewBox="-24 -28 48 60">
            <g key={drop.id} className="gacha-drop">
              <g transform="translate(0 7)">
                <Ball paint={paint} r={18} color={drop.color} turn={180} />
              </g>
            </g>
          </svg>
        )}
        <path d="M-24 14L24 8V24Q24 32 16 32H-16Q-24 32 -24 24Z" fill="#3f6df2" />
      </g>
      <Slab grow={8} from={330} to={356} front={fill('front')} side={fill('side')} top={fill('top')} round={14} />
      <path
        d={line(at(-6, -8, 357), at(WIDTH + 6, -8, 357), at(WIDTH + 8, DEPTH, 357))}
        fill="none"
        stroke="#fff"
        strokeOpacity="0.55"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** 위에서 아래로(slant 면 왼쪽 위에서 오른쪽 아래로) 바뀌는 색 */
const SHADES = [
  { name: 'front', from: '#8db8ff', to: '#5f97f6' },
  { name: 'side', from: '#5c93f3', to: '#3c72e0' },
  { name: 'top', from: '#aecbff', to: '#86b1ff', slant: true },
  { name: 'base', from: '#3a64f0', to: '#2347d2' },
  { name: 'baseSide', from: '#2547cf', to: '#18349f' },
  { name: 'back', from: '#2c5fdd', to: '#4b84f2' },
  { name: 'white', from: '#ffffff', to: '#d5dff5', slant: true },
]

/** 기계와 캡슐에 칠하는 색들. id 가 앞에 붙어, 기계가 한 화면에 둘이어도 섞이지 않는다 */
const Paints = memo(function Paints({ id }: { id: string }) {
  return (
    <defs>
      {SHADES.map(({ name, from, to, slant }) => (
        <linearGradient key={name} id={id + name} x1="0" y1="0" x2={slant ? 1 : 0} y2="1">
          <stop offset="0" stopColor={from} />
          <stop offset="1" stopColor={to} />
        </linearGradient>
      ))}
      {/* 캡슐 색. 앞뒤로 반씩 더 길게 잡아, 보이는 곳에는 가장 옅은 색과 진한 색이 반씩만 섞인다 */}
      {Array.from({ length: CAPSULE_COLORS }, (_, i) => i + 1).map((color) => (
        <linearGradient key={color} id={`${id}color${color}`} x1="-0.5" y1="-0.5" x2="1.5" y2="1.5">
          <stop offset="0" stopColor={`var(--capsule-${color}-soft)`} />
          <stop offset="0.5" stopColor={`var(--capsule-${color})`} />
          <stop offset="1" stopColor={`var(--capsule-${color}-dark)`} />
        </linearGradient>
      ))}
      {/* 공처럼 둥글어 보이게 하는 빛과 그늘 */}
      <radialGradient id={`${id}round`} cx="0.36" cy="0.28" r="0.78">
        <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
        <stop offset="0.35" stopColor="#fff" stopOpacity="0" />
        <stop offset="0.68" stopColor="#0a1a55" stopOpacity="0.06" />
        <stop offset="1" stopColor="#0a1a55" stopOpacity="0.5" />
      </radialGradient>
      <linearGradient id={`${id}glass`}>
        <stop offset="0" stopColor="#4f7fe6" stopOpacity="0.3" />
        <stop offset="0.16" stopColor="#4f7fe6" stopOpacity="0.12" />
        <stop offset="0.7" stopColor="#4f7fe6" stopOpacity="0.02" />
        <stop offset="1" stopColor="#4f7fe6" stopOpacity="0.12" />
      </linearGradient>
      <radialGradient id={`${id}ground`}>
        <stop offset="0" stopColor="#0b1b55" stopOpacity="0.24" />
        <stop offset="1" stopColor="#0b1b55" stopOpacity="0" />
      </radialGradient>
    </defs>
  )
})
