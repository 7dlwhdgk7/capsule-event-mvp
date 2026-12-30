// 발표용 시연 도우미 (2026-12-18).
// 개발 서버에서만 열리는 보조 페이지다 (http://localhost:5174/demo/). 앱 빌드(dist)에는 들어가지 않는다.
// 장면을 누르면 그 상태의 예시 기록을 이 기기에 넣고 볼러용 화면과 운영자용 화면을 나란히 연다 (two.html).
// 기록은 앱의 계산 규칙(src/domain)으로 만들어서, 앱이 그대로 읽을 수 있는 상태만 넣는다.
// 여러 팀이 뽑은 뒤의 장면은 화면을 하나씩 누르는 대신 규칙을 차례로 돌려 만든다.
import '@fontsource/noto-sans-kr/400.css'
import '@fontsource/noto-sans-kr/700.css'
import '@fontsource/noto-sans-kr/900.css'
import '../src/styles/theme.css'
import '../src/index.css'
import './demo.css'
import { EXAMPLE_PRIZES } from '../src/data/examplePrizes'
import { MISSION_CATALOG } from '../src/data/missions'
import { GRADES, countAll } from '../src/domain/capsule'
import {
  acceptEntry,
  addEntry,
  closeResult,
  drawForEntry,
  judgeEntry,
  pauseEvent,
  startDrawing,
} from '../src/domain/entry'
import { leftoversOf } from '../src/domain/closing'
import { openEvent } from '../src/domain/event'
import { givePrizes } from '../src/domain/payout'
import type { AppState, PlayerKind, Prize } from '../src/domain/types'
import { staffTitle } from '../src/ownerWork'
import { lockName } from '../src/role'
import type { Role } from '../src/role'
import { ROUTES } from '../src/routes'
import { createInitialState, STORAGE_KEY } from '../src/storage/store'
import { isAppState } from '../src/storage/validate'

/** 시연 전 기록을 보관하는 곳. 앱은 이 값을 읽지 않는다 */
const BACKUP_KEY = 'bowling-capsule-b2b:demo-backup'
/** 이 탭에서 시작한 시연의 표시 (sessionStorage). 탭을 닫으면 사라진다 */
const SESSION_KEY = 'bowling-capsule-b2b:demo-session'
/** 앱이 열린 창이 있는지 볼 때 쓴다. 볼러용과 운영자용에 하나씩 */
const APP_LOCKS = [lockName('bowler'), lockName('operator')]

// ── 예시 기록 만들기 ─────────────────────────────────

/** 시트에서 켠 사이드 미션 8개와 히든 미션 5개 (혼자 하는 것 2개, 팀 3개) */
const SIDE_IDS = [
  'side-9x',
  'side-turkey',
  'side-7-2',
  'side-1-1',
  'side-double-start',
  'side-5th-x',
  'side-cover-6',
  'side-ends-0',
]
const HIDDEN_IDS = ['hidden-perfect', 'hidden-7-10', 'hidden-pair-480', 'hidden-trio-720', 'hidden-trio-bingo']

/** 장면마다 늘 같은 결과가 나오도록 정해진 순서의 '무작위' 값을 쓴다 */
function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function must(next: AppState | null, what: string): AppState {
  if (next === null) throw new Error(`${what}을(를) 하지 못했어요.`)
  return next
}

/** 예시 볼링장의 레인 수 */
const LANES = 24

/** 레인 24개, 상품 18종 500개, 미션 13개를 넣고 아직 열지 않은 상태 */
function readyState(): AppState {
  const initial = createInitialState()
  const on = new Set([...SIDE_IDS, ...HIDDEN_IDS])
  return {
    ...initial,
    setup: { ...initial.setup, name: '12월 캡슐 이벤트', lanes: LANES, missions: MISSION_CATALOG.filter((m) => on.has(m.id)) },
    prizes: EXAMPLE_PRIZES.map((p) => ({ ...p })),
  }
}

/** 고른 수만큼 겹치지 않게 뽑는다 */
function pickSome(ids: readonly string[], count: number, random: () => number): string[] {
  const pool = [...ids]
  const picked: string[] = []
  while (picked.length < count && pool.length > 0) {
    picked.push(...pool.splice(Math.floor(random() * pool.length), 1))
  }
  return picked
}

