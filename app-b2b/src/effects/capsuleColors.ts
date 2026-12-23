/** 기계 캡슐의 색 수 (theme.css 의 --capsule-1 ~ 5). 등급을 미리 알 수 없게 등급과 상관없이 무작위로 쓴다 */
export const CAPSULE_COLORS = 5

/** 무작위 캡슐 색 (1부터) */
export const randomCapsuleColor = () => 1 + Math.floor(Math.random() * CAPSULE_COLORS)
