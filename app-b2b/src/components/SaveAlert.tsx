import { useAppState } from '../storage/appStateContext'

// 기록을 저장하지 못했을 때 모든 화면의 맨 위에 보이는 안내
export function SaveAlert() {
  const { saveFailed, retrySave } = useAppState()
  if (!saveFailed) return null
  return (
    <div className="save-alert" role="alert">
      <p>
        <strong>기록을 저장하지 못해 뽑기를 멈췄어요.</strong> 다시 저장해 보고, 계속 안 되면 기기의 저장 공간을
        확인해 주세요.
      </p>
      <button type="button" className="button button--ink" onClick={retrySave}>
        다시 저장하기
      </button>
    </div>
  )
}
