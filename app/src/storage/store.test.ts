// Task 2 완료 확인
// ① 저장 → 새로고침(다시 불러오기) → 그대로 ② 초기화 → 뽑기권 0·캡슐통 가득 ③ 망가진 저장값이어도 처음 상태로 열림
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppState, Remaining } from '../domain/types'
import {
  applyParticipation,
  browserStorage,
  canSave,
  createInitialState,
  finishParticipation,
  loadState,
  logIn,
  logOut,
  newRecordId,
  payTicket,
  readSaved,
  receivePrizes,
  resetState,
  saveState,
  savedByOtherTab,
  STORAGE_KEY,
  type KeyValueStorage,
} from './store'

// 저장 테스트용 가짜 캡슐통 100개 (실제 상품 목록과 무관)
const FULL_BOX: Remaining = { ball: 2, bag: 8, wrist: 30, drink: 60 }

/** 테스트용 저장소 (브라우저 저장소와 같은 모양) */
function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }
}

/** 체험을 어느 정도 진행한 상태 (회원1이 3번 뽑음) */
function playedState(): AppState {
  const s = createInitialState(FULL_BOX)
  return {
    ...s,
    nickname: '회원1',
    tickets: 2,
    box: { round: 1, remaining: { ...FULL_BOX, drink: 57 } },
    participations: [
      {
        id: 'p1',
        eventId: 'basic',
        paidAt: '2026-12-15T10:00:00.000Z',
        appliedAt: '2026-12-15T10:01:00.000Z',
        alleyName: '어느 볼링장',
        headcount: 3,
        resultAt: '2026-12-15T11:00:00.000Z',
        scenarioId: 'base-plus-2',
        ticketsAwarded: 5,
      },
    ],
    draws: [1, 2, 3].map((n) => ({
      id: `d${n}`,
      prizeId: 'drink',
      prizeName: '음료',
      grade: 4 as const,
      round: 1,
      drawnAt: `2026-12-15T11:0${n}:00.000Z`,
      shipping: 'none' as const,
    })),
  }
}

describe('처음 상태', () => {
  it('로그인 안 함, 뽑기권 0, 캡슐통 1회차 가득', () => {
    const s = createInitialState(FULL_BOX)
    expect(s.nickname).toBeNull()
    expect(s.tickets).toBe(0)
    expect(s.box).toEqual({ round: 1, remaining: FULL_BOX })
    expect(s.filledWith).toEqual(FULL_BOX)
    expect(s.participations).toEqual([])
    expect(s.draws).toEqual([])
  })

  it('처음 상태의 캡슐통은 원본 목록과 따로 움직인다', () => {
    const s = createInitialState(FULL_BOX)
    s.box.remaining.ball = 0
    expect(FULL_BOX.ball).toBe(2)
  })
})

describe('저장·불러오기 (Task 2 ①)', () => {
  let storage: ReturnType<typeof memoryStorage>
  beforeEach(() => {
    storage = memoryStorage()
  })

  it('아무것도 없으면 처음 상태', () => {
    expect(loadState(storage, FULL_BOX)).toEqual(createInitialState(FULL_BOX))
  })

  it('저장하고 다시 불러오면 그대로 (새로고침)', () => {
    const played = playedState()
    saveState(storage, played)
    expect(loadState(storage, FULL_BOX)).toEqual(played)
  })

  it('실제 브라우저 저장소(localStorage)에서도 그대로', () => {
    localStorage.clear()
    const played = playedState()
    saveState(localStorage, played)
    expect(loadState(localStorage, FULL_BOX)).toEqual(played)
    localStorage.clear()
  })
})

