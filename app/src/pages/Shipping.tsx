import { useEffect, useId, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ConfirmSheet } from '../components/ConfirmSheet'
import { DoneMark } from '../components/DoneMark'
import { gradeLabel, isOnsite } from '../data/prizes'
import { drawsByGrade } from '../domain/progress'
import type { DrawRecord } from '../domain/types'
import { ROUTES, loginState } from '../routes'
import { useAppState } from '../storage/appStateContext'

/** 받는 곳의 예시. 실제 정보는 받지 않으므로 고칠 수 없고 저장하지 않는다 [확정 2026-12-22] */
const SAMPLE_ADDRESS = [
  ['받는 사람', '회원1'],
  ['연락처', '010-0000-0000'],
  ['주소', '○○시 ○○구 ○○로 1'],
] as const

// 상품 받기 (F-16 화면만, Task 21). 실제로 보내거나 주는 것은 없다. 사용자가 정한 것 [확정 2026-12-22]:
// 택배로 받을 상품과 현장에서 받을 상품을 한 화면에 나눠 묶는다 / 택배 상품은 비워 두고 직접 고른다 / 받는 곳은 예시를 채워 둔다 /
// 현장 상품은 "직원 확인"을 누르면 한 번 더 묻고 지급 완료가 된다 / 배송 신청을 마치면 신청한 상품 목록까지 보여 준다.
export default function Shipping() {
  const { state } = useAppState()
  /** 이 화면에서 방금 배송을 신청한 상품. 다시 열면 비어 있어 고르는 화면부터 나온다 */
  const [sentIds, setSentIds] = useState<readonly string[]>([])

  // 로그인 전이면 로그인을 거쳐 이 화면으로 돌아온다
  if (state.nickname === null) {
    return <Navigate to={ROUTES.login.path} replace state={loginState(ROUTES.shipping.path)} />
  }

  // 내 상품함과 같은 순서: 높은 등급부터, 같은 등급은 최근에 뽑은 것부터
  const draws = drawsByGrade(state.draws).flatMap((group) => group.draws)
  const sent = draws.filter((d) => sentIds.includes(d.id) && d.shipping === 'requested')
  if (sent.length > 0) return <Sent draws={sent} />
  return <Receive draws={draws} onSent={setSentIds} />
}

function Receive({ draws, onSent }: { draws: readonly DrawRecord[]; onSent: (ids: readonly string[]) => void }) {
  /** 이 화면에서 직원 확인을 받은 상품. 줄이 사라지지 않고 "지급 완료(체험)"로 남아, 눌렀다는 것을 바로 알 수 있다 */
  const [handedIds, setHandedIds] = useState<readonly string[]>([])
  const delivery = draws.filter((d) => d.shipping === 'none' && !isOnsite(d.prizeId))
  const onsite = draws.filter((d) => isOnsite(d.prizeId) && (d.shipping === 'none' || handedIds.includes(d.id)))

  if (delivery.length === 0 && onsite.length === 0) {
    return (
      <div className="page-stack">
        <h1 className="page-title">{ROUTES.shipping.title}</h1>
        <div className="my-empty">
          <h2 className="section-title">지금 받을 상품이 없어요</h2>
          <p className="my-note">뽑은 상품과 받은 상태는 내 상품함에서 볼 수 있어요.</p>
        </div>
        <Link to={ROUTES.my.path} className="button button--accent">
          내 상품함 보기
        </Link>
      </div>
    )
  }

  return (
    <div className="receive">
      <h1 className="page-title">{ROUTES.shipping.title}</h1>
      {delivery.length > 0 && <Delivery draws={delivery} onSent={onSent} />}
      {onsite.length > 0 && <Onsite draws={onsite} onHanded={(id) => setHandedIds([...handedIds, id])} />}
      {/* 모두 받아서 이 화면에 더 할 일이 없으면 다음으로 갈 버튼을 둔다 (Task 22) */}
      {draws.every((d) => d.shipping !== 'none') && (
        <Link to={ROUTES.my.path} className="button button--accent">
          내 상품함 보기
        </Link>
      )}
    </div>
  )
}

