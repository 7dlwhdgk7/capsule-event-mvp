import { useRef, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { ROUTES } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { ResetSheet } from './ResetSheet'
import { Sheet } from './Sheet'
import { useAccountActions } from './useAccountActions'

const MENU_ROUTES = [ROUTES.home, ROUTES.my, ROUTES.draw]

// 메뉴(≡)와 "처음부터 다시 체험" 확인 창 (F-20)
export function Menu() {
  const [open, setOpen] = useState<'menu' | 'reset' | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const { state } = useAppState()
  const { leave } = useAccountActions()

  const close = () => {
    setOpen(null)
    buttonRef.current?.focus()
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="icon-button menu-button"
        aria-label="메뉴"
        aria-haspopup="dialog"
        aria-expanded={open !== null}
        onClick={() => setOpen('menu')}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>

      {open === 'menu' && (
        <Sheet key="menu" title="메뉴" onClose={close} closeIcon>
          <nav aria-label="주요 화면">
            <ul className="menu-list">
              {MENU_ROUTES.map((r) => (
                <li key={r.path}>
                  <NavLink to={r.path} end className="menu-item">
                    {r.title}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          {state.nickname !== null && (
            <button type="button" className="menu-item menu-logout" onClick={leave}>
              로그아웃
            </button>
          )}
          <button type="button" className="menu-item menu-reset" onClick={() => setOpen('reset')}>
            처음부터 다시 체험
          </button>
        </Sheet>
      )}

      {open === 'reset' && <ResetSheet key="reset" onClose={close} />}
    </>
  )
}