describe('처음부터 다시 체험 (Task 2 ②)', () => {
  it('기록이 모두 지워지고 뽑기권 0·캡슐통 가득', () => {
    const storage = memoryStorage()
    saveState(storage, playedState())
    const after = resetState(storage, FULL_BOX)
    expect(after).toEqual(createInitialState(FULL_BOX))
    expect(after.tickets).toBe(0)
    expect(after.box.remaining).toEqual(FULL_BOX)
    // 다시 불러와도 처음 상태
    expect(loadState(storage, FULL_BOX)).toEqual(createInitialState(FULL_BOX))
  })
})

describe('망가진 저장값 (Task 2 ③)', () => {
  const broken: [string, string][] = [
    ['JSON 이 아님', '{망가짐'],
    ['빈 객체', '{}'],
    ['다른 버전', JSON.stringify({ ...createInitialState(FULL_BOX), version: 2 })],
    ['뽑기권이 음수', JSON.stringify({ ...createInitialState(FULL_BOX), tickets: -1 })],
    ['캡슐통 회차 0', JSON.stringify({ ...createInitialState(FULL_BOX), box: { round: 0, remaining: FULL_BOX } })],
    ['남은 개수가 글자', JSON.stringify({ ...createInitialState(FULL_BOX), box: { round: 1, remaining: { ...FULL_BOX, ball: '2' } } })],
    ['캡슐통을 채운 수량이 없음', JSON.stringify({ ...createInitialState(FULL_BOX), filledWith: undefined })],
    ['뽑기 기록 등급이 5', JSON.stringify({ ...playedState(), draws: [{ ...playedState().draws[0], grade: 5 }] })],
    ['null', 'null'],
  ]

  it.each(broken)('%s → 처음 상태로 열림', (_name, raw) => {
    const storage = memoryStorage()
    storage.setItem(STORAGE_KEY, raw)
    expect(loadState(storage, FULL_BOX)).toEqual(createInitialState(FULL_BOX))
  })

  it('저장소를 읽을 수 없는 환경이어도 처음 상태로 열림', () => {
    const throwing: KeyValueStorage = {
      getItem: () => {
        throw new Error('막힘')
      },
      setItem: () => {
        throw new Error('막힘')
      },
      removeItem: () => {
        throw new Error('막힘')
      },
    }
    expect(loadState(throwing, FULL_BOX)).toEqual(createInitialState(FULL_BOX))
    expect(() => saveState(throwing, playedState())).not.toThrow()
    expect(saveState(throwing, playedState())).toBeNull()
    expect(readSaved(throwing)).toBeNull()
    expect(savedByOtherTab(throwing, FULL_BOX, null)).toBeNull()
    expect(resetState(throwing, FULL_BOX)).toEqual(createInitialState(FULL_BOX))
  })
})

describe('같은 휴대폰의 다른 탭이 저장한 것 알아보기', () => {
  it('저장하면 저장한 글을 돌려주고, 그 글은 읽은 글과 같다', () => {
    const storage = memoryStorage()
    const written = saveState(storage, playedState())
    expect(written).toBe(JSON.stringify(playedState()))
    expect(readSaved(storage)).toBe(written)
  })

  it('이 탭이 마지막으로 읽거나 쓴 글과 같으면 다른 탭이 바꾼 게 없다', () => {
    const storage = memoryStorage()
    const written = saveState(storage, playedState())
    expect(savedByOtherTab(storage, FULL_BOX, written)).toBeNull()
  })

  it('다른 탭이 그 뒤에 저장했으면 그 상태를 알려 준다', () => {
    const storage = memoryStorage()
    const mine = saveState(storage, createInitialState(FULL_BOX))
    const theirs = saveState(storage, playedState())
    expect(savedByOtherTab(storage, FULL_BOX, mine)).toEqual({ state: playedState(), raw: theirs })
  })

  it('지워졌거나 망가졌으면 알려 주지 않는다 (이 탭의 상태를 그대로 씀)', () => {
    const storage = memoryStorage()
    const mine = saveState(storage, playedState())
    storage.removeItem(STORAGE_KEY)
    expect(savedByOtherTab(storage, FULL_BOX, mine)).toBeNull()
    storage.setItem(STORAGE_KEY, '{망가진')
    expect(savedByOtherTab(storage, FULL_BOX, mine)).toBeNull()
  })
})

