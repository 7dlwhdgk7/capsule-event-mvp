// Task 6 완료 확인: 미션·달성 점수 화면 (B-04 미션 고르기, B-05 안내에 쓰는 이벤트 내용)
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import type { NavigateFunction } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App'
import { EXAMPLE_PRIZES } from '../data/examplePrizes'
import { MISSION_CATALOG } from '../data/missions'
import { acceptEntry, addEntry, closeResult, drawForEntry, judgeEntry, startDrawing, voidTickets } from '../domain/entry'
import { canOpen, cancelOpen } from '../domain/event'
import { BAD_PRO } from '../domain/setup'
import type { EventSetup, Mission } from '../domain/types'
import { STORAGE_KEY, createInitialState, loadState, saveState } from '../storage/store'
import { NOW, openEvent } from '../../tests/fixtures/entry'
import { openWindow } from '../../tests/windows'

/** 시트 값에 레인 수만 적은 이벤트 내용. 레인 수는 볼링장마다 달라 처음 값이 비어 있다 [확정 2026-12-30] */
const SHEET = { ...createInitialState().setup, lanes: 24 }
/** 상품과 레인 수는 다 넣고 미션을 정하러 온 때. 둘 중 하나라도 없으면 다음 버튼이 최종 확인으로 가지 않는다 */
const PRIZES_READY = { ...createInitialState(), prizes: [...EXAMPLE_PRIZES], setup: SHEET }
beforeEach(() => {
  localStorage.clear()
  saveState(PRIZES_READY)
})
afterEach(() => vi.restoreAllMocks())

const open = () =>
  openWindow('/owner/missions')
/** 앱을 껐다 켠다 */
const reopen = (view: ReturnType<typeof open>) => {
  view.unmount()
  return open()
}
const startWith = (setup: Partial<EventSetup>) => {
  saveState({ ...PRIZES_READY, setup: { ...SHEET, ...setup } })
  return open()
}
const saved = () => {
  const result = loadState()
  if (result.kind !== 'ok') throw new Error('저장된 기록을 읽을 수 있어야 합니다')
  return result.state.setup
}
const savedNames = () => saved().missions.map((m) => m.name)

const catalog = (name: string) => {
  const found = MISSION_CATALOG.find((m) => m.name === name)
  if (!found) throw new Error(`추천 목록에 ${name} 이 있어야 합니다`)
  return found
}
const button = (name: string) => screen.getByRole('button', { name })
const press = (name: string) => userEvent.click(button(name))
const box = (name: string) => screen.getByRole('textbox', { name })
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const section = (name: '사이드 미션' | '히든 미션 · 개인' | '히든 미션 · 팀') => screen.getByRole('region', { name })
const cellNames = (name: '사이드 미션' | '히든 미션 · 개인' | '히든 미션 · 팀') =>
  within(section(name))
    .getAllByRole('button', { pressed: undefined })
    .filter((b) => b.hasAttribute('aria-pressed'))
    .map((b) => b.querySelector('.mission-name')?.textContent)
const isOn = (name: string) => button(name).getAttribute('aria-pressed') === 'true'
const total = () => document.getElementById('mission-total')?.textContent
const dialog = () => screen.getByRole('dialog', { name: '미션 고치기' })
const inDialog = () => within(dialog())
/** 켠 미션은 i 를 눌러 뜻을 보는 창에서 고친다 */
const openEditor = async (name: string) => {
  await press(`${name} 설명 보기`)
  await userEvent.click(within(screen.getByRole('dialog', { name })).getByRole('button', { name: '고치기' }))
}
const RULES = '점수 규칙'
const NOTICE = '이용 안내'
const isOpen = (name: string) => button(name).getAttribute('aria-expanded') === 'true'
const NEXT = '최종 확인하기'

describe('처음 값', () => {
  it('레인 수만 비어 있고 나머지는 처음 값이 채워져 있다. 시트의 미션은 모두 꺼진(○) 채로 보인다', () => {
    localStorage.clear()
    open()
    expect(title()).toBe('미션·달성 점수')
    expect(box('이벤트 이름')).toHaveValue('캡슐 이벤트')
    expect(box('레인 수')).toHaveValue('')
    expect(box('점수를 보는 방법')).toHaveValue('2게임 합계')
    expect(box('1인당 시작 점수')).toHaveValue('350')
    expect(screen.getByText(/^팀은 합계로 봐요/)).toHaveTextContent('2명 700점 · 3명 1,050점 · 4명 1,400점')
    expect(document.getElementById('setup-base-draws')).toHaveTextContent('2장')
    expect(document.getElementById('setup-max-picks')).toHaveTextContent('3개')

    expect(cellNames('사이드 미션')).toHaveLength(27)
    expect(cellNames('히든 미션 · 개인')).toEqual(['퍼펙트', '칠 텐', '도전 279', '8연속 스트라이크', '7·8·9 스페어 연속'])
    expect(cellNames('히든 미션 · 팀')).toEqual(['2인 480점 이상', '3인 720점 이상', '3인 한 줄 빙고 6개 이상'])
    expect(MISSION_CATALOG.every((m) => !isOn(m.name))).toBe(true)
    expect(total()).toBe('넣은 미션 0개 사이드 0 · 히든 0')
    expect(screen.getByText('모든 미션은 한 게임 안에서 판정해요.')).toBeInTheDocument()
  })

  it('미션 상자에는 이름과 난이도만 있고, 뽑기권은 모두 1장이라고 묶음마다 알린다', () => {
    open()
    expect(button('9/X')).toHaveAccessibleDescription('보통')
    expect(document.body).not.toHaveTextContent('9핀 스페어 다음 프레임에 스트라이크')
    for (const name of ['사이드 미션', '히든 미션 · 개인', '히든 미션 · 팀'] as const) expect(section(name)).toHaveTextContent(/1장(을|씩|,)/)
    expect(document.body).not.toHaveTextContent('2장짜리')
  })

  /** 이 화면을 만들기 전의 처음 값. 그때는 레인 수, 점수 규칙, 이용 안내가 없었다 */
  const OLD = { name: '', scoreGuide: '', basePerPerson: 0, baseDraws: 1, maxPicks: 3, missions: [] }

  it('이 화면을 만들기 전 처음 값 그대로인 기록이면 시트 값으로 채워 저장한다. 적어 둔 레인 수는 그대로 둔다', () => {
    startWith(OLD)
    expect(box('이벤트 이름')).toHaveValue('캡슐 이벤트')
    expect(box('레인 수')).toHaveValue('24')
    expect(saved()).toEqual(SHEET)
  })

  it('레인 수가 생기기 전에 저장한 기록이어도 시트 값으로 채우고, 레인 수는 비워 둔다', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...PRIZES_READY, setup: OLD }))
    open()
    expect(box('이벤트 이름')).toHaveValue('캡슐 이벤트')
    expect(box('레인 수')).toHaveValue('')
    expect(saved()).toEqual({ ...SHEET, lanes: 0 })
  })

  it('한 번이라도 고친 기록은 그대로 보여 준다', () => {
    startWith({ name: '', scoreGuide: '', basePerPerson: 0, baseDraws: 2, maxPicks: 3, missions: [] })
    expect(box('이벤트 이름')).toHaveValue('')
    expect(box('1인당 시작 점수')).toHaveValue('')
  })
})

