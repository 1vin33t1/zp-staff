import { getStaffAccessToken } from './authStorage'
import {staffSession} from './staffSession.js'

export const API_BASE_URL = 'https://api.gramsamruddhi.in'
export const FILES_BASE_URL = 'https://files.gramsamruddhi.in'

export const apiUrl = (path) => `${API_BASE_URL}${path}`

export const createAuthHeaders = (headers = {}) => {
    const token = getStaffAccessToken()

    if (!token) {
        return headers
    }

    return {
        ...headers,
        Authorization: `Bearer ${token}`,
    }
}

export const fetchJson = async (path, options = {}) => {
    const send = token => fetch(apiUrl(path), {
        ...options,
        credentials: 'include',
        headers: {...options.headers, ...(token ? {Authorization: `Bearer ${token}`} : {})},
    })
    // OTP endpoints must never recursively attempt refresh.
    const response = path.startsWith('/auth/') ? await send(null) : await staffSession.request(send)
    if (response.ok === false || response.status >= 400) {
        throw Object.assign(new Error(`Request failed with status ${response.status}`), {status: response.status})
    }
    return response.json()
}

export const uploadPublicFile = async (file) => {
    const formData = new FormData()
    formData.append('file', file)

    return fetchJson('/upload', {
        method: 'POST',
        headers: createAuthHeaders({
            'X-Bucket-Name': 'public',
        }),
        body: formData,
    })
}

export const toAbsoluteFileUrl = (assetPath) => {
    if (!assetPath) {
        return ''
    }

    if (assetPath.startsWith('http://') || assetPath.startsWith('https://')) {
        return assetPath
    }

    return `${FILES_BASE_URL}/${assetPath}`
}
