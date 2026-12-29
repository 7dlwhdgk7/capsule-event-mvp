/**
 * 이 창이 쓰는 화면. 포스기처럼 볼러용과 운영자용을 따로 켜 둔다 [확정 2026-12-29].
 * 지금은 주소로 고르고(비밀번호 없음), 서버를 붙일 때 계정 로그인으로 바꾼다 (PRD_B2B B-17)
 */
export type Role = 'bowler' | 'operator'

export const ROLE_NAME: Record<Role, string> = { bowler: '볼러용', operator: '운영자용' }

/** 앱 주소 뒤에 붙여 어느 화면인지 정한다. 새로고침하거나 즐겨찾기로 열어도 그대로다 */
export const roleSearch = (role: Role) => `?screen=${role}`

/** 같은 화면을 두 창에 열지 못하게 하는 차례표의 이름 (storage/WindowGuard.tsx). 시연 도우미도 이것으로 앱이 열려 있는지 본다 */
export const lockName = (role: Role) => `bowling-capsule-b2b:${role}`

/** 주소에 적힌 화면. 없거나 모르는 값이면 null: 고르는 화면을 보여 준다 */
export function roleOf(search: string): Role | null {
  const value = new URLSearchParams(search).get('screen')
  return value === 'bowler' || value === 'operator' ? value : null
}
