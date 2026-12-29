// Task 17 완료 확인: 인터넷이 될 때 한 번 열어 두면, 끊긴 동안에도 앱이 다시 열린다 [확정 2026-12-22].
// sw.js 는 브라우저가 화면과 따로 돌리는 파일이라, 필요한 만큼만 흉내 낸 브라우저에서 돌려 본다.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { keepOffline, RETRY_MS } from './keepOffline'
import source from './sw.js?raw'

const SITE = 'https://event.test/'
const APP = ['favicon.svg', 'assets/index-1.js', 'assets/index-1.css']
const FONTS = Array.from({ length: 20 }, (_, i) => `assets/font-${i}.woff2`)

type Req = { url: string; method?: string; mode?: string }
type Res = { ok: boolean; body: string; html?: boolean; cut?: boolean }
/** 화면(html)이나 파일 하나 */
const file = (body: string, html = false): Res => ({ ok: true, body, html })
/** 그 버전의 첫 화면. 앱 파일의 이름이 모두 적혀 있다 */
const pageOf = (version: string, app = APP) => file(`${version} ${app.join(' ')}`, true)
const asResponse = (res: Res) => ({
  ...res,
  status: res.ok ? 200 : 500,
  headers: new Headers({ 'content-type': res.html ? 'text/html; charset=utf-8' : 'text/javascript' }),
  text: async () => res.body,
  blob: async () => {
    if (res.cut) throw new TypeError('network error')
    return res.body
  },
  clone: (): Res => asResponse(res),
})
type Event = { request?: Req; data?: unknown; waitUntil?: (p: Promise<unknown>) => void; respondWith?: (p: Promise<unknown>) => void }

/** 기기에 내려받아 둔 것. 앱 버전이 바뀌어도 남는다 */
let stores: Map<string, Map<string, Res>>
/** 인터넷에 올라와 있는 것. null 이면 인터넷이 끊긴 것 */
let online: Map<string, Res> | null
let asked: string[]

const urlOf = (r: string | Req) => (typeof r === 'string' ? r : r.url)
const fetchFake = vi.fn(async (r: string | Req): Promise<Res> => {
  asked.push(urlOf(r))
  if (!online) throw new TypeError('Failed to fetch')
  return asResponse(online.get(urlOf(r)) ?? { ok: false, body: '없음' })
})
const open = async (name: string) => {
  if (!stores.has(name)) stores.set(name, new Map())
  const store = stores.get(name)!
  return {
    put: async (r: string | Req, res: Res) => void store.set(urlOf(r), res),
    keys: async () => [...store.keys()].map((url) => ({ url })),
    delete: async (r: Req) => store.delete(r.url),
  }
}

/** 그 버전의 sw.js 를 켠다 */
function start(version: string, app = APP, fonts = FONTS) {
  const on: Record<string, (e: Event) => void> = {}
  const self = {
    location: { href: `${SITE}sw.js` },
    addEventListener: (type: string, run: (e: Event) => void) => (on[type] = run),
    skipWaiting: vi.fn(async () => {}),
    clients: { claim: vi.fn(async () => {}) },
  }
  const caches = {
    open,
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    match: async (r: string | Req, { cacheName }: { cacheName?: string }) =>
      (cacheName ? [stores.get(cacheName)] : [...stores.values()]).find((s) => s?.has(urlOf(r)))?.get(urlOf(r)),
  }
  class Request {
    url: string
    constructor(url: string) {
      this.url = url
    }
  }
  new Function('self', 'caches', 'fetch', 'Request', 'VERSION', 'APP', 'FONTS', source)(self, caches, fetchFake, Request, version, app, fonts)
  const run = async (type: string, data?: unknown) => {
    let work: Promise<unknown> = Promise.resolve()
    on[type]({ data, waitUntil: (p) => (work = p) })
    await work
  }
  /** 화면이나 파일을 연다. sw.js 가 맡지 않으면 undefined */
  const get = (path: string, mode = 'cors', method = 'GET') => {
    let answer: Promise<unknown> | undefined
    on.fetch({ request: { url: new URL(path, SITE).href, mode, method }, respondWith: (p) => (answer = p) })
    return answer as Promise<Res> | undefined
  }
  return { self, run, get, install: async () => (await run('install'), await run('activate')) }
}
const site = (app: string[], page: string) =>
  new Map([[SITE, pageOf(page, app)], ...[...app, ...FONTS].map((name) => [SITE + name, file(name)] as const)])

