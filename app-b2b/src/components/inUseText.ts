import type { InUse } from '../storage/inUse'

/** 뽑기를 시작할 수 없는 까닭과 시작할 수 있는 때 */
export type Wait = { why: string; when: string }

/** 볼러용 화면을 다른 팀이 쓰고 있어 기다려야 하는 까닭 [확정 2026-12-29]. 비어 있으면 null */
export function inUseText(inUse: InUse | null): Wait | null {
  switch (inUse?.at) {
    case 'choosing':
      return { why: '볼러용 화면에서 다른 팀이 고르는 중이라', when: '볼러용 화면이 비면' }
    case 'number':
      return { why: `볼러용 화면에 ${inUse.no}번이 떠 있어`, when: `${inUse.no}번을 접수한 뒤에` }
    case 'claim':
      return { why: `볼러용 화면에서 ${inUse.no}번이 인증을 기다리고 있어`, when: `${inUse.no}번이 끝난 뒤에` }
    case 'opening':
      return { why: `${inUse.no}번이 캡슐을 여는 중이라`, when: '다 연 뒤에' }
    default:
      return null
  }
}
