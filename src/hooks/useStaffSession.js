import {staffSession, cancelStaffRefresh, STAFF_SESSION_EXPIRED} from '../lib/staffSession.js'
import {watchSessionResume} from '../lib/sessionClient.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiUrl } from '../lib/api'
import {
    clearStaffPendingRedirect,
    clearStaffSession,
    getStaffAccessToken,
    getStaffLastActivity,
    getStaffUserEmail,
    setStaffAccessToken,
    setStaffLastActivity,
    setStaffUserEmail,
} from '../lib/authStorage'

const ACTIVITY_TIMEOUT_MS = 15 * 60 * 1000
const TOKEN_REFRESH_MS = 30_000
const ACTIVITY_EVENTS = ['mousedown', 'keydown', 'scroll', 'touchstart', 'click']

export const useStaffSession = () => {
    const [authReady, setAuthReady] = useState(false)
    const [isAuthenticated, setIsAuthenticated] = useState(false)
    const [userEmail, setUserEmail] = useState(null)
    const navigate = useNavigate()
    const inactivityTimerRef = useRef(null)
    const refreshTimerRef = useRef(null)
    const handleLogoutRef = useRef(null)

    const resetActivityTimer = useCallback(() => {
        setStaffLastActivity()

        if (inactivityTimerRef.current) {
            clearTimeout(inactivityTimerRef.current)
        }

        inactivityTimerRef.current = setTimeout(() => {
            handleLogoutRef.current?.(true)
        }, ACTIVITY_TIMEOUT_MS)
    }, [])

    const stopActivityMonitoring = useCallback(() => {
        ACTIVITY_EVENTS.forEach((eventName) => {
            document.removeEventListener(eventName, resetActivityTimer)
        })

        if (inactivityTimerRef.current) {
            clearTimeout(inactivityTimerRef.current)
            inactivityTimerRef.current = null
        }
    }, [resetActivityTimer])

    const stopTokenRefresh = useCallback(() => {
        if (refreshTimerRef.current) {
            clearInterval(refreshTimerRef.current)
            refreshTimerRef.current = null
        }
    }, [])

    const clearSessionState = useCallback(() => {
        cancelStaffRefresh()
        clearStaffSession()
        setIsAuthenticated(false)
        setUserEmail(null)
        stopActivityMonitoring()
        stopTokenRefresh()
    }, [stopActivityMonitoring, stopTokenRefresh])

    const handleLogout = useCallback(async (callApi = true) => {
        clearSessionState()
        if (callApi) {
            try {
                await fetch(apiUrl('/auth/logout/zp-staff'), {
                    method: 'POST',
                    credentials: 'include',
                })
            } catch (error) {
                console.error('Logout API error:', error)
            }
        }

        clearSessionState()
        clearStaffPendingRedirect()
        setAuthReady(true)
        navigate('/zp-staff', { replace: true })
    }, [clearSessionState, navigate])

    useEffect(() => {
        handleLogoutRef.current = handleLogout
    }, [handleLogout])

    const startActivityMonitoring = useCallback(() => {
        stopActivityMonitoring()

        ACTIVITY_EVENTS.forEach((eventName) => {
            document.addEventListener(eventName, resetActivityTimer)
        })

        resetActivityTimer()
    }, [resetActivityTimer, stopActivityMonitoring])

    const startTokenRefresh = useCallback((hitApiImmediately = false) => {
        const refreshToken = async () => {
            try {
                await staffSession.ensure()
            } catch (error) {
                // Invalid refresh sessions emit STAFF_SESSION_EXPIRED. Offline/5xx
                // retain the UI session and are retried on the next tick/resume.
                console.error('Token refresh failed:', error)
            }
        }

        if (hitApiImmediately) {
            refreshToken()
        }

        if (!refreshTimerRef.current) {
            refreshTimerRef.current = setInterval(refreshToken, TOKEN_REFRESH_MS)
        }
    }, [])

    const handleLogin = useCallback((email, accessToken, redirectTo = '/zp-staff/dashboard') => {
        cancelStaffRefresh()
        setStaffAccessToken(accessToken)
        setStaffUserEmail(email)
        setIsAuthenticated(true)
        setUserEmail(email)
        setAuthReady(true)
        startActivityMonitoring()
        startTokenRefresh()
        navigate(redirectTo, { replace: true })
        setTimeout(() => {
            clearStaffPendingRedirect()
        }, 1000)
    }, [navigate, startActivityMonitoring, startTokenRefresh])

    const getInactivityTime = useCallback(() => {
        const lastActivityString = getStaffLastActivity()

        if (isAuthenticated && !lastActivityString) {
            handleLogout(true)
            return 0
        }

        const lastActivity = new Date(lastActivityString)
        return Number.isNaN(lastActivity.getTime()) ? 0 : Date.now() - lastActivity
    }, [handleLogout, isAuthenticated])

    useEffect(() => {
        const lastActivityString = getStaffLastActivity()
        if (!lastActivityString) {
            clearSessionState()
            setAuthReady(true)
            return undefined
        }

        const lastActivity = new Date(lastActivityString)
        const fifteenMinutesAgo = new Date(Date.now() - ACTIVITY_TIMEOUT_MS)

        if (lastActivity < fifteenMinutesAgo) {
            clearSessionState()
            setAuthReady(true)
            return undefined
        }

        const token = getStaffAccessToken()
        const email = getStaffUserEmail()

        if (!token || !email) {
            clearSessionState()
            setAuthReady(true)
            return undefined
        }

        setIsAuthenticated(true)
        setUserEmail(email)
        startActivityMonitoring()

        startTokenRefresh(true)
        setAuthReady(true)

        return () => {
            stopActivityMonitoring()
            stopTokenRefresh()
        }
    }, [
        clearSessionState,
        startActivityMonitoring,
        startTokenRefresh,
        stopActivityMonitoring,
        stopTokenRefresh,
    ])

    useEffect(() => {
        const expired = () => handleLogoutRef.current?.(false)
        window.addEventListener(STAFF_SESSION_EXPIRED, expired)
        const stopResume = watchSessionResume(async () => {
            if (!getStaffAccessToken()) return
            const elapsed = Date.now() - new Date(getStaffLastActivity()).getTime()
            if (!Number.isFinite(elapsed) || elapsed >= ACTIVITY_TIMEOUT_MS) {
                await handleLogoutRef.current?.(true)
                return
            }
            await staffSession.ensure()
        })
        return () => {
            window.removeEventListener(STAFF_SESSION_EXPIRED, expired)
            stopResume()
        }
    }, [])

    return {
        getInactivityTime,
        handleLogin,
        handleLogout,
        authReady,
        isAuthenticated,
        userEmail,
    }
}