beforeEach(() => {
  stores = new Map()
  asked = []
  online = site(APP, '버전 1')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('인터넷이 끊겨도 다시 열리기', () => {
  it('한 번 열어 두면 끊긴 동안에도 화면, 앱 파일, 글꼴이 모두 나온다', async () => {
    const worker = start('1')
    await worker.install()
    await worker.run('message', 'save-fonts')
    online = null
    expect((await worker.get('/', 'navigate'))?.body).toContain('버전 1')
    expect((await worker.get('/?screen=operator', 'navigate'))?.body).toContain('버전 1')
    for (const name of [...APP, ...FONTS]) expect((await worker.get(name))?.body).toBe(name)
  })

  it('앱 파일을 하나라도 못 받았으면 설치하지 않는다. 반만 받은 앱이 열리지 않게', async () => {
    online!.delete(`${SITE}assets/index-1.css`)
    const worker = start('1')
    await expect(worker.run('install')).rejects.toThrow()
    expect(worker.self.skipWaiting).not.toHaveBeenCalled()
    expect([...stores.values()].every((s) => s.size === 0)).toBe(true)
  })

  // 새 버전을 올리는 사이에 기기에서 앱을 연 때. 그대로 저장하면 그 뒤로 빈 화면만 나온다
  it.each<[string, string, Res]>([
    ['없는 앱 파일 대신 첫 화면이 오면', 'assets/index-1.js', pageOf('버전 1')],
    ['앞 버전의 첫 화면이 오면', '', pageOf('버전 0', ['favicon.svg', 'assets/index-0.js', 'assets/index-0.css'])],
  ])('%s 저장하지 않고, 다음에 열 때 다시 받는다', async (_, name, wrong) => {
    const right = online!.get(SITE + name)!
    online!.set(SITE + name, wrong)
    const worker = start('1')
    await expect(worker.run('install')).rejects.toThrow()
    expect(worker.self.skipWaiting).not.toHaveBeenCalled()
    expect([...stores.values()].every((s) => s.size === 0)).toBe(true)

    online!.set(SITE + name, right)
    await worker.install()
    online = null
    expect((await worker.get(name, name ? 'cors' : 'navigate'))?.body).toBe(right.body)
  })

  it('글꼴 대신 화면이 오면 저장하지 않고, 다음에 열 때 다시 받는다', async () => {
    const worker = start('1')
    await worker.install()
    online!.set(SITE + FONTS[3], pageOf('버전 1'))
    await worker.run('message', 'save-fonts')
    online!.set(SITE + FONTS[3], file(FONTS[3]))
    asked = []
    await worker.run('message', 'save-fonts')
    expect(asked).toEqual([SITE + FONTS[3]])
  })

  describe('새 버전을 올린 뒤 처음 열 때', () => {
    const NEW_APP = ['favicon.svg', 'assets/index-2.js', 'assets/index-2.css']
    const upload = async () => {
      const worker = start('1')
      await worker.install()
      online = site(NEW_APP, '버전 2')
      return worker
    }

    it('인터넷이 되면 내려받아 둔 앱이 있어도 새 버전을 연다. 첫 화면이 온 뒤에 끊겨도 빈 화면이 아니다', async () => {
      const worker = await upload()
      expect((await worker.get('/', 'navigate'))?.body).toContain('버전 2')
      online = null
      for (const name of NEW_APP.slice(1)) expect((await worker.get(name))?.body).toBe(name)
    })

    it('첫 화면을 내준 뒤 브라우저가 sw.js 를 껐다 켜도 새 버전의 앱 파일은 인터넷에서 온다', async () => {
      await upload()
      expect((await start('1').get('assets/index-2.js'))?.body).toBe('assets/index-2.js')
    })

    it('같은 버전을 다시 열 때는 첫 화면만 새로 받는다', async () => {
      const worker = start('1')
      await worker.install()
      asked = []
      await worker.get('/', 'navigate')
      expect(asked).toEqual([SITE])
    })

    it.each<[string, () => void]>([
      ['첫 화면만 오고 앱 파일을 못 받으면', () => online!.delete(`${SITE}assets/index-2.js`)],
      ['앱 파일을 받다가 중간에 끊기면', () => online!.set(`${SITE}assets/index-2.js`, { ...file('반'), cut: true })],
      ['앱 파일 대신 화면이 오면', () => online!.set(`${SITE}assets/index-2.js`, pageOf('버전 2', NEW_APP))],
    ])('%s 내려받아 둔 앱을 연다', async (_, breakIt) => {
      const worker = await upload()
      breakIt()
      expect((await worker.get('/', 'navigate'))?.body).toContain('버전 1')
      for (const name of APP) expect((await worker.get(name))?.body).toBe(name)
    })

    it('앞 버전의 첫 화면이 나가는 순간에 새 버전으로 바뀌어도 그 화면의 앱 파일이 나온다', async () => {
      const worker = await upload()
      online!.delete(`${SITE}assets/index-2.js`)
      expect((await worker.get('/', 'navigate'))?.body).toContain('버전 1')
      online!.set(`${SITE}assets/index-2.js`, file('assets/index-2.js'))
      const next = start('2', NEW_APP)
      await next.install()
      for (const name of APP) expect((await next.get(name))?.body).toBe(name)
    })

    it('앱 파일이 4초 넘게 오지 않으면 내려받아 둔 앱을 연다', async () => {
      vi.useFakeTimers()
      const worker = await upload()
      const real = fetchFake.getMockImplementation()!
      fetchFake.mockImplementation((r) => (urlOf(r).endsWith('index-2.js') ? new Promise(() => {}) : real(r)))
      const opened = worker.get('/', 'navigate')
      await vi.advanceTimersByTimeAsync(4000)
      fetchFake.mockImplementation(real)
      expect((await opened)?.body).toContain('버전 1')
    })
  })

  it('와이파이만 잡히고 답이 없으면 4초 뒤 내려받아 둔 앱을 연다. 서버가 고장 나도 그렇다', async () => {
    vi.useFakeTimers()
    const worker = start('1')
    await worker.install()
    fetchFake.mockImplementationOnce(() => new Promise(() => {}))
    let opened: Res | undefined
    void worker.get('/', 'navigate')!.then((r) => (opened = r))
    await vi.advanceTimersByTimeAsync(3900)
    expect(opened).toBeUndefined()
    await vi.advanceTimersByTimeAsync(100)
    expect(opened?.body).toContain('버전 1')

    online!.set(SITE, { ok: false, body: '500' })
    expect((await worker.get('/', 'navigate'))?.body).toContain('버전 1')
  })

  it('앱 버전이 바뀌면 바로 앞 버전 하나만 남기고 지운다. 받아 둔 글꼴은 이어서 쓰고, 볼러용 앱의 것은 건드리지 않는다', async () => {
    const first = start('1')
    await first.install()
    await first.run('message', 'save-fonts')
    stores.set('다른 앱', new Map([['x', file('x')]]))

    const app = ['favicon.svg', 'assets/index-2.js', 'assets/index-1.css']
    const fonts = [...FONTS.slice(1), 'assets/font-new.woff2']
    online = new Map([...site(app, '버전 2'), [`${SITE}assets/font-new.woff2`, file('새 글꼴')]])
    const second = start('2', app, fonts)
    await second.install()
    expect(second.self.skipWaiting).toHaveBeenCalled()
    expect(second.self.clients.claim).toHaveBeenCalled()
    expect([...stores.keys()].filter((k) => k.includes('app-'))).toEqual(['bowling-capsule-b2b:app-1', 'bowling-capsule-b2b:app-2'])
    expect(stores.get('다른 앱')?.size).toBe(1)
    asked = []
    await second.run('message', 'save-fonts')
    expect(asked).toEqual([`${SITE}assets/font-new.woff2`])

    online = null
    expect((await second.get('/', 'navigate'))?.body).toContain('버전 2')
    expect((await second.get('assets/index-2.js'))?.body).toBe('assets/index-2.js')
    expect((await second.get('assets/font-new.woff2'))?.body).toBe('새 글꼴')
    // 이제 쓰지 않는 글꼴은 지웠다
    expect(second.get(FONTS[0])).toBeUndefined()
    expect([...stores.values()].some((s) => s.has(SITE + FONTS[0]))).toBe(false)

    online = site(APP, '버전 3')
    await start('3').install()
    expect([...stores.keys()].filter((k) => k.includes('app-'))).toEqual(['bowling-capsule-b2b:app-2', 'bowling-capsule-b2b:app-3'])
  })

  it('글꼴을 받다가 끊기면 멈추고, 다음에 열 때 못 받은 것만 다시 받는다', async () => {
    const worker = start('1')
    await worker.install()
    let left = 8
    const real = fetchFake.getMockImplementation()!
    fetchFake.mockImplementation(async (r) => {
      if (left-- <= 0) online = null
      return real(r)
    })
    asked = []
    await worker.run('message', 'save-fonts')
    expect(asked.length).toBeLessThan(FONTS.length)

    fetchFake.mockImplementation(real)
    online = site(APP, '버전 1')
    asked = []
    await worker.run('message', 'save-fonts')
    expect(asked).toHaveLength(FONTS.length - 8)
    online = null
    expect((await worker.get(FONTS[19]))?.body).toBe(FONTS[19])
  })

  it('앱 파일이 아닌 주소와 읽기가 아닌 요청은 맡지 않는다', async () => {
    const worker = start('1')
    await worker.install()
    expect(worker.get('/other', 'navigate')).toBeUndefined()
    expect(worker.get('/sw.js')).toBeUndefined()
    expect(worker.get('https://else.test/assets/index-1.js')).toBeUndefined()
    expect(worker.get('/', 'navigate', 'POST')).toBeUndefined()
  })
})

describe('앱을 열 때', () => {
  const stub = (register: () => Promise<unknown>) => {
    const postMessage = vi.fn()
    vi.stubGlobal('navigator', { serviceWorker: { register, ready: Promise.resolve({ active: { postMessage } }) } })
    return postMessage
  }
  const listen = vi.spyOn(window, 'addEventListener')
  beforeEach(() => {
    vi.useFakeTimers()
  })
  // 앱을 켜 둔 동안 남는 것이라, 다음 테스트로 넘어가지 않게 치운다
  afterEach(() => {
    for (const [type, run] of listen.mock.calls) window.removeEventListener(type, run)
    listen.mockClear()
  })

  it('내려받기를 켜고, 준비되면 글꼴도 받으라고 한다', async () => {
    const register = vi.fn(async () => {})
    const post = stub(register)
    await keepOffline(true)
    expect(register).toHaveBeenCalledWith('/sw.js')
    expect(post).toHaveBeenCalledWith('save-fonts')
  })

  it('받다가 끊겼으면 앱을 켜 둔 채로도 인터넷이 돌아왔을 때와 10분마다 다시 받고, 새 버전이 있는지 확인한다', async () => {
    const postMessage = vi.fn()
    const update = vi.fn(async () => {})
    let installed = false
    const register = vi.fn(async () => ({ active: installed ? { postMessage } : null, update }))
    // 설치하지 못하면 ready 는 끝나지 않는다
    vi.stubGlobal('navigator', { serviceWorker: { register, ready: new Promise(() => {}) } })
    void keepOffline(true)
    await vi.advanceTimersByTimeAsync(RETRY_MS - 1)
    expect(register).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(register).toHaveBeenCalledTimes(2)
    expect(postMessage).not.toHaveBeenCalled()

    installed = true
    update.mockClear()
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(0)
    expect(register).toHaveBeenCalledTimes(3)
    expect(postMessage).toHaveBeenCalledExactlyOnceWith('save-fonts')
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('개발 서버와, 저장이 막힌 브라우저에서는 아무 일도 없이 앱만 열린다', async () => {
    const register = vi.fn(async () => {
      throw new DOMException('막힘', 'SecurityError')
    })
    const post = stub(register)
    await keepOffline(false)
    expect(register).not.toHaveBeenCalled()
    await expect(keepOffline(true)).resolves.toBeUndefined()
    await vi.advanceTimersByTimeAsync(RETRY_MS)
    expect(register).toHaveBeenCalledTimes(2)
    expect(post).not.toHaveBeenCalled()
    vi.stubGlobal('navigator', {})
    await expect(keepOffline(true)).resolves.toBeUndefined()
  })
})
