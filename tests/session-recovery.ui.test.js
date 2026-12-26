import {beforeEach, expect, it, vi} from 'vitest';
import {token} from './token.js';
import {fetchJson} from '../src/lib/api.js';
import {cancelStaffRefresh, STAFF_SESSION_EXPIRED} from '../src/lib/staffSession.js';
import {setStaffAccessToken, setStaffUserEmail, getStaffAccessToken} from '../src/lib/authStorage.js';

beforeEach(() => {
    cancelStaffRefresh();
    setStaffAccessToken(token('old')); setStaffUserEmail('staff@example.invalid');
});
const json = (status, data) => ({status, ok: status < 400, json: async () => data});
it('refreshes before an expired protected call and preserves its body', async () => {
    setStaffAccessToken(token('expired', -1));
    const fresh = token('new');
    fetch.mockResolvedValueOnce(json(200, {accessToken: fresh, user: 'staff@example.invalid'}))
        .mockResolvedValueOnce(json(200, {result: true}));
    await fetchJson('/zp-staff/drive', {method: 'POST', body: '{"id":1}'});
    expect(fetch.mock.calls[0][0]).toContain('/auth/refresh/zp-staff');
    expect(fetch.mock.calls[1][1]).toMatchObject({body: '{"id":1}', headers: {Authorization: `Bearer ${fresh}`}});
});
it('recovers from old-key 401 with one refresh and retry', async () => {
    const fresh = token('new');
    fetch.mockResolvedValueOnce(json(401, {}))
        .mockResolvedValueOnce(json(200, {accessToken: fresh, user: 'staff@example.invalid'}))
        .mockResolvedValueOnce(json(200, {result: true}));
    expect(await fetchJson('/zp-staff/profile')).toEqual({result: true});
    expect(fetch).toHaveBeenCalledTimes(3);
});
it('invalid refresh clears the staff session and signals login', async () => {
    const expired = vi.fn(); window.addEventListener(STAFF_SESSION_EXPIRED, expired);
    fetch.mockResolvedValueOnce(json(401, {})).mockResolvedValueOnce(json(401, {}));
    await expect(fetchJson('/zp-staff/profile')).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(2); expect(getStaffAccessToken()).toBeNull();
    expect(expired).toHaveBeenCalledTimes(1); window.removeEventListener(STAFF_SESSION_EXPIRED, expired);
});
it('forbidden business access never triggers token refresh', async () => {
    fetch.mockResolvedValueOnce(json(403, {}));
    await expect(fetchJson('/zp-staff/profile')).rejects.toMatchObject({status: 403});
    expect(fetch).toHaveBeenCalledTimes(1); expect(getStaffAccessToken()).not.toBeNull();
});
it('temporary refresh errors retain stored identity and do not send the protected request', async () => {
    setStaffAccessToken(token('expired', -1)); const stored = getStaffAccessToken();
    fetch.mockResolvedValueOnce(json(503, {}));
    await expect(fetchJson('/zp-staff/profile')).rejects.toThrow('temporarily unavailable');
    expect(fetch).toHaveBeenCalledTimes(1); expect(getStaffAccessToken()).toBe(stored);
});
