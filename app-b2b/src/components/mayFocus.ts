/**
 * 키보드 위치를 옮겨도 되는지. 두 화면을 한 페이지에 나란히 띄웠을 때(demo/two.html),
 * 저절로 바뀐 화면이 옆 화면에 적던 키보드를 빼앗지 않게 한다. 창을 따로 켰으면 언제나 옮긴다
 */
export const mayFocus = (): boolean => window.parent === window || document.hasFocus()
