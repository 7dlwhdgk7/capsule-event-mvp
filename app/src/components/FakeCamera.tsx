// 점수판 촬영 모양 (F-05 화면만, Task 14). 실제 카메라는 켜지 않고, 레인 화면 점수판을 닮은 그림만 보여 준다.
// 꾸밈이라 화면 읽기 프로그램은 건너뛴다 — 찍었는지는 버튼 글자와 아래 안내 글이 알려 준다.

/** 점수판 위 칸: 1~10프레임과 합계 */
const HEAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '합계']

type Props = {
  /** 점수판 줄 수 (참가 인원) */
  rows: number
  /** 찍은 횟수: 0이면 아직 안 찍음. 다시 찍으면 번쩍임을 한 번 더 보여 주고 표시가 "2번째 촬영"으로 바뀐다 */
  shots: number
}

export function FakeCamera({ rows, shots }: Props) {
  const shot = shots > 0
  return (
    <div className={shot ? 'camera-view camera-view--shot' : 'camera-view'} aria-hidden="true">
      <div className="scoreboard">
        <div className="scoreboard-row scoreboard-row--head">
          {HEAD.map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>
        {Array.from({ length: rows }, (_, row) => (
          <div key={row} className="scoreboard-row">
            {HEAD.map((label) => (
              <span key={label} />
            ))}
          </div>
        ))}
      </div>
      <span className="camera-frame" />
      {shot && <span className="camera-stamp">{shots > 1 ? `${shots}번째 촬영` : '촬영 완료'}</span>}
      {shot && <span key={shots} className="camera-flash" />}
    </div>
  )
}