describe('닉네임마다 따로 보관 (Task 22) [확정 2026-12-22]', () => {
  const records = ({ participations, tickets, draws }: AppState) => ({ participations, tickets, draws })
  const EMPTY = { participations: [], tickets: 0, draws: [] }
  const first = (): AppState => ({ ...playedState(), nickname: '회원1' })
  const switchTo = (state: AppState, nickname: string) => logIn(logOut(state), nickname)

  it('다른 닉네임으로 로그인하면 빈 기록으로 시작하고, 캡슐통은 함께 쓴다', () => {
    const before = first()
    const second = switchTo(before, '회원2')
    expect(second.nickname).toBe('회원2')
    expect(records(second)).toEqual(EMPTY)
    expect(second.box).toEqual(before.box)
  })

  it('전에 쓰던 닉네임으로 로그인하면 그 기록이 그대로 나온다', () => {
    const before = first()
    const second: AppState = { ...switchTo(before, '회원2'), tickets: 7 }
    const back = switchTo(second, '회원1')
    expect(records(back)).toEqual(records(before))
    expect(records(switchTo(back, '회원2'))).toEqual({ ...EMPTY, tickets: 7 })
    // 셋이 돌아가며 써도 섞이지 않고, 같은 닉네임이 두 번 보관되지 않는다
    const third = switchTo(back, '회원3')
    expect(records(third)).toEqual(EMPTY)
    expect(third.others.map((o) => [o.nickname, o.tickets]).sort()).toEqual([
      ['회원1', before.tickets],
      ['회원2', 7],
    ])
  })

  it('로그아웃하고 같은 닉네임으로 다시 로그인하면 이어진다 (영문 대소문자가 달라도)', () => {
    const before: AppState = { ...first(), nickname: 'Bowler' }
    expect(records(switchTo(before, 'Bowler'))).toEqual(records(before))
    const typed = switchTo(before, 'bowler')
    expect(records(typed)).toEqual(records(before))
    expect(typed.nickname).toBe('bowler')
    // 다른 사람이 쓴 뒤에도 같다
    expect(records(switchTo(switchTo(before, '회원2'), 'BOWLER'))).toEqual(records(before))
  })

  it('결제만 하고 휴대폰을 넘겨도 그 참여가 남는다', () => {
    const paid = payTicket(logIn(createInitialState(FULL_BOX), '회원1'), 'basic', '2026-12-22T01:00:00.000Z', 'p1')
    expect(records(switchTo(switchTo(paid, '회원2'), '회원1'))).toEqual(records(paid))
  })

  it('두 탭에서 로그아웃이 두 번 되어도 누구 기록인지 잊지 않는다', () => {
    const before = first()
    const second = logIn(logOut(logOut(before)), '회원2')
    expect(records(second)).toEqual(EMPTY)
    expect(records(switchTo(second, '회원1'))).toEqual(records(before))
  })

  it('상품 목록이 바뀌어도 보관한 기록은 그대로다', () => {
    const storage = memoryStorage()
    const second = switchTo(first(), '회원2')
    saveState(storage, second)
    const loaded = loadState(storage, { ...FULL_BOX, towel: 5 })
    expect(loaded.others).toEqual(second.others)
    expect(loaded.others).toHaveLength(1)
  })

  it('로그인만 하고 기록이 없던 닉네임은 보관하지 않는다', () => {
    const only = logIn(createInitialState(FULL_BOX), '회원1')
    expect(switchTo(only, '회원2').others).toEqual([])
  })

  it('자바스크립트가 쓰는 낱말도 보통 닉네임이다', () => {
    const second = switchTo(first(), 'valueOf')
    expect(records(second)).toEqual(EMPTY)
    expect(records(switchTo({ ...second, tickets: 2 }, 'toString'))).toEqual(EMPTY)
  })

  it('보관한 기록은 저장했다 다시 불러와도 그대로 (새로고침)', () => {
    const storage = memoryStorage()
    const second = switchTo(first(), '회원2')
    saveState(storage, second)
    expect(loadState(storage, FULL_BOX)).toEqual(second)
  })

  it('나누기 전에 저장한 기록은 지워지지 않고, 로그아웃해 두었으면 처음 로그인한 사람이 이어받는다', () => {
    const { leftBy: _leftBy, others: _others, ...old } = first()
    const storage = memoryStorage()
    storage.setItem(STORAGE_KEY, JSON.stringify(old))
    expect(loadState(storage, FULL_BOX)).toEqual(first())
    storage.setItem(STORAGE_KEY, JSON.stringify({ ...old, nickname: null }))
    expect(records(logIn(loadState(storage, FULL_BOX), '회원1'))).toEqual(records(first()))
  })

  it('보관한 기록이 망가졌으면 처음 상태로 연다', () => {
    const storage = memoryStorage()
    storage.setItem(STORAGE_KEY, JSON.stringify({ ...first(), others: [{ nickname: '회원2', tickets: -1 }] }))
    expect(loadState(storage, FULL_BOX)).toEqual(createInitialState(FULL_BOX))
  })
})

