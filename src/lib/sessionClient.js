// Canonical session policy. Each independently built portal carries this module locally.
// JWT payload inspection is for refresh timing only; servers verify signatures/permissions.
export class SessionExpiredError extends Error {
    constructor(message = 'Your session has expired. Please sign in again.') {
        super(message); this.name = 'SessionExpiredError'; this.status = 401;
    }
}
export class SessionCancelledError extends Error {
    constructor() { super('Session changed while refreshing'); this.name = 'SessionCancelledError'; }
}
export function decodeJwtPayload(token) {
    try {
        if (typeof token !== 'string' || token.split('.').length !== 3) return null;
        const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        const raw = atob(part + '='.repeat((4 - part.length % 4) % 4));
        const payload = JSON.parse(decodeURIComponent(Array.from(raw, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join('')));
        return payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : null;
    } catch { return null; }
}
export function getExpiryMs(token) {
    const exp = decodeJwtPayload(token)?.exp;
    return typeof exp === 'number' && Number.isFinite(exp) && exp > 0 && Number.isFinite(exp * 1000) ? exp * 1000 : null;
}
export function isTokenExpiring(token, bufferMs = 30_000) {
    const expires = getExpiryMs(token);
    return expires === null || expires <= Date.now() + bufferMs;
}
const statusOf = value => value?.response?.status ?? value?.status;

export function createTokenSession({getToken, refreshAccessToken, onInvalidSession}) {
    let generation = 0;
    let pending = null;
    const cancel = () => { generation++; pending = null; };
    const invalidate = () => { cancel(); onInvalidSession?.(); };
    const refresh = () => {
        if (pending) return pending;
        const version = generation;
        const task = (async () => {
            try {
                const token = await refreshAccessToken();
                if (version !== generation) throw new SessionCancelledError();
                if (isTokenExpiring(token, 0)) throw new SessionExpiredError();
                return token;
            } catch (error) {
                if (version === generation && (error instanceof SessionExpiredError || [401, 403].includes(statusOf(error)))) invalidate();
                throw error;
            }
        })();
        pending = task;
        task.finally(() => { if (pending === task) pending = null; }).catch(() => {});
        return task;
    };
    const ensure = ({force = false, rejectedToken} = {}) => {
        const current = getToken();
        // Concurrent requests rejected the same old key: reuse the refresh already completed.
        if (rejectedToken && current !== rejectedToken && !isTokenExpiring(current)) return Promise.resolve(current);
        return force || isTokenExpiring(current) ? refresh() : Promise.resolve(current);
    };
    const request = async send => {
        const version = generation;
        const firstToken = await ensure();
        if (version !== generation) throw new SessionCancelledError();
        const attempt = async token => {
            try { return await send(token); }
            catch (error) { if (statusOf(error) === 401) return {status: 401}; throw error; }
        };
        const first = await attempt(firstToken);
        if (statusOf(first) !== 401) return first;
        if (version !== generation) throw new SessionCancelledError();
        const next = await ensure({force: true, rejectedToken: firstToken});
        const second = await attempt(next);
        if (statusOf(second) === 401) { invalidate(); throw new SessionExpiredError(); }
        return second;
    };
    return {ensure, refresh, request, cancel, invalidate, getGeneration: () => generation};
}

// Only this API origin and these protected prefixes may receive this portal's token.
export function matchesProtectedApi(config, apiBase, prefixes) {
    try {
        const origin = globalThis.location?.origin || 'http://localhost';
        const base = new URL(apiBase || origin, origin);
        const url = new URL(config.url, config.baseURL || base);
        return url.origin === base.origin && prefixes.some(prefix => url.pathname === prefix || url.pathname.startsWith(prefix + '/'));
    } catch { return false; }
}
export function installAxiosSession(axios, session, matches) {
    const req = axios.interceptors.request.use(async config => {
        if (!matches(config)) return config;
        const generation = session.getGeneration();
        const token = await session.ensure();
        if (generation !== session.getGeneration()) throw new SessionCancelledError();
        config.headers = {...config.headers, Authorization: `Bearer ${token}`};
        config._sessionToken = token;
        config._sessionGeneration = generation;
        return config;
    });
    const res = axios.interceptors.response.use(value => value, async error => {
        const config = error.config;
        if (!config || !matches(config) || error.response?.status !== 401) throw error;
        if (config._sessionGeneration !== session.getGeneration()) throw new SessionCancelledError();
        if (config._sessionRetried) { session.invalidate(); throw new SessionExpiredError(); }
        config._sessionRetried = true;
        const token = await session.ensure({force: true, rejectedToken: config._sessionToken});
        config.headers = {...config.headers, Authorization: `Bearer ${token}`};
        return axios(config);
    });
    return () => { axios.interceptors.request.eject(req); axios.interceptors.response.eject(res); };
}

// Does not update last-activity timestamps: JWT refresh never extends the UI idle policy.
export function watchSessionResume(check, {windowTarget = globalThis.window, documentTarget = globalThis.document} = {}) {
    const run = () => Promise.resolve().then(check).catch(() => {});
    const visible = () => { if (documentTarget?.visibilityState === 'visible') run(); };
    windowTarget?.addEventListener('focus', run);
    windowTarget?.addEventListener('online', run);
    documentTarget?.addEventListener('visibilitychange', visible);
    return () => {
        windowTarget?.removeEventListener('focus', run);
        windowTarget?.removeEventListener('online', run);
        documentTarget?.removeEventListener('visibilitychange', visible);
    };
}
