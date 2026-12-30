import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

// 테스트의 지금: 예시 팀이 신청한 시각(tests/fixtures/entry.ts 의 NOW)에서 10분 뒤.
// 앱은 새벽 6시가 지나면 어제 남은 팀을 저절로 정리하므로, 실제 날짜로 돌리면 예시 팀이 모두 정리된다.
// 시계만 멈춰 두고 타이머는 그대로 흐른다. 시간을 보내는 테스트는 vi.useFakeTimers() 를 부르면 이 시각부터 센다.
// 누른 시각(event.timeStamp)도 함께 멈춘다. 조금 뒤에 다시 누르는 테스트는 vi.setSystemTime(Date.now() + 밀리초) 으로 시계를 옮긴다.
beforeEach(() => {
  vi.setSystemTime('2026-12-16T18:10:00+09:00')
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

// jsdom에는 화면 스크롤이 없어서 빈 함수로 대신한다.
window.scrollTo = () => {}
Element.prototype.scrollIntoView = () => {}

// jsdom에는 창(dialog)을 여닫는 기능이 없어서 테스트에 필요한 만큼만 대신한다.
// 뒤 화면이 눌리지 않는 것·Esc 는 브라우저가 하는 일이라 브라우저에서 직접 확인한다.
// 닫으면 브라우저처럼 열기 전 키보드 위치로 되돌린다.
const focusedBefore = new WeakMap<HTMLDialogElement, Element | null>()
HTMLDialogElement.prototype.showModal = function () {
  focusedBefore.set(this, document.activeElement)
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  if (!this.open) return
  this.open = false
  const before = focusedBefore.get(this)
  if (before instanceof HTMLElement) before.focus()
  this.dispatchEvent(new Event('close'))
}

// 브라우저처럼, 창이 열려 있는 동안 뒤 화면은 키보드 위치를 받지 못한다.
const focus = HTMLElement.prototype.focus
HTMLElement.prototype.focus = function (options) {
  const dialog = document.querySelector('dialog[open]')
  if (dialog && !dialog.contains(this)) return
  focus.call(this, options)
}
