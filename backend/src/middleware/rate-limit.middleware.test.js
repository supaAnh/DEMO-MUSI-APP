const test = require('node:test');
const assert = require('node:assert/strict');
const { createRateLimiter, hashRateLimitIdentity } = require('./rate-limit.middleware');

const createResponse = () => ({
    headers: {},
    statusCode: 200,
    body: null,
    setHeader(name, value) { this.headers[name.toLowerCase()] = String(value); return this; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
});

const createCounterStore = () => {
    const entries = new Map();
    return {
        entries,
        async consumeFixedWindow(key, limit, windowSeconds) {
            const count = (entries.get(key) || 0) + 1;
            entries.set(key, count);
            return { allowed: count <= limit, count, retryAfter: windowSeconds };
        }
    };
};

test('allows requests under the limit and publishes standard rate headers', async () => {
    const store = createCounterStore();
    const limiter = createRateLimiter({ limit: 2, windowSeconds: 60, keyPrefix: 'test:api', store });
    const req = { ip: '203.0.113.10', method: 'GET', path: '/songs' };
    const res = createResponse();
    let nextCalled = false;

    await limiter(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, true);
    assert.equal(res.headers['ratelimit-limit'], '2');
    assert.equal(res.headers['ratelimit-remaining'], '1');
    assert.equal(res.headers['ratelimit-policy'], '2;w=60');
});

test('returns a structured 429 response and retry headers after the limit', async () => {
    const store = createCounterStore();
    const limiter = createRateLimiter({ limit: 1, windowSeconds: 45, keyPrefix: 'test:auth', store });
    const req = { ip: '203.0.113.11', method: 'POST', path: '/login' };
    await limiter(req, createResponse(), () => {});
    const res = createResponse();
    let nextCalled = false;

    await limiter(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 429);
    assert.equal(res.headers['retry-after'], '45');
    assert.equal(res.headers['ratelimit-remaining'], '0');
    assert.equal(res.body.code, 'RATE_LIMITED');
    assert.equal(res.body.retryAfter, 45);
});

test('hashes identity values before storing them in the rate-limit key', async () => {
    const store = createCounterStore();
    const limiter = createRateLimiter({
        limit: 3,
        windowSeconds: 60,
        keyPrefix: 'test:identity',
        keyGenerator: req => req.body.email,
        store
    });
    await limiter({ ip: '203.0.113.12', method: 'POST', path: '/login', body: { email: 'Person@Example.com' } }, createResponse(), () => {});
    const [key] = store.entries.keys();

    assert.match(key, /^rl:v1:test:identity:[a-f0-9]{64}$/);
    assert.equal(key.includes('Person@Example.com'), false);
    assert.equal(hashRateLimitIdentity('same'), hashRateLimitIdentity('same'));
});

test('does not count CORS preflight requests', async () => {
    const store = createCounterStore();
    const limiter = createRateLimiter({ limit: 1, windowSeconds: 60, keyPrefix: 'test:api', store });
    const req = { ip: '203.0.113.13', method: 'OPTIONS', path: '/songs' };
    let nextCalled = false;

    await limiter(req, createResponse(), () => { nextCalled = true; });

    assert.equal(nextCalled, true);
    assert.equal(store.entries.size, 0);
});
