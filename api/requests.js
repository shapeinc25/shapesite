import { createHash } from 'node:crypto';

const supportEmail = 'support@vickand.com';
const emailPattern = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const platforms = new Set(['ios', 'android', 'both']);
const subjects = {
  'shape-support': 'Shape Mania support request',
  'shape-account-deletion': 'Shape Mania account deletion request'
};
const responseHeaders = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

function reply(request, status) {
  if (request.headers.get('accept')?.includes('application/json')) {
    return Response.json({ ok: status === 200 }, { status, headers: responseHeaders });
  }
  if (status === 200) return new Response(null, { status: 303, headers: { ...responseHeaders, Location: '/request-received' } });
  return new Response(
    '<!doctype html><meta charset="utf-8"><title>Request not sent</title><p>Your request was not sent. Please try again or email <a href="mailto:support@vickand.com">support@vickand.com</a>.</p><p><a href="/support">Back to support</a></p>',
    { status, headers: { ...responseHeaders, 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

export async function POST(request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) return reply(request, 403);
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/x-www-form-urlencoded')) return reply(request, 415);
  if (Number(request.headers.get('content-length')) > 32768) return reply(request, 413);

  let raw;
  try {
    raw = await request.text();
  } catch {
    return reply(request, 400);
  }
  if (Buffer.byteLength(raw) > 32768) return reply(request, 413);
  const form = new URLSearchParams(raw);
  if (form.get('trap')) return reply(request, 400);
  const kind = form.get('form-name');
  if (!Object.hasOwn(subjects, kind)) return reply(request, 400);
  const email = form.get('email')?.trim() ?? '';
  const message = form.get('message')?.trim() ?? '';
  const playerTag = form.get('player-tag')?.trim() ?? '';
  const platform = form.get('platform');
  const deletion = kind === 'shape-account-deletion';
  if (!emailPattern.test(email) || email.length > 254) return reply(request, 400);
  if (deletion && form.get('confirm') !== 'DELETE') return reply(request, 400);
  if (deletion ? !platforms.has(platform) || message.length > 600 || playerTag.length > 50 : message.length < 100 || message.length > 1000) {
    return reply(request, 400);
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) return reply(request, 503);
  let verified;
  if (deletion && form.get('account-proof')) {
    try {
      const result = await fetch('https://europe-west1-shapemania05.cloudfunctions.net/deletionProof', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({proof: form.get('account-proof'), confirm: form.get('confirm')}), signal: AbortSignal.timeout(6000)
      });
      if (!result.ok) return reply(request, result.status === 403 ? 403 : 503);
      verified = await result.json();
      if (!/^[A-Za-z0-9]{20,40}$/.test(verified.owner) || !/^[a-f0-9]{32}$/.test(verified.nonce))
        return reply(request, 503);
    } catch { return reply(request, 503); }
  }
  const lines = [
    subjects[kind],
    'Reply email: ' + email,
    ...(verified ? ['Current game session verified for Unity ID: ' + verified.owner,
      'The reply address is for contact only.'] : deletion ? ['Platform: ' + platform, 'Player tag: ' + (playerTag || 'not supplied'), '',
      'Verify ownership before making any change. This request is not proof of ownership.'] : []),
    '',
    message || 'No details supplied.'
  ];
  const payload = {
    from: 'Shape Mania <forms@vickand.com>',
    to: [supportEmail],
    reply_to: email,
    subject: subjects[kind],
    text: lines.join('\n')
  };
  const id = request.headers.get('x-request-id');
  const fingerprint = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  try {
    const outgoing = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
        'Idempotency-Key': verified ? 'shape-mania/deletion/' + verified.nonce : 'shape-mania/' + (uuidPattern.test(id) ? id + '/' : '') + fingerprint
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000)
    });
    const data = await outgoing.json();
    if (!outgoing.ok || !data.id) {
      console.error('Shape Mania request email rejected', { kind, status: outgoing.status });
      return reply(request, 503);
    }
    console.info('Shape Mania request email accepted', { kind, id: data.id });
    return reply(request, 200);
  } catch {
    console.error('Shape Mania request email unavailable', { kind });
    return reply(request, 503);
  }
}