/**
 * 팀이 차례로 와서 미션을 고르고, 직원이 접수·성공 확인을 하고, 받은 장수만큼 뽑는다.
 * 앞 팀은 다음 팀이 오기 전에 상품을 받는다. 마지막 팀의 상품만 아직 주지 않은 상태로 남는다.
 * stop 이 참이 되거나 1등이 모두 나오면 멈춘다.
 * 시각은 지금부터 거꾸로 센다: 1등이 나와 오른 점수는 월요일마다 되돌아가므로, 지난주 날짜면 오른 것이 보이지 않는다.
 */
function play(start: AppState, random: () => number, stop: (s: AppState, teams: number) => boolean): AppState {
  let s = start
  const now = Date.now()
  for (let team = 0; s.status === 'open' && !stop(s, team); team++) {
    const at = new Date(now - 60 * 60_000 + team * 30_000).toISOString()
    s = givePrizes(s, team, at) ?? s
    const people = 1 + Math.floor(random() * 4)
    const picks = Array.from({ length: people }, () => pickSome(SIDE_IDS, Math.floor(random() * 4), random))
    // 네 명 중 한 명꼴로 여자 볼러
    const kinds = picks.map(() => (random() < 0.25 ? 'woman' : 'man') as PlayerKind)
    s = must(addEntry(s, picks, at, kinds), '신청')
    const no = s.entries[s.entries.length - 1].no
    s = must(acceptEntry(s, no, ((team * 7) % LANES) + 1), '접수')
    const teamSucceeded = people >= 2 && random() < 0.2 ? ['hidden-pair-480'] : []
    s = must(
      judgeEntry(s, no, {
        passed: random() < 0.85,
        succeeded: picks.map((ids) => ids.filter(() => random() < 0.35)),
        teamSucceeded,
      }),
      '성공 확인',
    )
    if (s.entries.find((e) => e.no === no)?.status !== 'ready') continue
    s = must(startDrawing(s, no), '뽑기 시작')
    while (s.status === 'open' && s.entries.find((e) => e.no === no)?.status === 'drawing') {
      s = must(drawForEntry(s, at, random), '뽑기')
    }
    // 앞 팀의 결과 화면을 닫아 두어야 카운터 첫 화면부터 보여 줄 수 있다
    s = closeResult(s)
  }
  return s
}

const opened = () => must(openEvent(readyState()), '이벤트 열기')
/** 10팀이 뽑은 상태 */
const running = () => play(opened(), seeded(20261218), (_, teams) => teams >= 10)
/**
 * 1등이 모두 나올 때까지 뽑은 상태. 새 회차에서 이어 뽑는 모습을 보여 주는 장면이라 남은 뽑기권이 있어야 한다.
 * 미션 규칙이 바뀌면 뽑는 순서도 달라진다. 여기서 멈추면 뽑기권이 남는 숫자로 바꾸고, 대본(docs/Demo_B2B.md ⑬)의 레인 번호도 고친다.
 */
const roundOver = () => {
  const s = play(opened(), seeded(20261226), () => false)
  return must(leftoversOf(s).tickets > 0 ? s : null, '뽑기권을 남긴 채 1등을 모두 뽑기')
}

// ── 장면 ─────────────────────────────────────────────

type Scene = {
  title: string
  /** 장면 설명. 만든 기록에서 수를 읽어 적는다 */
  describe: (s: AppState) => string
  /** 먼저 볼 화면. 다른 쪽 화면은 첫 화면으로 열린다 */
  route: { path: string; title: string; role: Role }
  build: () => AppState
}

const won = (s: AppState) => s.draws.filter((d) => d.round === 1 && d.grade === 1).length
const teamsDrawn = (s: AppState) => new Set(s.draws.map((d) => d.entryNo)).size
const left = (s: AppState) => (s.box ? countAll(s.box.prizes, s.box.remaining) : 0)
const sumQuantity = (prizes: readonly Prize[]) => prizes.reduce((sum, p) => sum + p.quantity, 0)
const total = (s: AppState) => sumQuantity(s.box?.prizes ?? [])
const grade1Total = (s: AppState) => sumQuantity((s.box?.prizes ?? []).filter((p) => p.grade === 1))

