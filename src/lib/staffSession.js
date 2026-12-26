import {createTokenSession, SessionExpiredError, SessionCancelledError} from './sessionClient.js'
import {getStaffAccessToken, getStaffUserEmail, setStaffAccessToken, setStaffUserEmail,
    setStaffUserInfo, setStaffLastRefresh, clearStaffSession} from './authStorage.js'

export const STAFF_SESSION_EXPIRED = 'auth:expired:zp-staff'
let generation = 0
export const staffSession = createTokenSession({
    getToken: getStaffAccessToken,
    refreshAccessToken: async () => {
        const version = generation
        const user = getStaffUserEmail()
        const response = await fetch('https://api.gramsamruddhi.in/auth/refresh/zp-staff', {
            method: 'POST', credentials: 'include',
        })
        if (version !== generation || user !== getStaffUserEmail() || !getStaffAccessToken()) throw new SessionCancelledError()
        if ([401, 403].includes(response.status)) throw new SessionExpiredError()
        if (response.ok === false || response.status >= 400) throw new Error('Session refresh temporarily unavailable')
        const data = await response.json()
        if (version !== generation || user !== getStaffUserEmail() || !getStaffAccessToken()) throw new SessionCancelledError()
        if (!data.accessToken) throw new SessionExpiredError()
        setStaffAccessToken(data.accessToken)
        if (data.user) setStaffUserEmail(data.user)
        if (data.meta) setStaffUserInfo(data.meta)
        setStaffLastRefresh()
        return data.accessToken
    },
    onInvalidSession: () => {
        generation++
        clearStaffSession()
        window.dispatchEvent(new Event(STAFF_SESSION_EXPIRED))
    },
})
export const cancelStaffRefresh = () => { generation++; staffSession.cancel() }
