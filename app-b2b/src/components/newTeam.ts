import type { Entry } from '../domain/types'

/** 신청한 지 이만큼 안 된 팀을 새 신청으로 본다. 화면은 1분마다 다시 보므로 1~2분 동안 표시된다 [제안] */
const NEW_MS = 60_000

/** 방금 신청해 접수를 기다리는 팀인지. now 는 useNow 의 시각 */
export const isNewTeam = (e: Entry, now: number) => e.status === 'waiting' && now - Date.parse(e.createdAt) < NEW_MS