const SCENES: Scene[] = [
  {
    title: '처음 상태',
    describe: () => '아무것도 넣지 않은 상태예요. 사장님이 상품과 미션을 넣고 이벤트를 여는 과정을 처음부터 보여 줄 때 써요.',
    route: ROUTES.home,
    build: createInitialState,
  },
  {
    title: '준비를 마친 상태',
    describe: (s) =>
      `예시 상품 ${s.prizes.length}종(캡슐 ${sumQuantity(s.prizes)}개)과 ` +
      `미션 ${s.setup.missions.length}개(사이드 ${SIDE_IDS.length}개, 히든 ${HIDDEN_IDS.length}개)를 넣었어요. 아직 열지 않았어요.`,
    route: ROUTES.open,
    build: readyState,
  },
  {
    title: '이벤트 진행 중',
    describe: (s) =>
      `이벤트를 열고 ${teamsDrawn(s)}팀이 캡슐 ${s.draws.length}개를 뽑은 상태예요. ` +
      `남은 캡슐 ${left(s)}/${total(s)}, 1등은 ${won(s)}개 나왔어요.`,
    route: ROUTES.home,
    build: running,
  },
  {
    title: '잠시 멈춤',
    describe: () => "'이벤트 진행 중'에서 이벤트를 잠시 멈춘 상태예요. 볼러용 화면 맨 위에 안내가 나오고 '도전하기'가 사라져요.",
    route: ROUTES.home,
    build: () => must(pauseEvent(running()), '잠시 멈추기'),
  },
  {
    title: '1등이 모두 나옴',
    describe: (s) =>
      `1등 ${grade1Total(s)}개가 모두 나와 1회차가 끝난 상태예요. ` +
      `캡슐 ${s.draws.length}개를 뽑았고 ${left(s)}개가 남았어요. 마지막 1등을 뽑은 ${s.entries.at(-1)?.lane}번 레인 팀은 뽑기권 ${leftoversOf(s).tickets}장을 남기고 새 회차를 기다려요. ` +
      `직원 화면에서 새 회차를 열어 이어 뽑는 모습을 보여 줄 때 써요.`,
    route: ROUTES.home,
    build: roundOver,
  },
]

// ── 기기에 넣고 앱 열기 ──────────────────────────────

type Backup = {
  /** 시연 전 기록. 기록이 없었으면 null */
  value: string | null
  savedAt: string
  /** 도우미가 마지막으로 넣은 기록. 시연이 끝난 뒤 기록이 바뀌었는지 볼 때 쓴다 */
  lastWritten: string | null
}

function readBackup(): Backup | null {
  const raw = localStorage.getItem(BACKUP_KEY)
  if (raw === null) return null
  try {
    return JSON.parse(raw) as Backup
  } catch {
    return null
  }
}

const savedTime = (b: Backup) =>
  new Date(b.savedAt).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })

/** 이 탭에서 시작한 시연의 보관 기록인지. 앱과 도우미는 같은 탭에서 오가므로 탭을 닫기 전까지 같은 시연이다 */
const isThisSession = (b: Backup) => sessionStorage.getItem(SESSION_KEY) === b.savedAt

/**
 * 지난 시연의 보관 기록이 남아 있는데 그 뒤에 기록이 바뀌었는지.
 * 이대로 장면을 열면 바뀐 기록을 보관하지 않고 덮어쓰므로, 먼저 어느 기록을 남길지 고르게 한다.
 */
function isStale(b: Backup | null): b is Backup {
  return b !== null && !isThisSession(b) && localStorage.getItem(STORAGE_KEY) !== b.lastWritten
}

function writeBackup(b: Backup) {
  localStorage.setItem(BACKUP_KEY, JSON.stringify(b))
  sessionStorage.setItem(SESSION_KEY, b.savedAt)
}

/** 앱이 열린 다른 탭이 있으면, 그 탭이 나중에 저장하면서 넣은 기록을 덮어쓸 수 있다 */
async function appIsOpenElsewhere(): Promise<boolean> {
  if (!('locks' in navigator)) return false
  const { held = [], pending = [] } = await navigator.locks.query()
  return [...held, ...pending].some((lock) => APP_LOCKS.includes(lock.name ?? ''))
}

const OPEN_ELSEWHERE = '앱이 다른 탭이나 창에 열려 있어요. 그 탭을 닫은 뒤 다시 눌러 주세요.'

