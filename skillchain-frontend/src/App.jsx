import React from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import LandingPage from './pages/LandingPage'
import VerifyPage from './pages/VerifyPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import GuidedDemoPage from './pages/GuidedDemoPage'
import WalletPage from './pages/WalletPage'
import IssuerPage from './pages/IssuerPage'
import VerifierPage from './pages/VerifierPage'
import AdminPage from './pages/AdminPage'
import AssistantPage from './pages/AssistantPage'
import DashboardAnalytics from './pages/dashboard/DashboardAnalytics'
import InstituteDashboard from './pages/dashboard/InstituteDashboard'
import LearnerDashboard from './pages/dashboard/LearnerDashboard'
import CertificateDetailPage from './pages/dashboard/CertificateDetailPage'
import FraudPage from './pages/FraudPage'
import AboutPage from './pages/AboutPage'
import ScopeRoadmapPage from './pages/ScopeRoadmapPage'
import Navbar from './components/layout/Navbar'
import ProtectedRoute from './components/layout/ProtectedRoute'
import Sidebar from './components/layout/Sidebar'
import NotFoundPage from './pages/NotFoundPage'
import { useOnlineStatus } from './hooks/useOnlineStatus'

function OfflineBanner() {
  const online = useOnlineStatus()
  if (online) return null
  return (
    <div role="status" className="w-full bg-amber-100 border-b border-amber-300 text-amber-900 text-center py-2 text-xs font-semibold fixed top-0 z-50">
      Offline — API requests and live verification are unavailable.
    </div>
  )
}

function AnimatedPage({ children }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  )
}

const Footer = () => (
  <footer className="border-t border-slate-200 py-6 mt-auto bg-white">
    <div className="w-full px-6 lg:px-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
      <div>
        <div className="text-sm font-extrabold tracking-tight text-[#0F172A]">SENTINEL CHAIN</div>
        <p className="text-xs text-slate-500 mt-0.5">
          Your Identity. Your Documents. Your Trust. — Independent prototype; DigiLocker is optional (Mock/Sandbox).
        </p>
      </div>
      <p className="text-[11px] text-slate-500 font-medium">
        Hybrid Ed25519 + ML-DSA-44 (NIST FIPS 204 PQC) · Encrypted Vault · Polygon Amoy (80002) Ready
      </p>
    </div>
  </footer>
)

export default function App() {
  const [sidebarOpen, setSidebarOpen] = React.useState(false)
  const location = useLocation()

  return (
    <div className="min-h-screen bg-[#F8FAFC] font-sans flex flex-col text-[#0F172A]">
      <OfflineBanner />
      <Navbar onToggleSidebar={() => setSidebarOpen((s) => !s)} />

      <div className="w-full flex flex-1">
        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <div className="flex-1 min-w-0 lg:ml-64 flex flex-col min-h-screen">
          <main id="main" className="flex-1 px-5 lg:px-8 pt-[88px] pb-10 w-full max-w-6xl mx-auto">
            <AnimatePresence mode="wait">
              <Routes location={location} key={location.pathname}>
                <Route path="/" element={<AnimatedPage><LandingPage /></AnimatedPage>} />
                <Route path="/demo" element={<AnimatedPage><GuidedDemoPage /></AnimatedPage>} />
                <Route path="/verify" element={<AnimatedPage><VerifyPage /></AnimatedPage>} />
                <Route path="/login" element={<AnimatedPage><LoginPage /></AnimatedPage>} />
                <Route path="/register" element={<AnimatedPage><RegisterPage /></AnimatedPage>} />
                <Route path="/wallet" element={<AnimatedPage><ProtectedRoute role="citizen"><WalletPage /></ProtectedRoute></AnimatedPage>} />
                <Route path="/issuer" element={<AnimatedPage><ProtectedRoute role="issuer"><IssuerPage /></ProtectedRoute></AnimatedPage>} />
                <Route path="/verifier" element={<AnimatedPage><ProtectedRoute role="verifier"><VerifierPage /></ProtectedRoute></AnimatedPage>} />
                <Route path="/admin" element={<AnimatedPage><ProtectedRoute role="platform_admin"><AdminPage /></ProtectedRoute></AnimatedPage>} />
                <Route path="/assistant" element={<AnimatedPage><AssistantPage /></AnimatedPage>} />
                <Route path="/dashboard" element={<AnimatedPage><DashboardAnalytics /></AnimatedPage>} />
                <Route path="/dashboard/institute" element={<AnimatedPage><ProtectedRoute role="issuer"><InstituteDashboard /></ProtectedRoute></AnimatedPage>} />
                <Route path="/dashboard/learner" element={<AnimatedPage><ProtectedRoute role="citizen"><LearnerDashboard /></ProtectedRoute></AnimatedPage>} />
                <Route path="/certificates/:id" element={<AnimatedPage><ProtectedRoute><CertificateDetailPage /></ProtectedRoute></AnimatedPage>} />
                <Route path="/fraud" element={<AnimatedPage><FraudPage /></AnimatedPage>} />
                <Route path="/about" element={<AnimatedPage><AboutPage /></AnimatedPage>} />
                <Route path="/roadmap" element={<AnimatedPage><ScopeRoadmapPage /></AnimatedPage>} />
                <Route path="*" element={<AnimatedPage><NotFoundPage /></AnimatedPage>} />
              </Routes>
            </AnimatePresence>
          </main>
          <Footer />
        </div>
      </div>
    </div>
  )
}
