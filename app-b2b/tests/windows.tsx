// 볼러용 창과 운영자용 창을 함께 띄워 두고 번갈아 보는 도우미 (2026-12-29).
// 실제로는 창이 따로라, 한쪽에서 글자를 찾을 때 다른 쪽 화면이 섞이지 않는다.
// 여기서는 보지 않는 창을 문서에서 떼어 둔다. 떼어 둔 창도 시계와 기록을 따라 계속 움직인다.
import { act, render } from '@testing-library/react'
import type { RenderResult } from '@testing-library/react'
import { StrictMode } from 'react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes } from '../src/App'
import type { Role } from '../src/role'
import { homeOf } from '../src/routes'
import { IN_USE_KEY } from '../src/storage/inUse'
import { STORAGE_KEY } from '../src/storage/store'

/** 그 주소가 있는 창 */
export const roleAt = (path: string): Role => (/^\/(staff|owner)/.test(path) ? 'operator' : 'bowler')

const windows = new Map<Role, RenderResult>()

/** 그 주소의 창을 새로 열고 본다. 같은 쪽 창이 있었으면 껐다 켠 것으로 친다. extra 는 앱 옆에 함께 그릴 것 (주소를 바꾸는 도우미 등) */
export function openWindow(path: string, extra?: ReactNode): RenderResult {
  const role = roleAt(path)
  windows.get(role)?.unmount()
  const view = render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes role={role} />
        {extra}
      </MemoryRouter>
    </StrictMode>,
  )
  windows.set(role, view)
  return view
}

/** 다른 창이 저장한 것을 알린다. 브라우저는 저절로 하지만, 테스트에서는 두 창이 한 창 안에 있어 직접 부른다 */
export const sync = () =>
  act(() => {
    for (const key of [STORAGE_KEY, IN_USE_KEY]) window.dispatchEvent(new StorageEvent('storage', { key }))
  })

/** 볼러용과 운영자용 창을 모두 새로 켜고 볼러용을 본다. 껐다 켜기는 cleanup 한 뒤 다시 부른다 */
export function openBoth() {
  openWindow(homeOf('operator'))
  openWindow(homeOf('bowler'))
  lookAt('bowler')
}

/** 눈을 그 창으로 옮긴다. 아직 안 켰으면 켠다. 다른 창은 보이지 않는 채로 그대로 돌아간다 */
export function lookAt(role: Role) {
  for (const { container } of windows.values()) container.remove()
  const view = windows.get(role)
  // 테스트가 끝나 닫힌 창이면 새로 켠다
  if (view && view.container.childNodes.length > 0) document.body.append(view.container)
  else openWindow(homeOf(role))
  sync()
}
