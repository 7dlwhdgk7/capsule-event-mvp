// Task 11 완료 확인: 이벤트 상세 → 참여하기 → 닉네임 "회원1" 입력·동의 → 결제 화면으로 가고 헤더에 "회원1님"이 보인다.
// 새로고침해도 로그인 상태가 유지된다.
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { HOME_HEADING, LOGIN_HEADING } from '../../tests/fixtures/home'
import { AppRoutes } from '../App'
import { FULL_BOX } from '../data/prizes'
import type { AppState } from '../domain/types'
import { ROUTES, loginState, returnPath, returnsBack } from '../routes'
import { STORAGE_KEY, createInitialState } from '../storage/store'

type Entry = string | { pathname: string; state?: unknown }

function Address() {
  return <output aria-label="지금 주소">{useLocation().pathname}</output>
}

/** 브라우저의 뒤로 가기 */
function Back() {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => void navigate(-1)}>
      뒤로 가기
    </button>
  )
}

/** 저장된 기록이 있는 휴대폰에서 연다 (새로고침도 같은 방법) */
function open(entries: Entry[], saved?: Partial<AppState>) {
  cleanup()
  if (saved) localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...createInitialState(FULL_BOX), ...saved }))
  render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <AppRoutes />
      <Address />
      <Back />
    </MemoryRouter>,
  )
}
const saved = (): AppState => JSON.parse(localStorage.getItem(STORAGE_KEY)!)
const address = () => screen.getByLabelText('지금 주소').textContent
const heading = (name: string) => screen.queryByRole('heading', { level: 1, name })
const header = () => within(screen.getByRole('banner'))

const nickname = () => screen.getByRole('textbox', { name: '닉네임' })
const hint = () => document.getElementById(nickname().getAttribute('aria-describedby')!)!
const box = (name: string) => screen.getByRole('checkbox', { name })
const all = () => box('모두 동의')
const terms = () => box('[필수] 이용약관 동의')
const privacy = () => box('[필수] 개인정보 수집·이용 동의')
const start = () => screen.getByRole('button', { name: '시작하기' })

/** 닉네임을 넣고 모두 동의한 뒤 시작하기 */
async function signIn(name = '회원1') {
  await userEvent.type(nickname(), name)
  await userEvent.click(all())
  await userEvent.click(start())
}

beforeEach(() => localStorage.clear())

describe('로그인하고 원래 가려던 화면으로 (Task 11 완료 확인)', () => {
  it('상세 → 참여하기 → 회원1 입력·동의 → 결제 화면, 헤더에 "회원1님"', async () => {
    open(['/', '/event/basic'])
    await userEvent.click(screen.getByRole('link', { name: '참여하기' }))
    expect(heading(LOGIN_HEADING)).toBeInTheDocument()

    await signIn('회원1')
    expect(address()).toBe(ROUTES.pay.path)
    expect(heading(ROUTES.pay.title)).toBeInTheDocument()
    expect(header().getByRole('link', { name: '회원1님 마이페이지' })).toHaveTextContent(/^회원1님$/)
    expect(saved().nickname).toBe('회원1')
  })

  it('새로고침해도 로그인 상태가 그대로다', async () => {
    open(['/login'])
    await signIn('회원1')
    open([ROUTES.pay.path]) // 저장된 기록으로 다시 연다
    expect(header().getByRole('link', { name: '회원1님 마이페이지' })).toBeInTheDocument()
    expect(header().queryByRole('link', { name: '로그인' })).not.toBeInTheDocument()
  })

  it('로그인 화면은 뒤로 가기에 남지 않는다: 결제에서 뒤로 가면 상세', async () => {
    open(['/', '/event/basic'])
    await userEvent.click(screen.getByRole('link', { name: '참여하기' }))
    await signIn()
    expect(address()).toBe(ROUTES.pay.path)
    await userEvent.click(screen.getByRole('button', { name: '뒤로 가기' }))
    expect(address()).toBe(ROUTES.eventDetail.path)
  })

  it('헤더의 "로그인"을 누르면, 로그인한 뒤 보고 있던 화면으로 돌아온다', async () => {
    open(['/info/probability'])
    await userEvent.click(header().getByRole('link', { name: '로그인' }))
    expect(heading(LOGIN_HEADING)).toBeInTheDocument()
    await signIn('회원2')
    expect(address()).toBe('/info/probability')
    expect(header().getByRole('link', { name: '회원2님 마이페이지' })).toBeInTheDocument()
  })

  it('헤더의 "로그인"으로 로그인한 뒤 뒤로 가기를 한 번 누르면 그 앞 화면으로 간다 (같은 화면이 두 번 남지 않는다)', async () => {
    open(['/', '/info/probability'])
    await userEvent.click(header().getByRole('link', { name: '로그인' }))
    await signIn()
    expect(address()).toBe('/info/probability')
    await userEvent.click(screen.getByRole('button', { name: '뒤로 가기' }))
    expect(address()).toBe(ROUTES.home.path)
  })

  it('로그인 화면에서 헤더의 "로그인"을 또 눌러도 처음 가려던 화면을 잊지 않는다', async () => {
    open(['/event/basic'])
    await userEvent.click(screen.getByRole('link', { name: '참여하기' }))
    await userEvent.click(header().getByRole('link', { name: '로그인' }))
    await signIn()
    expect(address()).toBe(ROUTES.pay.path)
  })

  it('주소로 바로 연 로그인 화면은 로그인한 뒤 홈으로 간다', async () => {
    open(['/login'])
    await signIn()
    expect(heading(HOME_HEADING)).toBeInTheDocument()
  })

  it('이미 로그인했으면 로그인 화면 대신 가려던 화면으로 간다', () => {
    open([{ pathname: '/login', state: { from: ROUTES.pay.path } }], { nickname: '회원1' })
    expect(address()).toBe(ROUTES.pay.path)
    open(['/login'], { nickname: '회원1' })
    expect(heading(HOME_HEADING)).toBeInTheDocument()
  })

  it('로그인해도 뽑기권·참여 기록·캡슐통은 그대로다', async () => {
    const before = { tickets: 3, box: { round: 2, remaining: { ...FULL_BOX, 'cash-5000': 10 } } }
    open(['/login'], before)
    await signIn()
    expect(saved()).toMatchObject({ ...before, nickname: '회원1' })
  })
})