/** 택배로 받을 상품: 고르고, 받는 곳(예시)을 보고, 신청한다 */
function Delivery({ draws, onSent }: { draws: readonly DrawRecord[]; onSent: (ids: readonly string[]) => void }) {
  const { receive } = useAppState()
  const [pickedIds, setPickedIds] = useState<readonly string[]>([])
  const titleId = useId()
  const waitId = useId()

  // 다른 탭에서 먼저 신청한 상품은 목록에서 빠지므로, 지금 목록에 있는 것만 센다
  const picked = draws.filter((d) => pickedIds.includes(d.id)).map((d) => d.id)
  const all = picked.length === draws.length
  const ready = picked.length > 0

  const submit = () => {
    receive(picked, 'requested')
    onSent(picked)
  }

  return (
    // form 으로 묶지 않는다: 체크 칸에서 Enter 를 누르면 고르던 중에 바로 신청된다 (신청은 되돌릴 수 없다)
    <div className="page-stack">
      <h2 id={titleId} className="section-title">
        택배로 받을 상품 {draws.length}개
      </h2>
      <div className="card">
        <fieldset className="agree-list" aria-labelledby={titleId}>
          <div className="pick-all">
            <label className="agree-row">
              <input
                type="checkbox"
                checked={all}
                ref={(el) => {
                  if (el) el.indeterminate = ready && !all
                }}
                onChange={() => setPickedIds(all ? [] : draws.map((d) => d.id))}
              />
              <span>전체 선택</span>
            </label>
            <p className="my-note" role="status">
              {picked.length}개 고름
            </p>
          </div>
          {draws.map((d) => (
            <label key={d.id} className="agree-row">
              <input
                type="checkbox"
                checked={picked.includes(d.id)}
                onChange={(e) => setPickedIds(e.target.checked ? [...picked, d.id] : picked.filter((id) => id !== d.id))}
              />
              <PrizeName draw={d} />
            </label>
          ))}
        </fieldset>
      </div>

      <h2 className="section-title">받는 곳</h2>
      <section className="card" aria-label="받는 곳">
        <dl className="sample-fields">
          {SAMPLE_ADDRESS.map(([label, value]) => (
            <div key={label}>
              <dt className="field-label">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="card-note">체험판이라 예시로 채워 뒀어요. 실제 주소는 받지 않아요.</p>
      </section>

      <div className="receive-submit">
        <button
          type="button"
          className="button button--accent"
          disabled={!ready}
          onClick={submit}
          aria-describedby={ready ? undefined : waitId}
        >
          배송 신청하기
        </button>
        {!ready && (
          <p id={waitId} className="field-hint">
            받을 상품을 고르면 누를 수 있어요.
          </p>
        )}
      </div>
    </div>
  )
}

/** 현장에서 받을 상품: 상품마다 직원 확인을 받는다 */
function Onsite({ draws, onHanded }: { draws: readonly DrawRecord[]; onHanded: (id: string) => void }) {
  const { receive } = useAppState()
  const [askingId, setAskingId] = useState<string | null>(null)
  const rows = useRef(new Map<string, HTMLLIElement>())
  const lastAsked = useRef<string | null>(null)
  const waiting = draws.filter((d) => d.shipping === 'none').length
  const asking = draws.find((d) => d.id === askingId)

  // 창이 닫히면 누르던 줄로 돌아간다. 지급을 마쳐 버튼이 사라졌으면 그 줄 자체로
  useEffect(() => {
    if (askingId !== null) {
      lastAsked.current = askingId
      return
    }
    if (lastAsked.current === null) return
    const row = rows.current.get(lastAsked.current)
    lastAsked.current = null
    ;(row?.querySelector('button') ?? row)?.focus()
  }, [askingId])

  return (
    <>
      <section className="page-stack" aria-label="현장에서 받을 상품">
        <div>
          <h2 className="section-title">현장에서 받을 상품 {waiting}개</h2>
          <p className="my-note">
            {/* 체험판에는 확인해 줄 직원이 없다: 혼자 해 보는 사람이 직원을 기다리며 멈추지 않게, 직접 눌러 보라고 한다 (Task 23) */}
            {waiting > 0
              ? '정식 서비스에서는 직원이 확인해요. 체험판에서는 직접 눌러 보세요. 실제로 지급하지는 않아요.'
              : '현장에서 받을 상품을 모두 받았어요. 체험판이라 실제로 지급하지 않아요.'}
          </p>
        </div>
        <ul className="card my-list">
          {draws.map((d) => (
            <li
              key={d.id}
              ref={(el) => {
                if (el) rows.current.set(d.id, el)
                else rows.current.delete(d.id)
              }}
              className="my-row"
              tabIndex={-1}
            >
              <PrizeName draw={d} />
              {d.shipping === 'none' ? (
                <button type="button" className="button button--line" onClick={() => setAskingId(d.id)}>
                  <span className="sr-only">{d.prizeName}</span> 직원 확인
                </button>
              ) : (
                <span className="badge">지급 완료(체험)</span>
              )}
            </li>
          ))}
        </ul>
      </section>
      {/* 창은 묶음(page-stack) 밖에 둔다: 안에 두면 글의 아래 간격이 사라져 버튼에 붙는다 */}
      {asking && (
        <ConfirmSheet
          title="상품을 지급할까요?"
          action="지급 완료"
          onConfirm={(dialog) => {
            receive([asking.id], 'handed')
            onHanded(asking.id)
            dialog?.close()
          }}
          onClose={() => setAskingId(null)}
        >
          <p className="handing">
            <PrizeName draw={asking} />
          </p>
          <p className="sheet-text">정식 서비스에서는 직원이 상품을 건넨 뒤에 눌러요. 누르면 되돌릴 수 없어요.</p>
        </ConfirmSheet>
      )}
    </>
  )
}

/** 배송 신청을 마친 화면 */
function Sent({ draws }: { draws: readonly DrawRecord[] }) {
  const heading = useRef<HTMLHeadingElement>(null)

  // 누른 버튼이 사라지므로 맨 위로 올리고, 키보드·화면 읽기 위치를 완료 안내로 옮긴다
  useEffect(() => {
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [])

  return (
    <div className="page-stack">
      <div className="done-head">
        <DoneMark />
        <h1 ref={heading} className="page-title" tabIndex={-1}>
          배송 신청을 마쳤어요
        </h1>
      </div>
      <h2 className="section-title">신청한 상품 {draws.length}개</h2>
      <ul className="card my-list">
        {draws.map((d) => (
          <li key={d.id} className="my-row">
            <PrizeName draw={d} />
          </li>
        ))}
      </ul>
      <p className="done-lead">체험판이라 실제로 보내지 않아요.</p>
      <Link to={ROUTES.my.path} className="button button--accent">
        내 상품함 보기
      </Link>
    </div>
  )
}

/** 등급 배지와 상품 이름 */
function PrizeName({ draw }: { draw: DrawRecord }) {
  return (
    <span className="prize-name">
      <span className={`grade-badge grade-badge--${draw.grade}`}>{gradeLabel(draw.grade)}</span>{' '}
      <span>{draw.prizeName}</span>
    </span>
  )
}
