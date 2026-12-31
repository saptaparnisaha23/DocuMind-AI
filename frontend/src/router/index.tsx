import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { DashboardLayout } from '@/components/layout/DashboardLayout'
import Dashboard from '@/pages/Dashboard'
import NewChat from '@/pages/NewChat'
import Documents from '@/pages/Documents'
import CompareDocuments from '@/pages/CompareDocuments'
import Collections from '@/pages/Collections'
import Workspace from '@/pages/Workspace'
import History from '@/pages/History'
import Settings from '@/pages/Settings'
import AuthPage from '@/pages/AuthPage'
import { useAuth } from '@/context/AuthContext'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth()
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }
  return <>{children}</>
}

export function AppRouter() {
  const { isAuthenticated } = useAuth()

  return (
    <Routes>
      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to="/" replace /> : <AuthPage initialMode="signin" />}
      />
      <Route
        path="/signup"
        element={isAuthenticated ? <Navigate to="/" replace /> : <AuthPage initialMode="signup" />}
      />
      <Route
        element={
          <ProtectedRoute>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<Dashboard />} />
        <Route path="/chat" element={<NewChat />} />
        <Route path="/documents" element={<Documents />} />
        <Route path="/workspace" element={<Workspace />} />
        <Route path="/compare" element={<CompareDocuments />} />
        <Route path="/collections" element={<Collections />} />
        <Route path="/collections/:collectionId" element={<Collections />} />
        <Route path="/history" element={<History />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
