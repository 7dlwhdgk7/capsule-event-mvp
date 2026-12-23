import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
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
