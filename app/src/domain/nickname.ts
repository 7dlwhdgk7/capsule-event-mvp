// 닉네임 규칙 (F-03, Task 11) — 한글·영문·숫자 2~10자 [확정 2026-12-17]
// 체험판은 닉네임만 넣으면 로그인된다. 닉네임은 이 기기에만 저장해서 다른 사람과 겹치는지는 알 수 없다.

export const NICKNAME_MIN = 2
export const NICKNAME_MAX = 10

/**
 * 고쳐야 하는 까닭
 * - empty: 아무것도 없음
 * - chars: 한글·영문·숫자가 아닌 글자 (빈칸, 기호, 그림 문자 등)
 * - incomplete: 'ㅋ'처럼 자음·모음만 따로 쓴 글자 (입력하는 중에도 잠깐 생긴다)
 * - short / long: 글자 수가 2~10자 밖
 */
export type NicknameProblem = 'empty' | 'chars' | 'incomplete' | 'short' | 'long'

export type NicknameCheck = { ok: true; nickname: string } | { ok: false; problem: NicknameProblem; length: number }

/** 완성된 한글, 영문, 숫자 */
const ALLOWED = /^[가-힣A-Za-z0-9]$/u
/** 따로 쓴 자음·모음 (호환용 자모와 조합용 자모) */
const JAMO = /^[\u3131-\u318E\u1100-\u11FF\uA960-\uA97F\uD7B0-\uD7FF]$/u

/**
 * 입력한 닉네임을 검사한다. 앞뒤 빈칸은 지우고, 다른 기기에서 붙여 넣은 한글도 같은 모양으로 맞춘다.
 * 통과하면 저장할 닉네임을 돌려준다.
 */
export function checkNickname(input: string): NicknameCheck {
  const nickname = input.normalize('NFC').trim()
  const letters = Array.from(nickname)
  const length = letters.length

  if (length === 0) return { ok: false, problem: 'empty', length }
  // 쓸 수 없는 글자를 먼저 알린다: 길이를 맞춰도 고쳐지지 않으니까
  if (letters.some((ch) => !ALLOWED.test(ch) && !JAMO.test(ch))) return { ok: false, problem: 'chars', length }
  // 10자 넘김은 자음·모음 검사보다 먼저: 11자째부터 한 글자씩 칠 때마다 경고가 꺼졌다 켜지지 않게
  if (length > NICKNAME_MAX) return { ok: false, problem: 'long', length }
  if (letters.some((ch) => JAMO.test(ch))) return { ok: false, problem: 'incomplete', length }
  if (length < NICKNAME_MIN) return { ok: false, problem: 'short', length }
  return { ok: true, nickname }
}

/** 화면에 보일 고칠 방법 */
export function nicknameMessage(check: Extract<NicknameCheck, { ok: false }>): string {
  switch (check.problem) {
    case 'empty':
      return '닉네임을 입력해 주세요.'
    case 'chars':
      return '한글, 영문, 숫자만 쓸 수 있어요. 빈칸과 기호는 빼 주세요.'
    case 'incomplete':
      return "'ㅋ'처럼 자음이나 모음만 있는 글자는 쓸 수 없어요."
    case 'short':
      return `${NICKNAME_MIN}자 이상 입력해 주세요.`
    case 'long':
      return `${NICKNAME_MAX}자까지 쓸 수 있어요. 지금 ${check.length}자예요.`
  }
}

/**
 * 고칠 방법을 바로 보여 줄지.
 * 빈칸·기호와 너무 긴 것은 바로 알린다. 짧은 것과 자음·모음만 쓴 것은 입력하는 중에도 생기므로
 * 칸을 벗어난 뒤에만 알린다. 비어 있을 때는 알리지 않는다 (아래 버튼이 눌리지 않는 것으로 충분).
 */
export function showNicknameProblem(check: NicknameCheck, leftField: boolean): boolean {
  if (check.ok || check.problem === 'empty') return false
  if (check.problem === 'chars' || check.problem === 'long') return true
  return leftField
}
