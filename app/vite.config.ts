/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // 처음부터 끝까지 가는 테스트는 컴퓨터가 바쁘면 기본 5초를 넘기기도 한다. 멈춘 화면은 테스트가 따로 알아챈다
    testTimeout: 20_000,
    // 이펙트가 누르는 것을 막지 않는지, 시간이 코드와 같은지 테스트에서 확인하려고 이펙트의 스타일만 함께 읽는다
    css: { include: [/src\/effects\/\w+\.css/] },
  },
})