describe('로그인 뒤 갈 화면 고르기', () => {
  it.each<[string, unknown, string]>([
    ['넘겨받은 화면', { from: '/event/basic/pay' }, '/event/basic/pay'],
    ['주소 뒤 조건도 그대로', { from: '/info/probability?x=1' }, '/info/probability?x=1'],
    ['넘겨받은 것이 없으면 홈', null, '/'],
    ['모양이 다르면 홈', { from: 3 }, '/'],
    ['앱 밖 주소는 홈', { from: 'https://example.com' }, '/'],
    ['//로 시작하는 주소도 홈', { from: '//example.com' }, '/'],
    ['로그인 화면 자신이면 홈 (돌고 돌지 않게)', { from: '/login' }, '/'],
    ['로그인 화면 + 조건도 홈', { from: '/login?x=1' }, '/'],
  ])('%s', (_case, state, path) => {
    expect(returnPath(state)).toBe(path)
  })

  it.each<[string, unknown, boolean]>([
    ['헤더에서 넘긴 바로 앞 화면은 뒤로 가기로', loginState('/info/probability', true), true],
    ['참여하기에서 넘긴 결제 화면은 바로 앞 기록이 아니라서 새로 연다', loginState('/event/basic/pay'), false],
    ['넘겨받은 것이 없으면 아니다', null, false],
    ['앱 밖 주소면 뒤로 가지 않는다', { from: '//example.com', back: true }, false],
    ['로그인 화면 자신이면 뒤로 가지 않는다', { from: '/login', back: true }, false],
    ['back 표시가 true가 아니면 아니다', { from: '/info/probability', back: 'yes' }, false],
  ])('%s', (_case, state, back) => {
    expect(returnsBack(state)).toBe(back)
  })
})

