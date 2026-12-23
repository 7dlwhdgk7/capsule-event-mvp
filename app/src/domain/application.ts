// 참여 신청 규칙 (F-04, Task 13) — 볼링장 이름과 참가 인원
// 볼링장은 원하는 곳 아무 곳이나 적는다: 서비스의 본질 [확정 2026-11-23].
// 이름은 꼭 적고 1~20자 [확정 2026-12-17]. 인원은 이벤트의 1~6명 [확정 2026-12-14].
import type { OpenEvent } from './types'

export const ALLEY_NAME_MAX = 20

/**
 * 고쳐야 하는 까닭
 * - empty: 아무것도 없음 (빈칸만 친 것도)
 * - long: 20자 넘음
 */
export type AlleyNameProblem = 'empty' | 'long'

export type AlleyNameCheck = { ok: true; alleyName: string } | { ok: false; problem: AlleyNameProblem; length: number }

/**
 * 보이지 않는 글자: 제어 글자, 서식 글자(폭 없는 빈칸·잇기 글자·숨은 하이픈 등),
 * 한글 채움 글자('\u3164' — 빈 닉네임을 만들 때 흔히 쓰는 글자), 빈 점자 칸.
 * 붙여 넣을 때 딸려 오거나, 이것만 넣어 빈 이름을 만들 수 있어서 지운다.
 */
const INVISIBLE = /[\p{Cc}\p{Cf}\u115F\u1160\u3164\uFFA0\u2800]/gu

/**
 * 입력한 볼링장 이름을 검사한다. 글자 종류는 자유(한글·영문·숫자·기호).
 * 앞뒤 빈칸은 지우고, 가운데 빈칸이 여러 개면 하나로 줄이고, 다른 기기에서 붙여 넣은 한글도 같은 모양으로 맞춘다.
 * 통과하면 저장할 이름을 돌려준다.
 */
export function checkAlleyName(input: string): AlleyNameCheck {
  // 탭·줄바꿈도 빈칸이므로 먼저 빈칸 하나로 바꾼다 (지우면 두 낱말이 붙는다). 보이지 않는 글자를 지운 뒤 한 번 더 줄인다
  const alleyName = input
    .normalize('NFC')
    .replace(/\s+/gu, ' ')
    .replace(INVISIBLE, '')
    .replace(/ {2,}/g, ' ')
    .trim()
  const length = Array.from(alleyName).length
  if (length === 0) return { ok: false, problem: 'empty', length }
  if (length > ALLEY_NAME_MAX) return { ok: false, problem: 'long', length }
  return { ok: true, alleyName }
}

/** 화면에 보일 고칠 방법 */
export function alleyNameMessage(check: Extract<AlleyNameCheck, { ok: false }>): string {
  switch (check.problem) {
    case 'empty':
      return '볼링장 이름을 적어 주세요.'
    case 'long':
      return `${ALLEY_NAME_MAX}자까지 쓸 수 있어요. 지금 ${check.length}자예요.`
  }
}

type Players = Pick<OpenEvent, 'minPlayers' | 'maxPlayers'>

/** 고를 수 있는 참가 인원 (나 포함): 기본 이벤트는 1~6명 */
export function headcountOptions({ minPlayers, maxPlayers }: Players): number[] {
  return Array.from({ length: maxPlayers - minPlayers + 1 }, (_, i) => minPlayers + i)
}

/** 이 이벤트에서 신청할 수 있는 인원인지 */
export function isHeadcount({ minPlayers, maxPlayers }: Players, headcount: number): boolean {
  return Number.isInteger(headcount) && headcount >= minPlayers && headcount <= maxPlayers
}
