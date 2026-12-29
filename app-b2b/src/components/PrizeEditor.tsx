import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { EXAMPLE_PRIZES } from '../data/examplePrizes'
import { GRADES, MAX_CAPSULES, chanceText, countAll, countByGrade, findBoxProblems, fullRemaining } from '../domain/capsule'
import type { BoxProblem } from '../domain/capsule'
import { isBlank, parseQuantity, toPrizes, toRows } from '../domain/prizeRows'
import type { PrizeRow } from '../domain/prizeRows'
import type { Grade } from '../domain/types'
import { useAppState } from '../storage/appStateContext'
import { boxProblemText } from './problemText'
import { isFirstPress } from './press'

const count = (n: number) => n.toLocaleString('ko-KR')
/** 예시는 이름만 넣는다 [확정 2026-12-29]. 수량은 매장에 있는 만큼 직접 적어야 열 수 있어, 없는 상품이 캡슐에 섞이지 않는다 */
const EXAMPLE_ROWS: readonly PrizeRow[] = toRows(EXAMPLE_PRIZES).map((row) => ({ ...row, quantityText: '' }))

/** 여러 기기 주소에서도 쓸 수 있게 직접 만든다 (crypto.randomUUID 는 https 에서만 된다) */
const newId = () => `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

// 등급별로 묶어 상품 이름과 수량을 적는 칸 [확정 2026-12-17]. 적는 대로 저장한다.
export function PrizeEditor({ nextLabel, onNext }: { nextLabel: string; onNext: () => void }) {
  const { state, saveFailed, update, unsaved } = useAppState()
  // 저장하지 못한 채 화면을 나갔다 오면, 그때 적은 내용부터 다시 보여 준다
  const [rows, setRows] = useState(() => toRows((unsaved() ?? state).prizes))
  /** 다음 버튼을 눌렀을 때 있던 줄. 빈칸은 이때부터 알려 준다 (적기도 전에 잘못됐다고 하지 않게) */
  const [checked, setChecked] = useState<readonly string[]>([])
  /** 지우기, 모두 지우기, 예시 불러오기 직전의 줄. 다른 것을 고치면 사라진다 */
  const [undo, setUndo] = useState<{ text: string; rows: PrizeRow[] } | null>(null)

  // 적는 대로 저장한다. 저장하지 못해도 적은 내용은 기억해 두고('다시 저장하기'나 다음 저장 때 함께 저장),
  // 화면을 나갔다 와도 남는다. 기억해 둔 내용과도 비교한다: 되돌리기 등으로 저장된 목록과 같아지면
  // 기억해 둔 앞의 내용을 지금 화면의 목록으로 바꿔야 한다
  useEffect(() => {
    const prizes = toPrizes(rows)
    if (JSON.stringify(prizes) !== JSON.stringify((unsaved() ?? state).prizes)) {
      update((s) => ({ ...s, prizes }), { keepIfFailed: true })
    }
  }, [rows, saveFailed, state, unsaved, update])

  // 줄이 생기거나 없어진 뒤 키보드 위치를 옮길 칸.
  // 손으로 누른 경우 stay 이면 화면을 움직이지 않는다 (누르던 자리에서 이어서 고칠 수 있게)
  const focusTo = useRef<{ id: string; stay?: boolean } | null>(null)
  useEffect(() => {
    if (focusTo.current === null) return
    document.getElementById(focusTo.current.id)?.focus({ preventScroll: focusTo.current.stay })
    focusTo.current = null
  })

  /** 이 화면에서 새로 추가한 줄 */
  const added = useRef(new Set<string>())
  /** 지금 수량 칸에 그 줄의 이름 칸에서 왔는지: 상품을 하나씩 적는 중인지, 수량만 이어 적는 중인지 */
  const cameFromName = useRef(false)

  const prizes = toPrizes(rows)
  const full = fullRemaining(prizes)
  const total = countAll(prizes, full)
  const counts = countByGrade(prizes, full)
  const problems = findBoxProblems(prizes)
  const has = (kind: BoxProblem['kind'], id?: string) =>
    problems.some((p) => p.kind === kind && (id === undefined || ('prizeId' in p && p.prizeId === id)))

  const filled = prizes.length
  /** 화면에 보이는 순서 */
  const rowsInOrder = () => GRADES.flatMap((g) => rows.filter((r) => r.grade === g))

  const change = (next: PrizeRow[], undoText?: string) => {
    setUndo(undoText ? { text: undoText, rows } : null)
    setRows(next)
  }
  const edit = (id: string, part: Partial<PrizeRow>) => change(rows.map((r) => (r.id === id ? { ...r, ...part } : r)))
  const add = (grade: Grade) => {
    const blank = rows.find((r) => r.grade === grade && isBlank(r))
    if (blank) {
      document.getElementById(`${blank.id}-name`)?.focus()
      return
    }
    const row: PrizeRow = { id: newId(), name: '', grade, quantityText: '' }
    added.current.add(row.id)
    focusTo.current = { id: `${row.id}-name` }
    change([...rows, row])
  }
  const remove = (row: PrizeRow, byPointer: boolean) => {
    focusTo.current = { id: `add-${row.grade}`, stay: byPointer }
    change(
      rows.filter((r) => r !== row),
      isBlank(row) ? undefined : `${title(row)} 지웠어요.`,
    )
  }
  const removeAll = () => {
    focusTo.current = { id: 'prize-total' }
    change([], `상품 ${count(filled)}종을 지웠어요.`)
  }
  const loadExample = () => {
    // 지웠다가 다시 불러와도 줄의 id 가 같다. 앞서 알린 빈칸을 적기도 전에 다시 알리지 않는다
    setChecked([])
    focusTo.current = { id: 'prize-total' }
    change([...EXAMPLE_ROWS], `상품 이름 ${EXAMPLE_ROWS.length}종을 넣었어요.`)
  }
  const undoLast = () => {
    if (!undo) return
    focusTo.current = { id: 'prize-total' }
    change(undo.rows)
  }

  /** Enter: 이름 → 수량 → 다음 상품(goToNextRow) */
  const onEnter = (e: KeyboardEvent, go: () => void) => {
    // 한글을 조합하는 중에 누른 Enter 는 글자를 정하는 것이므로 넘어가지 않는다
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    e.preventDefault()
    go()
  }
  /**
   * 수량을 적고 Enter: 아래에 있는 상품의 수량 칸으로 간다. 수량이 빈 상품이 먼저, 없으면 바로 아래 상품 [제안].
   * 새 상품을 추가해 이름부터 적고 있을 때는 같은 등급 안에서만 찾는다. 다른 등급으로 가면 이어 적는 새 상품이 그리로 들어간다.
   * 갈 상품이 없을 때만 새 줄의 이름 칸으로 간다. 수량만 이어 적는 중에 이름 칸으로 가면 숫자가 상품 이름이 된다
   */
  const goToNextRow = (row: PrizeRow) => {
    const inOrder = rowsInOrder()
    const adding = added.current.has(row.id) && cameFromName.current
    const below = inOrder
      .slice(inOrder.indexOf(row) + 1)
      .filter((r) => r.name.trim() !== '' && (!adding || r.grade === row.grade))
    const next = below.find((r) => r.quantityText.trim() === '') ?? below[0]
    if (next) document.getElementById(`${next.id}-quantity`)?.focus()
    else add(row.grade)
  }

  const next = () => {
    if (saveFailed) return
    if (problems.length === 0) {
      onNext()
      return
    }
    setChecked(rows.map((r) => r.id))
    focusTo.current = { id: firstToFix() }
  }

  /** 아래에 보이는 이유(boxProblemText)와 같은 문제를 가리키는 칸. 칸이 여럿이면 화면에 보이는 순서로 첫 번째 */
  const firstToFix = (): string => {
    const inOrder = rowsInOrder()
    if (has('too-many')) {
      const big = inOrder.find((r) => parseQuantity(r.quantityText) > MAX_CAPSULES)
      return big ? `${big.id}-quantity` : 'prize-total'
    }
    if (has('no-first-grade')) return 'add-1'
    const same = inOrder.find((r) => has('same-name', r.id))
    if (same) return `${same.id}-name`
    const row = inOrder.find(({ id }) => has('no-name', id) || has('bad-quantity', id))
    if (!row) return 'prize-total'
    return `${row.id}-${has('no-name', row.id) ? 'name' : 'quantity'}`
  }

  const nameError = (row: PrizeRow) => {
    if (has('same-name', row.id)) return '같은 이름의 상품이 있어요. 이름을 바꾸거나 하나를 지워 주세요.'
    if (has('no-name', row.id) && checked.includes(row.id)) return '상품 이름을 적어 주세요.'
    return null
  }
  const quantityError = (row: PrizeRow) => {
    if (!has('bad-quantity', row.id)) return null
    if (row.quantityText.trim() !== '') return `수량은 1부터 ${count(MAX_CAPSULES)}까지 숫자로 적어 주세요.`
    return checked.includes(row.id) ? '수량을 적어 주세요.' : null
  }

  const reason = saveFailed
    ? '아직 저장하지 못했어요. 화면 위의 ‘다시 저장하기’를 눌러 주세요.'
    : boxProblemText(problems)

  return (
    <div className="prize-editor">
      {rows.length === 0 && (
        <section className="card example-card">
          <div>
            <h2 className="section-title">예시로 시작할 수 있어요</h2>
            <p>
              상품 이름 {EXAMPLE_ROWS.length}종이 들어가요. 매장에 있는 상품은 수량을 적고, 없는 상품은 지워 주세요.
            </p>
          </div>
          <button type="button" className="button button--line" onClick={(e) => isFirstPress(e) && loadExample()}>
            예시 불러오기
          </button>
        </section>
      )}

      <div className="prize-grades">
        {GRADES.map((grade) => (
          <section key={grade} className="card prize-grade" aria-labelledby={`grade-${grade}`}>
            <div className="prize-grade-head">
              <h2 id={`grade-${grade}`} className={`grade-badge grade-badge--${grade}`}>
                {grade}등
              </h2>
              <p>
                <strong>{count(counts[grade])}개</strong>
                {counts[grade] > 0 && (
                  <>
                    {' '}
                    · 첫 뽑기 확률 <strong>{chanceText(counts[grade], total)}</strong>
                  </>
                )}
              </p>
            </div>
            <ul className="prize-rows">
              {rows
                .filter((r) => r.grade === grade)
                .map((row, i) => {
                  const label = row.name.trim() || `${grade}등 ${i + 1}번째 상품`
                  const errors = { name: nameError(row), quantity: quantityError(row) }
                  return (
                    <li key={row.id} className="prize-row">
                      <input
                        id={`${row.id}-name`}
                        className="input prize-name"
                        aria-label={`${grade}등 ${i + 1}번째 상품 이름`}
                        aria-invalid={errors.name !== null}
                        aria-describedby={errors.name ? `${row.id}-name-error` : undefined}
                        placeholder="상품 이름"
                        maxLength={40}
                        autoComplete="off"
                        enterKeyHint="next"
                        value={row.name}
                        onChange={(e) => edit(row.id, { name: e.target.value })}
                        onKeyDown={(e) => onEnter(e, () => document.getElementById(`${row.id}-quantity`)?.focus())}
                      />
                      <span className="prize-quantity">
                        <input
                          id={`${row.id}-quantity`}
                          className="input"
                          aria-label={`${label} 수량`}
                          aria-invalid={errors.quantity !== null}
                          aria-describedby={errors.quantity ? `${row.id}-quantity-error` : undefined}
                          placeholder="수량"
                          inputMode="numeric"
                          maxLength={7}
                          autoComplete="off"
                          enterKeyHint="next"
                          value={row.quantityText}
                          onFocus={(e) => {
                            cameFromName.current = e.relatedTarget?.id === `${row.id}-name`
                            e.currentTarget.select()
                          }}
                          onChange={(e) => edit(row.id, { quantityText: e.target.value })}
                          onKeyDown={(e) => onEnter(e, () => goToNextRow(row))}
                        />
                        개
                      </span>
                      <button
                        type="button"
                        className="icon-button prize-remove"
                        aria-label={`${label} 지우기`}
                        onClick={(e) => isFirstPress(e) && remove(row, e.detail > 0)}
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M6 6l12 12M18 6L6 18" />
                        </svg>
                      </button>
                      {errors.name && (
                        <p id={`${row.id}-name-error`} className="field-error">
                          {errors.name}
                        </p>
                      )}
                      {errors.quantity && (
                        <p id={`${row.id}-quantity-error`} className="field-error">
                          {errors.quantity}
                        </p>
                      )}
                    </li>
                  )
                })}
            </ul>
            <button
              type="button"
              id={`add-${grade}`}
              className="button button--line"
              onClick={(e) => isFirstPress(e) && add(grade)}
            >
              {grade}등 상품 추가
            </button>
          </section>
        ))}
      </div>

      {/* 하나뿐이면 그 줄의 지우기와 같다. 확인 창 없이 지우고, 아래 막대에서 되돌린다 [확정 2026-12-29] */}
      {filled > 1 && (
        <button type="button" className="button button--quiet prize-clear" onClick={(e) => isFirstPress(e) && removeAll()}>
          상품 모두 지우기
        </button>
      )}

      <div className="action-bar">
        <div className="action-undo" role="status">
          {undo && (
            <>
              <span>{undo.text}</span>
              <button type="button" className="button button--quiet" onClick={(e) => isFirstPress(e) && undoLast()}>
                되돌리기
              </button>
            </>
          )}
        </div>
        <p id="prize-total" className="action-total" tabIndex={-1}>
          합계 <strong>{count(total)}개</strong> <span>/ 최대 {count(MAX_CAPSULES)}개</span>
        </p>
        <button
          type="button"
          className="button button--accent action-next"
          aria-describedby={reason ? 'next-reason' : undefined}
          onClick={next}
        >
          {nextLabel}
        </button>
        {reason && (
          <p id="next-reason" className="action-reason">
            {reason}
          </p>
        )}
      </div>
    </div>
  )
}

const title = (row: PrizeRow) => (row.name.trim() ? `‘${row.name.trim()}’ 상품을` : '이름 없는 상품을')
