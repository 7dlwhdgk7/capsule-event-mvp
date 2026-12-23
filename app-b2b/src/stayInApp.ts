/**
 * 기기의 뒤로 가기를 눌러도 앱 밖으로 나가지 않게 한다 [제안 2026-12-22].
 * 앱 안의 이동은 모두 replace 라, 막지 않으면 한 번에 앱을 열기 전 화면으로 나가고 고르던 미션과 누르던 성공 확인이 사라진다.
 *
 * 지금 화면 바로 앞에 '붙잡는 자리'를 하나 두고, 뒤로 가기가 거기에 닿으면 곧바로 앞으로 되돌린다.
 * 크롬은 사람이 화면을 누르기 전에 만든 자리를 뒤로 가기에서 건너뛰므로, 처음 누를 때 만든다.
 * '직원'을 2초 누르거나 레버를 돌린 것은 click 이 오지 않아서 손을 뗄 때(pointerup)도 듣는다.
 * 라우터가 뒤로 가기를 알기 전에 막아야 해서 앱을 그리기 전에 부른다.
 * 발표 때는 뒤로 가기로 시연 도우미에 돌아가야 하므로 개발 서버에서는 하지 않는다.
 */
export function stayInApp(enabled = import.meta.env.PROD): () => void {
  if (!enabled) return () => {}
  const { history } = window

  const firstPress = new AbortController()

  const holdPlace = () => {
    firstPress.abort()
    const here = { ...(history.state as object | null), stay: undefined }
    history.replaceState({ stay: true }, '')
    history.pushState(here, '')
  }
  const comeBack = (e: PopStateEvent) => {
    if (!(e.state as { stay?: true } | null)?.stay) return
    e.stopImmediatePropagation()
    history.forward()
  }

  for (const type of ['pointerup', 'click']) window.addEventListener(type, holdPlace, { capture: true, signal: firstPress.signal })
  window.addEventListener('popstate', comeBack)
  return () => {
    firstPress.abort()
    window.removeEventListener('popstate', comeBack)
  }
}
