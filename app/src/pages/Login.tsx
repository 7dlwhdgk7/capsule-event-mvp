import { useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ClauseSections } from '../components/ClauseSections'
import { Sheet } from '../components/Sheet'
import { DRAFT_NOTICE, INFO_TEXTS } from '../data/infoTexts'
import { NICKNAME_MAX, NICKNAME_MIN, checkNickname, nicknameMessage, showNicknameProblem } from '../domain/nickname'
import type { NicknameCheck } from '../domain/nickname'
import { openStep } from '../domain/progress'
import type { AppState } from '../domain/types'
import { ROUTES, openStepPath, returnPath, returnsBack } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { hasRecords } from '../storage/store'

/** 꼭 받아야 하는 동의 2가지와, "보기"로 여는 글 (Task 10의 안내 글) */
const AGREEMENTS = [
  { key: 'terms', label: '이용약관 동의', sheetTitle: '이용약관', text: INFO_TEXTS.terms },
  { key: 'privacy', label: '개인정보 수집·이용 동의', sheetTitle: '개인정보 수집·이용', text: INFO_TEXTS.privacy },
] as const
type AgreementKey = (typeof AGREEMENTS)[number]['key']

/**
 * "시작하기"를 왜 누를 수 없는지 (없으면 빈 글자). 지금 화면에서 참인 말만 한다.
 * 약관에 동의한 뒤 닉네임을 치는 중에는 말하지 않는다: 한글을 치는 동안 글자마다 나타났다 사라지지 않게.
 * 고칠 방법은 칸을 벗어나거나 키보드 "완료"를 누르면 칸 아래에 나온다.
 * shown: 닉네임 칸 아래에 고칠 방법이 이미 보이는지
 */
function waitMessage(check: NicknameCheck, allAgreed: boolean, shown: boolean): string {
  if (!allAgreed) return '닉네임을 입력하고 필수 약관에 모두 동의하면 누를 수 있어요.'
  if (check.ok) return ''
  if (check.problem === 'empty') return '닉네임을 입력하면 누를 수 있어요.'
  if (shown) return '닉네임 칸 아래 안내대로 고치면 누를 수 있어요.'
  return ''
}

/**
 * 로그인 뒤 갈 화면. "참여하기"로 와서 결제로 가던 사람에게 진행 중인 참여가 있으면(로그아웃했다가 돌아옴)
 * 결제 완료 화면 대신 남은 단계로 바로 보낸다 [확정 2026-12-22 — 이벤트 상세의 "이어서 하기"와 같게]
 */
function landingPath(from: unknown, { participations }: AppState): string {
  const path = returnPath(from)
  const open = path === ROUTES.pay.path ? openStep(participations) : null
  return open ? openStepPath(open) : path
}

