function isPrivateHostname(hostname) {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost')) return true;
  if (h === '127.0.0.1' || h === '::1') return true;
  return false;
}

exports.handler = async function handler(event) {
  try {
    const url = (event.queryStringParameters && event.queryStringParameters.url) || '';

    if (!url) {
      return {
        statusCode: 400,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
        body: 'Missing url',
      };
    }

    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      return {
        statusCode: 400,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
        body: 'Invalid url',
      };
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        statusCode: 400,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
        body: 'Only http/https allowed',
      };
    }

    if (isPrivateHostname(parsed.hostname)) {
      return {
        statusCode: 400,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
        body: 'Blocked hostname',
      };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    const res = await fetch(parsed.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'user-agent': 'latex-auto-converter/1.0',
        accept: 'text/plain,text/markdown,text/html,*/*',
      },
    }).finally(() => clearTimeout(timeout));

    if (!res.ok) {
      const t = await res.text().catch(() => '');
      return {
        statusCode: 502,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
        body: 'Upstream error: ' + res.status + '\n' + t,
      };
    }

    const ct = res.headers.get('content-type') || 'text/plain; charset=utf-8';
    const text = await res.text();

    const max = 2_000_000;
    const sliced = text.length > max ? text.slice(0, max) : text;

    return {
      statusCode: 200,
      headers: {
        'content-type': ct.includes('charset') ? ct : ct + '; charset=utf-8',
        'cache-control': 'no-store',
      },
      body: sliced,
    };
  } catch (e) {
    return {
      statusCode: 500,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
      body: 'Internal error: ' + (e && e.message ? e.message : String(e)),
    };
  }
};
