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

function reply(request, status, result = {}) {
  if (request.headers.get('accept')?.includes('application/json')) {
    return Response.json({ ok: status === 200, ...result }, { status, headers: responseHeaders });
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
  // A handoff is already tied to the authenticated player. Record it directly
  // and do not forward the account, proof or nonce to the mail provider.
  if (deletion && form.get('confirm') !== 'DELETE') return reply(request, 400);
  if (deletion && form.get('account-proof')) {
    if (form.getAll('account-proof').length !== 1) return reply(request, 400);
    try {
      const result = await fetch('https://europe-west1-shapemania05.cloudfunctions.net/deletionProof', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'error',
        body: JSON.stringify({ proof: form.get('account-proof'), confirm: 'DELETE' }),
        signal: AbortSignal.timeout(8000)
      });
      if (!result.ok) return reply(request, result.status === 403 ? 403 : 503);
      const { state, dueMs } = await result.json();
      if (state === 'processing') return reply(request, 200, { state });
      if (state !== 'scheduled' || !Number.isSafeInteger(dueMs) || dueMs <= 0) return reply(request, 503);
      return reply(request, 200, { state, dueMs });
    } catch { return reply(request, 503); }
  }
  if (!emailPattern.test(email) || email.length > 254) return reply(request, 400);
  if (deletion ? !platforms.has(platform) || message.length > 600 || playerTag.length > 50 : message.length < 100 || message.length > 1000) {
    return reply(request, 400);
  }
  const key = process.env.RESEND_API_KEY;
  if (!key) return reply(request, 503);
  const lines = [
    subjects[kind],
    'Reply email: ' + email,
    ...(deletion ? ['Platform: ' + platform, 'Player tag: ' + (playerTag || 'not supplied'), '',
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
        'Idempotency-Key': 'shape-mania/' + (uuidPattern.test(id) ? id + '/' : '') + fingerprint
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
