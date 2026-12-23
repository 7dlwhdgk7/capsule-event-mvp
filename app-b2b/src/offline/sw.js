// 인터넷이 끊긴 동안 새로고침하거나 기기를 껐다 켜도 앱이 열리게 한다 (Task 17) [확정 2026-12-22].
// 빌드할 때 이 파일 앞에 VERSION(앱을 고칠 때마다 바뀜), APP(앱 파일), FONTS(글꼴 조각)가 붙어 dist/sw.js 가 된다 (vite.config.ts).
// 볼러와 직원의 기록은 여기서 다루지 않는다. 기록은 기기 저장(storage/store.ts)에 있다.
/* global VERSION, APP, FONTS */

const PREFIX = 'bowling-capsule-b2b:'
const APP_CACHE = `${PREFIX}app-${VERSION}`
/** 글꼴은 이름이 같으면 내용도 같아서, 앱 버전이 바뀌어도 다시 받지 않고 이어서 쓴다 */
const FONT_CACHE = `${PREFIX}fonts`
/** 와이파이는 잡히는데 인터넷이 안 되면 답이 오지 않는다. 이만큼 기다리고 내려받아 둔 앱을 연다 */
const WAIT_MS = 4000
/** 글꼴 조각을 한 번에 몇 개씩 받을지 */
const BATCH = 6

const urlOf = (name) => new URL(name, self.location.href).href
const PAGE = urlOf('./')
const FONT_URLS = FONTS.map(urlOf)
/** 새로 올라온 버전의 앱 파일. 첫 화면과 함께 받아 두고 이어지는 요청에 내준다 */
const newFiles = new Map()

self.addEventListener('install', (event) => event.waitUntil(saveApp()))
self.addEventListener('activate', (event) => event.waitUntil(cleanUp()))
self.addEventListener('message', (event) => {
  if (event.data === 'save-fonts') event.waitUntil(saveFonts())
})
self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = request.url.split(/[?#]/)[0]
  if (request.mode === 'navigate') {
    if (url === PAGE || url === urlOf('index.html')) event.respondWith(openPage(request))
  } else if (APP.some((name) => urlOf(name) === url)) {
    event.respondWith(savedFirst(request, APP_CACHE))
  } else if (FONT_URLS.includes(url)) {
    event.respondWith(savedFirst(request, FONT_CACHE))
  } else if (newFiles.has(url)) {
    event.respondWith(newFiles.get(url).clone())
  } else if (url.startsWith(urlOf('assets/')) && /\.(js|css)$/.test(url)) {
    // 앞 버전의 첫 화면이 나가는 순간에 새 버전으로 바뀌었으면, 그 화면의 앱 파일은 앞 버전의 것에 있다
    event.respondWith(caches.match(request.url, { ignoreVary: true }).then((saved) => saved ?? fetch(request)))
  }
})

/** 앱 파일을 모두 받아야 설치된다. 하나라도 못 받으면 처음부터 다시 받는다 (keepOffline.ts) */
async function saveApp() {
  const urls = [PAGE, ...APP.map(urlOf)]
  const files = await Promise.all(urls.map((url) => download(new Request(url, { cache: 'reload' }))))
  const cache = await caches.open(APP_CACHE)
  await Promise.all(urls.map((url, i) => cache.put(url, files[i])))
  await self.skipWaiting()
}

/**
 * 맞는 파일일 때만 돌려준다. 앱을 새로 올리는 사이에 받으면 서버가 없는 파일 대신 첫 화면을 주거나, 앞 버전의 첫 화면을 주기도 한다.
 * 그대로 저장하면 열 때마다 빈 화면만 나온다
 */
async function download(request) {
  const response = await fetch(request)
  if (!response.ok) throw new Error(`${response.status} ${request.url}`)
  if (request.url === PAGE) {
    const page = await response.clone().text()
    if (!APP.every((name) => page.includes(name))) throw new Error('다른 버전의 첫 화면')
  } else if (response.headers.get('content-type')?.includes('text/html')) {
    throw new Error(`파일 대신 화면이 옴 ${request.url}`)
  }
  return response
}

/** 오래된 버전의 앱 파일과 더는 쓰지 않는 글꼴을 지운다. 바로 앞 버전 하나는 아직 여는 중인 화면이 있을 수 있어 남긴다. 볼러용 앱의 것은 건드리지 않는다 */
async function cleanUp() {
  const old = (await caches.keys()).filter((key) => key.startsWith(`${PREFIX}app-`) && key !== APP_CACHE)
  // keys() 는 만든 순서대로 나온다
  await Promise.all(old.slice(0, -1).map((key) => caches.delete(key)))
  const fonts = await caches.open(FONT_CACHE)
  const unused = (await fonts.keys()).filter((request) => !FONT_URLS.includes(request.url))
  await Promise.all(unused.map((request) => fonts.delete(request)))
  await self.clients.claim()
}

/** 아직 없는 글꼴 조각을 받아 둔다. 상품 이름에 어떤 글자가 적힐지 모르므로 모두 받는다. 못 받은 것은 다음에 다시 받는다 (keepOffline.ts) */
async function saveFonts() {
  const cache = await caches.open(FONT_CACHE)
  const have = new Set((await cache.keys()).map((request) => request.url))
  const missing = FONT_URLS.filter((url) => !have.has(url))
  for (let i = 0; i < missing.length; i += BATCH) {
    const results = await Promise.allSettled(missing.slice(i, i + BATCH).map(async (url) => cache.put(url, await download(new Request(url)))))
    // 인터넷이 끊겼으면 나머지도 받지 못한다
    if (results.every((r) => r.status === 'rejected')) return
  }
}

/** 인터넷이 되면 늘 새 버전을 연다. 안 되거나 너무 늦으면 내려받아 둔 앱을 연다 */
async function openPage(request) {
  const fromNetwork = fetch(request)
  let timer
  const tooLate = new Promise((_, reject) => {
    timer = setTimeout(reject, WAIT_MS)
  })
  try {
    const response = await Promise.race([fromNetwork.then(withNewFiles), tooLate])
    if (response.ok) return response
  } catch {
    // 아래에서 내려받아 둔 앱을 연다
  } finally {
    clearTimeout(timer)
  }
  return (await caches.match(PAGE, { cacheName: APP_CACHE })) ?? fromNetwork
}

/**
 * 새로 올라온 버전이면 그 앱 파일까지 다 받은 뒤에 첫 화면을 내준다.
 * 첫 화면만 오고 인터넷이 끊기면, 내려받아 둔 앱이 있는데도 빈 화면이 나온다
 */
async function withNewFiles(response) {
  const page = await response.clone().text()
  if (APP.every((name) => page.includes(name))) return response
  const names = page.match(/assets\/[\w.-]+\.(?:js|css)/g) ?? []
  await Promise.all(
    names.map(async (name) => {
      const file = await download(new Request(urlOf(name)))
      await file.clone().blob() // 끝까지 온 것을 확인한다
      newFiles.set(urlOf(name), file)
    }),
  )
  return response
}

async function savedFirst(request, cacheName) {
  return (await caches.match(request.url, { cacheName, ignoreVary: true })) ?? fetch(request)
}