describe('저장할 수 있는지 써 보기 (Task 22)', () => {
  it('저장되면 참이고, 저장된 기록은 건드리지 않는다', () => {
    const storage = memoryStorage()
    saveState(storage, playedState())
    const before = readSaved(storage)
    expect(canSave(storage)).toBe(true)
    expect(readSaved(storage)).toBe(before)
    expect(storage.getItem(`${STORAGE_KEY}:check`)).toBeNull()
  })

  it('저장 공간이 없거나 저장소를 열 수 없으면 거짓', () => {
    const full: KeyValueStorage = {
      ...memoryStorage(),
      setItem: () => {
        throw new Error('가득 참')
      },
    }
    expect(canSave(full)).toBe(false)
    const open = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('막힘')
    })
    expect(canSave(browserStorage())).toBe(false)
    expect(saveState(browserStorage(), playedState())).toBeNull()
    open.mockRestore()
  })
})

describe('상품 목록이 바뀐 경우', () => {
  // 3회차까지 진행해 음료가 10개 남은 상태에서 목록이 바뀐다
  const played: AppState = { ...playedState(), box: { round: 3, remaining: { ...FULL_BOX, drink: 10 } } }

  it.each<[string, Remaining]>([
    ['종류가 모두 바뀜', { shoes: 1, towel: 9 }],
    ['종류가 하나 늘어남', { ...FULL_BOX, towel: 5 }],
    ['종류가 하나 줄어듦', { ball: 2, bag: 8, wrist: 30 }],
    ['수량만 늘어남', { ...FULL_BOX, drink: 100 }],
    ['수량만 줄어듦', { ...FULL_BOX, drink: 22 }],
    ['합계는 같고 수량만 옮겨짐', { ...FULL_BOX, wrist: 31, drink: 59 }],
  ])('%s → 다른 기록은 그대로 두고 캡슐통만 새 목록으로 1회차부터', (_name, newBox) => {
    const storage = memoryStorage()
    saveState(storage, played)
    const loaded = loadState(storage, newBox)
    expect(loaded).toEqual({ ...played, box: { round: 1, remaining: newBox }, filledWith: newBox })
    // 한 번 새로 채운 뒤에는 다시 채우지 않는다
    const next = { ...loaded, box: { round: 2, remaining: { ...newBox } } }
    saveState(storage, next)
    expect(loadState(storage, newBox)).toEqual(next)
  })

  it('목록이 그대로면 회차와 남은 수량도 그대로', () => {
    const storage = memoryStorage()
    saveState(storage, played)
    expect(loadState(storage, FULL_BOX)).toEqual(played)
  })

  it.each<[string, Remaining]>([
    ['처음 개수보다 많이 남음', { ...FULL_BOX, drink: 61 }],
    ['상품이 빠져 있음', { ball: 2, bag: 8, wrist: 30 }],
  ])('남은 수량이 목록과 맞지 않게 저장돼 있으면 캡슐통만 새로 채운다 (%s)', (_name, remaining) => {
    const storage = memoryStorage()
    saveState(storage, { ...played, box: { round: 3, remaining } })
    expect(loadState(storage, FULL_BOX)).toEqual({ ...played, box: { round: 1, remaining: FULL_BOX } })
  })
})

