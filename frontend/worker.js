const jsonError = (message, status) => new Response(JSON.stringify({ success: false, message }), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store'
  }
});

export default {
  async fetch(request, env) {
    const incomingUrl = new URL(request.url);

    if (incomingUrl.pathname === '/api' || incomingUrl.pathname.startsWith('/api/')) {
      let apiOrigin;
      try {
        apiOrigin = new URL(env.API_ORIGIN);
        if (apiOrigin.protocol !== 'https:' || apiOrigin.username || apiOrigin.password ||
            apiOrigin.pathname !== '/' || apiOrigin.search || apiOrigin.hash) {
          return jsonError('API_ORIGIN must be an HTTPS origin without a path.', 503);
        }
      } catch {
        return jsonError('API_ORIGIN is not configured as a valid HTTPS origin.', 503);
      }

      const upstreamUrl = new URL(`${incomingUrl.pathname}${incomingUrl.search}`, apiOrigin);
      try {
        return await fetch(new Request(upstreamUrl, request));
      } catch {
        return jsonError('API is temporarily unavailable.', 502);
      }
    }

    return env.ASSETS.fetch(request);
  }
};
