import { useEffect, useRef } from 'react'
import { countAward, setupOf, timesOf } from '../domain/entry'
import type { Entry } from '../domain/types'
import { useAppState } from '../storage/appStateContext'
import { WhichTeam } from './BigName'
import { NameLine } from './PickedNames'
import { mayFocus } from './mayFocus'
import { nameOf } from './missionText'
import { isFirstPress } from './press'
import { laneName } from './teamName'
import { SETTLE_MS, useSettled } from './useSettled'

/**
 * 성공 확인을 마친 팀에게, 뽑기 전에 뽑기권이 몇 장이고 왜 그런지 먼저 알린다 [확정 2026-12-29].
 * 직원이 '인증 확인'을 누르면 볼러용 화면에 저절로 나오고, 볼러가 '뽑으러 가기'를 누르면 뽑기 화면으로 간다.
 * 누가 몇 장을 뽑으면 되는지 볼러마다 적는다. 뽑는 순서는 팀이 정한다 [확정 2026-12-29].
 * 첫 캡슐을 뽑으면 성공 확인을 고칠 수 없으므로, 맞지 않으면 그 전에 말하게 한다 [제안].
 */
export function AwardPage({
  entry,
  changed,
  onGo,
}: {
  entry: Entry
  /** 운영자가 뽑기를 시작해 다른 화면에서 저절로 바뀌었는지 */
  changed: boolean
  onGo: () => void
}) {
  const { state } = useAppState()
  const setup = setupOf(state, entry)

  /** "9/X", 여러 번 성공한 히든 미션은 "퍼펙트 2번". 횟수만 다음 줄로 넘어가지 않게 붙임 빈칸을 쓴다 */
  const namesIn = (ids: readonly string[], isTeam: boolean) =>
    setup.missions
      .filter((m) => (m.kind === 'team') === isTeam && ids.includes(m.id))
      .map((m) => (timesOf(ids, m.id) > 1 ? `${nameOf(m)}\u00a0${timesOf(ids, m.id)}번` : nameOf(m)))
  const count = (succeeded: string[][], teamSucceeded: string[]) =>
    countAward(setup, { passed: entry.passed === true, succeeded, teamSucceeded }).total
  const { baseDraws } = setup
  const shares = entry.players.map((p, i) => ({
    who: `볼러 ${i + 1}`,
    tickets: count([p.succeeded], []),
    base: baseDraws,
    names: namesIn(p.succeeded, false),
  }))
  // 팀 미션의 뽑기권은 누구의 것도 아니므로 따로 적는다
  const team = count([], entry.teamSucceeded)
  if (team > 0) shares.push({ who: '팀', tickets: team, base: 0, names: namesIn(entry.teamSucceeded, true) })

  // 다른 화면의 버튼을 누르던 손이, 막 바뀐 이 화면을 읽기도 전에 넘기지 않게 잠깐 막아 둔다
  const { settled, waitAgain } = useSettled(SETTLE_MS, !changed)
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!changed) return
    window.scrollTo(0, 0)
    if (mayFocus()) titleRef.current?.focus({ preventScroll: true })
  }, [changed])

  return (
    <div className="page-with-bar draw-page award-page">
      <section className="card award-card">
        <h1 ref={titleRef} tabIndex={-1} className="join-title">
          {laneName(entry)} 성공 확인
          <WhichTeam entry={entry} /> <strong>뽑기권 {entry.awarded}장</strong>
        </h1>
        {shares.length === 1 ? (
          <p className="award-why">
            <Why {...shares[0]} />
          </p>
        ) : (
          <ul className="award-shares" aria-label="볼러마다 뽑는 장수">
            {shares.map((share) => (
              <li key={share.who}>
                <strong>{share.who}</strong> <strong className="award-tickets">{share.tickets}장</strong>{' '}
                <span className="award-why">
                  <Why {...share} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="award-fix">맞지 않으면 뽑기 전에 직원에게 말해 주세요.</p>
      <div className="action-bar draw-bar">
        <button
          type="button"
          className="button button--accent"
          aria-disabled={!settled || undefined}
          onPointerDown={waitAgain}
          onClick={(e) => isFirstPress(e) && (settled ? onGo() : waitAgain())}
        >
          뽑으러 가기
        </button>
      </div>
    </div>
  )
}

/** 왜 이 장수인지: "기본 2장 + 9/X · XXX" */
function Why({ base, names }: { base: number; names: readonly string[] }) {
  if (base === 0 && names.length === 0) return '성공한 미션 없음'
  return (
    <>
      {base > 0 && `기본 ${base}장`}
      {base > 0 && names.length > 0 && ' + '}
      <NameLine names={names} />
    </>
  )
}
