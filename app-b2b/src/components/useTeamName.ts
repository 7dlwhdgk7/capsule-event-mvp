import type { Entry } from '../domain/types'
import { useAppState } from '../storage/appStateContext'
import { teamName } from './teamName'
import { useNow } from './useNow'

/** 화면에 적을 팀 이름 (teamName). 날이 바뀌면 저절로 날짜가 붙는다 */
export function useTeamName(): (e: Entry) => string {
  const { state } = useAppState()
  const now = useNow()
  return (e) => teamName(state, e, now)
}