async function openScene(scene: Scene) {
  if (await appIsOpenElsewhere()) {
    say(OPEN_ELSEWHERE, true)
    return
  }
  if (isStale(readBackup())) {
    say("먼저 위의 '지난 시연의 기록이 남아 있어요'에서 남길 기록을 골라 주세요.", true, true)
    return
  }
  let state: AppState
  try {
    state = scene.build()
  } catch (error) {
    say(`장면을 만들지 못했어요. ${error instanceof Error ? error.message : ''}`, true)
    return
  }
  if (!isAppState(state)) {
    say('장면의 기록이 앱 규칙과 맞지 않아 넣지 않았어요.', true)
    return
  }
  try {
    const json = JSON.stringify(state)
    // 처음 장면을 열 때만 원래 기록을 보관한다. 장면을 여러 번 바꿔도 시연 전 기록이 남는다
    const kept = readBackup() ?? { value: localStorage.getItem(STORAGE_KEY), savedAt: new Date().toISOString(), lastWritten: null }
    writeBackup({ ...kept, lastWritten: json })
    localStorage.setItem(STORAGE_KEY, json)
  } catch {
    say('이 기기에 기록을 저장하지 못했어요. 브라우저 설정에서 사이트 데이터 저장을 허용해 주세요.', true)
    return
  }
  const { path, role } = scene.route
  location.assign(role === 'operator' ? `./two.html?operator=${path}` : './two.html')
}

/** 보관한 기록으로 되돌린다. 지금 기록은 지워진다 */
async function restore() {
  const backup = readBackup()
  if (backup === null) return
  if (await appIsOpenElsewhere()) {
    say(OPEN_ELSEWHERE, true)
    return
  }
  try {
    if (backup.value === null) localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, backup.value)
    localStorage.removeItem(BACKUP_KEY)
    sessionStorage.removeItem(SESSION_KEY)
  } catch {
    say('되돌리지 못했어요. 다시 눌러 주세요.', true)
    return
  }
  // 누른 버튼이 꺼지거나 사라지므로 안내 문장으로 위치를 옮긴다
  say('시연 전 기록으로 되돌렸어요.', false, true)
  render()
}

/** 지난 시연에 보관한 기록 대신 지금 기록을 보관한다. 지난번에 보관한 기록은 지워진다 */
async function keepCurrent() {
  if (await appIsOpenElsewhere()) {
    say(OPEN_ELSEWHERE, true)
    return
  }
  try {
    writeBackup({ value: localStorage.getItem(STORAGE_KEY), savedAt: new Date().toISOString(), lastWritten: null })
  } catch {
    say('보관하지 못했어요. 다시 눌러 주세요.', true)
    return
  }
  say('지금 기록을 보관했어요. 이제 장면을 열 수 있어요.', false, true)
  render()
}

// ── 화면 ─────────────────────────────────────────────

const root = document.getElementById('demo')!

root.innerHTML = `
  <div class="app-frame">
    <header class="site-header site-header--work">
      <p class="brand">시연 도우미</p>
    </header>
    <main class="app-main demo-main">
      <h1 class="page-title">시연 장면 고르기</h1>
      <p class="page-note">
        장면을 누르면 그 상태의 예시 기록을 이 기기에 넣고, 볼러용 화면과 운영자용 화면을 나란히 열어요.
        돌아오려면 오른쪽 위의 '시연 도우미'를 눌러 주세요.
      </p>
      <section class="card demo-before" aria-labelledby="demo-before-title">
        <h2 id="demo-before-title" class="section-title">시작하기 전에</h2>
        <ul>
          <li>앱이 열린 다른 탭이나 창은 닫아 주세요. 볼러용과 운영자용은 한 창씩만 열려요.</li>
          <li>처음 장면을 열 때, 이 기기에 있던 기록을 따로 보관해요. 시연이 끝나면 맨 아래에서 되돌려 주세요.</li>
        </ul>
      </section>
      <section id="demo-stale" class="card demo-stale" aria-labelledby="demo-stale-title" hidden>
        <h2 id="demo-stale-title" class="section-title">지난 시연의 기록이 남아 있어요</h2>
        <p id="demo-stale-text"></p>
        <div class="demo-choice">
          <button type="button" id="demo-stale-restore" class="button button--accent" aria-describedby="demo-stale-restore-note">
            보관한 기록으로 되돌리기
          </button>
          <p id="demo-stale-restore-note">시연 전 기록이 돌아오고, 지금 기록은 지워져요.</p>
        </div>
        <div class="demo-choice">
          <button type="button" id="demo-stale-keep" class="button button--line" aria-describedby="demo-stale-keep-note">
            지금 기록을 새로 보관하기
          </button>
          <p id="demo-stale-keep-note">지금 기록을 보관하고, 지난번에 보관한 기록은 지워져요.</p>
        </div>
      </section>
      <p id="demo-message" class="demo-message" role="status" aria-live="polite" tabindex="-1"></p>
      <ol class="demo-scenes" aria-label="시연 장면"></ol>
      <section class="card demo-effects" aria-labelledby="demo-effects-title">
        <h2 id="demo-effects-title" class="section-title">이펙트 보기</h2>
        <p>등급을 누르면 캡슐이 열리면서 그 등급의 당첨 이펙트가 나와요. 앱의 기록과 확률은 바뀌지 않아요.</p>
        <div class="demo-grades">
          ${GRADES.map((grade) => `<a class="button button--line" href="./effects.html#${grade}">${grade}등</a>`).join('')}
        </div>
      </section>
      <section class="card demo-after" aria-labelledby="demo-after-title">
        <h2 id="demo-after-title" class="section-title">시연이 끝나면</h2>
        <p id="demo-backup"></p>
        <button type="button" id="demo-restore" class="button button--line">시연 전 기록으로 되돌리기</button>
      </section>
    </main>
  </div>
`

