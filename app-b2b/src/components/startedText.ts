import { ticketsLeft } from '../domain/entry'
import type { Entry } from '../domain/types'

/** 뽑기를 시작한 뒤 직원 화면에 알리는 한 줄. 볼러용 화면은 저절로 뽑기권을 알리는 화면으로 바뀐다 [확정 2026-12-29] */
export const startedText = (name: string, e: Entry) => `${name}의 뽑기를 시작했어요. 볼러용 화면에서 ${ticketsLeft(e)}장을 뽑아요.`