describe('닉네임과 약관 동의', () => {
  it('처음에는 "시작하기"를 누를 수 없고, 왜 그런지 알려 준다', () => {
    open(['/login'])
    expect(start()).toBeDisabled()
    expect(start()).toHaveAccessibleDescription('닉네임을 입력하고 필수 약관에 모두 동의하면 누를 수 있어요.')
    expect(hint()).toHaveTextContent('한글, 영문, 숫자로 2~10자')
    expect(nickname()).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('닉네임과 필수 동의 2개가 모두 있어야 누를 수 있다', async () => {
    open(['/login'])
    await userEvent.type(nickname(), '회원1')
    expect(start()).toBeDisabled()
    await userEvent.click(terms())
    expect(start()).toBeDisabled()
    await userEvent.click(privacy())
    expect(start()).toBeEnabled()
    expect(start()).not.toHaveAccessibleDescription()
    await userEvent.clear(nickname())
    expect(start()).toBeDisabled()
  })

  it('"모두 동의"는 두 가지를 함께 체크·해제하고, 두 가지를 다 체크하면 저절로 체크된다', async () => {
    open(['/login'])
    await userEvent.click(all())
    expect([all(), terms(), privacy()].map((b) => (b as HTMLInputElement).checked)).toEqual([true, true, true])
    await userEvent.click(terms())
    expect([all(), terms(), privacy()].map((b) => (b as HTMLInputElement).checked)).toEqual([false, false, true])
    await userEvent.click(terms())
    expect(all()).toBeChecked()
    await userEvent.click(all())
    expect([all(), terms(), privacy()].map((b) => (b as HTMLInputElement).checked)).toEqual([false, false, false])
  })

  it('글자까지 눌러도 체크된다', async () => {
    open(['/login'])
    await userEvent.click(screen.getByText('이용약관 동의'))
    expect(terms()).toBeChecked()
  })

  it('빈칸·기호는 입력하자마자 고칠 방법을 알린다', async () => {
    open(['/login'])
    await userEvent.type(nickname(), '회원 1')
    expect(hint()).toHaveTextContent('한글, 영문, 숫자만 쓸 수 있어요. 빈칸과 기호는 빼 주세요.')
    expect(nickname()).toHaveAttribute('aria-invalid', 'true')
    await userEvent.click(all())
    expect(start()).toBeDisabled()
  })

  it('10자를 넘기면 바로 알린다', async () => {
    open(['/login'])
    await userEvent.type(nickname(), '가나다라마바사아자차카')
    expect(hint()).toHaveTextContent('10자까지 쓸 수 있어요. 지금 11자예요.')
  })

  it('1자는 입력하는 중에는 조용하고, 칸을 벗어나면 알린다', async () => {
    open(['/login'])
    await userEvent.type(nickname(), '회')
    expect(hint()).toHaveTextContent('한글, 영문, 숫자로 2~10자')
    await userEvent.click(all()) // 다른 곳을 누르면 칸을 벗어난다
    expect(hint()).toHaveTextContent('2자 이상 입력해 주세요.')
    expect(start()).toBeDisabled()
    await userEvent.type(nickname(), '원')
    expect(hint()).toHaveTextContent('한글, 영문, 숫자로 2~10자')
    expect(start()).toBeEnabled()
  })

  it('자음·모음만 쓴 닉네임은 칸을 벗어나면 알린다', async () => {
    open(['/login'])
    await userEvent.type(nickname(), 'ㅋㅋ')
    expect(nickname()).not.toHaveAttribute('aria-invalid', 'true')
    await userEvent.tab()
    expect(hint()).toHaveTextContent("'ㅋ'처럼 자음이나 모음만 있는 글자는 쓸 수 없어요.")
  })

  it('칸을 벗어나서 보인 안내는, 다시 치기 시작하면 다음에 벗어날 때까지 미룬다 (한글을 치는 동안 깜빡이지 않게)', async () => {
    open(['/login'])
    await userEvent.type(nickname(), '회')
    await userEvent.tab()
    expect(hint()).toHaveTextContent('2자 이상 입력해 주세요.')
    await userEvent.click(nickname()) // 돌아와도 고칠 방법은 그대로 보인다
    expect(hint()).toHaveTextContent('2자 이상 입력해 주세요.')
    await userEvent.type(nickname(), 'ㅇ') // '회ㅇ': 다음 글자를 치는 중
    expect(hint()).toHaveTextContent('한글, 영문, 숫자로 2~10자')
    expect(nickname()).not.toHaveAttribute('aria-invalid', 'true')
    await userEvent.tab()
    expect(hint()).toHaveTextContent("'ㅋ'처럼 자음이나 모음만 있는 글자는 쓸 수 없어요.")
  })

  it('빈칸·기호는 다시 치는 중에도 바로 알린다', async () => {
    open(['/login'])
    await userEvent.type(nickname(), '회원')
    await userEvent.tab()
    await userEvent.type(nickname(), ' 1')
    expect(hint()).toHaveTextContent('한글, 영문, 숫자만 쓸 수 있어요. 빈칸과 기호는 빼 주세요.')
  })

  it('약관에 먼저 동의하면, 버튼 아래 안내는 지금 참인 말만 한다', async () => {
    open(['/login'])
    await userEvent.click(all())
    expect(start()).toHaveAccessibleDescription('닉네임을 입력하면 누를 수 있어요.')

    // 칸 안에서 치는 중에는 "모두 동의하면" 같은 맞지 않는 말도, 글자마다 바뀌는 경고도 하지 않는다
    await userEvent.type(nickname(), 'ㅋㅋ')
    expect(hint()).toHaveTextContent('한글, 영문, 숫자로 2~10자')
    expect(start()).not.toHaveAccessibleDescription()
    expect(screen.queryByText(/누를 수 있어요/)).not.toBeInTheDocument()

    await userEvent.type(nickname(), '{Enter}') // 키보드의 "완료"를 누르면 칸 아래에도 고칠 방법이 나온다
    expect(hint()).toHaveTextContent("'ㅋ'처럼 자음이나 모음만 있는 글자는 쓸 수 없어요.")
    expect(start()).toHaveAccessibleDescription('닉네임 칸 아래 안내대로 고치면 누를 수 있어요.')
    expect(start()).toBeDisabled()

    await userEvent.clear(nickname())
    await userEvent.type(nickname(), '회원1')
    expect(start()).toBeEnabled()
    expect(start()).not.toHaveAccessibleDescription()
  })

  it('앞뒤 빈칸은 지우고 저장한다', async () => {
    open(['/login'])
    await signIn('  회원1  ')
    expect(saved().nickname).toBe('회원1')
  })

  it('Enter 로도 시작할 수 있다 (누를 수 있을 때만)', async () => {
    open(['/login'])
    await userEvent.type(nickname(), '회원1{Enter}')
    expect(heading(LOGIN_HEADING)).toBeInTheDocument()
    await userEvent.click(all())
    await userEvent.type(nickname(), '{Enter}')
    expect(heading(HOME_HEADING)).toBeInTheDocument()
  })
})

describe('약관 보기', () => {
  it.each([
    ['이용약관 보기', '이용약관', '제1조 (목적)'],
    ['개인정보 수집·이용 보기', '개인정보 수집·이용', '제1조 (저장하는 정보)'],
  ])('"%s"는 안내 페이지와 같은 조항을 창으로 보여 주고, 입력한 닉네임은 그대로다', async (button, title, first) => {
    open(['/login'])
    await userEvent.type(nickname(), '회원1')
    const opener = screen.getByRole('button', { name: button })
    await userEvent.click(opener)

    const sheet = screen.getByRole('dialog', { name: title })
    expect(within(sheet).getByText('법률 검토 전 예시입니다. 정식 서비스를 열기 전에 다시 작성합니다.')).toBeInTheDocument()
    const clauses = within(sheet).getAllByRole('heading', { level: 3 })
    expect(clauses[0]).toHaveTextContent(first)

    await userEvent.click(within(sheet).getAllByRole('button', { name: '닫기' }).at(-1)!) // 맨 아래 "닫기"
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
    expect(nickname()).toHaveValue('회원1')
  })

  it('창의 조항은 이용약관 페이지와 같다', async () => {
    open(['/info/terms'])
    const page = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    open(['/login'])
    await userEvent.click(screen.getByRole('button', { name: '이용약관 보기' }))
    const sheet = within(screen.getByRole('dialog', { name: '이용약관' }))
    expect(sheet.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(page)
  })

  it('보기를 눌러도 체크는 바뀌지 않는다', async () => {
    open(['/login'])
    await userEvent.click(screen.getByRole('button', { name: '이용약관 보기' }))
    await userEvent.click(within(screen.getByRole('dialog')).getAllByRole('button', { name: '닫기' })[0]) // 제목 옆 ✕
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(terms()).not.toBeChecked()
  })
})

describe('로그아웃 (메뉴)', () => {
  const openMenu = async () => {
    await userEvent.click(screen.getByRole('button', { name: '메뉴' }))
    return within(screen.getByRole('dialog', { name: '메뉴' }))
  }

  it('로그인 전에는 메뉴에 "로그아웃"이 없다', async () => {
    open(['/'])
    const menu = await openMenu()
    expect(menu.queryByRole('button', { name: '로그아웃' })).not.toBeInTheDocument()
  })

  it('로그아웃하면 닉네임만 지우고, 뽑기권·캡슐통은 남긴 채 홈으로 간다', async () => {
    const before = { nickname: '회원1', tickets: 3, box: { round: 2, remaining: { ...FULL_BOX, 'cash-5000': 10 } } }
    open(['/', '/event/basic'], before)
    const menu = await openMenu()
    await userEvent.click(menu.getByRole('button', { name: '로그아웃' }))

    expect(heading(HOME_HEADING)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(header().getByRole('link', { name: '로그인' })).toBeInTheDocument()
    expect(saved()).toMatchObject({ ...before, nickname: null })
  })

  it('다시 로그인하면 남겨 둔 뽑기권으로 이어서 한다', async () => {
    open(['/'], { nickname: '회원1', tickets: 3 })
    await userEvent.click((await openMenu()).getByRole('button', { name: '로그아웃' }))
    await userEvent.click(header().getByRole('link', { name: '로그인' }))
    await signIn('회원1')
    expect(saved()).toMatchObject({ nickname: '회원1', tickets: 3 })
    // 홈의 "내 뽑기권" 카드가 다시 나온다
    expect(screen.getByRole('region', { name: '내 뽑기권' })).toHaveTextContent('3장')
  })
})
