const Redis = require('ioredis');

let redisClient = null;

const connectRedis = () => {
    // Nếu không có REDIS_URL thì dùng in-memory fallback
    if (!process.env.REDIS_URL) {
        console.log('[Cache] REDIS_URL không được cấu hình – dùng in-memory cache fallback.');
        return null;
    }

    const client = new Redis(process.env.REDIS_URL, {
        // Upstash dùng TLS
        tls: process.env.REDIS_URL.startsWith('rediss://') ? {} : undefined,
        maxRetriesPerRequest: 3,
        connectTimeout: 5000,
        lazyConnect: true,
        // Không crash app nếu redis mất kết nối
        enableOfflineQueue: false,
        retryStrategy: (times) => {
            if (times > 3) return null; // dừng thử sau 3 lần
            return Math.min(times * 500, 2000);
        }
    });

    client.on('connect', () => console.log('[Redis] Kết nối thành công!'));
    client.on('error', (err) => console.warn('[Redis] Lỗi kết nối:', err.message));

    // lazyConnect requires an explicit connect call. Start it now so shared
    // counters (including rate limits) are not silently stuck on per-process RAM.
    client.connect().catch((err) => console.warn('[Redis] Không thể khởi tạo kết nối:', err.message));

    return client;
};

// ── In-memory fallback có giới hạn dung lượng ────────────────────────────────
class MemCache {
    constructor(maxSize = 10000) {
        this.store = new Map();
        this.maxSize = maxSize;
    }

    makeRoomFor(key) {
        if (this.store.has(key)) return;
        const now = Date.now();
        for (const [entryKey, entry] of this.store) {
            if (entry.expireAt <= now) this.store.delete(entryKey);
        }
        if (this.store.size >= this.maxSize) {
            const firstKey = this.store.keys().next().value;
            if (firstKey !== undefined) this.store.delete(firstKey);
        }
    }

    async get(key) {
        const entry = this.store.get(key);
        if (!entry) return null;
        if (Date.now() > entry.expireAt) {
            this.store.delete(key);
            return null;
        }
        return entry.value;
    }

    async set(key, value, ttlSeconds = 60) {
        this.makeRoomFor(key);
        this.store.set(key, {
            value,
            expireAt: Date.now() + ttlSeconds * 1000
        });
    }

    async del(key) { this.store.delete(key); }

    async keys(pattern) {
        // Hỗ trợ pattern kiểu "prefix:*"
        const prefix = pattern.replace('*', '');
        return [...this.store.keys()].filter(k => k.startsWith(prefix));
    }

    async consumeFixedWindow(key, limit, windowSeconds) {
        const now = Date.now();
        const entry = this.store.get(key);
        const active = entry && now <= entry.expireAt ? entry : null;
        const count = Number(active?.value || 0) + 1;
        this.makeRoomFor(key);
        this.store.set(key, { value: count, expireAt: active?.expireAt || now + windowSeconds * 1000 });
        return { allowed: count <= limit, count, retryAfter: Math.max(1, Math.ceil(((active?.expireAt || now + windowSeconds * 1000) - now) / 1000)) };
    }

    async setIfAbsent(key, value, ttlSeconds = 3600) {
        const entry = this.store.get(key);
        if (entry && Date.now() <= entry.expireAt) return false;
        this.makeRoomFor(key);
        this.store.set(key, { value, expireAt: Date.now() + ttlSeconds * 1000 });
        return true;
    }
}

const memCache = new MemCache();

/**
 * Adapter thống nhất: dù dùng Redis hay MemCache đều có cùng interface.
 */
const cache = {
    _redis: null,
    _mem: memCache,

    init() {
        this._redis = connectRedis();
    },

    async get(key) {
        try {
            if (this._redis && this._redis.status === 'ready') {
                const val = await this._redis.get(key);
                return val ? JSON.parse(val) : null;
            }
        } catch (_) {}
        return this._mem.get(key);
    },

    async set(key, value, ttlSeconds = 60) {
        const serialized = JSON.stringify(value);
        try {
            if (this._redis && this._redis.status === 'ready') {
                await this._redis.set(key, serialized, 'EX', ttlSeconds);
                return;
            }
        } catch (_) {}
        await this._mem.set(key, value, ttlSeconds);
    },

    async del(...keys) {
        try {
            if (this._redis && this._redis.status === 'ready') {
                if (keys.length > 0) await this._redis.del(...keys);
                return;
            }
        } catch (_) {}
        keys.forEach(k => this._mem.del(k));
    },

    async consumeFixedWindow(key, limit, windowSeconds) {
        try {
            if (this._redis && this._redis.status === 'ready') {
                const result = await this._redis.eval(
                    "local count = redis.call('INCR', KEYS[1]); if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; local ttl = redis.call('TTL', KEYS[1]); return {count, ttl}",
                    1,
                    key,
                    String(windowSeconds)
                );
                const count = Number(result?.[0] || 0);
                return { allowed: count <= limit, count, retryAfter: Math.max(1, Number(result?.[1] || windowSeconds)) };
            }
        } catch (_) {}
        return this._mem.consumeFixedWindow(key, limit, windowSeconds);
    },

    async setIfAbsent(key, value, ttlSeconds = 3600) {
        try {
            if (this._redis && this._redis.status === 'ready') {
                return (await this._redis.set(key, JSON.stringify(value), 'EX', ttlSeconds, 'NX')) === 'OK';
            }
        } catch (_) {}
        return this._mem.setIfAbsent(key, value, ttlSeconds);
    },

    // Xóa tất cả key theo prefix (pattern "prefix:*")
    async invalidateByPrefix(prefix) {
        try {
            if (this._redis && this._redis.status === 'ready') {
                const foundKeys = await this._redis.keys(`${prefix}:*`);
                if (foundKeys.length > 0) await this._redis.del(...foundKeys);
                return;
            }
        } catch (_) {}
        const found = await this._mem.keys(`${prefix}:*`);
        found.forEach(k => this._mem.del(k));
    }
};

cache.init();

module.exports = cache;
