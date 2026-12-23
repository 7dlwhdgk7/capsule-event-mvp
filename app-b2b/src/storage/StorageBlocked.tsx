import { NoticePage } from '../components/NoticePage'

/** 브라우저가 이 앱의 저장을 막아 둔 때의 안내 */
export function StorageBlocked() {
  return (
    <NoticePage title="이 브라우저에는 기록을 저장할 수 없어요" action="새로고침" onAction={() => window.location.reload()}>
      <p>브라우저 설정에서 쿠키와 사이트 데이터 저장을 허용한 뒤 새로고침해 주세요.</p>
    </NoticePage>
  )
}