// 로그인 / 회원가입 (F-03, Task 11). 체험판은 닉네임만 넣으면 로그인된다 — 실제 계정은 만들지 않는다.
// 간편 로그인 버튼은 두지 않는다 [확정 2026-12-17].
export default function Login() {
  const { state, login } = useAppState()
  const location = useLocation()
  const navigate = useNavigate()
  // 뒤로 가기로 돌아가는 중: 기록이 바뀔 때까지 아무것도 그리지 않는다 (그 사이 아래 Navigate가 끼어들지 않게)
  const [leaving, setLeaving] = useState(false)
  const [value, setValue] = useState('')
  const [leftField, setLeftField] = useState(false)
  const [agreed, setAgreed] = useState<Record<AgreementKey, boolean>>({ terms: false, privacy: false })
  const [reading, setReading] = useState<AgreementKey | null>(null)
  const viewButtons = useRef<Partial<Record<AgreementKey, HTMLButtonElement | null>>>({})
  const inputId = useId()
  const hintId = useId()
  const waitId = useId()

  // 이미 로그인했으면(방금 로그인한 순간도) 원래 가려던 화면으로. 로그인 화면은 뒤로 가기에 남기지 않는다
  if (state.nickname !== null) {
    return leaving ? null : <Navigate to={landingPath(location.state, state)} replace />
  }

  const check = checkNickname(value)
  const problem = !check.ok && showNicknameProblem(check, leftField) ? nicknameMessage(check) : null
  const allAgreed = AGREEMENTS.every((a) => agreed[a.key])
  const ready = check.ok && allAgreed
  const wait = ready ? '' : waitMessage(check, allAgreed, problem !== null)
  const sheet = AGREEMENTS.find((a) => a.key === reading)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!check.ok || !allAgreed) return
    // 헤더의 "로그인"으로 왔으면 돌아갈 화면이 바로 앞 기록이다 → 뒤로 가서 기록에 같은 화면이 두 번 남지 않게
    if (returnsBack(location.state)) {
      setLeaving(true) // 닉네임 저장과 같은 번에 반영된다
      login(check.nickname)
      void navigate(-1)
      return
    }
    login(check.nickname)
  }

  const closeSheet = () => {
    const opener = reading === null ? null : viewButtons.current[reading]
    setReading(null)
    opener?.focus()
  }

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">로그인하고 이벤트에 참여하세요</h1>
        <p className="page-lead">
          닉네임만 정하면 바로 시작할 수 있어요. 체험판이라 계정을 만들지 않고, 닉네임은 이 기기에만 저장해요.
        </p>
        {/* 기록은 닉네임마다 따로 [확정 2026-12-22]: 다른 닉네임을 넣고 기록이 사라졌다고 여기지 않게 */}
        {(hasRecords(state) || state.others.length > 0) && (
          <p className="page-lead">이 기기에서 쓰던 닉네임을 넣으면 그 기록이 이어져요.</p>
        )}
      </div>

      <form className="card login-form" onSubmit={submit} noValidate>
        <div className="field">
          <label className="field-label" htmlFor={inputId}>
            닉네임
          </label>
          <input
            id={inputId}
            className="field-input"
            name="nickname"
            type="text"
            autoComplete="nickname"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="done"
            value={value}
            aria-invalid={problem !== null}
            aria-describedby={hintId}
            onChange={(e) => {
              setValue(e.target.value)
              // 다시 치기 시작하면 짧음·자음모음 안내는 다음에 칸을 벗어날 때까지 미룬다 (한글을 치는 동안 깜빡이지 않게)
              setLeftField(false)
            }}
            onBlur={() => setLeftField(true)}
            onKeyDown={(e) => {
              // 키보드의 "완료"(Enter)를 눌러도 고칠 방법이 보이게
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) setLeftField(true)
            }}
          />
          <p id={hintId} className={problem ? 'field-hint field-hint--error' : 'field-hint'} aria-live="polite">
            {problem ?? `한글, 영문, 숫자로 ${NICKNAME_MIN}~${NICKNAME_MAX}자`}
          </p>
        </div>

        <fieldset className="agree-list">
          <legend className="field-label">약관 동의</legend>
          <label className="agree-row agree-all">
            <input
              type="checkbox"
              checked={allAgreed}
              onChange={(e) => setAgreed({ terms: e.target.checked, privacy: e.target.checked })}
            />
            모두 동의
          </label>
          {AGREEMENTS.map((a) => (
            <div key={a.key} className="agree-item">
              <label className="agree-row">
                <input
                  type="checkbox"
                  checked={agreed[a.key]}
                  onChange={(e) => setAgreed((prev) => ({ ...prev, [a.key]: e.target.checked }))}
                />
                <span>
                  <span className="agree-must">[필수]</span> {a.label}
                </span>
              </label>
              <button
                ref={(el) => {
                  viewButtons.current[a.key] = el
                }}
                type="button"
                className="text-button"
                aria-label={`${a.sheetTitle} 보기`}
                onClick={() => setReading(a.key)}
              >
                보기
              </button>
            </div>
          ))}
        </fieldset>

        <div className="login-submit">
          <button
            type="submit"
            className="button button--accent"
            disabled={!ready}
            aria-describedby={wait ? waitId : undefined}
          >
            시작하기
          </button>
          {wait && (
            <p id={waitId} className="field-hint">
              {wait}
            </p>
          )}
        </div>
      </form>

      {sheet && (
        <Sheet key={sheet.key} title={sheet.sheetTitle} onClose={closeSheet} closeIcon>
          <div className="sheet-clauses">
            <p className="draft-note">{DRAFT_NOTICE}</p>
            <ClauseSections text={sheet.text} level={3} />
            <button
              type="button"
              className="button button--line"
              onClick={(e) => e.currentTarget.closest('dialog')?.close()}
            >
              닫기
            </button>
          </div>
        </Sheet>
      )}
    </div>
  )
}