describe('참여권 결제 (Task 12, 화면만)', () => {
  const at = '2026-12-17T01:00:00.000Z'

  it('결제를 마친 참여 1건을 더한다 — 볼링장·인원은 신청 전이라 비어 있다', () => {
    const before = { ...createInitialState(FULL_BOX), nickname: '회원1' }
    const after = payTicket(before, 'basic', at, 'p1')
    expect(after.participations).toEqual([
      {
        id: 'p1',
        eventId: 'basic',
        paidAt: at,
        appliedAt: null,
        alleyName: '',
        headcount: 0,
        resultAt: null,
        scenarioId: null,
        ticketsAwarded: 0,
      },
    ])
    // 다른 기록은 그대로
    expect({ ...after, participations: [] }).toEqual({ ...before, participations: [] })
    expect(before.participations).toEqual([])
  })

  it('두 번 결제해도 아직 끝나지 않은 참여가 있으면 그대로 (한 번만 처리)', () => {
    const once = payTicket(createInitialState(FULL_BOX), 'basic', at, 'p1')
    const twice = payTicket(once, 'basic', '2026-12-17T01:00:01.000Z', 'p2')
    expect(twice).toBe(once)
    expect(twice.participations.map((p) => p.id)).toEqual(['p1'])
  })

  it('판정 결과까지 받은 참여만 있으면 새로 결제할 수 있다 (다시 참여하기)', () => {
    const state = playedState()
    const finished = state.participations[0]
    expect(finished.resultAt).not.toBeNull()
    const after = payTicket(state, 'basic', at, 'p2')
    expect(after.participations.map((p) => p.id)).toEqual([finished.id, 'p2'])
    expect(after.tickets).toBe(state.tickets)
  })

  it('결제한 기록은 저장했다 다시 불러와도 그대로 (새로고침)', () => {
    const storage = memoryStorage()
    const after = payTicket(createInitialState(FULL_BOX), 'basic', at, 'p1')
    saveState(storage, after)
    expect(loadState(storage, FULL_BOX)).toEqual(after)
  })
})

