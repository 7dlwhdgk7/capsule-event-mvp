// Task 22: 화면이 멈추거나 저장이 안 될 때 알려 준다 [확정 2026-12-22]
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOME_HEADING } from '../../tests/fixtures/home'
import { AppRoutes } from '../App'
import { FULL_BOX } from '../data/prizes'
import { reloadApp } from '../reloadApp'
import { STORAGE_KEY, createInitialState } from '../storage/store'
import { ErrorBoundary } from './ErrorScreen'

vi.mock('../reloadApp', () => ({ reloadApp: vi.fn() }))

const saved = (): unknown => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
const PLAYED = { ...createInitialState(FULL_BOX), nickname: '회원1', tickets: 2 }

beforeEach(() => {
  localStorage.clear()
  vi.mocked(reloadApp).mockClear()
})
afterEach(() => {
  vi.restoreAllMocks()
  window.location.hash = ''
})

describe('화면이 멈췄을 때', () => {
  function Broken(): never {
    throw new Error('테스트로 낸 문제')
  }
  const openBroken = () => {
    // React 가 콘솔에 남기는 오류 글은 이 테스트에서 일부러 낸 것이다
    vi.spyOn(console, 'error').mockImplementation(() => {})
    localStorage.setItem(STORAGE_KEY, JSON.stringify(PLAYED))
    render(
      <ErrorBoundary place="/draw">
        <Broken />
      </ErrorBoundary>,
    )
  }

  it('하얀 화면 대신 안내를 보여 주고 위치를 그리로 옮긴다. 체험판 띠도 그대로 있다', () => {
    openBroken()
    expect(screen.getByRole('heading', { level: 1, name: '화면을 여는 데 문제가 생겼어요' })).toHaveFocus()
    expect(screen.getByRole('complementary', { name: '체험판 안내' })).toBeInTheDocument()
  })

  it('"다시 열기"는 홈에서 앱을 다시 읽고 기록은 건드리지 않는다 (한 화면만 문제여도 빠져나오게)', async () => {
    window.location.hash = '#/draw'
    openBroken()
    await userEvent.click(screen.getByRole('button', { name: '다시 열기' }))
    expect(window.location.hash).toBe('#/')
    expect(reloadApp).toHaveBeenCalledOnce()
    expect(saved()).toEqual(PLAYED)
  })

  it('"처음부터 다시 체험"은 한 번 더 묻고, 지운 뒤 홈에서 다시 연다', async () => {
    window.location.hash = '#/draw'
    openBroken()
    const button = screen.getByRole('button', { name: '처음부터 다시 체험' })
    await userEvent.click(button)
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '닫기' }))
    expect(button).toHaveFocus()
    expect(saved()).toEqual(PLAYED)

    await userEvent.click(button)
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '모두 지우고 다시 체험' }))
    expect(saved()).toEqual(createInitialState(FULL_BOX))
    expect(window.location.hash).toBe('#/')
    expect(reloadApp).toHaveBeenCalledOnce()
  })

  it('다른 닉네임의 기록이 있으면 확인 창에서 함께 지워진다고 알린다', async () => {
    openBroken()
    const { participations, tickets, draws } = PLAYED
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...PLAYED, others: [{ nickname: '회원2', participations, tickets, draws }] }),
    )
    await userEvent.click(screen.getByRole('button', { name: '처음부터 다시 체험' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('다른 닉네임으로 체험한 기록도 함께 지워져요.')
  })

  it('앱 전체를 감싸고 있고, 뒤로 가면 멀쩡한 화면이 다시 나온다', async () => {
    function Moves() {
      const navigate = useNavigate()
      return (
        <>
          <button onClick={() => void navigate(-1)}>테스트용 뒤로</button>
          <button onClick={() => void navigate('/my')}>테스트용 마이페이지</button>
        </>
      )
    }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(Date.prototype, 'toLocaleDateString').mockImplementation(() => {
      throw new Error('테스트로 낸 문제')
    })
    const draws = [
      { id: 'd1', prizeId: 'ball-towel', prizeName: '볼타올', grade: 3, round: 1, drawnAt: '2026-12-22T03:01:00.000Z', shipping: 'none' },
    ]
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...PLAYED, draws }))
    render(
      <MemoryRouter initialEntries={['/', '/my']} initialIndex={1}>
        <AppRoutes />
        <Moves />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { level: 1, name: '화면을 여는 데 문제가 생겼어요' })).toBeInTheDocument()
    // 위쪽 막대까지 통째로 바뀐다 (막대나 메뉴에서 문제가 생겨도 안내가 나온다)
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.getAllByRole('complementary', { name: '체험판 안내' })).toHaveLength(1)

    await userEvent.click(screen.getByText('테스트용 뒤로'))
    expect(screen.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeInTheDocument()

    // 멀쩡한 화면에서 옮겨 가다가 멈춰도 안내가 나온다
    await userEvent.click(screen.getByText('테스트용 마이페이지'))
    expect(screen.getByRole('heading', { level: 1, name: '화면을 여는 데 문제가 생겼어요' })).toBeInTheDocument()
  })
})

describe('저장이 안 될 때', () => {
  const NOTICE = '이 브라우저에는 기록이 저장되지 않아요. 창을 닫거나 새로고침하면 사라져요.'
  const openAt = (path: string) =>
    render(
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>,
    )

  it('저장이 되면 알림이 없다', () => {
    openAt('/')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('저장할 수 없는 브라우저면 앱을 열 때부터 알리고, 화면은 그대로 쓸 수 있다', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('막힘')
    })
    openAt('/')
    expect(screen.getByRole('alert')).toHaveTextContent(NOTICE)
    expect(screen.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeInTheDocument()
  })

  it('뽑기 무대에서는 기계와 버튼을 밀어내지 않게 본문 아래에서 알린다', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(PLAYED))
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('막힘')
    })
    openAt('/draw')
    expect(screen.getByRole('alert')).toHaveTextContent(NOTICE)
    expect(screen.getByRole('main').nextElementSibling).toBe(screen.getByRole('alert'))
  })

  it('저장이 막힌 채 "처음부터 다시 체험"을 눌러도 알림이 남는다', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('막힘')
    })
    openAt('/')
    await userEvent.click(screen.getByRole('button', { name: '메뉴' }))
    await userEvent.click(screen.getByRole('button', { name: '처음부터 다시 체험' }))
    await userEvent.click(screen.getByRole('button', { name: '모두 지우고 다시 체험' }))
    expect(screen.getByRole('alert')).toHaveTextContent(NOTICE)
  })

  it('쓰는 도중에 저장이 안 되기 시작하면 그때 알리고, 다시 저장되면 거둔다', async () => {
    openAt('/login')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('가득 참')
    })
    await userEvent.type(screen.getByRole('textbox', { name: '닉네임' }), '회원1')
    await userEvent.click(screen.getByRole('checkbox', { name: '모두 동의' }))
    await userEvent.click(screen.getByRole('button', { name: '시작하기' }))
    expect(screen.getByRole('link', { name: '회원1님 마이페이지' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(NOTICE)

    full.mockRestore()
    await userEvent.click(screen.getByRole('button', { name: '메뉴' }))
    await userEvent.click(screen.getByRole('button', { name: '로그아웃' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
