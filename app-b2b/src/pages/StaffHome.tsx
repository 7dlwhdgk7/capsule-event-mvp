import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { ConfirmButton } from '../components/ConfirmButton'
import { Fold } from '../components/Fold'
import { isFirstPress } from '../components/press'
import {
  drawingEntry,
  leftoverTickets,
  pauseEvent,
  resumeEvent,
  stopDrawing,
  ticketsLeft,
  voidLeftovers,
  voidTickets,
} from '../domain/entry'
import { notGivenCount } from '../domain/payout'
import type { Entry, EventStatus } from '../domain/types'
import { ROUTES, checkPath, prizesPath } from '../routes'
import { useAppState } from '../storage/appStateContext'

const OWNER_ROUTES = [ROUTES.box, ROUTES.missions, ROUTES.open, ROUTES.round]

/** 번호를 나누는 세 묶음 [확정 2026-12-21]. 상품 지급까지 네 묶음을 한 화면에 모두 보여 준다 */
const GROUPS = [
  { status: 'waiting', title: '접수 대기', empty: '접수할 팀이 없어요.' },
  { status: 'bowling', title: '볼링 중', empty: '볼링을 치는 팀이 없어요.' },
  { status: 'ready', title: '뽑기 대기', empty: '뽑기를 기다리는 팀이 없어요.' },
] as const satisfies readonly { status: Entry['status']; title: string; empty: string }[]

const SAVE_FAILED = '저장하지 못했어요. 화면 위의 ‘다시 저장하기’를 누른 뒤 다시 해 주세요.'

/** 뽑기를 시작할 수 없는 때의 안내. 접수와 성공 확인은 그때도 할 수 있다 [제안] */
const NOTICE: Record<Exclude<EventStatus, 'open'>, string> = {
  preparing: '이벤트가 열려 있지 않아요. 접수와 성공 확인은 할 수 있고, 뽑기는 이벤트를 연 뒤에 시작해요.',
  paused: '이벤트가 멈춰 있어요. 접수와 성공 확인은 할 수 있고, 뽑기는 다시 시작한 뒤에 할 수 있어요.',
  'awaiting-round': '1등이 모두 나왔어요. 사장님에게 새 회차 확인을 요청해 주세요. 접수와 성공 확인은 할 수 있고, 뽑기는 새 회차를 연 뒤에 시작해요.',
}

