import type { Mission } from '../domain/types'

/** 볼러에게 보일 미션의 뜻. 적지 않았거나 이름과 같으면 null (두 번 적지 않는다) */
export function meaningOf(m: Mission): string | null {
  const meaning = m.meaning.trim()
  return meaning !== '' && meaning !== m.name.trim() ? meaning : null
}
