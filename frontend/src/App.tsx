import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './stores/auth'
import LoginPage from './pages/LoginPage'
import HomePage from './pages/HomePage'
import WorkoutPage from './pages/WorkoutPage'
import ReportPage from './pages/ReportPage'
import HistoryPage from './pages/HistoryPage'
import ProfilePage from './pages/ProfilePage'
import TabBar from './components/TabBar'

function Protected({ children }: { children: JSX.Element }) {
  const token = useAuth(s => s.token)
  if (!token) return <Navigate to="/login" replace />
  return children
}

export default function App() {
  const token = useAuth(s => s.token)
  return (
    <div className="min-h-screen flex flex-col">
      <div className="flex-1">
        <Routes>
          <Route path="/login" element={token ? <Navigate to="/" replace /> : <LoginPage />} />
          <Route path="/" element={<Protected><HomePage /></Protected>} />
          <Route path="/workout/:exerciseId" element={<Protected><WorkoutPage /></Protected>} />
          <Route path="/report" element={<Protected><ReportPage /></Protected>} />
          <Route path="/history" element={<Protected><HistoryPage /></Protected>} />
          <Route path="/profile" element={<Protected><ProfilePage /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
      {token && <TabBar />}
    </div>
  )
}
