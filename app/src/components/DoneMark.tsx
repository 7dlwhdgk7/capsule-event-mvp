// 완료 화면 가운데의 체크 표시 (결제 완료·신청 완료에서 함께 쓴다). 꾸밈이라 화면 읽기 프로그램은 건너뛴다
export function DoneMark() {
  return (
    <span className="done-mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="32" height="32">
        <path
          d="M5 12.5l4.5 4.5L19 7.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  )
}
