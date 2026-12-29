import type { ReactNode, Ref } from 'react'

/** 미션 고르기와 성공 인증의 단계마다 맨 위: 큰 제목, 오른쪽에 '처음으로', 아래에 한두 줄 안내 */
export function JoinHead({
  titleRef,
  title,
  side,
  children,
}: {
  titleRef: Ref<HTMLHeadingElement>
  title: ReactNode
  side: ReactNode
  children: ReactNode
}) {
  return (
    <div>
      <div className="join-head">
        <h1 ref={titleRef} tabIndex={-1} className="page-title join-title">
          {title}
        </h1>
        {side}
      </div>
      <p className="page-lead">{children}</p>
    </div>
  )
}
