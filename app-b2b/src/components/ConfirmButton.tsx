import { useState } from 'react'
import { Sheet } from './Sheet'
import { useAppState } from '../storage/appStateContext'
import { isFirstPress } from './press'

// 누르면 확인 창을 한 번 띄우고, 창에서 한 번 더 눌러야 실행하는 버튼 (신청 취소, 남은 장수 취소, 영업 끝내기 등).
export function ConfirmButton({
  label,
  name,
  title,
  rows = [],
  text,
  action,
  danger = false,
  quiet = false,
  onAsk,
  onConfirm,
}: {
  label: string
  /** 화면 읽기 프로그램이 읽을 이름. 같은 버튼이 여러 개일 때 무엇의 버튼인지까지 적는다 (label 을 포함) */
  name?: string
  /** 창의 제목(물음)과 설명, 실행하는 버튼의 글자 */
  title: string
  /** 한꺼번에 여러 가지를 할 때, 무엇이 어떻게 되는지 한 줄씩 */
  rows?: readonly (readonly [what: string, result: string])[]
  text: string
  action: string
  /** 되살릴 수 없는 일이면 빨간 버튼 */
  danger?: boolean
  /** 가끔만 쓰는 일이면 테두리 없는 글자 버튼 */
  quiet?: boolean
  /** 창이 열리고 닫힐 때. 창을 읽는 사이에 할 수 없는 일이 되어도 창이 말없이 사라지지 않게, 부르는 쪽이 이 버튼을 남겨 둘 때 쓴다 */
  onAsk?: (asking: boolean) => void
  /** 저장하지 못했으면 false. 누른 자리 아래에 알린다 */
  onConfirm: () => boolean
}) {
  const [asking, setOpen] = useState(false)
  const setAsking = (next: boolean) => {
    setOpen(next)
    onAsk?.(next)
  }
  const { saveFailed } = useAppState()
  const [failed, setFailed] = useState(false)
  // 그 뒤에 저장이 됐으면 못 했다는 알림을 거둔다
  if (failed && !saveFailed) setFailed(false)
  // 창을 먼저 닫아 키보드 위치를 이 버튼으로 돌려놓는다. 닫힘 알림이 늦게 오는 기기가 있어 상태도 바로 바꾼다
  const close = (button: HTMLElement) => {
    button.closest('dialog')?.close()
    setAsking(false)
  }

  return (
    <>
      <button
        type="button"
        className={`button ${quiet ? 'button--quiet' : 'button--line'}`}
        aria-label={name}
        onClick={(e) => {
          if (!isFirstPress(e)) return
          setFailed(false)
          setAsking(true)
        }}
      >
        {label}
      </button>
      {failed && (
        <p className="field-error" role="alert">
          저장하지 못했어요. 화면 위의 ‘다시 저장하기’를 누른 뒤 다시 해 주세요.
        </p>
      )}
      {asking && (
        <Sheet title={title} still onClose={() => setAsking(false)}>
          {rows.length > 0 && (
            <ul className="sheet-rows">
              {rows.map(([what, result]) => (
                <li key={what}>
                  {what} <strong>{result}</strong>
                </li>
              ))}
            </ul>
          )}
          <p className="sheet-text">{text}</p>
          <div className="sheet-actions">
            <button
              type="button"
              className={`button ${danger ? 'button--danger' : 'button--accent'}`}
              onClick={(e) => {
                close(e.currentTarget)
                setFailed(!onConfirm())
              }}
            >
              {action}
            </button>
            <button type="button" className="button button--line" onClick={(e) => close(e.currentTarget)}>
              닫기
            </button>
          </div>
        </Sheet>
      )}
    </>
  )
}
