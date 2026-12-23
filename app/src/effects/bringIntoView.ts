import { prefersReducedMotion } from './reducedMotion'

/** 가려져 있을 때만, 보일 만큼만 화면을 움직인다 */
export function bringIntoView(element?: Element | null) {
  element?.scrollIntoView?.({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
}
