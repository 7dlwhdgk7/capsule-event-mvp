import { GAMES_RANGE, HANDICAP_RANGE, RISE_RANGE, handicapOf } from '../domain/score'
import { BAD_PRO, noticeLines } from '../domain/setup'
import type { ScoreRules } from '../domain/types'
import { Fold } from './Fold'
import { Stepper } from './Stepper'
import { scoreRulesText } from './foldText'

const count = (n: number) => n.toLocaleString('ko-KR')

/** 프로 점수는 적은 글자를 그대로 둔다. 빈칸이면 쓰지 않는 것이다 */
export type ProTexts = { man: string; woman: string }

/**
 * 볼러에게 보일 점수 규칙 [확정 2026-12-24]: 1등이 나올 때마다 오르는 점수, 여자 핸디, 프로 점수. 열린 동안에는 볼 수만 있다.
 * 지금 값만 한 줄로 보이게 접어 둔다 [확정 2026-12-29]
 */
export function ScoreRulesFields({
  rules,
  pro,
  locked,
  open,
  handicapError,
  proErrors,
  onOpen,
  onChange,
  onPro,
}: {
  rules: ScoreRules
  pro: ProTexts
  locked: boolean
  open: boolean
  handicapError: string | null
  proErrors: Record<keyof ProTexts, string | null>
  onOpen: (open: boolean) => void
  onChange: (part: Partial<ScoreRules>) => void
  onPro: (part: Partial<ProTexts>) => void
}) {
  return (
    <section className="setup-fold" aria-label="점수 규칙">
      <Fold
        title="점수 규칙"
        heading
        note={scoreRulesText(rules)}
        noteError={handicapError ?? proErrors.man ?? proErrors.woman}
        reveal
        open={open}
        onOpen={onOpen}
      >
        {locked ? (
          <dl className="summary-list">
            <ScoreRulesSummary rules={rules} />
          </dl>
        ) : (
          <>
            <Stepper
              id="setup-rise"
              label="1등이 나올 때마다 오르는 점수"
              notes={['1인당 점수예요. 월요일마다, 그리고 새 회차에 시작 점수로 돌아가요.', '0점이면 오르지 않아요.']}
              value={rules.rise}
              min={RISE_RANGE.min}
              max={RISE_RANGE.max}
              unit="점"
              onChange={(rise) => onChange({ rise })}
            />
            <Stepper
              id="setup-handicap"
              label="여자 핸디 (게임당)"
              notes={['달성 점수에서 빼요. 0점이면 쓰지 않아요.']}
              value={rules.womanHandicap}
              min={HANDICAP_RANGE.min}
              max={HANDICAP_RANGE.max}
              unit="점"
              errorId={handicapError ? 'setup-handicap-error' : undefined}
              onChange={(womanHandicap) => onChange({ womanHandicap })}
            />
            {handicapError && (
              <p id="setup-handicap-error" className="field-error">
                {handicapError}
              </p>
            )}
            {rules.womanHandicap > 0 && (
              <Stepper
                id="setup-games"
                label="핸디를 주는 게임 수"
                notes={[`1인당 모두 ${count(handicapOf(rules))}점이에요.`]}
                value={rules.games}
                min={GAMES_RANGE.min}
                max={GAMES_RANGE.max}
                unit="게임"
                onChange={(games) => onChange({ games })}
              />
            )}
            <fieldset className="score-fields">
              <legend className="field-label">프로 점수 (오르지 않고 늘 같아요. 비워 두면 쓰지 않아요)</legend>
              {(['man', 'woman'] as const).map((who) => (
                <div key={who} className="field">
                  <label htmlFor={`setup-pro-${who}`} className="field-label">
                    {who === 'man' ? '프로 남자' : '프로 여자'}
                  </label>
                  <span className="score-input">
                    <input
                      id={`setup-pro-${who}`}
                      className="input"
                      aria-invalid={proErrors[who] !== null}
                      aria-describedby={proErrors[who] ? `setup-pro-${who}-error` : undefined}
                      inputMode="numeric"
                      maxLength={5}
                      autoComplete="off"
                      enterKeyHint="done"
                      value={pro[who]}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => onPro({ [who]: e.target.value })}
                    />
                    점 이상
                  </span>
                  {proErrors[who] && (
                    <p id={`setup-pro-${who}-error`} className="field-error">
                      {proErrors[who]}
                    </p>
                  )}
                </div>
              ))}
            </fieldset>
          </>
        )}
      </Fold>
    </section>
  )
}

/** 이용 안내가 몇 줄인지와 첫 줄. 볼링장마다 다른 참가비를 열기 전에 볼 수 있게 한다 [제안]. summary-list 안에 둔다 (최종 확인, 새 회차 열기) */
export function NoticeSummary({ notice }: { notice: string }) {
  const lines = noticeLines(notice)
  return (
    <div>
      <dt>이용 안내</dt>
      <dd>
        {lines.length > 0 ? `${count(lines.length)}줄` : '없어요'}
        {lines.length > 0 && <span className="summary-sub">{lines[0]}</span>}
      </dd>
    </div>
  )
}

/** 점수 규칙을 한 줄씩. summary-list 안에 둔다 (최종 확인, 새 회차 열기, 열린 동안의 이벤트 내용) */
export function ScoreRulesSummary({ rules }: { rules: ScoreRules }) {
  const { rise, womanHandicap, games, proMan, proWoman } = rules
  const pro = [proMan > 0 && `남자 ${count(proMan)}점`, proWoman > 0 && `여자 ${count(proWoman)}점`].filter(Boolean)
  return (
    <>
      <div>
        <dt>1등이 나올 때마다</dt>
        <dd>
          {rise > 0 ? `1인당 ${count(rise)}점씩 올라요` : '점수가 오르지 않아요'}
          {rise > 0 && (
            <span className="summary-sub">월요일마다, 그리고 새 회차에 시작 점수로 돌아가요.</span>
          )}
        </dd>
      </div>
      <div>
        <dt>여자 핸디</dt>
        <dd>
          {womanHandicap > 0 ? `게임당 ${count(womanHandicap)}점 × ${count(games)}게임 = ${count(handicapOf(rules))}점` : '없어요'}
        </dd>
      </div>
      <div>
        <dt>프로 점수</dt>
        <dd>{[proMan, proWoman].includes(BAD_PRO) ? '고쳐야 해요' : pro.length > 0 ? pro.join(' · ') : '쓰지 않아요'}</dd>
      </div>
    </>
  )
}
