import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { Loader2 } from 'lucide-react'

export const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="min-h-screen bg-[#140233] flex items-center justify-center text-white">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-[#FFC900]" />
          <p className="text-xs text-slate-300 font-medium tracking-wide">
            Authenticating Admin Portal...
          </p>
        </div>
      </div>
    )
  }

  const isAuth = isAuthenticated ?? Boolean(user)

  if (!isAuth) {
    return <Navigate to="/admin/login" state={{ from: location }} replace />
  }

  return children
}
