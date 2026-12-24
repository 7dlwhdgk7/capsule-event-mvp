// 화면 목록과 주소 — Implement_plan_B2B 1.3 (Task 1)

/** 누가 쓰는 화면인지. 볼러 화면과 직원·사장님 화면은 위쪽 막대 모양이 다르다 */
export type Area = 'bowler' | 'staff' | 'owner'

export type RouteInfo = {
  /** HashRouter 주소 (# 뒤 부분) */
  path: string
  title: string
  area: Area
}

export const ROUTES = {
  home: { path: '/', title: '카운터 첫 화면', area: 'bowler' },
  guide: { path: '/guide', title: '이벤트 안내', area: 'bowler' },
  join: { path: '/join', title: '미션 고르기', area: 'bowler' },
  draw: { path: '/draw', title: '캡슐 뽑기', area: 'bowler' },
  staff: { path: '/staff', title: '직원 화면', area: 'staff' },
  check: { path: '/staff/check', title: '성공 확인', area: 'staff' },
  prizes: { path: '/staff/prizes', title: '상품 지급', area: 'staff' },
  box: { path: '/owner/box', title: '상품 입력', area: 'owner' },
  missions: { path: '/owner/missions', title: '미션·기준 점수', area: 'owner' },
  open: { path: '/owner/open', title: '최종 확인과 이벤트 열기', area: 'owner' },
  round: { path: '/owner/round', title: '새 회차 열기', area: 'owner' },
} as const satisfies Record<string, RouteInfo>

/** 번호 하나를 여는 주소. 접수 대기면 접수, 볼링 중부터는 성공 확인이 열린다 */
export const checkPath = (no: number) => `${ROUTES.check.path}?no=${no}`
/** 번호 하나의 상품 지급을 여는 주소 */
export const prizesPath = (no: number) => `${ROUTES.prizes.path}?no=${no}`

export const ROUTE_LIST: RouteInfo[] = Object.values(ROUTES)