/** 안내 한 줄. moveFocus 면 누른 버튼이 꺼지거나 사라질 때 키보드 위치를 안내로 옮긴다 */
function say(text: string, problem: boolean, moveFocus = false) {
  const message = document.getElementById('demo-message')!
  message.textContent = text
  message.classList.toggle('demo-message--problem', problem)
  if (moveFocus) message.focus()
}

function render() {
  const backup = readBackup()
  const restoreButton = document.getElementById('demo-restore') as HTMLButtonElement
  document.getElementById('demo-backup')!.textContent =
    backup === null
      ? '보관한 기록이 없어요. 장면을 열면 그때 있던 기록을 보관해요.'
      : `${savedTime(backup)}의 기록을 보관해 두었어요.`
  restoreButton.disabled = backup === null

  const stale = isStale(backup)
  document.getElementById('demo-stale')!.hidden = !stale
  if (stale) {
    document.getElementById('demo-stale-text')!.textContent =
      `${savedTime(backup)}에 시연을 시작하며 보관한 기록이 아직 그대로 있어요. ` +
      '그 뒤에 이 기기의 기록이 바뀌었어요. 장면을 열기 전에 어느 기록을 남길지 골라 주세요.'
  }
}

const list = root.querySelector('.demo-scenes')!
SCENES.forEach((scene, i) => {
  let summary: string
  let first: string = ROUTES.staff.title
  try {
    const state = scene.build()
    summary = scene.describe(state)
    first = staffTitle(state)
  } catch (error) {
    summary = `장면을 만들지 못했어요. ${error instanceof Error ? error.message : ''}`
  }
  const item = document.createElement('li')
  item.className = 'card demo-scene'
  const title = document.createElement('h2')
  title.className = 'section-title'
  title.id = `demo-scene-${i + 1}`
  title.textContent = `${i + 1}. ${scene.title}`
  const text = document.createElement('p')
  text.textContent = summary
  const opens = document.createElement('p')
  opens.className = 'demo-opens'
  const operator = scene.route.role === 'operator' ? scene.route.title : first
  opens.textContent = `열리는 화면: 볼러용 ${ROUTES.home.title}, 운영자용 ${operator}`
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'button button--accent'
  button.textContent = '이 장면 열기'
  // 버튼 이름이 모두 같으므로 어느 장면인지 함께 읽어 준다
  button.setAttribute('aria-describedby', title.id)
  button.addEventListener('click', () => void openScene(scene))
  item.append(title, text, opens, button)
  list.append(item)
})

document.getElementById('demo-restore')!.addEventListener('click', () => void restore())
document.getElementById('demo-stale-restore')!.addEventListener('click', () => void restore())
document.getElementById('demo-stale-keep')!.addEventListener('click', () => void keepCurrent())
render()
// 앱에서 뒤로 가기로 돌아왔을 때 보관 상태를 새로 읽는다
window.addEventListener('pageshow', render)
