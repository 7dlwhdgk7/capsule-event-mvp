import { Component, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { FULL_BOX } from '../data/prizes'
import { reloadApp } from '../reloadApp'
import { ROUTES } from '../routes'
import { browserStorage, loadState, resetState } from '../storage/store'
import { ResetConfirm } from './ResetSheet'
import { TrialBanner } from './TrialBanner'

type BoundaryProps = {
  /** 지금 주소. 바뀌면(뒤로 가기 등) 안내를 거두고 그 화면을 새로 그려 본다 */
  place: string
  children: ReactNode
}

/** 화면을 그리다 문제가 생기면 하얀 화면 대신 안내를 보여 준다 [확정 2026-12-22] (Task 22) */
export class ErrorBoundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  // 멈춘 채로 있다가 주소가 바뀐 때만 거둔다. 주소가 바뀌면서 막 멈춘 때(앞 상태의 failed 가 false)까지 거두면
  // 같은 화면을 또 그리다 멈추므로, 그리는 도중이 아니라 바뀐 뒤에 앞 상태를 보고 정한다
  componentDidUpdate(before: BoundaryProps, { failed }: { failed: boolean }) {
    // oxlint-disable-next-line react/no-did-update-set-state
    if (failed && before.place !== this.props.place) this.setState({ failed: false })
  }

  render() {
    return this.state.failed ? <ErrorScreen /> : this.props.children
  }
}

// 앱이 멈춘 뒤에 보이므로 앱의 상태나 화면 연결을 쓰지 않고, 저장된 기록만 직접 다룬다
function ErrorScreen() {
  const [resetting, setResetting] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const resetButton = useRef<HTMLButtonElement>(null)

  // 보던 화면이 통째로 사라졌으므로 키보드·화면 읽기 위치를 안내로 옮긴다
  useEffect(() => {
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [])

  // 홈에서 다시 연다: 한 화면만 문제일 때 같은 화면을 열면 또 멈추고, 멀쩡한 기록을 지우는 길만 남는다.
  // 기록은 그대로라 홈의 이어서 할 일로 돌아갈 수 있다
  const reopen = () => {
    window.location.hash = ROUTES.home.path
    reloadApp()
  }

  const restart = () => {
    resetState(browserStorage(), FULL_BOX)
    reopen()
  }

  return (
    <div className="app-frame">
      <TrialBanner />
      <main className="app-main">
        <div className="page-stack">
          <div>
            <h1 ref={heading} className="page-title" tabIndex={-1}>
              화면을 여는 데 문제가 생겼어요
            </h1>
            <p className="page-lead">
              다시 열면 홈으로 가고, 저장된 기록은 그대로예요. 그래도 이 안내가 나오면 처음부터 다시 체험해 주세요.
            </p>
          </div>
          <div className="button-stack">
            <button type="button" className="button button--accent" onClick={reopen}>
              다시 열기
            </button>
            <button ref={resetButton} type="button" className="button button--line" onClick={() => setResetting(true)}>
              처음부터 다시 체험
            </button>
          </div>
        </div>
      </main>
      {resetting && (
        <ResetConfirm
          state={loadState(browserStorage(), FULL_BOX)}
          onConfirm={restart}
          onClose={() => {
            setResetting(false)
            resetButton.current?.focus()
          }}
        />
      )}
    </div>
  )
}
