import type { Mission } from '../domain/types'

/** 화면에 적는 미션 이름. 사장님이 이름을 비워 두었으면 그렇다고 적는다 */
export const nameOf = (m: Mission): string => m.name.trim() || '이름 없는 미션'

/** 볼러에게 보일 미션의 뜻. 적지 않았거나 이름과 같으면 null (두 번 적지 않는다) */
export function meaningOf(m: Mission): string | null {
  const meaning = m.meaning.trim()
  return meaning !== '' && meaning !== m.name.trim() ? meaning : null
}
