// 화면 목록과 주소 — 구현계획서 1.2 (Task 1)
// 화면 이름·흐름 단계는 계획서와 같게 유지한다.
import type { OpenStep } from './domain/progress'

export type RouteInfo = {
  /** HashRouter 주소 (# 뒤 부분) */
  path: string
  /** 화면 이름 */
  title: string
  /** 신규 유저 흐름 단계 (PRD 초기 MVP 기준), 해당 없으면 null */
  step: string | null
  /** 확인용 예시 주소 (주소에 :종류 같은 빈칸이 있을 때) */
  sample?: string
}

export const ROUTES = {
  home: { path: '/', title: '홈', step: '1' },
  eventDetail: { path: '/event/basic', title: '이벤트 상세', step: '2' },
  info: { path: '/info/:kind', title: '안내 페이지', step: null, sample: '/info/probability' },
  login: { path: '/login', title: '로그인 / 회원가입', step: '3' },
  pay: { path: '/event/basic/pay', title: '참여권 결제', step: '4' },
  apply: { path: '/event/basic/apply', title: '참여 신청', step: '5' },
  play: { path: '/event/basic/play', title: '볼링 진행 안내 · 경기 인증', step: '6~7' },
  result: { path: '/event/basic/result', title: '판정 결과 · 뽑기권 획득', step: '8' },
  draw: { path: '/draw', title: '캡슐 뽑기', step: '9' },
  my: { path: '/my', title: '마이페이지', step: '10' },
  shipping: { path: '/my/shipping', title: '상품 받기', step: '10' },
} as const satisfies Record<string, RouteInfo>

/** 당첨 이펙트 확인용 화면 (Task 18). 개발 서버에서만 열리고 화면 목록에는 넣지 않는다 */
export const EFFECT_PREVIEW_PATH = `${ROUTES.draw.path}/effects`

export type RouteKey = keyof typeof ROUTES

export const ROUTE_LIST: RouteInfo[] = Object.values(ROUTES)

/** 푸터 안내 링크 6개 (와이어프레임 순서). kind 는 안내 페이지 주소의 :kind */
export const INFO_LINKS = [
  { kind: 'terms', title: '이용약관' },
  { kind: 'policy', title: '운영정책' },
  { kind: 'privacy', title: '개인정보처리방침' },
  { kind: 'probability', title: '확률 안내' },
  { kind: 'shipping', title: '배송 안내' },
  { kind: 'support', title: '고객센터' },
] as const

export type InfoKind = (typeof INFO_LINKS)[number]['kind']

export function infoPath(kind: InfoKind): string {
  return ROUTES.info.path.replace(':kind', kind)
}

/** 진행 중인 참여의 남은 단계 화면 */
export function openStepPath({ step }: OpenStep): string {
  return ROUTES[step].path
}

// ── 로그인 뒤 돌아갈 화면 (Task 11) ───────────────────────────
// 로그인으로 보낼 때 "원래 가려던 화면"을 함께 넘기고, 로그인하면 그 화면으로 간다 [확정 — 와이어프레임].

/**
 * 로그인 화면으로 넘기는 값
 * - from: 로그인 뒤 갈 화면
 * - back: from이 바로 앞 방문 기록이다 (헤더의 "로그인"). 로그인하면 뒤로 돌아가서 같은 화면이 기록에 두 번 남지 않게 한다
 */
export type LoginState = { from: string; back?: true }

/** 로그인 뒤 갈 화면을 담아 로그인 화면으로 넘긴다 */
export function loginState(from: string, back = false): LoginState {
  return back ? { from, back } : { from }
}

/** 로그인 뒤 "뒤로 가기"로 돌아가면 되는지 (from이 안전한 앱 안 주소이고 바로 앞 기록일 때만) */
export function returnsBack(state: unknown): boolean {
  if (typeof state !== 'object' || state === null || (state as Partial<LoginState>).back !== true) return false
  return returnPath(state) === (state as LoginState).from
}

/**
 * 로그인 뒤 갈 화면. 앱 안의 주소가 아니거나 로그인 화면 자신이면 홈으로 간다.
 * (주소창에서 직접 열었거나, 저장된 값이 망가진 경우)
 */
export function returnPath(state: unknown): string {
  const from = typeof state === 'object' && state !== null ? (state as Partial<LoginState>).from : undefined
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//')) return ROUTES.home.path
  const pathname = from.split(/[?#]/)[0]
  if (pathname === ROUTES.login.path || pathname.startsWith(`${ROUTES.login.path}/`)) return ROUTES.home.path
  return from
}

// ── 판정 결과 화면으로 넘기는 값 (Task 14) ────────────────
/** 경기 인증에서 막 제출하고 넘어왔다: 뽑기권이 쌓이는 연출은 이때만 보여 준다. 어느 참여의 결과인지 함께 넘긴다 */
export type ResultState = { fresh: true; participationId: string }

/**
 * 이 참여의 결과를 막 제출하고 넘어왔는지 (다시 열었거나 주소창에서 열었으면 아니다).
 * 다른 탭을 따라 다른 결과로 바뀌었으면 그 결과는 막 넘어온 것이 아니다
 */
export function isFreshResult(state: unknown, participationId: string): boolean {
  if (typeof state !== 'object' || state === null) return false
  const s = state as Partial<ResultState>
  return s.fresh === true && s.participationId === participationId
}
