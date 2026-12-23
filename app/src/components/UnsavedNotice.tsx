import { useAppState } from '../storage/appStateContext'

/** 이 브라우저에 기록이 저장되지 않을 때만 위쪽에 알린다 [확정 2026-12-22] (Task 22) */
export function UnsavedNotice() {
  const { saves } = useAppState()
  if (saves) return null
  return (
    <p className="unsaved-notice" role="alert">
      이 브라우저에는 기록이 저장되지 않아요. 창을 닫거나 새로고침하면 사라져요.
    </p>
  )
}
