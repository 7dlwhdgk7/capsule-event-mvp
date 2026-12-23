// 닉네임 규칙 (Task 11): 한글·영문·숫자 2~10자 [확정 2026-12-17]
import { describe, expect, it } from 'vitest'
import { checkNickname, nicknameMessage, showNicknameProblem } from './nickname'
import type { NicknameCheck } from './nickname'

const problem = (input: string) => {
  const check = checkNickname(input)
  return check.ok ? null : check.problem
}

describe('닉네임 검사', () => {
  it.each([
    ['회원1', '회원1'],
    ['회원2', '회원2'],
    ['ab', 'ab'],
    ['Bowler99', 'Bowler99'],
    ['가나다라마바사아자차', '가나다라마바사아자차'], // 10자
    ['  회원1  ', '회원1'], // 앞뒤 빈칸은 지운다
    ['\t회원1\n', '회원1'],
  ])('"%s" → "%s"로 저장', (input, saved) => {
    expect(checkNickname(input)).toEqual({ ok: true, nickname: saved })
  })

  it('다른 기기에서 붙여 넣은, 자음·모음이 나뉘어 저장된 한글도 같은 닉네임이 된다', () => {
    const split = '회원1'.normalize('NFD')
    expect(split).not.toBe('회원1')
    expect(checkNickname(split)).toEqual({ ok: true, nickname: '회원1' })
  })

  it.each([
    ['', 'empty'],
    ['   ', 'empty'],
    ['회', 'short'],
    ['a', 'short'],
    ['가나다라마바사아자차카', 'long'], // 11자
    ['가나다라마바사아자차낙ㄷ', 'long'], // 11자를 넘겨 치는 중이어도 "너무 길다"가 먼저
    ['회원 1', 'chars'], // 중간 빈칸
    ['회원!', 'chars'],
    ['회원_1', 'chars'],
    ['회원😀', 'chars'],
    ['ｈｉ', 'chars'], // 전각 영문
    ['ㅋㅋ', 'incomplete'],
    ['회원ㅇ', 'incomplete'], // 입력하는 중
    ['ㅎ', 'incomplete'],
  ])('"%s" → %s', (input, why) => {
    expect(problem(input)).toBe(why)
  })

  it('쓸 수 없는 글자가 있으면 길이보다 먼저 알린다', () => {
    expect(problem('!')).toBe('chars')
    expect(problem('가나다라마바사아자차 카')).toBe('chars')
    expect(problem('ㅋ!')).toBe('chars')
  })

  it('글자 수는 그림 문자 하나도 한 글자로 센다', () => {
    expect(checkNickname('가나다라마바사아자차카')).toMatchObject({ length: 11 })
    expect(checkNickname('😀😀')).toMatchObject({ problem: 'chars', length: 2 })
  })
})

describe('고칠 방법 안내', () => {
  const fail = (input: string) => checkNickname(input) as Extract<NicknameCheck, { ok: false }>

  it('까닭마다 고칠 방법을 말한다', () => {
    expect(nicknameMessage(fail(''))).toBe('닉네임을 입력해 주세요.')
    expect(nicknameMessage(fail('회원 1'))).toBe('한글, 영문, 숫자만 쓸 수 있어요. 빈칸과 기호는 빼 주세요.')
    expect(nicknameMessage(fail('ㅋㅋ'))).toBe("'ㅋ'처럼 자음이나 모음만 있는 글자는 쓸 수 없어요.")
    expect(nicknameMessage(fail('회'))).toBe('2자 이상 입력해 주세요.')
    expect(nicknameMessage(fail('가나다라마바사아자차카나'))).toBe('10자까지 쓸 수 있어요. 지금 12자예요.')
  })

  it.each<[string, boolean, boolean]>([
    ['회원1', false, false],
    ['회원1', true, false],
    ['', true, false], // 비어 있으면 알리지 않는다
    ['회원 1', false, true], // 빈칸·기호는 바로
    ['가나다라마바사아자차카', false, true], // 너무 길면 바로
    ['가나다라마바사아자차낙ㄷ', false, true], // 11자째부터 한 글자씩 칠 때도 꺼지지 않는다
    ['회', false, false], // 짧은 것은 입력하는 중일 수 있어서 칸을 벗어난 뒤에
    ['회', true, true],
    ['회원ㅇ', false, false], // 한글을 입력하는 중
    ['회원ㅇ', true, true],
  ])('"%s" (칸을 벗어남: %s) → 바로 보여 주기 %s', (input, left, shown) => {
    expect(showNicknameProblem(checkNickname(input), left)).toBe(shown)
  })
})
