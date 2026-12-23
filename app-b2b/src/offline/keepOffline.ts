/** 받다가 끊긴 것을 이만큼마다 다시 받는다 */
export const RETRY_MS = 10 * 60_000

/**
 * 앱을 기기에 내려받아 둔다. 인터넷이 될 때 한 번 열어 두면, 끊긴 동안 새로고침하거나 껐다 켜도 열린다 [확정 2026-12-22].
 * 고친 화면이 바로 보여야 하는 개발 서버에서는 하지 않는다. 내려받지 못해도 앱은 그대로 쓸 수 있다.
 * 카운터 기기는 앱을 하루 종일 켜 두므로, 받다가 끊겼으면 인터넷이 돌아왔을 때와 10분마다 다시 받는다. 다 받았으면 새 버전이 있는지만 확인하고, 있으면 받아 두었다가 다음에 열 때 보여 준다.
 */
export async function keepOffline(enabled = import.meta.env.PROD) {
  if (!enabled || !('serviceWorker' in navigator)) return
  const register = () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
  // 설치되지 않았으면 다시 설치하고, 설치됐으면 못 받은 글꼴과 새 버전을 받는다. register 만으로는 새 버전을 확인하지 않는다
  const again = () =>
    void register()
      .then((registration) => {
        registration.active?.postMessage('save-fonts')
        return registration.update()
      })
      .catch(() => {})
  // 와이파이는 잡힌 채 인터넷만 끊겼다 돌아오면 'online' 이 오지 않아서 시간으로도 부른다
  window.addEventListener('online', again)
  window.setInterval(again, RETRY_MS)
  try {
    await register()
    // 글꼴은 조각이 많아 앱이 열린 뒤에 받는다. 설치하지 못했으면 다음에 설치될 때까지 기다린다
    const { active } = await navigator.serviceWorker.ready
    active?.postMessage('save-fonts')
  } catch {
    // 저장이 막힌 브라우저이거나 인터넷이 끊겼다
  }
}
