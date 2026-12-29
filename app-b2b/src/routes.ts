// 화면 목록과 주소 — Implement_plan_B2B 1.3 (Task 1)

import type { Role } from './role'

export type RouteInfo = {
  /** HashRouter 주소 (# 뒤 부분) */
  path: string
  title: string
  /** 어느 창에 있는 화면인지 */
  role: Role
}

export const ROUTES = {
  home: { path: '/', title: '카운터 첫 화면', role: 'bowler' },
  guide: { path: '/guide', title: '상품과 확률', role: 'bowler' },
  join: { path: '/join', title: '미션 고르기', role: 'bowler' },
  claim: { path: '/claim', title: '성공 인증', role: 'bowler' },
  draw: { path: '/draw', title: '캡슐 뽑기', role: 'bowler' },
  staff: { path: '/staff', title: '직원 화면', role: 'operator' },
  check: { path: '/staff/check', title: '성공 확인', role: 'operator' },
  prizes: { path: '/staff/prizes', title: '상품 지급', role: 'operator' },
  box: { path: '/owner/box', title: '상품 입력', role: 'operator' },
  missions: { path: '/owner/missions', title: '미션·달성 점수', role: 'operator' },
  open: { path: '/owner/open', title: '최종 확인과 이벤트 열기', role: 'operator' },
  round: { path: '/owner/round', title: '새 회차 열기', role: 'operator' },
} as const satisfies Record<string, RouteInfo>

/** 그 창을 켜면 처음 나오는 화면 */
export const homeOf = (role: Role): string => ROUTES[role === 'bowler' ? 'home' : 'staff'].path

/** 번호 하나를 여는 주소. 접수 대기면 접수, 볼링 중부터는 성공 확인이 열린다 */
export const checkPath = (no: number) => `${ROUTES.check.path}?no=${no}`
/** 뽑기 시작한 번호에 빠진 성공을 더하는 주소 */
export const missedPath = (no: number) => `${checkPath(no)}&add=1`
/** 번호 하나의 상품 지급을 여는 주소 */
export const prizesPath = (no: number) => `${ROUTES.prizes.path}?no=${no}`

export const ROUTE_LIST: RouteInfo[] = Object.values(ROUTES)