describe('참여 신청 (Task 13)', () => {
  const paidAt = '2026-12-17T01:00:00.000Z'
  const appliedAt = '2026-12-17T01:05:00.000Z'
  const paid = () => payTicket({ ...createInitialState(FULL_BOX), nickname: '회원1' }, 'basic', paidAt, 'p1')

  it('결제를 마친 참여에 볼링장 이름·인원·신청 시각을 적는다', () => {
    const before = paid()
    const after = applyParticipation(before, 'p1', '○○볼링장', 3, appliedAt)
    expect(after.participations).toEqual([
      { ...before.participations[0], alleyName: '○○볼링장', headcount: 3, appliedAt },
    ])
    // 결제 시각과 다른 기록은 그대로
    expect(after.participations[0].paidAt).toBe(paidAt)
    expect({ ...after, participations: [] }).toEqual({ ...before, participations: [] })
    expect(before.participations[0].appliedAt).toBeNull()
  })

  it('두 번 신청해도 처음 신청 그대로 (한 번만 처리, 신청 내용은 고치지 않음)', () => {
    const once = applyParticipation(paid(), 'p1', '○○볼링장', 3, appliedAt)
    const twice = applyParticipation(once, 'p1', '△△볼링장', 5, '2026-12-17T01:06:00.000Z')
    expect(twice).toBe(once)
  })

  it('결제 기록이 없거나, 판정 결과까지 받은 참여에는 신청하지 않는다', () => {
    const empty = createInitialState(FULL_BOX)
    expect(applyParticipation(empty, 'p1', '○○볼링장', 3, appliedAt)).toBe(empty)
    const played = playedState()
    const finished = played.participations[0]
    expect(applyParticipation(played, finished.id, '○○볼링장', 3, appliedAt)).toBe(played)
    const unpaid: AppState = { ...paid(), participations: [{ ...paid().participations[0], paidAt: null }] }
    expect(applyParticipation(unpaid, 'p1', '○○볼링장', 3, appliedAt)).toBe(unpaid)
    // 신청 시각은 없고 판정 결과만 있는 기록(망가진 저장값 등)에도 신청하지 않는다
    const judged: AppState = {
      ...paid(),
      participations: [
        { ...paid().participations[0], resultAt: '2026-12-17T03:00:00.000Z', scenarioId: 'base', ticketsAwarded: 1 },
      ],
    }
    expect(applyParticipation(judged, 'p1', '○○볼링장', 3, appliedAt)).toBe(judged)
  })

  it('빈 이름이나 1명 미만은 받지 않는다', () => {
    const before = paid()
    expect(applyParticipation(before, 'p1', '  ', 3, appliedAt)).toBe(before)
    expect(applyParticipation(before, 'p1', '○○볼링장', 0, appliedAt)).toBe(before)
    expect(applyParticipation(before, 'p1', '○○볼링장', 2.5, appliedAt)).toBe(before)
  })

  it('신청한 기록은 저장했다 다시 불러와도 그대로 (새로고침)', () => {
    const storage = memoryStorage()
    const after = applyParticipation(paid(), 'p1', '○○볼링장', 3, appliedAt)
    saveState(storage, after)
    expect(loadState(storage, FULL_BOX)).toEqual(after)
  })
})

describe('경기 인증 결과 받기 (Task 14)', () => {
  const resultAt = '2026-12-17T03:00:00.000Z'
  const applied = () =>
    applyParticipation(
      payTicket({ ...createInitialState(FULL_BOX), nickname: '회원1' }, 'basic', '2026-12-17T01:00:00.000Z', 'p1'),
      'p1',
      '○○볼링장',
      3,
      '2026-12-17T01:05:00.000Z',
    )

  it('고른 달성 상황·받은 뽑기권·시각을 적고 보유 뽑기권에 더한다', () => {
    const before = applied()
    const after = finishParticipation(before, 'p1', 'base-plus-2', 3, resultAt)
    expect(after.participations).toEqual([
      { ...before.participations[0], scenarioId: 'base-plus-2', ticketsAwarded: 3, resultAt },
    ])
    expect(after.tickets).toBe(3)
    // 다른 기록은 그대로
    expect({ ...after, participations: [], tickets: 0 }).toEqual({ ...before, participations: [], tickets: 0 })
  })

  it('이미 가진 뽑기권에 더한다', () => {
    expect(finishParticipation({ ...applied(), tickets: 2 }, 'p1', 'base', 1, resultAt).tickets).toBe(3)
  })

  it('미달이면 0장: 결과는 받지만 뽑기권은 그대로', () => {
    const after = finishParticipation(applied(), 'p1', 'miss', 0, resultAt)
    expect(after.participations[0]).toMatchObject({ scenarioId: 'miss', ticketsAwarded: 0, resultAt })
    expect(after.tickets).toBe(0)
  })

  it('두 번 받아도, 다른 결과를 다시 골라도 처음 결과 그대로 (뽑기권이 늘지 않음)', () => {
    const once = finishParticipation(applied(), 'p1', 'base-plus-2', 3, resultAt)
    expect(finishParticipation(once, 'p1', 'best-3-games', 12, '2026-12-17T03:01:00.000Z')).toBe(once)
    expect(finishParticipation(once, 'p1', 'base-plus-2', 3, resultAt)).toBe(once)
  })

  it('결제·신청 전이거나 없는 참여에는 결과를 적지 않는다', () => {
    const paidOnly = payTicket({ ...createInitialState(FULL_BOX), nickname: '회원1' }, 'basic', resultAt, 'p1')
    expect(finishParticipation(paidOnly, 'p1', 'base', 1, resultAt)).toBe(paidOnly)
    const unpaid: AppState = { ...applied(), participations: [{ ...applied().participations[0], paidAt: null }] }
    expect(finishParticipation(unpaid, 'p1', 'base', 1, resultAt)).toBe(unpaid)
    const before = applied()
    expect(finishParticipation(before, 'p2', 'base', 1, resultAt)).toBe(before)
  })

  it('달성 상황이 비었거나 장수가 0 미만·소수면 받지 않는다', () => {
    const before = applied()
    expect(finishParticipation(before, 'p1', '', 1, resultAt)).toBe(before)
    expect(finishParticipation(before, 'p1', 'base', -1, resultAt)).toBe(before)
    expect(finishParticipation(before, 'p1', 'base', 1.5, resultAt)).toBe(before)
  })

  it('받은 결과는 저장했다 다시 불러와도 그대로 (새로고침)', () => {
    const storage = memoryStorage()
    const after = finishParticipation(applied(), 'p1', 'base-plus-2', 3, resultAt)
    saveState(storage, after)
    expect(loadState(storage, FULL_BOX)).toEqual(after)
  })
})

