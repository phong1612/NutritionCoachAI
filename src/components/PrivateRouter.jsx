import { Navigate } from 'react-router-dom'
import { userAuth } from '../context/AuthContext'

export default function PrivateRoute({ children, requireAuth = false }) {
    const { session, isGuest } = userAuth()

    if (isGuest) {
        return requireAuth ? <Navigate to='/Dashboard' replace /> : children
    }
    if (session === undefined) return null  // still loading
    if (session === null) return <Navigate to='/signin' />

    return children
}