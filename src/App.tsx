import type { ReactNode } from 'react'
import { PRELAUNCH } from './lib/launch'
import { About, Contact, Delivery, Privacy, Refunds, Services, Terms } from './pages/marketing/Policies'
import { BrowserRouter, HashRouter, MemoryRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './lib/auth'
import { ToastProvider, useToast } from './components/ui'
import { MarketingLayout } from './components/marketing/Chrome'
import Home from './pages/marketing/Home'
import Pricing from './pages/marketing/Pricing'
import { BookDemo, Developers, Features, Integrations, Solutions } from './pages/marketing/Pages'
import { ForgotPassword, Login, NewPassword, Signup } from './pages/marketing/Auth'
import AppLayout from './components/app/AppLayout'
import Overview from './pages/app/Overview'
import Inbox from './pages/app/Inbox'
import Contacts from './pages/app/Contacts'
import Broadcasts from './pages/app/Broadcasts'
import Templates from './pages/app/Templates'
import { ChatbotBuilder, Chatbots } from './pages/app/Chatbots'
import Forms from './pages/app/Forms'
import Commerce from './pages/app/Commerce'
import Bookings from './pages/app/Bookings'
import Automations from './pages/app/Automations'
import Analytics from './pages/app/Analytics'
import { AppIntegrations, DevelopersSettings } from './pages/app/Connect'
import PayuPilot from './pages/app/PayuPilot'
import Settings from './pages/app/Settings'
import Onboarding from './pages/app/Onboarding'

const mode = import.meta.env.VITE_ROUTER as string | undefined
const Router = mode === 'memory' ? MemoryRouter : mode === 'hash' ? HashRouter : BrowserRouter

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, org, loading, signOut } = useAuth()
  const toast = useToast()
  if (loading) return <div className="grid min-h-screen place-items-center text-ink-3">Loading your workspace…</div>
  if (!user) return <Navigate to="/login" replace />
  if (!org) return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-xl font-bold">Could not load your workspace</h1>
      <p className="mt-2">Check your connection and try again.</p>
      <button className="mt-5 font-semibold underline" onClick={() => window.location.reload()}>Try again</button>
      <button className="ml-5 underline" onClick={() => void signOut().catch(() => toast('Could not log out. Please try again.', 'error'))}>Log out</button>
    </main>
  )
  return <>{children}</>
}

function SessionRoutes({ children }: { children: ReactNode }) {
  const { recovering } = useAuth()
  return recovering ? <NewPassword /> : children
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Router>
          <SessionRoutes>
          <Routes>
            <Route element={<MarketingLayout />}>
              <Route index element={<Home />} />
              <Route path="pricing" element={<Pricing />} />
              <Route path="features" element={<Features />} />
              <Route path="solutions" element={<Solutions />} />
              <Route path="integrations" element={<Integrations />} />
              <Route path="developers" element={<Developers />} />
              <Route path="demo" element={PRELAUNCH ? <Contact /> : <BookDemo />} />
              <Route path="about" element={<About />} />
              <Route path="contact" element={<Contact />} />
              <Route path="privacy" element={<Privacy />} />
              <Route path="terms" element={<Terms />} />
              <Route path="refunds" element={<Refunds />} />
              <Route path="delivery" element={<Delivery />} />
              <Route path="shipping" element={<Delivery />} />
              <Route path="services" element={<Services />} />
            </Route>
            <Route path="login" element={<Login />} />
            <Route path="signup" element={<Signup />} />
            <Route path="forgot-password" element={<ForgotPassword />} />
            <Route path="app" element={<RequireAuth><AppLayout /></RequireAuth>}>
              <Route index element={<Overview />} />
              <Route path="onboarding" element={<Onboarding />} />
              <Route path="inbox" element={<Inbox />} />
              <Route path="inbox/:id" element={<Inbox />} />
              <Route path="contacts" element={<Contacts />} />
              <Route path="broadcasts" element={<Broadcasts />} />
              <Route path="templates" element={<Templates />} />
              <Route path="chatbots" element={<Chatbots />} />
              <Route path="chatbots/:id" element={<ChatbotBuilder />} />
              <Route path="forms" element={<Forms />} />
              <Route path="commerce" element={<Commerce />} />
              <Route path="automations" element={<Automations />} />
              <Route path="bookings" element={<Bookings />} />
              <Route path="analytics" element={<Analytics />} />
              <Route path="integrations" element={<AppIntegrations />} />
              <Route path="developers" element={<DevelopersSettings />} />
              <Route path="payu-pilot" element={<PayuPilot />} />
              <Route path="settings" element={<Settings />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </SessionRoutes>
        </Router>
      </ToastProvider>
    </AuthProvider>
  )
}
