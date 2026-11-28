import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onRequest } from '../functions/api/[[path]].js';

test('Pages API proxy rejects missing or non-HTTPS upstream configuration', async () => {
    const request = new Request('https://musirist.pages.dev/api/auth/verify');

    const missing = await onRequest({ request, env: {} });
    assert.equal(missing.status, 503);

    const insecure = await onRequest({ request, env: { API_ORIGIN: 'http://api.onrender.com' } });
    assert.equal(insecure.status, 503);
});

test('Pages API proxy forwards request details and preserves upstream cookies', async t => {
    const originalFetch = globalThis.fetch;
    t.after(() => { globalThis.fetch = originalFetch; });

    globalThis.fetch = async upstreamRequest => {
        assert.equal(upstreamRequest.url, 'https://api.onrender.com/api/auth/login?source=web');
        assert.equal(upstreamRequest.method, 'POST');
        assert.equal(upstreamRequest.headers.get('cookie'), 'remember=1');
        assert.equal(upstreamRequest.headers.get('origin'), 'https://musirist.pages.dev');
        assert.equal(await upstreamRequest.text(), '{"email":"user@example.com"}');

        return new Response('{"success":true}', {
            status: 200,
            headers: {
                'content-type': 'application/json',
                'set-cookie': 'access_token=opaque; Path=/; HttpOnly; Secure; SameSite=Lax'
            }
        });
    };

    const response = await onRequest({
        request: new Request('https://musirist.pages.dev/api/auth/login?source=web', {
            method: 'POST',
            headers: {
                cookie: 'remember=1',
                origin: 'https://musirist.pages.dev',
                'content-type': 'application/json'
            },
            body: '{"email":"user@example.com"}'
        }),
        env: { API_ORIGIN: 'https://api.onrender.com' }
    });

    assert.equal(response.status, 200);
    assert.equal(response.headers.get('set-cookie'), 'access_token=opaque; Path=/; HttpOnly; Secure; SameSite=Lax');
    assert.deepEqual(await response.json(), { success: true });
});