describe('미션 켜고 끄기', () => {
  it('쉬운 미션 2개를 켜고 1개를 직접 추가하면 3개가 저장되고, 껐다 켜도 남는다', async () => {
    const view = open()
    expect([catalog('5프레임 X').level, catalog('7 2').level]).toEqual(['쉬움', '쉬움'])
    await press('5프레임 X')
    await press('7 2')
    expect(isOn('7 2')).toBe(true)
    await press('사이드 미션 직접 추가')
    expect(inDialog().getByRole('textbox', { name: '미션 이름' })).toHaveFocus()
    await userEvent.keyboard('7핀 처리{Enter}')
    expect(inDialog().getByRole('textbox', { name: '뜻 (볼러에게 보여요)' })).toHaveFocus()
    await userEvent.keyboard('7핀이 남으면 스페어')
    await userEvent.click(inDialog().getByRole('button', { name: '완료' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(button('7핀 처리')).toHaveFocus()
    // 시트 순서대로, 직접 추가한 것은 뒤에
    expect(saved().missions).toEqual([
      catalog('7 2'),
      catalog('5프레임 X'),
      expect.objectContaining({ name: '7핀 처리', meaning: '7핀이 남으면 스페어', level: '보통', kind: 'personal' }),
    ])
    expect(total()).toBe('넣은 미션 3개 사이드 3 · 히든 0')

    reopen(view)
    expect(savedNames()).toEqual(['7 2', '5프레임 X', '7핀 처리'])
    expect([isOn('7 2'), isOn('5프레임 X'), isOn('7핀 처리'), isOn('XXX')]).toEqual([true, true, true, false])
    expect(cellNames('사이드 미션').at(-1)).toBe('7핀 처리')
  })

  it('히든 미션도 눌러 켠다. 뜻은 i 를 누르면 창으로 보이고, 고치기는 켠 미션의 창에만 있다 [확정 2026-12-29]', async () => {
    open()
    const name = '3인 720점 이상'
    const info = () => screen.getByRole('dialog', { name })
    await press(`${name} 설명 보기`)
    expect(info()).toHaveTextContent('3명의 한 게임 점수 합계 720점 이상')
    expect(info()).toHaveTextContent('어려움 팀에 뽑기권 1장')
    expect(within(info()).getAllByRole('button').map((b) => b.textContent)).toEqual(['닫기'])
    await userEvent.click(within(info()).getByRole('button', { name: '닫기' }))
    // 뜻을 보기만 해서는 켜지지 않는다
    expect(saved().missions).toEqual([])

    await press(name)
    expect(saved().missions).toEqual([catalog(name)])
    expect(total()).toBe('넣은 미션 1개 사이드 0 · 히든 1')
    expect(screen.queryByRole('button', { name: `${name} 고치기` })).not.toBeInTheDocument()
    await press(`${name} 설명 보기`)
    expect(within(info()).getAllByRole('button').map((b) => b.textContent)).toEqual(['고치기', '닫기'])
    await userEvent.click(within(info()).getByRole('button', { name: '고치기' }))
    expect(screen.queryByRole('dialog', { name })).not.toBeInTheDocument()
    expect(inDialog().getByRole('textbox', { name: '미션 이름' })).toHaveValue(name)
  })

  it('뜻을 적지 않은 미션도 창에서 고칠 수 있고, 뜻이 없다고 알린다', async () => {
    startWith({ missions: [{ id: 'm-1', name: '7핀 처리', meaning: '', level: '보통', kind: 'personal' }] })
    await press('7핀 처리 설명 보기')
    expect(screen.getByRole('dialog', { name: '7핀 처리' })).toHaveTextContent('뜻을 적지 않았어요.')
    await userEvent.click(screen.getByRole('button', { name: '고치기' }))
    await userEvent.type(inDialog().getByRole('textbox', { name: /^뜻/ }), '7핀이 남으면 스페어')
    await userEvent.click(inDialog().getByRole('button', { name: '완료' }))
    expect(saved().missions[0].meaning).toBe('7핀이 남으면 스페어')
    expect(button('7핀 처리')).toHaveFocus()
  })

  it('끈 미션은 되돌리면 다시 켜지고, 키보드 위치는 넣은 미션 수로 간다', async () => {
    startWith({ missions: [catalog('9/X'), catalog('XXX')] })
    await press('9/X')
    expect(screen.getByText('‘9/X’ 미션을 뺐어요.')).toBeInTheDocument()
    expect(savedNames()).toEqual(['XXX'])
    await press('되돌리기')
    expect(savedNames()).toEqual(['9/X', 'XXX'])
    expect(document.getElementById('mission-total')).toHaveFocus()
    expect(screen.queryByRole('button', { name: '되돌리기' })).not.toBeInTheDocument()
  })

  it('끈 뒤 다른 칸을 고치면, 고친 내용을 잃지 않도록 되돌리기가 사라진다', async () => {
    startWith({ missions: [catalog('9/X')] })
    await press('9/X')
    await userEvent.type(box('이벤트 이름'), ' 2')
    expect(screen.queryByRole('button', { name: '되돌리기' })).not.toBeInTheDocument()
    expect(saved()).toMatchObject({ name: '캡슐 이벤트 2', missions: [] })
  })

  it('켜기만 한 미션은 되돌리기 안내를 남기지 않는다', async () => {
    open()
    await press('XXX')
    expect(screen.queryByRole('button', { name: '되돌리기' })).not.toBeInTheDocument()
  })
})

describe('묶음마다 모두 켜기 [확정 2026-12-29]', () => {
  const allOf = (name: '사이드 미션' | '히든 미션 · 개인' | '히든 미션 · 팀') =>
    within(section(name)).getByRole('button', { name: new RegExp(`^${name} 모두 (켜|끄)기$`) })
  const banner = () => section('사이드 미션').querySelector('.mission-all')

  it('그 묶음만 모두 켜고, 켠 수와 버튼 이름이 바뀐다. 다시 누르면 모두 끈다', async () => {
    startWith({ missions: [catalog('XXX'), catalog('퍼펙트')] })
    expect(banner()).toHaveTextContent('27개 중 1개모두 켜기')
    await userEvent.click(allOf('사이드 미션'))
    expect(saved().missions).toEqual([...MISSION_CATALOG.filter((m) => m.kind === 'personal'), catalog('퍼펙트')])
    expect(total()).toBe('넣은 미션 28개 사이드 27 · 히든 1')
    expect(banner()).toHaveTextContent('27개 중 27개모두 끄기')
    expect(screen.getByText('사이드 미션 26개를 켰어요.')).toBeInTheDocument()

    await userEvent.click(allOf('사이드 미션'))
    expect(saved().missions).toEqual([catalog('퍼펙트')])
    expect(screen.getByText('사이드 미션 27개를 껐어요.')).toBeInTheDocument()
    await userEvent.click(allOf('히든 미션 · 개인'))
    await userEvent.click(allOf('히든 미션 · 팀'))
    expect(total()).toBe('넣은 미션 8개 사이드 0 · 히든 8')
  })

  it('되돌리면 누르기 전으로 돌아간다. 전에 고쳐 둔 이름도 그대로다', async () => {
    const before = [{ ...catalog('9/X'), name: '9 스페어 X' }, catalog('XXX')]
    startWith({ missions: before })
    await userEvent.click(allOf('사이드 미션'))
    expect(saved().missions[0].name).toBe('9 스페어 X')
    await press('되돌리기')
    expect(saved().missions).toEqual(before)
  })

  it('모두 끄면 직접 추가한 미션은 지워진다고 알리고, 되돌리면 돌아온다', async () => {
    const mine: Mission = { id: 'm-1', name: '7핀 처리', meaning: '', level: '보통', kind: 'team' }
    startWith({ missions: [...MISSION_CATALOG.filter((m) => m.kind === 'team'), mine] })
    await userEvent.click(allOf('히든 미션 · 팀'))
    expect(saved().missions).toEqual([])
    expect(screen.getByText('히든 미션 · 팀 4개를 껐어요. 직접 추가한 1개는 지웠어요.')).toBeInTheDocument()
    await press('되돌리기')
    expect(saved().missions).toHaveLength(4)
    expect(saved().missions.at(-1)).toEqual(mine)
  })

  it('잘못 끈 뒤 같은 버튼을 다시 누르면, 고쳐 둔 글자와 직접 추가한 미션까지 끄기 전 그대로 돌아온다', async () => {
    const team = MISSION_CATALOG.filter((m) => m.kind === 'team')
    const mine: Mission = { id: 'm-1', name: '7핀 처리', meaning: '7핀이 남으면 스페어', level: '보통', kind: 'team' }
    const before = [{ ...team[0], meaning: '고친 뜻' }, ...team.slice(1), mine]
    startWith({ missions: before })
    await userEvent.click(allOf('히든 미션 · 팀'))
    expect(saved().missions).toEqual([])
    await userEvent.click(allOf('히든 미션 · 팀'))
    expect(saved().missions).toEqual(before)
    expect(allOf('히든 미션 · 팀')).toHaveAccessibleName('히든 미션 · 팀 모두 끄기')
    expect(screen.getByText('히든 미션 · 팀 4개를 켰어요.')).toBeInTheDocument()
    // 켠 것을 되돌렸다가 또 켜도 잃지 않는다
    await press('되돌리기')
    expect(saved().missions).toEqual([])
    await userEvent.click(allOf('히든 미션 · 팀'))
    expect(saved().missions).toEqual(before)
  })

  it('모두 끈 뒤 다른 묶음을 켜고 끄거나 다른 칸을 고쳐도, 다시 모두 켜면 끄기 전 글자로 돌아온다', async () => {
    const solo = MISSION_CATALOG.filter((m) => m.kind === 'solo')
    const team = MISSION_CATALOG.filter((m) => m.kind === 'team')
    const mine: Mission = { id: 'm-1', name: '7핀 처리', meaning: '', level: '보통', kind: 'team' }
    const before = [{ ...team[0], meaning: '고친 뜻' }, ...team.slice(1), mine]
    startWith({ missions: before })
    await userEvent.click(allOf('히든 미션 · 팀'))
    // 다른 묶음의 버튼은 자기 묶음만 켜고 끈다
    await userEvent.click(allOf('히든 미션 · 개인'))
    expect(saved().missions).toEqual(solo)
    await userEvent.click(allOf('히든 미션 · 개인'))
    await press('1인당 고를 수 있는 사이드 미션 늘리기')
    await userEvent.click(allOf('히든 미션 · 팀'))
    expect(saved().missions).toEqual(before)
  })

  it('모두 끄고 켠 뒤에 하나만 뺀 미션은, 다시 모두 켜도 되살아나지 않는다', async () => {
    const team = MISSION_CATALOG.filter((m) => m.kind === 'team')
    const mine: Mission = { id: 'm-1', name: '7핀 처리', meaning: '', level: '보통', kind: 'team' }
    const other: Mission = { ...mine, id: 'm-2', name: '10핀 처리' }
    startWith({ missions: [...team, mine, other] })
    await userEvent.click(allOf('히든 미션 · 팀'))
    await userEvent.click(allOf('히든 미션 · 팀'))
    await press('7핀 처리')
    await openEditor('10핀 처리')
    await userEvent.click(inDialog().getByRole('button', { name: '이 미션 빼기' }))
    await press(team[0].name)
    await userEvent.click(allOf('히든 미션 · 팀'))
    expect(saved().missions).toEqual(team)
  })

  it('모두 끄고 켠 뒤에 칸을 옮긴 미션은, 옮긴 칸에서만 다시 켜진다', async () => {
    const team = MISSION_CATALOG.filter((m) => m.kind === 'team')
    const mine: Mission = { id: 'm-1', name: '7핀 처리', meaning: '', level: '보통', kind: 'team' }
    startWith({ missions: [...team, mine] })
    await userEvent.click(allOf('히든 미션 · 팀'))
    await userEvent.click(allOf('히든 미션 · 팀'))
    await openEditor('7핀 처리')
    await userEvent.click(inDialog().getByRole('radio', { name: '히든 미션 (개인)' }))
    await userEvent.click(inDialog().getByRole('button', { name: '완료' }))
    await userEvent.click(allOf('히든 미션 · 개인'))
    await userEvent.click(allOf('히든 미션 · 개인'))
    expect(saved().missions).toEqual(team)
    await press(team[0].name)
    await userEvent.click(allOf('히든 미션 · 팀'))
    expect(saved().missions).toEqual(team)
    await userEvent.click(allOf('히든 미션 · 개인'))
    expect(saved().missions.at(-1)).toEqual({ ...mine, kind: 'solo' })
  })

  it('방금 하나만 지운 미션은 모두 켜기로 되살아나지 않는다', async () => {
    const mine: Mission = { id: 'm-1', name: '7핀 처리', meaning: '', level: '보통', kind: 'team' }
    startWith({ missions: [mine] })
    await press('7핀 처리')
    await userEvent.click(allOf('히든 미션 · 팀'))
    expect(saved().missions).toEqual(MISSION_CATALOG.filter((m) => m.kind === 'team'))
  })

  it('엔터를 누르고 있어도 한 번만 켜진다', () => {
    startWith({ missions: [] })
    expect(fireEvent.keyDown(allOf('히든 미션 · 팀'), { key: 'Enter' })).toBe(true)
    expect(fireEvent.keyDown(allOf('히든 미션 · 팀'), { key: 'Enter', repeat: true })).toBe(false)
  })

  it('이벤트가 열린 동안에는 없다', () => {
    saveState(openEvent())
    open()
    expect(screen.queryByRole('button', { name: /모두 (켜|끄)기/ })).not.toBeInTheDocument()
  })
})

describe('미션 고치기', () => {
  it('이름, 뜻, 칸, 난이도를 고치는 대로 저장한다. 뽑기권 장수는 고를 수 없다. 히든으로 옮기면 히든 칸에 보인다', async () => {
    startWith({ missions: [catalog('9/X')] })
    await openEditor('9/X')
    const name = inDialog().getByRole('textbox', { name: '미션 이름' })
    await userEvent.clear(name)
    await userEvent.type(name, '9 스페어 X')
    expect(inDialog().queryByRole('group', { name: /뽑기권/ })).not.toBeInTheDocument()
    await userEvent.click(inDialog().getByRole('radio', { name: '히든 미션 (팀)' }))
    await userEvent.click(inDialog().getByRole('radio', { name: '어려움' }))
    expect(saved().missions).toEqual([{ ...catalog('9/X'), name: '9 스페어 X', kind: 'team', level: '어려움' }])
    await userEvent.click(inDialog().getByRole('button', { name: '닫기' }))

    expect(button('9 스페어 X')).toHaveFocus()
    expect(cellNames('히든 미션 · 팀')).toContain('9 스페어 X')
    expect(cellNames('사이드 미션')).not.toContain('9/X')
    expect(total()).toBe('넣은 미션 1개 사이드 0 · 히든 1')
  })

  it('추천 미션의 이름을 모두 지우고 닫으면 원래 이름으로 돌아온다', async () => {
    startWith({ missions: [catalog('9/X')] })
    await openEditor('9/X')
    await userEvent.clear(inDialog().getByRole('textbox', { name: '미션 이름' }))
    await userEvent.click(inDialog().getByRole('button', { name: '완료' }))
    expect(savedNames()).toEqual(['9/X'])
  })

  it('혼자 하는 히든 미션은 자기 칸에서 켜고, 넣은 미션 수에는 히든으로 센다 (BQ-14)', async () => {
    open()
    expect(section('히든 미션 · 개인')).toHaveTextContent('고르지 않아도 성공한 볼러에게 줘요.')
    await userEvent.click(within(section('히든 미션 · 개인')).getByRole('button', { name: '퍼펙트' }))
    await userEvent.click(within(section('히든 미션 · 팀')).getByRole('button', { name: '2인 480점 이상' }))
    expect(saved().missions.map((m) => [m.name, m.kind])).toEqual([
      ['퍼펙트', 'solo'],
      ['2인 480점 이상', 'team'],
    ])
    expect(total()).toBe('넣은 미션 2개 사이드 0 · 히든 2')

    await press('히든 미션(개인) 직접 추가')
    await userEvent.keyboard('도전 250')
    expect(inDialog().getByRole('radio', { name: '히든 미션 (개인)' })).toBeChecked()
    await userEvent.click(inDialog().getByRole('button', { name: '완료' }))
    expect(cellNames('히든 미션 · 개인').at(-1)).toBe('도전 250')
  })

  it('직접 추가하고 아무것도 적지 않고 닫으면 남지 않고, 키보드 위치는 추가 버튼으로 간다', async () => {
    open()
    await press('히든 미션(팀) 직접 추가')
    // Esc 나 바깥 누르기로 닫힌 것과 같다
    act(() => (dialog() as HTMLDialogElement).close())
    expect(saved().missions).toEqual([])
    expect(button('히든 미션(팀) 직접 추가')).toHaveFocus()
  })

  it('직접 추가한 미션의 이름을 지우고 닫으면 지우기 전 이름으로 돌아온다 (말없이 없애지 않는다)', async () => {
    const mine: Mission = { id: 'm-1', name: '7핀 처리', meaning: '', level: '어려움', kind: 'team' }
    startWith({ missions: [mine] })
    await openEditor('7핀 처리')
    await userEvent.clear(inDialog().getByRole('textbox', { name: '미션 이름' }))
    await userEvent.click(inDialog().getByRole('button', { name: '완료' }))
    expect(saved().missions).toEqual([mine])
    expect(button('7핀 처리')).toHaveFocus()
  })

  it('이름을 고쳐 둔 추천 미션의 이름을 지우고 닫으면, 고쳐 둔 이름으로 돌아온다', async () => {
    startWith({ missions: [{ ...catalog('9/X'), name: '9 스페어 X' }] })
    await openEditor('9 스페어 X')
    await userEvent.clear(inDialog().getByRole('textbox', { name: '미션 이름' }))
    act(() => (dialog() as HTMLDialogElement).close())
    expect(savedNames()).toEqual(['9 스페어 X'])
  })

  it('이름을 지운 채 이 미션 빼기를 눌러도, 되돌리면 이름이 있는 채로 돌아온다', async () => {
    startWith({ missions: [catalog('9/X')] })
    await openEditor('9/X')
    await userEvent.clear(inDialog().getByRole('textbox', { name: '미션 이름' }))
    await userEvent.click(inDialog().getByRole('button', { name: '이 미션 빼기' }))
    expect(screen.getByText('‘9/X’ 미션을 뺐어요.')).toBeInTheDocument()
    await press('되돌리기')
    expect(saved().missions).toEqual([catalog('9/X')])
    expect(button(NEXT)).not.toHaveAccessibleDescription()
  })

  it('막 추가하고 아무것도 적지 않은 미션을 빼면 되돌리기를 남기지 않는다', async () => {
    open()
    await press('사이드 미션 직접 추가')
    await userEvent.click(inDialog().getByRole('button', { name: '이 미션 빼기' }))
    expect(saved().missions).toEqual([])
    expect(screen.queryByRole('button', { name: '되돌리기' })).not.toBeInTheDocument()
    expect(button('사이드 미션 직접 추가')).toHaveFocus()
  })

  it('칸을 히든으로 바꾼 추천 미션을 키보드로 끄면, 사이드 칸으로 돌아간 그 미션에 키보드 위치가 따라간다', () => {
    startWith({ missions: [{ ...catalog('9/X'), kind: 'team' }] })
    const toggle = within(section('히든 미션 · 팀')).getByRole('button', { name: '9/X' })
    toggle.focus()
    fireEvent.click(toggle, { detail: 0 })
    expect(saved().missions).toEqual([])
    expect(within(section('사이드 미션')).getByRole('button', { name: '9/X' })).toHaveFocus()
  })

  it('이 미션 빼기를 누르면 빼고 되돌릴 수 있다', async () => {
    startWith({ missions: [catalog('9/X'), catalog('XXX')] })
    await openEditor('XXX')
    await userEvent.click(inDialog().getByRole('button', { name: '이 미션 빼기' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(savedNames()).toEqual(['9/X'])
    expect(button('XXX')).toHaveFocus()
    await press('되돌리기')
    expect(savedNames()).toEqual(['9/X', 'XXX'])
  })

  it('직접 추가한 미션을 끄면 시트에서 지워지고, 되돌리면 돌아온다', async () => {
    const mine: Mission = { id: 'm-1', name: '7핀 처리', meaning: '', level: '보통', kind: 'personal' }
    startWith({ missions: [mine] })
    await press('7핀 처리')
    expect(screen.getByText('‘7핀 처리’ 미션을 지웠어요.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '7핀 처리' })).not.toBeInTheDocument()
    expect(button('사이드 미션 직접 추가')).toHaveFocus()
    await press('되돌리기')
    expect(saved().missions).toEqual([mine])
  })
})

describe('넘어갈 조건', () => {
  it('상품을 아직 다 넣지 않았으면 최종 확인 대신 이벤트 준비로 돌아간다 [제안 2026-12-29]', async () => {
    saveState({ ...PRIZES_READY, prizes: PRIZES_READY.prizes.map((p, i) => (i === 0 ? { ...p, quantity: 0 } : p)) })
    open()
    expect(screen.queryByRole('button', { name: NEXT })).not.toBeInTheDocument()
    await press('이벤트 준비로')
    expect(title()).toBe('이벤트 준비')
    expect(screen.getAllByRole('listitem')[1]).toHaveTextContent('레인 24개 · 1인당 350점 · 미션 0개')
  })

  it('이벤트 이름, 레인 수, 달성 점수만 있으면 미션이 없어도 최종 확인으로 간다', async () => {
    open()
    expect(button(NEXT)).not.toHaveAccessibleDescription()
    await press(NEXT)
    expect(title()).toBe('최종 확인과 이벤트 열기')
  })

  it('다음으로 간 뒤 뒤로 가기를 눌러도 이 화면으로 돌아오지 않는다', async () => {
    let navigate: NavigateFunction | undefined
    function Grab() {
      navigate = useNavigate()
      return null
    }
    render(
      <MemoryRouter initialEntries={['/owner/box', '/owner/missions']} initialIndex={1}>
        <AppRoutes role="operator" />
        <Grab />
      </MemoryRouter>,
    )
    await press(NEXT)
    await act(async () => void navigate?.(-1))
    expect(title()).toBe('상품 입력')
  })

  it('이벤트 이름을 지우면 이유가 보이고, 다음을 누르면 이름 칸으로 데려간다', async () => {
    open()
    await userEvent.clear(box('이벤트 이름'))
    expect(screen.queryByText('이벤트 이름을 적어 주세요.', { selector: '.field-error' })).not.toBeInTheDocument()
    expect(button(NEXT)).toHaveAccessibleDescription('이벤트 이름을 적어 주세요.')
    await press(NEXT)
    expect(title()).toBe('미션·달성 점수')
    expect(box('이벤트 이름')).toHaveFocus()
    expect(box('이벤트 이름')).toHaveAccessibleDescription('이벤트 이름을 적어 주세요.')
  })

  it('달성 점수를 지우면 다음을 누른 뒤 알리고, 잘못 적으면 바로 알린다', async () => {
    open()
    const score = box('1인당 시작 점수')
    await userEvent.clear(score)
    expect(screen.queryByText(/^팀은 합계로 봐요/)).not.toBeInTheDocument()
    expect(score).not.toHaveAccessibleDescription()
    await press(NEXT)
    expect(score).toHaveFocus()
    expect(score).toHaveAccessibleDescription('1인당 시작 점수를 적어 주세요.')

    await userEvent.type(score, '3001')
    expect(score).toHaveAccessibleDescription('시작 점수는 1부터 3,000까지 숫자로 적어 주세요.')
    expect(button(NEXT)).toHaveAccessibleDescription('시작 점수는 1부터 3,000까지 숫자로 적어 주세요.')
    expect(saved().basePerPerson).toBe(3001)

    await userEvent.clear(score)
    await userEvent.type(score, '400')
    expect(score).not.toHaveAccessibleDescription()
    expect(screen.getByText(/^팀은 합계로 봐요/)).toHaveTextContent('2명 800점 · 3명 1,200점 · 4명 1,600점')
    expect(saved().basePerPerson).toBe(400)
  })

  it.each(['0', '350.5', '많이'])('달성 점수 %j 는 적은 글자를 남겨 두고 고칠 방법을 알린다', async (text) => {
    open()
    const score = box('1인당 시작 점수')
    await userEvent.clear(score)
    await userEvent.type(score, text)
    expect(score).toHaveValue(text)
    expect(score).toHaveAccessibleDescription('시작 점수는 1부터 3,000까지 숫자로 적어 주세요.')
    await press(NEXT)
    expect(title()).toBe('미션·달성 점수')
  })

  it('같은 이름의 미션은 바로 알리고, 다음을 누르면 화면에서 먼저 보이는 미션의 고치기로 데려간다', async () => {
    startWith({ missions: [catalog('9/X')] })
    await press('히든 미션(팀) 직접 추가')
    await userEvent.keyboard('9/X')
    expect(inDialog().getByRole('textbox', { name: '미션 이름' })).toHaveAccessibleDescription(
      '같은 이름의 미션이 있어요. 이름을 바꾸거나 하나를 빼 주세요.',
    )
    await userEvent.click(inDialog().getByRole('button', { name: '완료' }))
    expect(button(NEXT)).toHaveAccessibleDescription('이름이 같은 미션이 있어요.')
    await press(NEXT)
    expect(title()).toBe('미션·달성 점수')
    const edit = within(section('사이드 미션')).getByRole('button', { name: '9/X 고치기' })
    expect(edit).toHaveFocus()
    expect(edit).toHaveAccessibleDescription('같은 이름의 미션이 있어요. 이름을 바꾸거나 하나를 빼 주세요.')
  })

  it('같은 이름이 사이드와 히든에 있으면, 저장된 순서와 관계없이 화면에서 위에 있는 사이드 미션으로 데려간다', async () => {
    const mine: Mission = { id: 'm-1', name: 'A', meaning: '', level: '보통', kind: 'personal' }
    startWith({ missions: [{ ...catalog('2인 480점 이상'), name: 'A' }, mine] })
    expect(savedNames()).toEqual(['A', 'A'])
    await press(NEXT)
    expect(within(section('사이드 미션')).getByRole('button', { name: 'A 고치기' })).toHaveFocus()
  })

  it('이름 없는 미션과 같은 이름의 미션이 함께 있으면, 이유와 키보드 위치 모두 이름 없는 미션을 가리킨다', async () => {
    const blank: Mission = { id: 'm-1', name: '', meaning: '첫 프레임 스트라이크', level: '보통', kind: 'personal' }
    startWith({ missions: [catalog('9/X'), { ...catalog('XXX'), name: '9/X' }, blank] })
    expect(button(NEXT)).toHaveAccessibleDescription('이름을 적어야 할 미션이 1개 있어요.')
    await press(NEXT)
    expect(button('이름 없는 미션 고치기')).toHaveFocus()
  })

  it('고칠 점이 그대로인 채 다음을 또 눌러도 그 칸으로 데려가고, 그 뒤 다른 칸에 적을 때 끌고 가지 않는다', async () => {
    open()
    await userEvent.clear(box('이벤트 이름'))
    await press(NEXT)
    expect(box('이벤트 이름')).toHaveFocus()
    await press(NEXT)
    expect(box('이벤트 이름')).toHaveFocus()
    await userEvent.click(box('점수를 보는 방법'))
    await userEvent.keyboard('XY')
    expect(box('점수를 보는 방법')).toHaveValue('2게임 합계XY')
    expect(box('이벤트 이름')).toHaveValue('')
  })

  it('다음을 누른 뒤에 직접 추가한 미션은 이름을 적기도 전에 잘못됐다고 하지 않는다', async () => {
    open()
    await userEvent.clear(box('1인당 시작 점수'))
    await press(NEXT)
    await userEvent.type(box('1인당 시작 점수'), '350')
    await press('사이드 미션 직접 추가')
    const name = inDialog().getByRole('textbox', { name: '미션 이름' })
    expect(name).toHaveFocus()
    expect(name).toHaveAttribute('aria-invalid', 'false')
    expect(name).not.toHaveAccessibleDescription()
  })

  it('이름 없이 뜻만 적은 미션은 남기고, 다음을 누르면 그 미션의 고치기로 데려간다', async () => {
    open()
    await press('사이드 미션 직접 추가')
    await userEvent.click(inDialog().getByRole('textbox', { name: '뜻 (볼러에게 보여요)' }))
    await userEvent.keyboard('첫 프레임 스트라이크')
    await userEvent.click(inDialog().getByRole('button', { name: '완료' }))
    expect(button(NEXT)).toHaveAccessibleDescription('이름을 적어야 할 미션이 1개 있어요.')
    await press(NEXT)
    expect(button('이름 없는 미션 고치기')).toHaveFocus()
    expect(button('이름 없는 미션')).toHaveAccessibleDescription(/미션 이름을 적어 주세요\.$/)
  })

  it('고칠 점이 여러 가지면 보이는 이유와 키보드 위치가 같은 것을 가리킨다', async () => {
    startWith({ missions: [catalog('9/X'), { ...catalog('XXX'), name: '9/X' }] })
    await userEvent.clear(box('1인당 시작 점수'))
    await press(NEXT)
    expect(button(NEXT)).toHaveAccessibleDescription('1인당 시작 점수를 적어 주세요.')
    expect(box('1인당 시작 점수')).toHaveFocus()
  })
})

// 꼭 적어야 하는 것과 처음에 비어 있는 것이 [확정]이다. 1부터 99까지인 것, 빈칸으로 데려가는 것, 이벤트가 열린 동안에도 고치는 것은 [제안]
describe('레인 수 [확정 2026-12-30]', () => {
  const lanes = () => box('레인 수')
  const ASK = '레인 수를 적어 주세요.'
  const RANGE = '레인 수는 1부터 99까지 숫자로 적어 주세요.'

  it('비어 있어도 다음을 누르기 전에는 잘못됐다고 하지 않는다. 누르면 알리고 그 칸으로 데려간다', async () => {
    startWith({ lanes: 0 })
    expect(lanes()).toHaveValue('')
    expect(lanes()).toHaveAttribute('aria-invalid', 'false')
    expect(lanes()).not.toHaveAccessibleDescription()
    expect(screen.queryByText(ASK, { selector: '.field-error' })).not.toBeInTheDocument()
    expect(button(NEXT)).toHaveAccessibleDescription(ASK)

    await press(NEXT)
    expect(title()).toBe('미션·달성 점수')
    expect(lanes()).toHaveFocus()
    expect(lanes()).toHaveAttribute('aria-invalid', 'true')
    expect(lanes()).toHaveAccessibleDescription(ASK)
  })

  it.each(['0', '100', '많이'])('레인 수 %j 는 적은 글자를 남겨 두고 고칠 방법을 바로 알린다', async (text) => {
    startWith({ lanes: 0 })
    await userEvent.type(lanes(), text)
    expect(lanes()).toHaveValue(text)
    expect(lanes()).toHaveAttribute('aria-invalid', 'true')
    expect(lanes()).toHaveAccessibleDescription(RANGE)
    expect(button(NEXT)).toHaveAccessibleDescription(RANGE)
    await press(NEXT)
    expect(title()).toBe('미션·달성 점수')
    expect(lanes()).toHaveFocus()
    expect(lanes()).toHaveValue(text)
  })

  it.each([1, 24, 99])('레인 수를 %i로 적으면 바로 저장되고, 껐다 켜도 남고, 최종 확인으로 갈 수 있다', async (n) => {
    const view = startWith({ lanes: 0 })
    await userEvent.type(lanes(), String(n))
    expect(saved()).toEqual({ ...SHEET, lanes: n })
    expect(lanes()).not.toHaveAccessibleDescription()

    reopen(view)
    expect(lanes()).toHaveValue(String(n))
    expect(button(NEXT)).not.toHaveAccessibleDescription()
    await press(NEXT)
    expect(title()).toBe('최종 확인과 이벤트 열기')
  })

  it('여러 칸이 비었으면 이벤트 이름, 레인 수, 시작 점수의 순서로 하나씩 알리고 데려간다', async () => {
    startWith({ name: '', lanes: 0, basePerPerson: 0 })
    for (const [name, reason, right] of [
      ['이벤트 이름', '이벤트 이름을 적어 주세요.', '연말 이벤트'],
      ['레인 수', ASK, '24'],
      ['1인당 시작 점수', '1인당 시작 점수를 적어 주세요.', '350'],
    ]) {
      expect(button(NEXT)).toHaveAccessibleDescription(reason)
      await press(NEXT)
      expect(box(name)).toHaveFocus()
      expect(box(name)).toHaveAccessibleDescription(reason)
      await userEvent.type(box(name), right)
      expect(box(name)).not.toHaveAccessibleDescription()
    }
    await press(NEXT)
    expect(title()).toBe('최종 확인과 이벤트 열기')
  })

  it('숫자 자판을 띄우고, 들어가면 적힌 수를 바로 바꿔 쓸 수 있다. Enter 를 누르면 다음 칸으로 간다', async () => {
    open()
    expect(lanes()).toHaveAttribute('inputmode', 'numeric')
    expect(lanes()).toHaveAttribute('enterkeyhint', 'next')
    await userEvent.click(box('이벤트 이름'))
    await userEvent.keyboard('{Enter}32{Enter}')
    expect(saved().lanes).toBe(32)
    expect(box('점수를 보는 방법')).toHaveFocus()
  })

  it('이벤트가 열린 동안에도 고칠 수 있고, 바로 저장되어 껐다 켜도 남는다', async () => {
    const state = openEvent()
    saveState(state)
    const view = open()
    expect(title()).toBe('글자·레인 수 고치기')
    expect(lanes()).toHaveValue('60')
    await userEvent.clear(lanes())
    await userEvent.type(lanes(), '72')
    // 레인 수만 바뀐다
    expect(loadState()).toEqual({ kind: 'ok', state: { ...state, setup: { ...state.setup, lanes: 72 } } })

    reopen(view)
    expect(lanes()).toHaveValue('72')
    await press('직원 화면으로')
    expect(title()).toBe('직원 화면')
  })

  it.each([
    ['비우면', '', ASK],
    ['0을 적으면', '0', RANGE],
    ['100을 적으면', '100', RANGE],
    ['글자를 적으면', '많이', RANGE],
  ])('이벤트가 열린 동안 %s 전에 적은 수를 두고 그렇다고 바로 알린다. 고칠 때까지 직원 화면으로 넘어가지 않는다', async (_when, text, error) => {
    const state = openEvent()
    saveState(state)
    const view = open()
    await userEvent.clear(lanes())
    // 한 글자씩 적는 대로 저장되지만, 다 적은 것이 잘못됐으면 들어올 때의 수로 돌아온다 (100을 적는 사이의 1과 10이 남지 않는다)
    if (text !== '') await userEvent.type(lanes(), text)
    expect(lanes()).toHaveValue(text)
    expect(lanes()).toHaveAccessibleDescription(`${error} 고치기 전까지 전에 적은 60개로 둬요.`)
    expect(loadState()).toEqual({ kind: 'ok', state })
    expect(button('직원 화면으로')).toHaveAccessibleDescription(error)
    await press('직원 화면으로')
    expect(title()).toBe('글자·레인 수 고치기')
    expect(lanes()).toHaveFocus()

    // 그대로 나갔다 와도 전에 적은 수가 남아 있다
    reopen(view)
    expect(lanes()).toHaveValue('60')
    expect(lanes()).not.toHaveAccessibleDescription()
  })

  it('레인 수가 생기기 전에 연 이벤트에서는 들어오면 바로 적어 달라고 한다. 전에 적은 수가 없으니 둔다고 하지도 않는다', async () => {
    saveState(openEvent(undefined, { ...openEvent().setup, lanes: 0 }))
    open()
    expect(lanes()).toHaveValue('')
    expect(lanes()).toHaveAccessibleDescription(ASK)
    await userEvent.type(lanes(), '24')
    expect(saved().lanes).toBe(24)
    expect(lanes()).not.toHaveAccessibleDescription()
    await press('직원 화면으로')
    expect(title()).toBe('직원 화면')
  })
})

describe('기본 뽑기권과 고를 수 있는 미션 수', () => {
  it('− + 로 바꾸고, 끝에 닿으면 더 바뀌지 않는다', async () => {
    open()
    const more = button('달성 점수 이상이면 1인당 뽑기권 늘리기')
    for (let i = 0; i < 4; i += 1) await userEvent.click(more)
    expect(document.getElementById('setup-base-draws')).toHaveTextContent('5장')
    expect(more).toHaveAttribute('aria-disabled', 'true')
    expect(more).toHaveFocus()
    for (let i = 0; i < 6; i += 1) await press('달성 점수 이상이면 1인당 뽑기권 줄이기')
    expect(document.getElementById('setup-base-draws')).toHaveTextContent('0장')
    await press('1인당 고를 수 있는 사이드 미션 늘리기')
    expect(saved()).toMatchObject({ baseDraws: 0, maxPicks: 4 })
    for (let i = 0; i < 5; i += 1) await press('1인당 고를 수 있는 사이드 미션 줄이기')
    expect(saved().maxPicks).toBe(1)
  })
})

describe('점수 규칙과 이용 안내 [확정 2026-12-24]', () => {
  const amount = (label: string) => screen.getByRole('group', { name: label }).querySelector('output')?.textContent

  it('접어 둔 채로 지금 값만 한 줄로 보이고, 고치면 그 줄도 바뀐다 [확정 2026-12-29]', async () => {
    open()
    expect([isOpen(RULES), isOpen(NOTICE)]).toEqual([false, false])
    expect(screen.queryByRole('group', { name: '여자 핸디 (게임당)' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: /한 줄에 하나씩/ })).not.toBeInTheDocument()
    expect(button(RULES)).toHaveAccessibleDescription('1등마다 5점씩 올라요 · 여자 핸디 30점 · 프로 남자 410점, 여자 400점')
    // 참가비는 볼링장마다 달라, 펼치지 않아도 보이게 첫 줄을 적는다
    expect(button(NOTICE)).toHaveAccessibleDescription('7줄 · 참가비는 1조(2게임)당 6,000원이에요. 게임비는 따로 내요.')

    await press(RULES)
    await press('1등이 나올 때마다 오르는 점수 늘리기')
    await userEvent.clear(box('프로 남자'))
    await press(RULES)
    expect(isOpen(RULES)).toBe(false)
    expect(button(RULES)).toHaveAccessibleDescription('1등마다 6점씩 올라요 · 여자 핸디 30점 · 프로 여자 400점')

    await press(NOTICE)
    await userEvent.clear(screen.getByRole('textbox', { name: /한 줄에 하나씩/ }))
    expect(button(NOTICE)).toHaveAccessibleDescription('적은 것이 없어요')
  })

  it('쓰는 점수 규칙이 없으면 없다고 적는다', () => {
    startWith({ scoreRules: { rise: 0, womanHandicap: 0, games: 2, proMan: 0, proWoman: 0 } })
    expect(button(RULES)).toHaveAccessibleDescription('쓰는 규칙이 없어요')
  })

  it('시트 값이 채워져 있고, 고치면 바로 저장된다', async () => {
    open()
    await press(RULES)
    expect(amount('1등이 나올 때마다 오르는 점수')).toBe('5점')
    expect(screen.getByText('1인당 점수예요. 월요일마다, 그리고 새 회차에 시작 점수로 돌아가요.')).toBeInTheDocument()
    expect(amount('여자 핸디 (게임당)')).toBe('15점')
    expect(amount('핸디를 주는 게임 수')).toBe('2게임')
    expect(screen.getByText('1인당 모두 30점이에요.')).toBeInTheDocument()
    expect(box('프로 남자')).toHaveValue('410')
    expect(box('프로 여자')).toHaveValue('400')

    await press('1등이 나올 때마다 오르는 점수 늘리기')
    await press('핸디를 주는 게임 수 늘리기')
    await userEvent.clear(box('프로 여자'))
    await userEvent.type(box('프로 여자'), '395')
    expect(saved().scoreRules).toEqual({ rise: 6, womanHandicap: 15, games: 3, proMan: 410, proWoman: 395 })
  })

  it('쓰지 않는 규칙의 칸은 숨기고, 프로 점수를 비우면 쓰지 않는다', async () => {
    startWith({ scoreRules: { ...SHEET.scoreRules, rise: 0, womanHandicap: 0 } })
    await press(RULES)
    expect(screen.queryByRole('group', { name: '핸디를 주는 게임 수' })).not.toBeInTheDocument()
    await userEvent.clear(box('프로 남자'))
    expect(box('프로 남자')).not.toHaveAccessibleDescription()
    expect(saved().scoreRules.proMan).toBe(0)
    await press(NEXT)
    expect(title()).toBe('최종 확인과 이벤트 열기')
  })

  it('프로 점수에 숫자가 아닌 글자를 적으면 알리고, 접어 두었어도 다음을 누르면 펼쳐 그 칸으로 데려간다', async () => {
    open()
    await press(RULES)
    await userEvent.clear(box('프로 여자'))
    await userEvent.type(box('프로 여자'), '사백')
    const error = '프로 점수는 1부터 3,000까지 숫자로 적거나 비워 주세요.'
    expect(box('프로 여자')).toHaveAccessibleDescription(error)
    expect(button(NEXT)).toHaveAccessibleDescription(error)
    await press(RULES)
    expect(isOpen(RULES)).toBe(false)
    expect(button(RULES)).toHaveAccessibleDescription(error)
    await press(NEXT)
    expect(title()).toBe('미션·달성 점수')
    expect(isOpen(RULES)).toBe(true)
    expect(box('프로 여자')).toHaveFocus()
  })

  it('프로 점수를 잘못 적은 채 다른 길로 나가도 이벤트를 열 수 없고, 돌아오면 펼쳐진 채 고칠 칸이 보인다', async () => {
    const view = open()
    await press(RULES)
    await userEvent.clear(box('프로 남자'))
    await userEvent.type(box('프로 남자'), '410점')
    expect(saved().scoreRules.proMan).toBe(BAD_PRO)
    const state = loadState()
    expect(state.kind === 'ok' && canOpen({ ...state.state, prizes: [...EXAMPLE_PRIZES] })).toBe(false)
    view.unmount()
    open()
    expect(box('프로 남자')).toHaveValue('?')
    expect(box('프로 남자')).toHaveAccessibleDescription(/^프로 점수는 1부터/)
    await userEvent.clear(box('프로 남자'))
    await userEvent.type(box('프로 남자'), '410')
    expect(saved().scoreRules.proMan).toBe(410)
  })

  it('핸디가 시작 점수보다 크면 접힌 줄에 알리고, 다음을 누르면 펼쳐 핸디를 줄이는 버튼으로 데려간다', async () => {
    const error = '여자 핸디가 시작 점수보다 작아야 해요.'
    open()
    await userEvent.clear(box('1인당 시작 점수'))
    await userEvent.type(box('1인당 시작 점수'), '30')
    expect(isOpen(RULES)).toBe(false)
    expect(button(RULES)).toHaveAccessibleDescription(error)
    await press(NEXT)
    const less = button('여자 핸디 (게임당) 줄이기')
    expect(less).toHaveFocus()
    expect(less).toHaveAccessibleDescription(error)
    await userEvent.click(less)
    expect(less).not.toHaveAccessibleDescription()
    await press(NEXT)
    expect(title()).toBe('최종 확인과 이벤트 열기')
  })

  it('핸디가 시작 점수보다 큰 채로 들어오면 점수 규칙이 펼쳐져 있다. 화면은 맨 위에 그대로 있다', async () => {
    const into = vi.spyOn(Element.prototype, 'scrollIntoView')
    startWith({ basePerPerson: 30 })
    expect(isOpen(RULES)).toBe(true)
    expect(screen.getByText('여자 핸디가 시작 점수보다 작아야 해요.', { selector: '.field-error' })).toBeInTheDocument()
    expect(into).not.toHaveBeenCalled()
    // 접었다가 직접 펼칠 때는 아래 버튼에 가려지지 않게 옮긴다
    await press(RULES)
    await press(RULES)
    expect(into).toHaveBeenCalledTimes(1)
  })

  it('이용 안내는 여러 줄로 고치고, Enter 를 눌러도 다음 칸으로 가지 않는다', async () => {
    open()
    await press(NOTICE)
    const notice = box('참가비, 이용 제한처럼 볼러가 알아야 할 것 (한 줄에 하나씩)')
    await userEvent.clear(notice)
    await userEvent.type(notice, '첫 줄{Enter}둘째 줄')
    expect(notice).toHaveFocus()
    expect(saved().notice).toBe('첫 줄\n둘째 줄')
  })

  it('열린 동안에는 점수 규칙은 볼 수만 있고, 이용 안내는 고칠 수 있다', async () => {
    const state = openEvent(undefined, { ...SHEET, missions: [] })
    saveState(state)
    open()
    await press(RULES)
    await press(NOTICE)
    const rules = screen.getByRole('region', { name: RULES })
    expect(within(rules).getAllByRole('button')).toEqual([button(RULES)])
    expect(within(rules).queryByRole('textbox')).not.toBeInTheDocument()
    expect(rules).toHaveTextContent('1등이 나올 때마다1인당 5점씩 올라요월요일마다, 그리고 새 회차에 시작 점수로 돌아가요.')
    expect(rules).toHaveTextContent('여자 핸디게임당 15점 × 2게임 = 30점')
    expect(rules).toHaveTextContent('프로 점수남자 410점 · 여자 400점')
    await userEvent.type(box('참가비, 이용 제한처럼 볼러가 알아야 할 것 (한 줄에 하나씩)'), '!')
    expect(saved().notice).toBe(`${state.setup.notice}!`)
    expect(saved().scoreRules).toEqual(state.setup.scoreRules)
  })
})

describe('키보드', () => {
  it('Enter 로 이름 → 레인 수 → 점수를 보는 방법 → 1인당 시작 점수로 간다', async () => {
    open()
    await userEvent.click(box('이벤트 이름'))
    await userEvent.keyboard('{Enter}')
    expect(box('레인 수')).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(box('점수를 보는 방법')).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(box('1인당 시작 점수')).toHaveFocus()
  })

  it('한글을 조합하는 중에 누른 Enter 로는 다음 칸으로 넘어가지 않는다', () => {
    open()
    const name = box('이벤트 이름')
    name.focus()
    fireEvent.keyDown(name, { key: 'Enter', isComposing: true })
    expect(name).toHaveFocus()
  })
})

describe('두 번 빨리 누르기', () => {
  it('미션 칸을 두 번 빨리 눌러도 켜진 채로 있다', () => {
    open()
    fireEvent.click(button('XXX'), { detail: 1 })
    fireEvent.click(button('XXX'), { detail: 2 })
    expect(savedNames()).toEqual(['XXX'])
  })

  it('직접 추가한 미션을 두 번 눌러 끄면, 올라온 칸이나 버튼이 눌려도 세지 않는다', () => {
    const mine: Mission = { id: 'm-1', name: '7핀 처리', meaning: '', level: '보통', kind: 'personal' }
    startWith({ missions: [mine] })
    fireEvent.click(button('7핀 처리'), { detail: 1 })
    fireEvent.click(button('사이드 미션 직접 추가'), { detail: 2 })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(button('되돌리기'), { detail: 2 })
    expect(saved().missions).toEqual([])
  })

  it('i 와 고치기를 두 번 빨리 눌러 두 번째가 막 나온 창에 닿아도, 선택지나 버튼이 눌리지 않는다', () => {
    startWith({ missions: [catalog('9/X')] })
    fireEvent.click(button('9/X 설명 보기'), { detail: 1 })
    const info = () => screen.getByRole('dialog', { name: '9/X' })
    fireEvent.click(within(info()).getByRole('button', { name: '고치기' }), { detail: 2 })
    expect(info()).toBeInTheDocument()
    fireEvent.click(within(info()).getByRole('button', { name: '고치기' }), { detail: 1 })
    fireEvent.click(inDialog().getByRole('radio', { name: '히든 미션 (팀)' }), { detail: 2 })
    fireEvent.click(inDialog().getByText('어려움'), { detail: 2 })
    fireEvent.click(inDialog().getByRole('button', { name: '이 미션 빼기' }), { detail: 2 })
    expect(saved().missions).toEqual([catalog('9/X')])
    expect(dialog()).toBeInTheDocument()
    // 한 번 누르면 그대로 바뀐다
    fireEvent.click(inDialog().getByRole('radio', { name: '히든 미션 (팀)' }), { detail: 1 })
    expect(saved().missions).toEqual([{ ...catalog('9/X'), kind: 'team' }])
  })

  it('키보드로 누르면(detail 0) 그대로 켜고 끈다', () => {
    open()
    fireEvent.click(button('XXX'), { detail: 0 })
    expect(savedNames()).toEqual(['XXX'])
  })
})

describe('저장하지 못했을 때', () => {
  const fail = () =>
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })

  it('켠 미션을 버리지 않는다. 나갔다 와도 그대로 보이고, 다시 저장하면 함께 저장된다', async () => {
    open()
    const full = fail()
    await press('XXX')
    expect(saved().missions).toEqual([])
    await press(NEXT)
    expect(title()).toBe('미션·달성 점수')
    expect(button(NEXT)).toHaveAccessibleDescription(/아직 저장하지 못했어요/)

    await userEvent.click(screen.getByRole('link', { name: '이벤트 준비' }))
    await userEvent.click(screen.getByRole('link', { name: /^미션( 정하기|·달성 점수 고치기)$/ }))
    expect(isOn('XXX')).toBe(true)
    full.mockRestore()
    await press('다시 저장하기')
    expect(savedNames()).toEqual(['XXX'])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('저장하지 못하는 동안 껐다가 되돌린 미션은 남는다', async () => {
    startWith({ missions: [catalog('XXX')] })
    const full = fail()
    await press('XXX')
    await press('되돌리기')
    await userEvent.click(screen.getByRole('link', { name: '이벤트 준비' }))
    full.mockRestore()
    await press('다시 저장하기')
    expect(savedNames()).toEqual(['XXX'])
  })
})

it('미션을 고쳐도 상품과 접수·뽑기 기록은 그대로다', async () => {
  const BALL = { id: 'ball', name: '볼', grade: 1 as const, quantity: 2 }
  const SNACK = { id: 'snack', name: '스낵', grade: 4 as const, quantity: 68 }
  const opened = openEvent([BALL, SNACK])
  const joined = acceptEntry(addEntry(opened, [[]], NOW)!, 1, 11)!
  const drawing = startDrawing(judgeEntry(joined, 1, { passed: true, succeeded: [[]], teamSucceeded: [] })!, 1)!
  const state = closeResult(voidTickets(drawForEntry(drawing, NOW, () => 0)!, 1)!)
  saveState(state)
  open()
  await userEvent.type(box('이벤트 이름'), '!')
  expect(loadState()).toEqual({ kind: 'ok', state: { ...state, setup: { ...state.setup, name: `${state.setup.name}!` } } })
  expect(state.draws).toHaveLength(1)
})

describe('이벤트가 열린 동안은 글자와 레인 수만 고친다 [확정 2026-12-17, 레인 수는 제안 2026-12-30]', () => {
  const pressedButtons = () => screen.queryAllByRole('button').filter((b) => b.hasAttribute('aria-pressed'))

  it('달성 점수·뽑기권 수는 글자로만 보이고, 켠 미션만 보이며 켜고 끄거나 더할 수 없다', () => {
    const state = openEvent()
    saveState(state)
    open()
    expect(screen.getByText(/^이벤트가 열려 있어 글자와 레인 수만 고칠 수 있어요/)).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: '1인당 시작 점수' })).not.toBeInTheDocument()
    const fixed = (label: string) => screen.getByText(label).parentElement?.textContent
    expect(fixed('1인당 시작 점수')).toBe('1인당 시작 점수350점 이상')
    expect(fixed('달성 점수 이상이면 1인당 뽑기권')).toBe('달성 점수 이상이면 1인당 뽑기권2장')
    expect(fixed('1인당 고를 수 있는 사이드 미션')).toBe('1인당 고를 수 있는 사이드 미션3개')
    expect(screen.queryByRole('button', { name: /^달성 점수 이상이면/ })).not.toBeInTheDocument()
    expect(pressedButtons()).toEqual([])
    expect(screen.queryByRole('button', { name: /추가$/ })).not.toBeInTheDocument()
    const names = (name: '사이드 미션' | '히든 미션 · 개인' | '히든 미션 · 팀') =>
      [...section(name).querySelectorAll('.mission-name')].map((el) => el.textContent)
    expect(names('사이드 미션')).toEqual(['더블 스타트', '터키', '끝자리 0', '5프레임 X', '1 1'])
    expect(names('히든 미션 · 개인')).toEqual(['칠 텐', '퍼펙트'])
    expect(names('히든 미션 · 팀')).toEqual(['2인 480점 이상', '팀 퍼펙트'])
    // 글자와 레인 수는 고칠 수 있다
    expect(box('이벤트 이름')).toBeInTheDocument()
    expect(box('레인 수')).toHaveValue('60')
    expect(box('점수를 보는 방법')).toBeInTheDocument()
    expect(loadState()).toEqual({ kind: 'ok', state })
  })

  it('미션 고치기 창에서는 이름과 뜻만 고치고, 칸·난이도와 빼기는 없다', async () => {
    const state = openEvent()
    saveState(state)
    open()
    await press('터키 고치기')
    expect(inDialog().queryAllByRole('radio')).toEqual([])
    expect(inDialog().queryByRole('button', { name: '이 미션 빼기' })).not.toBeInTheDocument()
    expect(dialog()).toHaveTextContent('사이드 미션 (개인) · 보통')
    expect(dialog()).toHaveTextContent('이벤트가 열린 동안에는 바꿀 수 없어요.')
    await userEvent.clear(inDialog().getByRole('textbox', { name: '미션 이름' }))
    await userEvent.type(inDialog().getByRole('textbox', { name: '미션 이름' }), '연속 3스트라이크')
    await userEvent.type(inDialog().getByRole('textbox', { name: /^뜻/ }), '!')
    await userEvent.click(inDialog().getByRole('button', { name: '완료' }))
    expect(document.getElementById('turkey-toggle')).toHaveFocus()

    const after = saved()
    expect(after.missions.map((m) => m.name)).toEqual(state.setup.missions.map((m) => (m.id === 'turkey' ? '연속 3스트라이크' : m.name)))
    expect(after.missions.find((m) => m.id === 'turkey')).toEqual({
      ...state.setup.missions.find((m) => m.id === 'turkey'),
      name: '연속 3스트라이크',
      meaning: '터키!',
    })
    expect(loadState()).toMatchObject({ kind: 'ok', state: { status: 'open', box: state.box, entries: [], draws: [] } })
  })

  it('이름을 비우고 닫으면 원래 이름으로 돌아간다', async () => {
    saveState(openEvent())
    open()
    await press('터키 고치기')
    await userEvent.clear(inDialog().getByRole('textbox', { name: '미션 이름' }))
    await userEvent.click(inDialog().getByRole('button', { name: '완료' }))
    expect(savedNames()).toContain('터키')
  })

  it('켠 미션이 없으면 칸마다 알려 준다', () => {
    saveState(openEvent(undefined, { ...openEvent().setup, missions: [] }))
    open()
    expect(within(section('사이드 미션')).getByText('켠 미션이 없어요.')).toBeInTheDocument()
    expect(within(section('히든 미션 · 팀')).getByText('켠 미션이 없어요.')).toBeInTheDocument()
  })

  it('열기를 취소하면 볼링 중인 팀이 있어도 모두 고칠 수 있고, 그 팀은 신청할 때의 내용으로 확인한다고 알린다 [확정 2026-12-22]', async () => {
    const before = acceptEntry(addEntry(openEvent(), [['turkey']], NOW)!, 1, 11)!
    saveState(cancelOpen(before)!)
    const view = open()
    expect(
      screen.getByText('아직 뽑지 않은 1팀은 신청할 때의 미션과 달성 점수로 확인해요. 여기서 바꾼 내용은 새로 신청하는 팀부터 써요.'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/글자와 레인 수만 고칠 수 있어요/)).not.toBeInTheDocument()
    // 화면을 열기만 해서는 아무것도 남기지 않는다
    expect(loadState()).toEqual({ kind: 'ok', state: cancelOpen(before) })

    await press('터키')
    const after = loadState()
    expect(savedNames()).not.toContain('터키')
    expect(after).toMatchObject({ kind: 'ok', state: { pastSetups: [before.setup], entries: [{ no: 1, pastSetup: 0 }] } })
    view.unmount()

    // 진행 중인 팀이 없으면 안내도 없다
    saveState({ ...cancelOpen(before)!, entries: [] })
    open()
    expect(screen.queryByText(/아직 뽑지 않은/)).not.toBeInTheDocument()
  })

  it('이벤트 이름을 비우면 저장하지 않고 바로 알려 준다. 볼러에게는 전 이름이 보인다', async () => {
    const state = openEvent()
    saveState(state)
    const view = open()
    await userEvent.clear(box('이벤트 이름'))
    expect(box('이벤트 이름')).toHaveAccessibleDescription(
      '이벤트 이름을 적어 주세요. 고치기 전까지 볼러에게는 전에 적은 이름이 보여요.',
    )
    expect(saved().name).toBe(state.setup.name)
    await userEvent.type(box('이벤트 이름'), '연말')
    expect(saved().name).toBe('연말')
    reopen(view)
    expect(box('이벤트 이름')).toHaveValue('연말')
  })

  it('다른 미션과 같은 이름으로 바꾸면 저장하지 않고 창 안에서 알려 준다', async () => {
    saveState(openEvent())
    open()
    await press('터키 고치기')
    const nameBox = inDialog().getByRole('textbox', { name: '미션 이름' })
    // 적는 대로 저장되므로 한 번에 붙여 넣는다 (한 글자씩 치면 '더블 스타'까지는 저장된다)
    await userEvent.clear(nameBox)
    await userEvent.paste('더블 스타트')
    expect(nameBox).toHaveAccessibleDescription(
      '같은 이름의 미션이 있어요. 이름을 바꿔 주세요. 고치기 전까지 볼러에게는 전에 적은 이름이 보여요.',
    )
    expect(savedNames().filter((n) => n === '더블 스타트')).toHaveLength(1)
    expect(savedNames()).toContain('터키')
  })

  it('Enter 로 이름 → 레인 수 → 점수를 보는 방법으로 가고, 거기서는 다음 칸이 없으므로 키보드를 닫는다', async () => {
    saveState(openEvent())
    open()
    await userEvent.click(box('이벤트 이름'))
    await userEvent.keyboard('{Enter}')
    expect(box('레인 수')).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    const guide = box('점수를 보는 방법')
    expect(guide).toHaveFocus()
    expect(guide).toHaveAttribute('enterkeyhint', 'done')
    await userEvent.keyboard('{Enter}')
    expect(guide).not.toHaveFocus()
  })
})
