import type { KeyboardEvent } from 'react'

/** 엔터를 누르고 있어도 한 번만 누른 것으로 친다 (화살표·Tab을 누르고 있는 것은 막지 않는다) */
export function pressOnce(e: KeyboardEvent) {
  if (e.repeat && e.key === 'Enter') e.preventDefault()
}