// 직원 화면 (B-06·B-09·B-16, Task 9-2·11): 번호를 묶음으로 보여 주고, 번호를 누르면 접수, 성공 확인, 상품 지급이 열린다.
export default function StaffHome() {
  const { state } = useAppState()
  const { status, entries } = state
  // 접수·저장·취소를 마치고 돌아왔을 때의 결과 한 줄. 새로고침하면(POP) 지난 일이 방금 한 일처럼 다시 나오지 않게 읽지 않는다
  const moved = useLocation().state as { done?: unknown } | null
  const done: unknown = useNavigationType() === 'POP' ? undefined : moved?.done
  const [message, setMessage] = useState('')
  const messageRef = useRef<HTMLParagraphElement>(null)
  // 처음부터 글이 든 칸은 화면 읽기 프로그램이 읽지 않는다. 빈 칸을 먼저 두고 조금 뒤에 채운다
  useEffect(() => {
    if (typeof done !== 'string') return
    const timer = setTimeout(() => setMessage(done), 100)
    return () => clearTimeout(timer)
  }, [done])

  /** 한 일을 맨 위에 한 줄로 알린다. 누른 버튼이 칸과 함께 사라지므로 키보드 위치도 옮긴다 */
  const report = (text: string) => {
    setMessage(text)
    messageRef.current?.focus()
  }

  const drawing = drawingEntry(state)
  const leftover = leftoverTickets(state)
  // 줄 상품이 남은 번호 [확정 2026-12-21]. 남은 장수를 보관한 번호는 뽑기 대기에도 함께 보인다
  const toGive = entries.filter((e) => e.status !== 'drawing' && notGivenCount(state, e.no) > 0)
  // 상품까지 모두 준 번호만 끝난 번호로 내려간다
  const finished = entries
    .filter((e) => (e.status === 'done' || e.status === 'cancelled') && !toGive.includes(e))
    .sort((a, b) => b.no - a.no)
  const notOpened = status === 'preparing' && entries.length === 0

  return (
    <div className="page-stack staff-page">
      <h1 className="page-title">{ROUTES.staff.title}</h1>
      {/* 비어 있어도 화면에 두어야 글이 생길 때 화면 읽기 프로그램이 읽어 준다 */}
      <p ref={messageRef} className="open-feedback" role="status" tabIndex={-1}>
        {message}
      </p>

      {!notOpened && <EventState drawing={drawing} onDone={report} />}
      {drawing && <Drawing entry={drawing} onVoid={report} />}

      {notOpened ? (
        <p className="card">아직 이벤트를 열지 않았어요. 아래 ‘사장님 일’에서 상품과 미션을 정하고 이벤트를 열어 주세요.</p>
      ) : (
        <>
          <div className="staff-groups">
            {GROUPS.map((group) => {
              const list = entries.filter((e) => e.status === group.status)
              return (
                <Group key={group.status} id={group.status} title={group.title} empty={group.empty} teams={list.length}>
                  {list.map((e) => (
                    <NumberLink key={e.no} no={e.no} to={checkPath(e.no)}>
                      {group.status === 'ready' ? `${ticketsLeft(e)}장` : `${e.players.length}명`}
                    </NumberLink>
                  ))}
                </Group>
              )
            })}
            <Group id="prizes" title={ROUTES.prizes.title} empty="줄 상품이 없어요." teams={toGive.length}>
              {toGive.map((e) => (
                <NumberLink key={e.no} no={e.no} to={prizesPath(e.no)}>
                  {notGivenCount(state, e.no)}개 남음
                </NumberLink>
              ))}
            </Group>
          </div>
          {finished.length > 0 && (
            <section className="card" aria-label="끝난 번호">
              <Fold title={`끝난 번호 ${finished.length}개`}>
                <ul className="entry-list entry-list--wide">
                  {finished.map((e) =>
                    e.status === 'cancelled' ? (
                      <li key={e.no}>
                        <p className="entry-link entry-link--static">
                          <strong>{e.no}번</strong> <span>번호 취소</span>
                        </p>
                      </li>
                    ) : e.drawn === 0 ? (
                      // 한 장도 뽑지 않고 끝난 번호는 다시 열어 고칠 수 있다
                      <NumberLink key={e.no} no={e.no} to={checkPath(e.no)}>
                        {resultText(e)} · 고치기
                      </NumberLink>
                    ) : (
                      // 언제 주었는지 다시 보거나, 잘못 누른 지급을 취소한다
                      <NumberLink key={e.no} no={e.no} to={prizesPath(e.no)}>
                        {resultText(e)} · 모두 지급
                      </NumberLink>
                    ),
                  )}
                </ul>
              </Fold>
            </section>
          )}
          {leftover > 0 && <Closing tickets={leftover} onDone={report} />}
        </>
      )}

      <nav className="link-group" aria-label="사장님 일">
        <h2 className="section-title">사장님 일</h2>
        <ul className="link-grid">
          {OWNER_ROUTES.map((r) => (
            <li key={r.path}>
              <Link to={r.path} replace>
                {r.title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}

/** 맨 위의 이벤트 상태. 여기서 잠시 멈추고 다시 시작한다 [확정 2026-12-21] */
function EventState({ drawing, onDone }: { drawing: Entry | undefined; onDone: (done: string) => void }) {
  const { state, update, saveFailed } = useAppState()
  const { status } = state
  const [failed, setFailed] = useState(false)
  // 그 뒤에 저장이 됐으면 못 했다는 알림을 거둔다
  if (failed && !saveFailed) setFailed(false)
  // 뽑는 도중에 멈추면 볼러 화면은 바로 첫 화면으로 간다 [확정 2026-12-21]. 번호와 남은 장수는 직원이 말로 알려 준다
  const kept = drawing && `${drawing.no}번의 남은 뽑기 ${ticketsLeft(drawing)}장은 번호로 보관`

  return (
    <section className={status === 'open' ? 'card staff-state' : 'card staff-state staff-notice'} aria-label="이벤트 상태">
      {status === 'open' ? <strong>이벤트 진행 중</strong> : <p>{NOTICE[status]}</p>}
      {status === 'open' && (
        <ConfirmButton
          label="잠시 멈추기"
          title="이벤트를 잠시 멈출까요?"
          text={
            (kept ? `${kept}해요. 볼러에게 번호와 남은 장수를 알려 주세요. ` : '') +
            '멈춘 동안에는 새로 도전하거나 캡슐을 뽑을 수 없어요. 접수, 성공 확인, 상품 지급은 할 수 있어요.'
          }
          action="잠시 멈추기"
          onConfirm={() => {
            const saved = update((s) => pauseEvent(s) ?? s)
            if (saved) onDone(kept ? `이벤트를 멈췄어요. ${kept}했어요.` : '이벤트를 멈췄어요.')
            return saved
          }}
        />
      )}
      {status === 'paused' && (
        <button
          type="button"
          className="button button--accent"
          onClick={(e) => {
            if (!isFirstPress(e)) return
            if (update((s) => resumeEvent(s) ?? s)) onDone('이벤트를 다시 시작했어요.')
            else setFailed(true)
          }}
        >
          다시 시작
        </button>
      )}
      {/* 사장님이 자리에 없으면 직원이 전화로 확인받고 바로 열 수 있다 [확정 2026-12-22] */}
      {status === 'awaiting-round' && (
        <Link to={ROUTES.round.path} replace className="button button--accent">
          {ROUTES.round.title}
        </Link>
      )}
      {failed && (
        <p className="field-error" role="alert">
          {SAVE_FAILED}
        </p>
      )}
    </section>
  )
}

/** 영업을 끝낼 때: 다 뽑지 못한 뽑기권을 한꺼번에 취소한다. 뽑기권은 그날까지만 쓸 수 있다 [확정 2026-12-21] */
function Closing({ tickets, onDone }: { tickets: number; onDone: (done: string) => void }) {
  const { state, update } = useAppState()
  const teams = state.entries.filter((e) => e.status === 'ready').length
  return (
    <section className="card staff-state" aria-labelledby="staff-closing">
      <div>
        <h2 id="staff-closing" className="section-title">
          영업을 끝낼 때
        </h2>
        <p className="staff-empty">뽑기권은 그날까지만 쓸 수 있어요. 다 뽑지 못한 뽑기권을 취소해 주세요.</p>
      </div>
      <ConfirmButton
        label={`남은 뽑기권 ${tickets}장 모두 취소`}
        title={`남은 뽑기권 ${tickets}장을 모두 취소할까요?`}
        text={
          `뽑기 대기 ${teams}팀의 뽑기권이에요. 오늘 영업이 끝났는지 확인해 주세요. 이미 뽑은 상품은 그대로 남아요. ` +
          '한 장이라도 뽑은 번호의 뽑기권은 되살릴 수 없고, 한 장도 뽑지 않은 번호는 ‘끝난 번호’에서 고칠 수 있어요.'
        }
        action={`${tickets}장 취소하기`}
        danger
        onConfirm={() => {
          const saved = update((s) => voidLeftovers(s) ?? s)
          if (saved) onDone(`남은 뽑기권 ${tickets}장을 모두 취소했어요.`)
          return saved
        }}
      />
    </section>
  )
}

/** 번호 묶음 하나. 번호가 없으면 없다고 알린다 */
function Group({ id, title, empty, teams, children }: { id: string; title: string; empty: string; teams: number; children: ReactNode }) {
  return (
    <section className="card staff-group" aria-labelledby={`staff-${id}`}>
      <h2 id={`staff-${id}`} className="section-title">
        {title} <span className="staff-count">{teams}팀</span>
      </h2>
      {teams === 0 ? <p className="staff-empty">{empty}</p> : <ul className="entry-list">{children}</ul>}
    </section>
  )
}

function NumberLink({ no, to, children }: { no: number; to: string; children: ReactNode }) {
  return (
    <li>
      <Link to={to} replace className="entry-link">
        <strong>{no}번</strong> <span>{children}</span>
      </Link>
    </li>
  )
}

/** 지금 뽑고 있는 팀. 뽑기 화면에서 '직원'을 길게 눌러 들어오면 맨 위에 보인다 */
function Drawing({ entry, onVoid }: { entry: Entry; onVoid: (done: string) => void }) {
  const { update, saveFailed } = useAppState()
  const navigate = useNavigate()
  const [failed, setFailed] = useState(false)
  if (failed && !saveFailed) setFailed(false) // 다시 저장이 되면 알림을 거둔다
  const { no, drawn } = entry
  const left = ticketsLeft(entry)

  return (
    <section className="card staff-drawing" aria-labelledby="staff-drawing-title">
      <h2 id="staff-drawing-title" className="section-title">
        {no}번 뽑는 중
      </h2>
      <p>
        남은 뽑기 <strong>{left}장</strong>
        {drawn > 0 && ` · ${drawn}장 뽑음`}
      </p>
      <div className="staff-actions">
        <Link to={ROUTES.draw.path} replace className="button button--accent">
          뽑기 화면으로
        </Link>
        {/* 번호를 잘못 불렀거나 성공을 잘못 눌렀을 때. 한 장이라도 뽑으면 돌아갈 수 없다 */}
        {drawn === 0 && (
          <button
            type="button"
            className="button button--line"
            onClick={(e) => {
              if (!isFirstPress(e)) return
              if (update((s) => stopDrawing(s, no) ?? s)) void navigate(checkPath(no), { replace: true })
              else setFailed(true)
            }}
          >
            성공 확인으로 돌아가기
          </button>
        )}
        <ConfirmButton
          label={`남은 ${left}장 취소`}
          title={`남은 ${left}장을 취소할까요?`}
          text={
            drawn > 0
              ? `${no}번이 이미 뽑은 상품 ${drawn}개는 그대로 남아요. 취소한 뽑기권은 되살릴 수 없어요.`
              : `${no}번은 한 장도 뽑지 않고 끝나요. 잘못 취소했다면 ‘끝난 번호’에서 고칠 수 있어요.`
          }
          action={`${left}장 취소하기`}
          danger
          onConfirm={() => {
            const saved = update((s) => voidTickets(s, no) ?? s)
            if (saved) onVoid(`${no}번의 남은 뽑기권 ${left}장을 취소했어요.`)
            return saved
          }}
        />
      </div>
      {failed && (
        <p className="field-error" role="alert">
          {SAVE_FAILED}
        </p>
      )}
    </section>
  )
}

/** 끝난 번호의 결과: "5장 뽑음", "1장 뽑음 · 2장 취소", "0장" */
function resultText(e: Entry): string {
  const parts = [e.drawn > 0 && `${e.drawn}장 뽑음`, e.voided > 0 && `${e.voided}장 취소`].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : '0장'
}