describe('상품 받기 (Task 21, 화면만)', () => {
  const ship = (s: AppState) => s.draws.map((d) => d.shipping)

  it('고른 상품만 바뀌고 나머지는 그대로다', () => {
    const next = receivePrizes(playedState(), ['d1', 'd3'], 'requested')
    expect(ship(next)).toEqual(['requested', 'none', 'requested'])
    expect({ ...next, draws: [] }).toEqual({ ...playedState(), draws: [] })
    expect(ship(receivePrizes(next, ['d2'], 'handed'))).toEqual(['requested', 'handed', 'requested'])
  })

  it('이미 신청했거나 받은 상품, 없는 상품은 그대로 둔다 (한 번만 처리)', () => {
    const done = receivePrizes(playedState(), ['d1'], 'handed')
    expect(receivePrizes(done, ['d1'], 'requested')).toBe(done)
    expect(receivePrizes(done, ['없는 상품'], 'requested')).toBe(done)
    expect(receivePrizes(done, [], 'requested')).toBe(done)
  })

  it('받은 상태는 저장했다 다시 불러와도 그대로 (새로고침)', () => {
    const storage = memoryStorage()
    const done = receivePrizes(receivePrizes(playedState(), ['d1'], 'handed'), ['d2'], 'requested')
    saveState(storage, done)
    expect(loadState(storage, FULL_BOX)).toEqual(done)
  })
})

describe('기록 이름표', () => {
  it('앞글자-시각-네 글자 모양이고, 시각이나 난수가 다르면 다르다', () => {
    expect(newRecordId('p', 0, 0)).toBe('p-0-0000')
    expect(newRecordId('p', 1_700_000_000_000, 0.5)).toMatch(/^p-[0-9a-z]+-[0-9a-z]{4}$/)
    expect(newRecordId('p', 1, 0.5)).not.toBe(newRecordId('p', 1, 0.6))
    expect(newRecordId('p', 1, 0.5)).not.toBe(newRecordId('p', 2, 0.5))
    expect(newRecordId('p', 1, 0.999999)).toMatch(/^p-1-[0-9a-z]{4}$/)
  })
})
