/// <reference types="vitest/config" />
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

/** 인터넷이 끊겨도 앱이 다시 열리게, 내려받아 둘 파일 목록을 붙여 dist/sw.js 를 만든다 (src/offline/sw.js) */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const names = Object.keys(bundle).sort()
      // 옛 브라우저용 글꼴(.woff)은 받지 않는다. 이 앱을 여는 브라우저는 모두 .woff2 를 쓴다
      const fonts = names.filter((name) => name.endsWith('.woff2'))
      const app = ['favicon.svg', ...names.filter((name) => /\.(js|css)$/.test(name))]
      const page = bundle['index.html']
      if (page?.type !== 'asset') return this.error('index.html 을 찾지 못해 sw.js 를 만들 수 없음')
      // sw.js 는 첫 화면에 이 이름들이 모두 있는지로 같은 버전인지 알아본다
      const missing = app.filter((name) => !String(page.source).includes(name))
      if (missing.length > 0) return this.error(`index.html 에 없는 앱 파일: ${missing.join(', ')}`)
      const worker = readFileSync(new URL('./src/offline/sw.js', import.meta.url), 'utf8')
      // 파일 이름에 내용이 반영되므로, 무엇이든 고치면 버전이 바뀐다
      const version = createHash('sha256').update(JSON.stringify([app, String(page.source), worker])).digest('hex').slice(0, 12)
      const lists = Object.entries({ VERSION: version, APP: app, FONTS: fonts })
        .map(([name, value]) => `const ${name} = ${JSON.stringify(value)}`)
        .join('\n')
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `${lists}\n${worker}` })
    },
  }
}

// 테스트에 적은 시각은 모두 한국 시간이다. 다른 나라 시간으로 맞춘 컴퓨터에서 돌려도 결과가 같게 한다. 앱은 켠 기기의 시간을 쓴다
process.env.TZ = 'Asia/Seoul'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), offline()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'demo/**/*.test.tsx'],
    // 상품 18종을 모두 적는 것처럼 긴 테스트가, 여러 묶음을 함께 돌려 컴퓨터가 바쁠 때 시간 때문에 실패하지 않게
    testTimeout: 15_000,
    // 테스트에서 스타일 파일의 글을 읽을 때만(?raw) 내용을 불러온다
    css: { include: [/\?raw$/] },
  },
})
