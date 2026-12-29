import { LeverPicture } from './Lever'
import { MachineBody } from './MachineBody'
import './gacha.css'

/** 누르는 곳이 아닌 캡슐 기계 그림: 대기 화면과, 한꺼번에 뽑아 쏟아진 캡슐들의 위. 크기는 className 쪽에서 --machine-height 로 정한다 */
export function MachinePicture({ className, left, total }: { className: string; left: number; total: number }) {
  return (
    <div className={`gacha ${className}`} aria-hidden="true">
      <div className="gacha-machine">
        <MachineBody left={left} total={total} />
        <div className="gacha-lever" data-disabled="true">
          <LeverPicture />
        </div>
      </div>
    </div>
  )
}
