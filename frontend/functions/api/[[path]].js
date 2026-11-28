const unavailable = message => new Response(JSON.stringify({ success: false, message }), {
    status: 503,
    headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store'
    }
});

export async function onRequest({ request, env }) {
    const configuredOrigin = env?.API_ORIGIN;
    if (typeof configuredOrigin !== 'string' || !configuredOrigin.trim()) {
        return unavailable('API_ORIGIN is not configured.');
    }

    let apiOrigin;
    try {
        apiOrigin = new URL(configuredOrigin);
        if (apiOrigin.protocol !== 'https:' || apiOrigin.username || apiOrigin.password ||
            apiOrigin.pathname !== '/' || apiOrigin.search || apiOrigin.hash) {
            return unavailable('API_ORIGIN must be an HTTPS origin without a path.');
        }
    } catch {
        return unavailable('API_ORIGIN is invalid.');
    }

    const incomingUrl = new URL(request.url);
    const upstreamUrl = new URL(`${incomingUrl.pathname}${incomingUrl.search}`, apiOrigin);

    try {
        // Keeping the request path and headers lets the API handle its existing
        // routes and set first-party auth cookies on the Pages hostname.
        return await fetch(new Request(upstreamUrl, request));
    } catch {
        return new Response(JSON.stringify({ success: false, message: 'API is temporarily unavailable.' }), {
            status: 502,
            headers: {
                'content-type': 'application/json; charset=utf-8',
                'cache-control': 'no-store'
            }
        });
    }
}
