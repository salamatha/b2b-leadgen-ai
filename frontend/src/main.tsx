// frontend/src/main.tsx (Vite/React) or frontend/pages/_app.tsx (Next.js)
import React from 'react'
import ReactDOM from 'react-dom/client'

// Wire debugging tools in development
if (process.env.NODE_ENV !== "production") {
  import("../debug/errorTap");
  import("../debug/netTap");
}

import App from './App'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
