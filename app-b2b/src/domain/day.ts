// 영업하는 하루 (B-06): 어제 온 팀과 오늘 온 팀을 가른다 [확정 2026-12-30: 새벽이 지나면 어제 남은 팀을 저절로 정리한다]

/** 하루가 바뀌는 시각: 새벽 6시 [제안]. 자정을 넘겨 영업해도 그날로 본다 */
export const DAY_STARTS_AT = 6

/** 이 시각이 든 영업일이 시작한 때. 기기의 시간대를 따른다 */
export function dayStart(now: number): number {
  const day = new Date(now)
  const before = day.getHours() < DAY_STARTS_AT ? 1 : 0
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() - before, DAY_STARTS_AT).getTime()
}

/** 오늘 영업이 시작하기 전의 일인지 */
export const isBeforeToday = (at: string, now: number): boolean => Date.parse(at) < dayStart(now)

/** 바로 어제(앞 영업일)의 일인지 */
export const isYesterday = (at: string, now: number): boolean =>
  isBeforeToday(at, now) && !isBeforeToday(at, dayStart(now) - 1)
