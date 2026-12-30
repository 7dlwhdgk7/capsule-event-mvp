import { Link } from 'react-router-dom'
import { countAll, findBoxProblems, fullRemaining } from '../domain/capsule'
import { hasRecords } from '../domain/event'
import { findSetupProblems, isSetupDone, isValidLanes, isValidScore } from '../domain/setup'
import { ROUTES } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { blanksIn, boxProblemText, setupProblemText } from './problemText'

const count = (n: number) => n.toLocaleString('ko-KR')

type Step = {
  path: string
  title: string
  /** 지금까지 넣은 내용 */
  sum?: string
  note?: string | null
  done?: boolean
  /** 버튼 글자. 아직 할 수 없으면 없다 */
  action?: string
  /** 버튼 글자만 들어서는 무엇인지 모를 때 화면 읽기 프로그램이 읽는 이름 */
  label?: string
}

/**
 * 이벤트를 열기까지 할 일 셋 [확정 2026-12-29]: 순서, 지금까지 넣은 내용, 다 했는지를 보여 주고 다음에 할 일만 파란 버튼으로 둔다.
 * 따로 기억하는 것 없이 저장된 내용으로 정한다. 미션은 없어도 열 수 있으므로, 켠 미션이 없으면 다 했다고 하지 않되 최종 확인은 열어 둔다 [제안]
 */
export function PrepareSteps({ heading: Heading = 'h2' }: { heading?: 'h2' | 'h3' }) {
  const { state, unsaved } = useAppState()
  // 저장하지 못한 채 돌아왔어도 방금 적은 내용이 없어진 것처럼 보이지 않게
  const edited = unsaved() ?? state
  const { prizes, setup, cleared } = edited
  const boxReason = boxProblemText(findBoxProblems(prizes), '이벤트를 열 수 있어요')
  const setupReason = setupProblemText(findSetupProblems(setup), blanksIn(setup))
  const ready = boxReason === null && setupReason === null
  const missions = setup.missions.length
  const missionsDone = isSetupDone(setup)

  const steps: Step[] = [
    {
      ...ROUTES.box,
      sum: prizes.length > 0 ? `${count(prizes.length)}종 · 캡슐 ${count(countAll(prizes, fullRemaining(prizes)))}개` : undefined,
      note: prizes.length > 0 ? boxReason : '캡슐에 넣을 상품과 수량을 적어요.',
      done: boxReason === null,
      ...(boxReason === null
        ? { action: '고치기', label: '상품 고치기' }
        : { action: prizes.length > 0 ? '이어서 입력하기' : '상품 입력하기' }),
    },
    {
      ...ROUTES.missions,
      sum: [
        isValidLanes(setup.lanes) && `레인 ${count(setup.lanes)}개`,
        isValidScore(setup.basePerPerson) && `1인당 ${count(setup.basePerPerson)}점`,
        `미션 ${count(missions)}개`,
      ]
        .filter(Boolean)
        .join(' · '),
      note: setupReason ?? (missions === 0 ? '볼러가 도전할 미션을 골라요. 미션 없이도 열 수 있어요.' : null),
      done: missionsDone,
      ...(missionsDone ? { action: '고치기', label: '미션·달성 점수 고치기' } : { action: '미션 정하기' }),
    },
    {
      ...ROUTES.open,
      note: ready ? '볼러에게 보일 내용을 확인하고 열어요.' : '상품, 레인 수, 달성 점수를 정한 뒤 열어요.',
      // 연습 기록은 최종 확인에서 지우고 되돌리므로, 상품을 비웠어도 그때는 들어갈 수 있어야 한다
      action: ready || cleared || hasRecords(edited) ? '최종 확인하기' : undefined,
    },
  ]
  const next = steps.findIndex((s) => !s.done)

  return (
    <ol className="prep-steps">
      {steps.map((step, i) => (
        <li key={step.path} className="card prep-step">
          <span className="prep-no">{i + 1}</span>
          <div className="prep-text">
            <Heading className="section-title">
              {step.title}
              {step.done && (
                <>
                  <svg className="prep-check" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span className="sr-only"> 다 했어요</span>
                </>
              )}
            </Heading>
            {step.sum && <p className="prep-sum">{step.sum}</p>}
            {step.note && <p>{step.note}</p>}
          </div>
          {step.action && (
            <Link
              to={step.path}
              replace
              className={i === next ? 'button button--accent' : 'button button--line'}
              aria-label={step.label}
            >
              {step.action}
            </Link>
          )}
        </li>
      ))}
    </ol>
  )
}
