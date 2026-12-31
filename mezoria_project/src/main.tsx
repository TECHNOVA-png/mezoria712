import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import './styles/workspaces.css'
import { registerServiceWorker } from './config/registerServiceWorker'

class AppErrorBoundary extends React.Component<React.PropsWithChildren, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('MÉZORIA render error:', error, info.componentStack)
  }

  render() {
    if (this.state.error) {
      return (
        <main style={{ minHeight: '100vh', padding: '48px 24px', background: '#f5ebdd', color: '#4b1024', fontFamily: 'Arial, sans-serif' }}>
          <div style={{ maxWidth: 680, margin: '10vh auto', padding: 28, background: '#fffaf4', border: '1px solid #dfd0c5' }}>
            <p style={{ letterSpacing: 3, fontSize: 11 }}>MÉZORIA · TEMPORARY DISPLAY ERROR</p>
            <h1 style={{ fontFamily: 'Georgia, serif', fontWeight: 500 }}>We’re refreshing this page.</h1>
            <p role="alert" aria-live="assertive" style={{ lineHeight: 1.7 }}>The website encountered a temporary display error. Your session and account data have not been intentionally changed. Refresh the page once. If the issue continues, contact MÉZORIA support and mention that a display error occurred.</p>
            <button onClick={() => window.location.reload()} style={{ border: 0, borderRadius: 30, padding: '12px 20px', background: '#4b1024', color: 'white', cursor: 'pointer' }}>Refresh website</button>
          </div>
        </main>
      )
    }
    return this.props.children
  }
}

registerServiceWorker()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>,
)
