// 등급별 당첨 이펙트만 골라 보는 시연용 화면 (Task 16) [확정 2026-12-22].
// 개발 서버에서만 열리고 앱 빌드에는 들어가지 않는다. 앱의 기록과 확률은 읽지도 바꾸지도 않는다.
// 주소 끝의 등급(#1~#4)으로 들어오면 그 등급부터 보여 준다.
import '@fontsource/noto-sans-kr/400.css'
import '@fontsource/noto-sans-kr/700.css'
import '@fontsource/noto-sans-kr/900.css'
import '../src/styles/theme.css'
import '../src/index.css'
import './demo.css'
import { createRoot } from 'react-dom/client'
import { EffectViewer } from './EffectViewer'

createRoot(document.getElementById('root')!).render(<EffectViewer />)
