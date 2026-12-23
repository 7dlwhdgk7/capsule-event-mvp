import type { ReactNode } from 'react'

// 앱을 쓸 수 없을 때 화면 전체에 보여 주는 안내
export function NoticePage({
  title,
  action,
  onAction,
  children,
}: {
  title: string
  action?: string
  onAction?: () => void
  children: ReactNode
}) {
  return (
    <main className="notice-page">
      <div className="notice-card" role="alert">
        <h1 className="page-title">{title}</h1>
        {children}
        {action && (
          <button type="button" className="button button--ink" onClick={onAction}>
            {action}
          </button>
        )}
      </div>
    </main>
  )
}
