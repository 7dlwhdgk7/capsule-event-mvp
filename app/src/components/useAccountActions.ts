import { startTransition } from 'react'
import { useNavigate } from 'react-router-dom'
import { ROUTES } from '../routes'
import { useAppState } from '../storage/appStateContext'

/** 로그아웃과 "처음부터 다시 체험" (메뉴와 마이페이지에서 함께 쓴다). 둘 다 홈으로 간다 */
export function useAccountActions() {
  const { reset, logout } = useAppState()
  const navigate = useNavigate()

  // 한 번에 바꾼다: 기록이나 닉네임만 먼저 지워지면 "로그인 전" 화면이 잠깐 나와 로그인으로 보내질 수 있다.
  // 지운 화면으로 뒤로 가지 않게 홈으로 바꿔 넣는다
  const goHomeAfter = (change: () => void) =>
    startTransition(() => {
      change()
      void navigate(ROUTES.home.path, { replace: true })
    })

  return {
    /** 기록을 모두 지우고 처음부터 (F-20) */
    restart: () => goHomeAfter(reset),
    /** 닉네임만 지우고 기록은 남긴다 [확정 2026-12-17] */
    leave: () => goHomeAfter(logout),
  }
}
