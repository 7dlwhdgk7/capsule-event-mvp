import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
  // 탭마다 따로 적는 기록(판정 결과 연출을 봤는지, 결제 화면 자리)도 테스트마다 비운다
  sessionStorage.clear()
})

// jsdom에는 화면 스크롤이 없어서 빈 함수로 대신한다.
window.scrollTo = () => {}

// jsdom에는 창(dialog)을 여닫는 기능이 없어서 테스트에 필요한 만큼만 대신한다.
// 뒤 화면이 눌리지 않는 것·Esc 는 브라우저가 하는 일이라 브라우저에서 직접 확인한다.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  if (!this.open) return
  this.open = false
  this.dispatchEvent(new Event('close'))
}

// 브라우저처럼, 창이 열려 있는 동안 뒤 화면은 키보드 위치를 받지 못한다.
const focus = HTMLElement.prototype.focus
HTMLElement.prototype.focus = function (options) {
  const dialog = document.querySelector('dialog[open]')
  if (dialog && !dialog.contains(this)) return
  focus.call(this, options)
}

// 누른 시각(timeStamp)을 브라우저처럼 "페이지를 연 뒤 몇 밀리초"로 맞춘다 (jsdom 은 1970년 기준)
const stamp = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp')!.get!
Object.defineProperty(Event.prototype, 'timeStamp', {
  configurable: true,
  get(this: Event) {
    return stamp.call(this) - performance.timeOrigin
  },
})
