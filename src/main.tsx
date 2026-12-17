import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { syncBundled } from './lib/data.ts'

// 저장 공간이 브라우저에 의해 자동 정리되지 않도록 요청
navigator.storage?.persist?.()

syncBundled().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <HashRouter>
        <App />
      </HashRouter>
    </StrictMode>,
  )
})
