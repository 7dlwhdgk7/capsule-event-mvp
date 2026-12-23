// Task 13: 참여 신청 규칙 — 볼링장 이름(꼭 적기, 1~20자)과 참가 인원(1~6명)
import { describe, expect, it } from 'vitest'
import { BASIC_EVENT } from '../data/events'
import { ALLEY_NAME_MAX, alleyNameMessage, checkAlleyName, headcountOptions, isHeadcount } from './application'
import { teamBaseScore } from './tickets'

describe('볼링장 이름 검사', () => {
  it('아무 볼링장 이름이나 그대로 받는다 (한글·영문·숫자·기호)', () => {
    expect(checkAlleyName('○○볼링장')).toEqual({ ok: true, alleyName: '○○볼링장' })
    expect(checkAlleyName('Strike Bowl 2호점')).toEqual({ ok: true, alleyName: 'Strike Bowl 2호점' })
    expect(checkAlleyName('가')).toEqual({ ok: true, alleyName: '가' })
  })

  it('앞뒤 빈칸은 지우고, 가운데 빈칸 여러 개는 하나로 줄인다', () => {
    expect(checkAlleyName('  ○○   볼링장 \n')).toEqual({ ok: true, alleyName: '○○ 볼링장' })
  })

  it('가운데 탭·줄바꿈은 빈칸 하나로 바꾼다 (두 낱말이 붙지 않게)', () => {
    expect(checkAlleyName('Strike\tBowl')).toEqual({ ok: true, alleyName: 'Strike Bowl' })
    expect(checkAlleyName('행복동\n볼링장')).toEqual({ ok: true, alleyName: '행복동 볼링장' })
  })

  it('보이지 않는 글자는 지운다', () => {
    expect(checkAlleyName('\u200B○○볼링장\uFEFF')).toEqual({ ok: true, alleyName: '○○볼링장' })
    expect(checkAlleyName('○○ \u200B 볼링장')).toEqual({ ok: true, alleyName: '○○ 볼링장' })
  })

  it('보이지 않는 글자만 넣으면 빈 이름으로 본다 (한글 채움 글자, 폭 없는 글자, 빈 점자 칸 등)', () => {
    const blanks = ['\u3164', '\uFFA0', '\u115F\u1160', '\u200B', '\u200C', '\u200D', '\u00AD', '\u2060', '\uFEFF', '\u2800', '\u180E', ' \u3164 \u3164 ']
    for (const blank of blanks) {
      expect(checkAlleyName(blank)).toEqual({ ok: false, problem: 'empty', length: 0 })
    }
  })

  it('다른 기기에서 붙여 넣은 한글(자모가 나뉜 모양)도 같은 이름으로 맞춘다', () => {
    const split = '볼링장'.normalize('NFD')
    expect(split).not.toBe('볼링장')
    expect(checkAlleyName(split)).toEqual({ ok: true, alleyName: '볼링장' })
  })

  it('비었거나 빈칸만 있으면 받지 않는다', () => {
    expect(checkAlleyName('')).toEqual({ ok: false, problem: 'empty', length: 0 })
    expect(checkAlleyName('   ')).toEqual({ ok: false, problem: 'empty', length: 0 })
  })

  it('20자까지 받고, 21자부터는 받지 않는다 (그림 문자도 1자)', () => {
    expect(ALLEY_NAME_MAX).toBe(20)
    expect(checkAlleyName('가'.repeat(20)).ok).toBe(true)
    expect(checkAlleyName('가'.repeat(21))).toEqual({ ok: false, problem: 'long', length: 21 })
    expect(checkAlleyName('🎳'.repeat(20)).ok).toBe(true)
    // 지운 빈칸은 세지 않는다
    expect(checkAlleyName(`  ${'가'.repeat(20)}  `).ok).toBe(true)
  })

  it('고칠 방법을 쉬운 말로 알려 준다', () => {
    expect(alleyNameMessage({ ok: false, problem: 'empty', length: 0 })).toBe('볼링장 이름을 적어 주세요.')
    expect(alleyNameMessage({ ok: false, problem: 'long', length: 23 })).toBe('20자까지 쓸 수 있어요. 지금 23자예요.')
  })
})

describe('참가 인원', () => {
  it('기본 이벤트는 1~6명 중에서 고른다 (나 포함)', () => {
    expect(headcountOptions(BASIC_EVENT)).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('1~6명의 정수만 신청할 수 있다', () => {
    expect([1, 3, 6].every((n) => isHeadcount(BASIC_EVENT, n))).toBe(true)
    expect([0, 7, 2.5, -1, Number.NaN].some((n) => isHeadcount(BASIC_EVENT, n))).toBe(false)
  })

  it('팀 기준 점수 = 1인당 기준 × 인원 (PRD 8장 예시: 3인 450점, 6인 900점)', () => {
    expect(teamBaseScore(BASIC_EVENT.basePerPerson, 3)).toBe(450)
    expect(teamBaseScore(BASIC_EVENT.basePerPerson, 6)).toBe(900)
    expect(teamBaseScore(BASIC_EVENT.basePerPerson, 1)).toBe(150)
  })
})
