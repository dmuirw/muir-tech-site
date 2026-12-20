import { CATALOG_DEFAULT } from './catalog.js';
// MUIR Tech worker: the website (static files in ./public) plus
//  - /api/translate              Spanish/Portuguese -> English for the contact form (Workers AI)
//  - /api/auth/*                 customer sign-in: Google, Apple, a 6-digit code by email, or email + 4-digit PIN (PIN made from an emailed link when a project starts; Forgot PIN emails a new link)
//  - /api/portal/*               the customer's own space: profile, project folders, messages with MUIR Tech
//  - /api/admin/*                David's view: every customer, project and message; add projects; reply
// Data lives in the D1 database bound as DB (tables are created on first use).
// Settings (Cloudflare > Worker > Settings > Variables and secrets), each optional; a feature switches on when its keys are set:
//   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET                         Continue with Google
//   APPLE_SERVICE_ID, APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY  Continue with Apple
//   RESEND_API_KEY  (or an EMAIL send binding)                     sign-in codes + "you have a new message" emails
//   TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM                          text messages
//   OWNER_EMAIL (default dave@muirtechco.com), OWNER_PHONE         where new-message alerts go
//   OWNER_EMAILS  extra sign-in emails that open the admin view (dmuirw@gmail.com and dave@muirtechco.com always do)

const LANGS = { es: 'spanish', pt: 'portuguese' };
const DAYS = 60, CODE_MIN = 15;
const OWNERS = ['dmuirw@gmail.com', 'dave@muirtechco.com'];
const FROM = 'MUIR Tech <hello@muirtech.net>';

// ---------- helpers ----------
const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });
const bad = (m, s = 400) => json({ ok: false, error: m }, s);
const okEmail = (e) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(e || '');
const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').trim().slice(0, n);
const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function token(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return b64u(a); }
function six() { const a = new Uint32Array(1); crypto.getRandomValues(a); return String(a[0] % 1000000).padStart(6, '0'); }
async function sha(s) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
function b64u(bytes) { let s = ''; bytes.forEach((b) => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function unb64u(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); }
const jwtPayload = (j) => { try { return JSON.parse(new TextDecoder().decode(unb64u(String(j).split('.')[1]))); } catch { return null; } };
const safeRet = (r) => { r = String(r || '/account'); return /^\/[^/\\]/.test(r) || r === '/' ? r.slice(0, 300) : '/account'; };
const ipOf = (req) => req.headers.get('cf-connecting-ip') || '0';
const cookie = (req, name) => { const m = (req.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([A-Za-z0-9._~-]+)')); return m ? m[1] : ''; };
const setSession = (s) => `mt_session=${s}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
const googleOn = (env) => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
const appleOn = (env) => !!(env.APPLE_SERVICE_ID && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY);
const emailOn = (env) => !!(env.RESEND_API_KEY || env.EMAIL);
const textOn = (env) => !!(env.TWILIO_SID && env.TWILIO_TOKEN && env.TWILIO_FROM);
const owners = (env) => OWNERS.concat(String(env.OWNER_EMAILS || '').toLowerCase().split(/[\s,]+/).filter(Boolean));

let ready = false;
async function ensure(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS users (email TEXT PRIMARY KEY, name TEXT, phone TEXT, notify TEXT DEFAULT \'email\', address TEXT, created INTEGER, last_in INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS sessions (h TEXT PRIMARY KEY, email TEXT, created INTEGER, exp INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS codes (email TEXT PRIMARY KEY, h TEXT, exp INTEGER, tries INTEGER DEFAULT 0, ret TEXT)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS sends (email TEXT, ip TEXT, t INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS projects (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT, title TEXT, kind TEXT, status TEXT DEFAULT \'New request\', details TEXT, created INTEGER, updated INTEGER)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS projects_email ON projects (email)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT, project_id INTEGER, sender TEXT, body TEXT, created INTEGER, seen_customer INTEGER DEFAULT 0, seen_muir INTEGER DEFAULT 0)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS messages_email ON messages (email)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS timers (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER, plan_min INTEGER, started INTEGER, stopped INTEGER, start_by TEXT, stop_by TEXT)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS timers_project ON timers (project_id)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS pins (email TEXT PRIMARY KEY, salt TEXT, h TEXT, tries INTEGER DEFAULT 0, lock INTEGER DEFAULT 0, set_at INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS pinlinks (h TEXT PRIMARY KEY, email TEXT, exp INTEGER)'),
  ]);
  ready = true;
}
async function userOf(env, req) {
  const s = cookie(req, 'mt_session'); if (s.length < 30) return null;
  await ensure(env);
  const r = await env.DB.prepare('SELECT email FROM sessions WHERE h=? AND exp>?').bind(await sha('s|' + s), Date.now()).first();
  return r ? r.email : null;
}

// ---------- sending ----------
async function sendEmail(env, to, subject, text, html, attachments) {
  try {
    if (env.RESEND_API_KEY) {
      const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
        body: JSON.stringify(Object.assign({ from: env.EMAIL_FROM || FROM, to: [to], subject, text, html }, attachments && attachments.length ? { attachments } : {})) });
      return r.ok;
    }
    if (env.EMAIL && env.EMAIL.send) { await env.EMAIL.send({ to, from: { email: 'hello@muirtech.net', name: 'MUIR Tech' }, replyTo: 'dave@muirtechco.com', subject, text, html }); return true; }
  } catch (e) { console.log('email failed', e && (e.code || e.message)); }
  return false;
}
async function sendText(env, to, body) {
  if (!textOn(env) || !to) return false;
  const num = String(to).replace(/[^\d+]/g, ''); const e164 = num.startsWith('+') ? num : '+1' + num.replace(/^1/, '');
  try {
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_SID}/Messages.json`, { method: 'POST',
      headers: { authorization: 'Basic ' + btoa(env.TWILIO_SID + ':' + env.TWILIO_TOKEN), 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ To: e164, From: env.TWILIO_FROM, Body: body.slice(0, 600) }) });
    return r.ok;
  } catch (e) { return false; }
}
async function alertOwner(env, subject, text) {
  const to = env.OWNER_EMAIL || 'dave@muirtechco.com';
  await Promise.all([env.DB ? pushTo(env, owners(env), 'MUIR Tech', subject, '/admin') : null, sendEmail(env, to, subject, text, '<pre style="font:15px/1.5 system-ui,sans-serif;white-space:pre-wrap">' + esc(text) + '</pre>'),
    env.OWNER_PHONE ? sendText(env, env.OWNER_PHONE, 'MUIR Tech: ' + text.slice(0, 300)) : null]);
}

// ---------- 4-digit PIN (David 12-02-2026): emailed link -> customer makes a PIN; can reset by email ----------
const PIN_LINK_DAYS = 3, PIN_TRIES = 5, PIN_LOCK_MIN = 15;
const realEmail = (e) => okEmail(e) && !/@no-email\.muirtech\.net$/.test(e);
async function pinHash(pin, salt) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('mtpin|' + salt), iterations: 100000 }, k, 256);
  return b64u(new Uint8Array(b));
}
async function sendPinLink(env, email, reset) {
  if (!realEmail(email) || !emailOn(env)) return false;
  await ensure(env);
  const t = token(24), now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM pinlinks WHERE exp<? OR email=?').bind(now, email),
    env.DB.prepare('INSERT INTO pinlinks (h, email, exp) VALUES (?,?,?)').bind(await sha('pl|' + t), email, now + PIN_LINK_DAYS * 86400e3),
  ]);
  const link = 'https://muirtechco.com/api/auth/pinlink?t=' + t;
  const subj = reset ? 'Reset your MUIR Tech PIN' : 'Your MUIR Tech project has started';
  const lead = reset ? 'Tap the button below to make a new 4-digit PIN.' : 'Your project with MUIR Tech has started. Tap the button below to make your own 4-digit PIN. You will use it with your email to see your project and message us.';
  return sendEmail(env, email, subj,
    `${lead}\n\n${link}\n\nThis link works for ${PIN_LINK_DAYS} days. If you did not expect this, you can ignore it.\n\nMUIR Tech · muirtechco.com`,
    `<div style="font:17px/1.5 system-ui,sans-serif;max-width:520px"><p>${lead}</p><p><a href="${link}" style="display:inline-block;background:#C4AE74;color:#111418;font-weight:700;padding:14px 22px;border-radius:6px;text-decoration:none">Make my PIN</a></p><p style="color:#666;font-size:13px">This link works for ${PIN_LINK_DAYS} days. If you did not expect this, you can ignore it. · muirtechco.com</p></div>`);
}

// ---------- sign-in ----------
async function finish(env, email, ret, asJson) {
  email = String(email || '').toLowerCase().trim();
  if (!okEmail(email)) return asJson ? bad('That email does not look right.') : back(ret, 'noemail');
  await ensure(env);
  const now = Date.now(), s = token(32);
  const isNew = !(await env.DB.prepare('SELECT 1 FROM users WHERE email=?').bind(email).first());
  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO users (email, created, last_in, notify) VALUES (?,?,?,\'email\')').bind(email, now, now),
    env.DB.prepare('UPDATE users SET last_in=? WHERE email=?').bind(now, email),
    env.DB.prepare('INSERT INTO sessions (h, email, created, exp) VALUES (?,?,?,?)').bind(await sha('s|' + s), email, now, now + DAYS * 86400e3),
    env.DB.prepare('DELETE FROM sessions WHERE exp<?').bind(now),
    env.DB.prepare('DELETE FROM codes WHERE email=?').bind(email),
  ]);
  if (isNew) await alertOwner(env, 'New MUIR Tech customer account', 'New customer account: ' + email);
  const go = owners(env).includes(email) && /^\/account/.test(safeRet(ret)) ? '/admin' : safeRet(ret) + (isNew ? (safeRet(ret).includes('?') ? '&' : '?') + 'welcome=1' : '');
  if (asJson) return json({ ok: true, go }, 200, { 'set-cookie': setSession(s) });
  const h = new Headers({ location: go, 'cache-control': 'no-store' });
  h.append('set-cookie', setSession(s)); h.append('set-cookie', 'mt_oauth=; Path=/api/auth; Max-Age=0; HttpOnly; Secure; SameSite=None');
  return new Response(null, { status: 303, headers: h });
}
function back(ret, err) {
  const u = safeRet(ret);
  return new Response(null, { status: 303, headers: { location: u + (u.includes('?') ? '&' : '?') + 'signin=' + encodeURIComponent(err), 'cache-control': 'no-store', 'set-cookie': 'mt_oauth=; Path=/api/auth; Max-Age=0; HttpOnly; Secure; SameSite=None' } });
}
const makeState = (ret) => token(16) + '.' + b64u(new TextEncoder().encode(safeRet(ret)));
const retOf = (st) => { try { return safeRet(new TextDecoder().decode(unb64u(String(st).split('.')[1] || ''))); } catch { return '/account'; } };
const stateCookie = (v) => `mt_oauth=${v}; Path=/api/auth; Max-Age=600; HttpOnly; Secure; SameSite=None`;
async function appleSecret(env) {
  const pem = String(env.APPLE_PRIVATE_KEY).replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const enc = (o) => b64u(new TextEncoder().encode(JSON.stringify(o))); const now = Math.floor(Date.now() / 1000);
  const head = enc({ alg: 'ES256', kid: env.APPLE_KEY_ID }), body = enc({ iss: env.APPLE_TEAM_ID, iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: env.APPLE_SERVICE_ID });
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(head + '.' + body)));
  return head + '.' + body + '.' + b64u(sig);
}

async function auth(path, req, env, url) {
  if (path === '/api/auth/me') {
    const email = await userOf(env, req);
    const hasPin = email ? !!(await env.DB.prepare('SELECT 1 FROM pins WHERE email=?').bind(email).first()) : false;
    return json({ ok: true, email, hasPin, owner: !!email && owners(env).includes(email), google: googleOn(env), apple: appleOn(env), emailCode: emailOn(env) });
  }
  if (path === '/api/auth/pinlink') {
    await ensure(env);
    const t = url.searchParams.get('t') || '', h = await sha('pl|' + t);
    const r = await env.DB.prepare('SELECT email, exp FROM pinlinks WHERE h=?').bind(h).first();
    if (!r || r.exp < Date.now()) return back('/account', 'pinlink');
    await env.DB.prepare('DELETE FROM pinlinks WHERE h=?').bind(h).run();
    return finish(env, r.email, '/account?setpin=1', false);
  }
  if (path === '/api/auth/pin' && req.method === 'POST') {
    let d; try { d = await req.json(); } catch { return bad('Bad request'); }
    const email = String(d.email || '').trim().toLowerCase(), pin = String(d.pin || '').replace(/\D/g, '');
    if (!okEmail(email) || pin.length !== 4) return bad('Type your email and your 4-digit PIN.');
    await ensure(env);
    const now = Date.now(), ih = await sha('ip|' + ipOf(req));
    const c = await env.DB.prepare("SELECT COUNT(*) n FROM sends WHERE email='pinfail' AND ip=? AND t>?").bind(ih, now - 3600e3).first();
    if ((c.n || 0) >= 20) return bad('Too many tries. Please wait a while, or use Forgot PIN.', 429);
    const r = await env.DB.prepare('SELECT salt, h, tries, lock FROM pins WHERE email=?').bind(email).first();
    if (r && r.lock > now) return bad('Too many wrong tries. Wait ' + Math.ceil((r.lock - now) / 60000) + ' minutes, or tap Forgot PIN.', 429);
    if (!r || r.h !== await pinHash(pin, r.salt)) {
      await env.DB.prepare("INSERT INTO sends (email, ip, t) VALUES ('pinfail', ?, ?)").bind(ih, now).run();
      if (r) { const n = (r.tries || 0) + 1; await env.DB.prepare('UPDATE pins SET tries=?, lock=? WHERE email=?').bind(n >= PIN_TRIES ? 0 : n, n >= PIN_TRIES ? now + PIN_LOCK_MIN * 60e3 : 0, email).run(); }
      return bad(r ? 'That PIN is not right. Try again, or tap Forgot PIN.' : 'No PIN is set up for that email yet. Tap Forgot PIN to make one.');
    }
    await env.DB.prepare('UPDATE pins SET tries=0, lock=0 WHERE email=?').bind(email).run();
    return finish(env, email, d.ret, true);
  }
  if (path === '/api/auth/pin/set' && req.method === 'POST') {
    const email = await userOf(env, req); if (!email) return bad('Please sign in first.', 401);
    let d; try { d = await req.json(); } catch { return bad('Bad request'); }
    const pin = String(d.pin || '').replace(/\D/g, '');
    if (pin.length !== 4) return bad('Your PIN needs to be 4 numbers.');
    if (/^(\d)\1{3}$/.test(pin) || ['1234', '4321', '0123', '9876'].includes(pin)) return bad('That PIN is too easy to guess. Please pick another.');
    const salt = token(16);
    await env.DB.prepare('INSERT OR REPLACE INTO pins (email, salt, h, tries, lock, set_at) VALUES (?,?,?,0,0,?)').bind(email, salt, await pinHash(pin, salt), Date.now()).run();
    return json({ ok: true });
  }
  if (path === '/api/auth/pin/forgot' && req.method === 'POST') {
    let d; try { d = await req.json(); } catch { return bad('Bad request'); }
    const email = String(d.email || '').trim().toLowerCase();
    if (!okEmail(email)) return bad('Please type a full email address.');
    await ensure(env);
    const now = Date.now(), ih = await sha('ip|' + ipOf(req));
    const c = await env.DB.prepare('SELECT SUM(email=?) e, SUM(ip=?) i FROM sends WHERE t>?').bind(email, ih, now - 3600e3).first();
    if ((c.e || 0) >= 5 || (c.i || 0) >= 20) return bad('Too many emails asked for. Please wait a little and try again.', 429);
    await env.DB.prepare('INSERT INTO sends (email, ip, t) VALUES (?,?,?)').bind(email, ih, now).run();
    const known = await env.DB.prepare('SELECT 1 FROM users WHERE email=?').bind(email).first();
    if (known) await sendPinLink(env, email, true);
    return json({ ok: true });
  }
  if (path === '/api/auth/out' && req.method === 'POST') {
    const s = cookie(req, 'mt_session'); if (s) { await ensure(env); await env.DB.prepare('DELETE FROM sessions WHERE h=?').bind(await sha('s|' + s)).run(); }
    return json({ ok: true }, 200, { 'set-cookie': 'mt_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax' });
  }
  if (path === '/api/auth/start' && req.method === 'POST') {
    let d; try { d = await req.json(); } catch { return bad('Bad request'); }
    const email = String(d.email || '').trim().toLowerCase();
    if (!okEmail(email)) return bad('Please type a full email address.');
    if (!emailOn(env)) return bad('Email codes are not switched on yet. Please use Google or Apple.', 503);
    await ensure(env);
    const now = Date.now(), ih = await sha('ip|' + ipOf(req));
    const c = await env.DB.prepare('SELECT SUM(email=?) e, SUM(ip=?) i FROM sends WHERE t>?').bind(email, ih, now - 3600e3).first();
    if ((c.e || 0) >= 5 || (c.i || 0) >= 20) return bad('Too many codes asked for. Please wait a little and try again.', 429);
    const code = six();
    await env.DB.batch([
      env.DB.prepare('INSERT INTO sends (email, ip, t) VALUES (?,?,?)').bind(email, ih, now),
      env.DB.prepare('DELETE FROM sends WHERE t<?').bind(now - 86400e3),
      env.DB.prepare('INSERT OR REPLACE INTO codes (email, h, exp, tries, ret) VALUES (?,?,?,0,?)').bind(email, await sha('c|' + email + '|' + code), now + CODE_MIN * 60e3, safeRet(d.ret)),
    ]);
    const okSend = await sendEmail(env, email, 'Your MUIR Tech code: ' + code,
      `Your MUIR Tech sign-in code is ${code}\n\nType it on the sign-in page. It works for ${CODE_MIN} minutes.\nIf you did not ask for this, you can ignore this email.\n\nMUIR Tech · muirtechco.com`,
      `<div style="font:16px/1.5 system-ui,sans-serif"><p>Your MUIR Tech sign-in code:</p><p style="font:700 34px/1 monospace;letter-spacing:6px">${code}</p><p>Type it on the sign-in page. It works for ${CODE_MIN} minutes.</p><p style="color:#666;font-size:13px">If you did not ask for this, you can ignore this email. · muirtechco.com</p></div>`);
    if (!okSend) return bad('We could not send the email just now. Please try Google or Apple.', 502);
    return json({ ok: true });
  }
  if (path === '/api/auth/code' && req.method === 'POST') {
    let d; try { d = await req.json(); } catch { return bad('Bad request'); }
    const email = String(d.email || '').trim().toLowerCase(), code = String(d.code || '').replace(/\D/g, '');
    if (!okEmail(email) || code.length !== 6) return bad('Type the 6-digit code from the email.');
    await ensure(env);
    const r = await env.DB.prepare('SELECT h, exp, tries, ret FROM codes WHERE email=?').bind(email).first();
    if (!r || r.exp < Date.now() || r.tries >= 5) return bad('That code has expired. Ask for a new one.', 410);
    if (r.h !== await sha('c|' + email + '|' + code)) { await env.DB.prepare('UPDATE codes SET tries=tries+1 WHERE email=?').bind(email).run(); return bad('That code is not right. Check the email and try again.'); }
    return finish(env, email, r.ret, true);
  }
  if (path === '/api/auth/google/start') {
    const ret = url.searchParams.get('ret') || '/account'; if (!googleOn(env)) return back(ret, 'google-off');
    const state = makeState(ret);
    const q = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: url.origin + '/api/auth/google/callback', response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account' });
    return new Response(null, { status: 302, headers: { location: 'https://accounts.google.com/o/oauth2/v2/auth?' + q, 'set-cookie': stateCookie(state), 'cache-control': 'no-store' } });
  }
  if (path === '/api/auth/google/callback') {
    const state = url.searchParams.get('state') || '', code = url.searchParams.get('code') || '', ret = retOf(state);
    if (!googleOn(env)) return back(ret, 'google-off');
    if (!state || state !== cookie(req, 'mt_oauth')) return back(ret, 'expired');
    if (!code) return back(ret, 'cancelled');
    const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: url.origin + '/api/auth/google/callback', grant_type: 'authorization_code' }) }).catch(() => null);
    if (!r || !r.ok) return back(ret, 'failed');
    const p = jwtPayload((await r.json().catch(() => ({}))).id_token);
    if (!p || p.aud !== env.GOOGLE_CLIENT_ID || !p.email || p.email_verified === false) return back(ret, 'failed');
    const resp = await finish(env, p.email, ret);
    if (p.name) { try { await env.DB.prepare("UPDATE users SET name=? WHERE email=? AND (name IS NULL OR name='')").bind(clean(p.name, 80), p.email.toLowerCase()).run(); } catch (e) {} }
    return resp;
  }
  if (path === '/api/auth/apple/start') {
    const ret = url.searchParams.get('ret') || '/account'; if (!appleOn(env)) return back(ret, 'apple-off');
    const state = makeState(ret);
    const q = new URLSearchParams({ client_id: env.APPLE_SERVICE_ID, redirect_uri: url.origin + '/api/auth/apple/callback', response_type: 'code', response_mode: 'form_post', scope: 'name email', state });
    return new Response(null, { status: 302, headers: { location: 'https://appleid.apple.com/auth/authorize?' + q, 'set-cookie': stateCookie(state), 'cache-control': 'no-store' } });
  }
  if (path === '/api/auth/apple/callback' && req.method === 'POST') {
    const f = await req.formData().catch(() => null); const state = f ? String(f.get('state') || '') : '', code = f ? String(f.get('code') || '') : '', ret = retOf(state);
    if (!appleOn(env)) return back(ret, 'apple-off');
    if (!state || state !== cookie(req, 'mt_oauth')) return back(ret, 'expired');
    if (!code) return back(ret, 'cancelled');
    const r = await fetch('https://appleid.apple.com/auth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: env.APPLE_SERVICE_ID, client_secret: await appleSecret(env), code, grant_type: 'authorization_code', redirect_uri: url.origin + '/api/auth/apple/callback' }) }).catch(() => null);
    if (!r || !r.ok) return back(ret, 'failed');
    const p = jwtPayload((await r.json().catch(() => ({}))).id_token);
    if (!p || p.aud !== env.APPLE_SERVICE_ID || !p.email) return back(ret, 'failed');
    const resp = await finish(env, p.email, ret);
    try { const u = JSON.parse(String(f.get('user') || 'null')); const nm = u && u.name ? [u.name.firstName, u.name.lastName].filter(Boolean).join(' ') : ''; if (nm) await env.DB.prepare("UPDATE users SET name=? WHERE email=? AND (name IS NULL OR name='')").bind(clean(nm, 80), p.email.toLowerCase()).run(); } catch (e) {}
    return resp;
  }
  return bad('Not found', 404);
}

// ---------- the customer's own space ----------
const KINDS = ['Remote help', 'Computer repair', 'Upgrade or new build', 'Wi-Fi or network', 'Printer or devices', 'Audio or studio setup', 'Website', 'Logo', 'Security cameras', 'AI coaching', 'Shipping', 'Printing', 'Something else'];
async function notifyCustomer(env, email, text, projectTitle) {
  const u = await env.DB.prepare('SELECT phone, notify FROM users WHERE email=?').bind(email).first() || {};
  const where = projectTitle ? ' about "' + projectTitle + '"' : '';
  const link = 'https://muirtechco.com/account';
  const tasks = [];
  const noEmail = /@no-email\.muirtech\.net$/.test(email);
  if (u.notify !== 'text' && !noEmail) tasks.push(sendEmail(env, email, 'New message from MUIR Tech' + where, `MUIR Tech sent you a message${where}:\n\n${text}\n\nSee it and reply: ${link}`,
    `<div style="font:16px/1.5 system-ui,sans-serif"><p>MUIR Tech sent you a message${esc(where)}:</p><blockquote style="border-left:3px solid #C3AF75;margin:0;padding:6px 12px">${esc(text).replace(/\n/g, '<br>')}</blockquote><p><a href="${link}">See it and reply</a></p></div>`));
  if ((u.notify === 'text' || u.notify === 'both' || noEmail) && u.phone) tasks.push(sendText(env, u.phone, 'MUIR Tech' + where + ': ' + text.slice(0, 400) + ' — reply at muirtechco.com/account'));
  tasks.push(pushTo(env, [email], 'MUIR Tech' + where, text, '/account'));
  await Promise.all(tasks);
}
async function stripeHook(req, env) {
  if (req.method !== 'POST' || !env.STRIPE_WEBHOOK_SECRET || !env.DB) return new Response('not set up', { status: 400 });
  const body = await req.text(), sig = req.headers.get('stripe-signature') || '';
  const parts = Object.fromEntries(sig.split(',').map((x) => x.split('=')).filter((x) => x.length === 2).map(([k, v]) => [k, v]));
  const v1s = sig.split(',').filter((x) => x.startsWith('v1=')).map((x) => x.slice(3));
  if (!parts.t || !v1s.length || Math.abs(Date.now() / 1000 - Number(parts.t)) > 600) return new Response('bad signature', { status: 400 });
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.STRIPE_WEBHOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = [...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(parts.t + '.' + body)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (!v1s.includes(mac)) return new Response('bad signature', { status: 400 });
  let ev; try { ev = JSON.parse(body); } catch { return new Response('bad body', { status: 400 }); }
  const o = ev && ev.data && ev.data.object || {};
  if (ev.type === 'checkout.session.completed' && o.payment_status === 'paid' && o.metadata && o.metadata.project_id) {
    await qensure(env); const pid = Number(o.metadata.project_id);
    const p = await env.DB.prepare('SELECT title, email FROM projects WHERE id=?').bind(pid).first();
    await env.DB.prepare("UPDATE quotes SET status='paid', updated=? WHERE project_id=?").bind(Date.now(), pid).run();
    const amt = '$' + ((o.amount_total || 0) / 100).toFixed(2);
    await alertOwner(env, 'Bill paid: ' + pnum(pid) + (p ? ' ' + p.title : ''), (p ? p.email : 'A customer') + ' paid ' + amt + ' by card for ' + pnum(pid) + (p ? ' "' + p.title + '"' : '') + '.\n\nhttps://muirtechco.com/admin');
    if (p) await notifyCustomer(env, p.email, 'Payment received for ' + pnum(pid) + ': ' + amt + '. Thank you!', p.title).catch(() => {});
  }
  return new Response('ok');
}
async function portal(path, req, env) {
  const email = await userOf(env, req);
  if (!email) return bad('Please sign in first.', 401);
  if (path === '/api/portal' && req.method === 'GET') {
    const u = await env.DB.prepare('SELECT email, name, phone, notify, address, created FROM users WHERE email=?').bind(email).first();
    const projects = (await env.DB.prepare('SELECT id, title, kind, status, details, created, updated FROM projects WHERE email=? ORDER BY updated DESC').bind(email).all()).results;
    const messages = (await env.DB.prepare('SELECT id, project_id, sender, body, created, seen_customer FROM messages WHERE email=? ORDER BY id').bind(email).all()).results;
    await env.DB.prepare("UPDATE messages SET seen_customer=1 WHERE email=? AND sender='muir' AND seen_customer=0").bind(email).run();
    await qensure(env);
    const quotes = (await env.DB.prepare("SELECT q.project_id, q.lines, q.status, q.notes, q.updated FROM quotes q JOIN projects p ON p.id=q.project_id WHERE p.email=? AND q.status!='draft'").bind(email).all()).results;
    const timers = (await env.DB.prepare('SELECT t.id, t.project_id, t.plan_min, t.started, t.stopped, t.start_by, t.stop_by FROM timers t JOIN projects p ON p.id=t.project_id WHERE p.email=? ORDER BY t.id').bind(email).all()).results;
    return json({ ok: true, user: u, projects, messages, quotes, timers, now: Date.now(), kinds: KINDS, textOn: textOn(env), owner: owners(env).includes(email) });
  }
  let d; try { d = await req.json(); } catch { return bad('Bad request'); }
  if (path === '/api/portal/delete') {
    if (d.confirm !== 'DELETE') return bad('Type DELETE to confirm.');
    if (owners(env).includes(email)) return bad('The owner account cannot be deleted here.');
    await qensure(env); const gone = 'deleted-' + (await sha('del|' + email + Date.now())).slice(0, 16) + '@deleted.muirtech.net';
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE email=?').bind(email),
      env.DB.prepare('DELETE FROM devices WHERE email=?').bind(email),
      env.DB.prepare('DELETE FROM messages WHERE email=?').bind(email),
      env.DB.prepare('DELETE FROM photos WHERE project_id IN (SELECT id FROM projects WHERE email=?)').bind(email),
      env.DB.prepare("UPDATE projects SET email=?, details='', extra=NULL WHERE email=?").bind(gone, email),
      env.DB.prepare('DELETE FROM users WHERE email=?').bind(email),
    ]);
    await alertOwner(env, 'A customer deleted their account', 'A customer deleted their MUIR Tech account in the app or on the website. Their messages, photos and contact details were removed; job numbers and bills stay for your records without their name.');
    return new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json', 'set-cookie': 'mt_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax' } });
  }
  if (path === '/api/portal/profile') {
    const notify = ['email', 'text', 'both'].includes(d.notify) ? d.notify : 'email';
    const phone = clean(d.phone, 30);
    if (notify !== 'email' && phone.replace(/\D/g, '').length < 10) return bad('Please add a cell phone number for texts.');
    await env.DB.prepare('UPDATE users SET name=?, phone=?, notify=?, address=? WHERE email=?').bind(clean(d.name, 80), phone, notify, clean(d.address, 200), email).run();
    return json({ ok: true });
  }
  if (path === '/api/portal/project') {
    const title = clean(d.title, 100), details = clean(d.details, 4000), kind = KINDS.includes(d.kind) ? d.kind : 'Something else';
    if (title.length < 3) return bad('Please give the job a short name, like "Laptop won\'t start".');
    const now = Date.now();
    const r = await env.DB.prepare('INSERT INTO projects (email, title, kind, status, details, created, updated) VALUES (?,?,?,?,?,?,?)').bind(email, title, kind, 'New request', details, now, now).run();
    await alertOwner(env, 'New MUIR Tech job request: ' + title, `${email} started a new job.\n\n${kind}: ${title}\n\n${details}\n\nOpen: https://muirtechco.com/admin`);
    return json({ ok: true, id: r.meta && r.meta.last_row_id });
  }
  if (path === '/api/portal/approve') {
    await qensure(env); const pid = Number(d.projectId);
    const q = await env.DB.prepare("SELECT q.status, p.title FROM quotes q JOIN projects p ON p.id=q.project_id WHERE q.project_id=? AND p.email=?").bind(pid, email).first();
    if (!q || q.status !== 'sent') return bad('That quote cannot be approved right now.');
    await env.DB.prepare("UPDATE quotes SET status='approved', updated=? WHERE project_id=?").bind(Date.now(), pid).run();
    await alertOwner(env, 'Quote approved: ' + pnum(pid) + ' ' + q.title, email + ' approved quote ' + pnum(pid) + ' for "' + q.title + '".\n\nhttps://muirtechco.com/admin');
    return json({ ok: true });
  }
  if (path === '/api/portal/checkout') {
    await qensure(env); const pid = Number(d.projectId);
    const q = await env.DB.prepare("SELECT q.lines, q.status, p.title FROM quotes q JOIN projects p ON p.id=q.project_id WHERE q.project_id=? AND p.email=?").bind(pid, email).first();
    if (!q || !['invoiced', 'approved'].includes(q.status)) return bad('This bill is not ready to pay yet.');
    let lines = []; try { lines = JSON.parse(q.lines || '[]'); } catch {}
    const cents = Math.round(totals(lines).t * 100);
    if (!(cents >= 50)) return bad('This bill has no amount yet.');
    if (!env.STRIPE_SECRET_KEY) return json({ ok: false, fallback: true });
    const f = new URLSearchParams({ mode: 'payment', 'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'usd', 'line_items[0][price_data][unit_amount]': String(cents), 'line_items[0][price_data][product_data][name]': 'MUIR TECH bill ' + pnum(pid) + ' - ' + String(q.title || '').slice(0, 80), client_reference_id: pnum(pid), 'metadata[project_id]': String(pid), 'payment_intent_data[metadata][project_id]': String(pid), customer_email: email, success_url: 'https://muirtechco.com/account?paid=1#job-' + pid, cancel_url: 'https://muirtechco.com/account#job-' + pid });
    const r = await fetch('https://api.stripe.com/v1/checkout/sessions', { method: 'POST', headers: { authorization: 'Bearer ' + env.STRIPE_SECRET_KEY, 'content-type': 'application/x-www-form-urlencoded' }, body: f }).catch(() => null);
    const s = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok || !s.url) return json({ ok: false, fallback: true });
    return json({ ok: true, url: s.url });
  }
  if (path === '/api/portal/timer') {
    const pid = Number(d.projectId); const p = await env.DB.prepare('SELECT id FROM projects WHERE id=? AND email=?').bind(pid, email).first();
    if (!p) return bad('That job was not found.', 404);
    return timerAct(env, pid, d.action, d.plan, 'customer');
  }
  if (path === '/api/portal/message') {
    const body = clean(d.body, 4000); if (!body) return bad('Please type a message.');
    let pid = d.projectId ? Number(d.projectId) : null, title = '';
    if (pid) { const p = await env.DB.prepare('SELECT title FROM projects WHERE id=? AND email=?').bind(pid, email).first(); if (!p) return bad('That job was not found.', 404); title = p.title; }
    const now = Date.now();
    await env.DB.prepare('INSERT INTO messages (email, project_id, sender, body, created, seen_customer, seen_muir) VALUES (?,?,?,?,?,1,0)').bind(email, pid, 'customer', body, now).run();
    if (pid) await env.DB.prepare('UPDATE projects SET updated=? WHERE id=?').bind(now, pid).run();
    const u = await env.DB.prepare('SELECT name, phone FROM users WHERE email=?').bind(email).first() || {};
    await alertOwner(env, 'New message from ' + (u.name || email) + (title ? ' about ' + title : ''), `${u.name || ''} <${email}>${u.phone ? ' ' + u.phone : ''}${title ? '\nJob: ' + title : ''}\n\n${body}\n\nReply: https://muirtechco.com/admin`);
    return json({ ok: true });
  }
  return bad('Not found', 404);
}

// ---------- quotes, price book, admin password, QuickBooks export (11-27-2026) ----------
const pnum = (id) => 'MT-' + (1000 + Number(id));
const money = (v) => { const n = Math.round(parseFloat(String(v).replace(/[^0-9.\-]/g, '')) * 100) / 100; return isFinite(n) ? n : 0; };
const QSTAT = ['draft', 'sent', 'approved', 'invoiced', 'paid'];
const PB_DEFAULT = [
  // Security cameras
  { key: 'cam-kit', group: 'Security cameras', desc: 'Ring camera kit', m: 125, l: 0 },
  { key: 'cam-base', group: 'Security cameras', desc: 'Alarm base station / hub', m: 225, l: 0 },
  { key: 'cam-labor', group: 'Security cameras', desc: 'Camera install labor', m: 0, l: 175 },
  { key: 'cam-out', group: 'Security cameras', desc: 'Install outdoor camera(s)', m: 0, l: 0 },
  { key: 'cam-in', group: 'Security cameras', desc: 'Install indoor camera(s)', m: 0, l: 0 },
  { key: 'cam-door', group: 'Security cameras', desc: 'Install video doorbell', m: 0, l: 0 },
  { key: 'cam-flood', group: 'Security cameras', desc: 'Install floodlight camera', m: 0, l: 0 },
  { key: 'cam-alarm', group: 'Security cameras', desc: 'Alarm hub, keypad and door/window sensors', m: 0, l: 0 },
  { key: 'cam-mon', group: 'Security cameras', desc: 'Set up 24/7 monitoring plan', m: 0, l: 0 },
  { key: 'cam-wifi', group: 'Security cameras', desc: 'Extend Wi-Fi to reach cameras', m: 0, l: 0 },
  { key: 'cam-app', group: 'Security cameras', desc: 'Phone app setup and walkthrough', m: 0, l: 0 },
  // Logos
  { key: 'logo-1', group: 'Logos', desc: 'Logo Fix (redraw and clean up current logo)', m: 0, l: 299 },
  { key: 'logo-2', group: 'Logos', desc: 'Custom Logo (3 ideas, 3 rounds of changes)', m: 0, l: 699 },
  { key: 'logo-3', group: 'Logos', desc: 'Brand Kit (logo, cards, social, email signature, brand guide)', m: 0, l: 1299 },
  // Websites
  { key: 'web-1', group: 'Websites', desc: 'Website Level 1: Refresh', m: 0, l: 0 },
  { key: 'web-2', group: 'Websites', desc: 'Website Level 2: Tailored', m: 0, l: 0 },
  { key: 'web-3', group: 'Websites', desc: 'Website Level 3: Custom', m: 0, l: 0 },
  { key: 'web-4', group: 'Websites', desc: 'Website Level 4: Signature', m: 0, l: 0 },
  { key: 'web-page', group: 'Websites', desc: 'Extra page', m: 0, l: 0 },
  { key: 'web-domain', group: 'Websites', desc: 'Domain, hosting and email setup', m: 0, l: 0 },
  { key: 'web-feat', group: 'Websites', desc: 'Feature', m: 0, l: 0 },
  // Printing (12-15-2026: every new print job has a one-time $35 setup fee)
  { key: 'print-setup', group: 'Printing', desc: 'One-time setup fee (new print job)', m: 0, l: 35 },
  // General
  { key: 'gen-visit', group: 'General', desc: 'Service visit', m: 0, l: 0 },
  { key: 'gen-hour', group: 'General', desc: 'Labor (per hour)', m: 0, l: 0 },
];
async function getSet(env, k) { const r = await env.DB.prepare('SELECT v FROM settings WHERE k=?').bind(k).first(); return r ? r.v : null; }
async function putSet(env, k, v) { await env.DB.prepare('INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k, v).run(); }
async function catalog(env) { const v = await getSet(env, 'catalog'); try { const a = JSON.parse(v); if (Array.isArray(a) && a.length) return a; } catch {} return CATALOG_DEFAULT; }
function cleanCat(a, depth, box) {
  return (Array.isArray(a) ? a : []).slice(0, 400).map((n) => {
    if (!n || box.n++ > 6000) return null;
    const name = clean(n.n, 120); if (!name) return null;
    return { n: name, f: depth < 7 ? cleanCat(n.f, depth + 1, box) : [], i: (Array.isArray(n.i) ? n.i : []).slice(0, 600).map((x) => (box.n++, { n: clean(x && x.n, 200), m: money(x && x.m), l: money(x && x.l) })).filter((x) => x.n) };
  }).filter(Boolean);
}
async function pricebook(env) { const v = await getSet(env, 'pricebook'); try { const a = JSON.parse(v); if (Array.isArray(a) && a.length) return a; } catch {} return PB_DEFAULT; }
const ADMIN_SEED = { v: '1', pw: 'seed1:0474a7f04aa063d8071c0ec58252995127ae3dd7f0ab13e339816b3db2a57cb0' };
let qready = false;
async function qensure(env) {
  await ensure(env); if (qready) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS quotes (project_id INTEGER PRIMARY KEY, lines TEXT, status TEXT DEFAULT \'draft\', notes TEXT, updated INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS admin_sessions (h TEXT PRIMARY KEY, exp INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS admin_tries (ip TEXT, t INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS photos (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER, data TEXT, created INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS bookings (slot TEXT PRIMARY KEY, project_id INTEGER, mode TEXT, created INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS print_orders (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER, od_id TEXT, lines TEXT, ship TEXT, sent INTEGER, by TEXT)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS devices (token TEXT PRIMARY KEY, email TEXT, platform TEXT, created INTEGER, updated INTEGER)'),
  ]);
  try { await env.DB.prepare('ALTER TABLE projects ADD COLUMN extra TEXT').run(); } catch {}
  // Starting owner password, set by Claude at David's request. To reset it for him, change ADMIN_SEED (new version + salt:hash).
  if ((await getSet(env, 'admin_seed')) !== ADMIN_SEED.v) { await putSet(env, 'admin_pw', ADMIN_SEED.pw); await putSet(env, 'admin_seed', ADMIN_SEED.v); await env.DB.prepare('DELETE FROM admin_sessions').run(); }
  qready = true;
}
function cleanLines(lines) {
  return (Array.isArray(lines) ? lines : []).slice(0, 80).map((x) => ({ desc: clean(x && x.desc, 300), m: money(x && x.m), l: money(x && x.l) })).filter((x) => x.desc || x.m || x.l);
}
const totals = (lines) => { const m = lines.reduce((a, x) => a + money(x.m), 0), l = lines.reduce((a, x) => a + money(x.l), 0); return { m: Math.round(m * 100) / 100, l: Math.round(l * 100) / 100, t: Math.round((m + l) * 100) / 100 }; };
function draftLines(service, a, pb) {
  const P = {}; pb.forEach((x) => { P[x.key] = x; });
  const L = []; const add = (key, desc) => { const p = P[key] || { desc: '', m: 0, l: 0 }; L.push({ desc: desc || p.desc, m: money(p.m), l: money(p.l) }); };
  const arr = (v) => (Array.isArray(v) ? v : v ? [v] : []);
  if (service === 'Security cameras') {
    const n = String(a.count || '').trim(), N = n ? ' (' + n + ')' : '';
    arr(a.need).forEach((x) => {
      if (/outdoor/i.test(x)) add('cam-out', 'Install outdoor camera(s)' + N);
      else if (/indoor/i.test(x)) add('cam-in', 'Install indoor camera(s)' + N);
      else if (/doorbell/i.test(x)) add('cam-door');
      else if (/flood/i.test(x)) add('cam-flood');
      else if (/alarm|sensor/i.test(x)) add('cam-alarm');
      else if (/monitor/i.test(x)) add('cam-mon');
      else if (/wi-?fi/i.test(x)) add('cam-wifi');
      else L.push({ desc: x, m: 0, l: 0 });
    });
    if (/help me choose|no/i.test(String(a.have || ''))) add('cam-kit');
    add('cam-app');
  } else if (service === 'Logos') {
    const lv = String(a.level || ''); add(/brand/i.test(lv) ? 'logo-3' : /custom/i.test(lv) ? 'logo-2' : /fix/i.test(lv) ? 'logo-1' : 'logo-2');
  } else if (service === 'Websites') {
    const lv = String(a.level || ''); const m = lv.match(/[1-4]/); add('web-' + (m ? m[0] : '2'));
    if (a.pages) L.push({ desc: 'Pages: ' + a.pages, m: 0, l: 0 });
    arr(a.do).forEach((x) => add('web-feat', 'Feature: ' + x));
    if (arr(a.now).some((x) => /no website|domain/i.test(x))) add('web-domain');
  } else if (service === 'Printing') {
    if (P['print-setup']) add('print-setup'); else L.push({ desc: 'One-time setup fee (new print job)', m: 0, l: money(35) });
  } else add('gen-visit');
  return L;
}
async function adminPwOk(env, pw) {
  const v = await getSet(env, 'admin_pw'); if (!v) return false;
  const [salt, h] = v.split(':'); return h === await sha('apw|' + salt + '|' + pw);
}
async function setAdminPw(env, pw) { const salt = token(16); await putSet(env, 'admin_pw', salt + ':' + await sha('apw|' + salt + '|' + pw)); await env.DB.prepare('DELETE FROM admin_sessions').run(); }
const adminCookie = (s, age) => `mt_admin=${s}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
async function adminUnlocked(env, req) { const s = cookie(req, 'mt_admin'); if (s.length < 30) return false; const r = await env.DB.prepare('SELECT exp FROM admin_sessions WHERE h=?').bind(await sha('a|' + s)).first(); return !!(r && r.exp > Date.now()); }
async function tooMany(env, req) { const ip = await sha('ip|' + ipOf(req)), t = Date.now(); const r = await env.DB.prepare('SELECT COUNT(*) c FROM admin_tries WHERE ip=? AND t>?').bind(ip, t - 15 * 60e3).first(); return { ip, block: r && r.c >= 6 }; }
const pwRule = (pw) => String(pw || '').length >= 6;
async function adminPw(path, req, env) {
  // 12-02-2026: the owner page opens with the passcode alone (no Google/email sign-in needed).
  // Only the very first passcode (when none is set yet) needs the owner's sign-in, so a stranger can't set one.
  await qensure(env);
  const has = !!(await getSet(env, 'admin_pw'));
  if (path === '/api/adminpw/status') return json({ ok: true, has, unlocked: has && await adminUnlocked(env, req), emailOn: emailOn(env) });
  let d; try { d = await req.json(); } catch { return bad('Bad request'); }
  const lim = await tooMany(env, req); if (lim.block) return bad('Too many tries. Wait 15 minutes and try again.', 429);
  const fail = async (m) => { await env.DB.prepare('INSERT INTO admin_tries (ip, t) VALUES (?, ?)').bind(lim.ip, Date.now()).run(); return bad(m, 401); };
  const unlock = async () => { const s = token(32); await env.DB.prepare('INSERT INTO admin_sessions (h, exp) VALUES (?, ?)').bind(await sha('a|' + s), Date.now() + 12 * 3600e3).run(); return json({ ok: true }, 200, { 'set-cookie': adminCookie(s, 12 * 3600) }); };
  if (path === '/api/adminpw/set') {
    if (!has) { const email = await userOf(env, req); if (!email || !owners(env).includes(email)) return bad('Sign in as the owner once to set the first passcode.', 403); }
    if (has && !(await adminPwOk(env, d.current || ''))) return fail('Your current passcode is not right.');
    if (!pwRule(d.password)) return bad('Use at least 6 characters.');
    await setAdminPw(env, d.password); return unlock();
  }
  if (path === '/api/adminpw/unlock') { if (!has) return bad('Set a password first.'); if (!(await adminPwOk(env, d.password || ''))) return fail('That password is not right.'); return unlock(); }
  if (path === '/api/adminpw/lock') { await env.DB.prepare('DELETE FROM admin_sessions WHERE h=?').bind(await sha('a|' + cookie(req, 'mt_admin'))).run(); return json({ ok: true }, 200, { 'set-cookie': adminCookie('x', 0) }); }
  if (path === '/api/adminpw/forgot') {
    const code = six(); await putSet(env, 'admin_reset', JSON.stringify({ h: await sha('ar|' + code), exp: Date.now() + 15 * 60e3, tries: 0 }));
    const to = 'dave@muirtechco.com'; // David, 12-02-2026: passcode reset codes go here
    const ok = await sendEmail(env, to, 'MUIR TECH owner passcode reset code', 'Your reset code: ' + code + '\nIt works for 15 minutes. If you did not ask for this, ignore it.', '<p style="font:16px system-ui">Your MUIR TECH owner passcode reset code:</p><p style="font:700 34px monospace;letter-spacing:6px">' + code + '</p><p style="font:14px system-ui;color:#666">It works for 15 minutes. If you did not ask for this, ignore it.</p>');
    return ok ? json({ ok: true, to }) : bad('The email did not go out. Try again in a minute.', 502);
  }
  if (path === '/api/adminpw/reset') {
    let r; try { r = JSON.parse(await getSet(env, 'admin_reset')); } catch {}
    if (!r || r.exp < Date.now() || r.tries >= 5) return bad('That code has expired. Ask for a new one.');
    if (r.h !== await sha('ar|' + String(d.code || '').replace(/\D/g, ''))) { r.tries++; await putSet(env, 'admin_reset', JSON.stringify(r)); return fail('That code is not right.'); }
    if (!pwRule(d.password)) return bad('Use at least 6 characters.');
    await putSet(env, 'admin_reset', ''); await setAdminPw(env, d.password); return unlock();
  }
  return bad('Not found', 404);
}
function csvCell(v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
function csv(rows) { return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'; }
const mdy = (ms) => { const d = new Date(ms); return String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0') + '/' + d.getFullYear(); };
async function qbExport(env, url) {
  const kind = url.searchParams.get('type') || 'invoice', id = Number(url.searchParams.get('id') || 0);
  if (kind === 'customers') {
    const us = (await env.DB.prepare('SELECT email, name, phone, address FROM users ORDER BY name').all()).results;
    const rows = [['Name', 'Company', 'Email', 'Phone', 'Street', 'Notes']].concat(us.map((u) => [u.name || u.email, '', u.email, u.phone || '', u.address || '', '']));
    return new Response(csv(rows), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="MUIR TECH CUSTOMERS.csv"', 'cache-control': 'no-store' } });
  }
  const p = await env.DB.prepare('SELECT * FROM projects WHERE id=?').bind(id).first(); if (!p) return bad('Not found', 404);
  const q = await env.DB.prepare('SELECT * FROM quotes WHERE project_id=?').bind(id).first() || { lines: '[]' };
  const u = await env.DB.prepare('SELECT name FROM users WHERE email=?').bind(p.email).first() || {};
  const lines = JSON.parse(q.lines || '[]'), now = Date.now(), cust = u.name || p.email, no = pnum(id);
  const rows = [['InvoiceNo', 'Customer', 'InvoiceDate', 'DueDate', 'Terms', 'Memo', 'Item(Product/Service)', 'ItemDescription', 'ItemQuantity', 'ItemRate', 'ItemAmount', 'Taxable']];
  lines.forEach((x) => {
    if (money(x.m)) rows.push([no, cust, mdy(now), mdy(now + 30 * 864e5), 'Net 30', p.title, 'Materials', x.desc, 1, money(x.m).toFixed(2), money(x.m).toFixed(2), 'N']);
    if (money(x.l)) rows.push([no, cust, mdy(now), mdy(now + 30 * 864e5), 'Net 30', p.title, 'Labor', x.desc, 1, money(x.l).toFixed(2), money(x.l).toFixed(2), 'N']);
  });
  return new Response(csv(rows), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="MUIR TECH ${no} ${kind === 'estimate' ? 'ESTIMATE' : 'INVOICE'}.csv"`, 'cache-control': 'no-store' } });
}

// ---------- booking ----------
const BOOK_DEFAULT = { days: [1, 2, 3, 4, 5, 6], start: '09:00', end: '17:00', len: 60, lead: 12, ahead: 21, blocked: [], remote: true, onsite: true };
async function bookSet(env) { try { const v = JSON.parse(await getSet(env, 'booking') || 'null'); if (v && Array.isArray(v.days)) return Object.assign({}, BOOK_DEFAULT, v); } catch {} return BOOK_DEFAULT; }
function etParts(ms) { const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }); const o = {}; f.formatToParts(new Date(ms)).forEach((p) => { o[p.type] = p.value; }); return o; }
function etToMs(day, hm) { // day YYYY-MM-DD, hm HH:MM in New York time -> UTC ms
  const [y, mo, d] = day.split('-').map(Number), [h, mi] = hm.split(':').map(Number); let guess = Date.UTC(y, mo - 1, d, h + 5, mi);
  for (let i = 0; i < 2; i++) { const p = etParts(guess); const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute); guess += Date.UTC(y, mo - 1, d, h, mi) - asUtc; } return guess; }
async function openSlots(env, mode) {
  const b = await bookSet(env); if (mode === 'remote' ? !b.remote : !b.onsite) return [];
  const taken = new Set((await env.DB.prepare('SELECT slot FROM bookings').all()).results.map((r) => r.slot));
  const now = Date.now(), out = []; const [sh, sm] = b.start.split(':').map(Number), [eh, em] = b.end.split(':').map(Number);
  for (let i = 0; i <= Math.min(60, b.ahead || 21); i++) {
    const p = etParts(now + i * 864e5), day = `${p.year}-${p.month}-${p.day}`, dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
    if (!b.days.includes(dow) || (b.blocked || []).includes(day)) continue;
    for (let m = sh * 60 + sm; m + b.len <= eh * 60 + em; m += b.len) {
      const hm = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'), key = day + 'T' + hm;
      if (taken.has(key) || etToMs(day, hm) < now + (b.lead || 0) * 36e5) continue; out.push(key);
    }
  }
  return out;
}
function slotLabel(k) { if (!k) return ''; const [d, t] = k.split('T'); const ms = etToMs(d, t); return new Date(ms).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' (Eastern)'; }

// ---------- phone alerts (app push) ----------
function pemBytes(pem) { return Uint8Array.from(atob(String(pem).replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), (c) => c.charCodeAt(0)); }
async function signJwt(header, claims, keyPem, alg) {
  const enc = (o) => b64u(new TextEncoder().encode(JSON.stringify(o))), data = enc(header) + '.' + enc(claims);
  const key = await crypto.subtle.importKey('pkcs8', pemBytes(keyPem), alg === 'ES256' ? { name: 'ECDSA', namedCurve: 'P-256' } : { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign(alg === 'ES256' ? { name: 'ECDSA', hash: 'SHA-256' } : 'RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(data));
  return data + '.' + b64u(new Uint8Array(sig));
}
let apnsJwt = null, apnsAt = 0, fcmTok = null, fcmAt = 0;
async function pushApple(env, token, title, body, url) {
  if (!env.APNS_KEY || !env.APNS_KEY_ID || !env.APNS_TEAM_ID) return false;
  if (!apnsJwt || Date.now() - apnsAt > 40 * 60e3) { apnsJwt = await signJwt({ alg: 'ES256', kid: env.APNS_KEY_ID }, { iss: env.APNS_TEAM_ID, iat: Math.floor(Date.now() / 1000) }, env.APNS_KEY, 'ES256'); apnsAt = Date.now(); }
  const host = env.APNS_SANDBOX ? 'api.sandbox.push.apple.com' : 'api.push.apple.com';
  const r = await fetch(`https://${host}/3/device/${token}`, { method: 'POST', headers: { authorization: 'bearer ' + apnsJwt, 'apns-topic': env.APNS_TOPIC || 'net.muirtech.app', 'apns-push-type': 'alert' },
    body: JSON.stringify({ aps: { alert: { title, body }, sound: 'default' }, url }) });
  return r.status;
}
async function pushGoogle(env, token, title, body, url) {
  if (!env.FCM_SA) return false; let sa; try { sa = JSON.parse(env.FCM_SA); } catch { return false; }
  if (!fcmTok || Date.now() - fcmAt > 50 * 60e3) {
    const now = Math.floor(Date.now() / 1000);
    const a = await signJwt({ alg: 'RS256', typ: 'JWT' }, { iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }, sa.private_key, 'RS256');
    const t = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: a }) })).json();
    fcmTok = t.access_token; fcmAt = Date.now(); }
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, { method: 'POST', headers: { authorization: 'Bearer ' + fcmTok, 'content-type': 'application/json' },
    body: JSON.stringify({ message: { token, notification: { title, body }, data: { url: url || '/' }, android: { priority: 'high' } } }) });
  return r.status;
}
async function pushTo(env, emails, title, body, url) {
  try {
    emails = [...new Set(emails.filter(Boolean))]; if (!emails.length) return;
    const rows = (await env.DB.prepare('SELECT token, platform FROM devices WHERE email IN (' + emails.map(() => '?').join(',') + ')').bind(...emails).all()).results;
    await Promise.all(rows.map(async (d) => { const st = d.platform === 'ios' ? await pushApple(env, d.token, title, body.slice(0, 180), url) : await pushGoogle(env, d.token, title, body.slice(0, 180), url);
      if (st === 410 || st === 404 || st === 400) await env.DB.prepare('DELETE FROM devices WHERE token=?').bind(d.token).run(); }));
  } catch (e) {}
}
async function quoteRequest(req, env) {
  if (!env.DB) return bad('Please call (603) 600-2843 for now.', 503);
  await qensure(env);
  const b = await req.json().catch(() => ({})); if (b.website) return json({ ok: true });
  const name = clean(b.name, 100), email = clean(b.email, 190).toLowerCase(), phone = clean(b.phone, 30), address = clean(b.address, 200), date = clean(b.date, 40), biz = clean(b.business, 120);
  const service = ['Websites', 'Logos', 'Security cameras', 'Tech help', 'Remote help', 'Printing'].includes(b.service) ? b.service : 'Something else';
  const mode = b.mode === 'remote' || service === 'Remote help' ? 'remote' : 'onsite';
  let slot = clean(b.slot, 20); if (slot && !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(slot)) slot = '';
  if (slot && !(await openSlots(env, mode)).includes(slot)) return bad('Sorry, that time was just taken. Please pick another time.', 409);
  const photos = (Array.isArray(b.photos) ? b.photos : []).slice(0, 3).filter((x) => typeof x === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(x) && x.length < 1400000);
  if (!name || (!okEmail(email) && phone.replace(/\D/g, '').length < 10)) return bad('Please add your name and an email or phone number.');
  const ip = await sha('ip|' + ipOf(req)), now = Date.now();
  const n = await env.DB.prepare("SELECT COUNT(*) c FROM sends WHERE ip=? AND email='quote' AND t>?").bind(ip, now - 3600e3).first();
  if (n && n.c >= 6) return bad('Too many requests. Please call or text (603) 600-2843.', 429);
  await env.DB.prepare("INSERT INTO sends (email, ip, t) VALUES ('quote', ?, ?)").bind(ip, now).run();
  const answers = {}; Object.entries(b.answers || {}).slice(0, 60).forEach(([k, v]) => { answers[clean(k, 40)] = Array.isArray(v) ? v.slice(0, 40).map((x) => clean(x, 120)) : clean(v, 600); });
  const who = okEmail(email) ? email : 'phone-' + phone.replace(/\D/g, '') + '@no-email.muirtech.net';
  await env.DB.prepare('INSERT OR IGNORE INTO users (email, created, last_in, notify) VALUES (?,?,0,\'email\')').bind(who, now).run();
  await env.DB.prepare("UPDATE users SET name=COALESCE(NULLIF(name,''),?), phone=COALESCE(NULLIF(phone,''),?), address=COALESCE(NULLIF(address,''),?) WHERE email=?").bind(name, phone, address, who).run();
  const kind = service === 'Printing' ? 'Printing' : service === 'Websites' ? 'Website' : service === 'Something else' ? 'Something else' : service === 'Logos' ? 'Logo' : service === 'Tech help' ? (clean(b.topic, 40) || 'Computer help') : service === 'Remote help' ? 'Remote help' : 'Security cameras';
  const lvl = answers.level ? ' · ' + (Array.isArray(answers.level) ? answers.level.join(', ') : answers.level) : '';
  const title = (b.senior ? 'SENIOR 10% · ' : '') + (slot ? (mode === 'remote' ? 'Remote help' : kind) + ' · ' + slotLabel(slot).replace(' (Eastern)', '') : (service === 'Something else' ? 'Quote request' : service + ' quote') + lvl);
  const extra = JSON.stringify({ senior: !!b.senior, name, email: okEmail(email) ? email : '', phone, address, date: slot ? slotLabel(slot) : date, business: biz, service, mode, slot, topic: clean(b.topic, 60), answers, message: clean(b.message, 3000), photos: photos.length });
  const details = clean(b.message, 3000);
  const r = await env.DB.prepare('INSERT INTO projects (email, title, kind, status, details, created, updated, extra) VALUES (?,?,?,?,?,?,?,?)').bind(who, title.slice(0, 100), kind, 'New request', details, now, now, extra).run();
  const id = r.meta && r.meta.last_row_id;
  if (slot) { try { await env.DB.prepare('INSERT INTO bookings (slot, project_id, mode, created) VALUES (?,?,?,?)').bind(slot, id, mode, now).run(); } catch (e) { await env.DB.prepare("UPDATE projects SET details=? WHERE id=?").bind('(Time was taken at the same moment, please call to reschedule) ' + details, id).run(); } }
  for (const ph of photos) await env.DB.prepare('INSERT INTO photos (project_id, data, created) VALUES (?,?,?)').bind(id, ph, now).run();
  const lines = draftLines(service, answers, await pricebook(env));
  // Senior discount (David 12-20-2026): 10% off any service. A line on the quote; recheck it when the quote changes.
  if (b.senior) { const t0 = totals(lines).t; lines.push({ desc: 'Senior discount (10% off any service)', m: 0, l: -Math.round(t0 * 10) / 100 }); }
  await env.DB.prepare('INSERT INTO quotes (project_id, lines, status, notes, updated) VALUES (?,?,?,?,?)').bind(id, JSON.stringify(lines), 'draft', '', now).run();
  const ans = Object.entries(answers).map(([k, v]) => k + ': ' + (Array.isArray(v) ? v.join(', ') : v)).join('\n');
  await alertOwner(env, 'New quote request ' + pnum(id) + ': ' + title, `${pnum(id)} · ${title}\n\n${b.senior ? 'SENIOR CITIZEN: take 10% off any service.\n\n' : ''}Name: ${name}\nEmail: ${email || '-'}\nPhone: ${phone || '-'}\nAddress: ${address || '-'}\nBest date: ${date || '-'}${biz ? '\nBusiness: ' + biz : ''}\n\n${ans}\n\n${details}\n\nA draft quote is ready to price: https://muirtechco.com/admin`);
  // 12-02-2026 (David): requests from the Beyond The Box QR page also send a copy to the store for their records; MUIR Tech handles all contact
  if (answers.from === 'Beyond The Box QR') {
    const pto = env.BTB_EMAIL || 'info@beyondthebox.ai';
    const ptxt = `A customer at Beyond The Box asked MUIR Tech for help. This copy is for your records; MUIR Tech will contact them.\n\nRequest: ${pnum(id)}\nName: ${name}\nPhone: ${phone || '-'}\nEmail: ${email || '-'}\nHow: ${answers.how || '-'}\nProblems: ${Array.isArray(answers.problems) && answers.problems.length ? answers.problems.join(', ') : '-'}${slot ? '\nTime: ' + slotLabel(slot) : ''}\n\n${details}\n\nMUIR Tech · (603) 600-2843 · muirtechco.com`;
    try { await sendEmail(env, pto, 'MUIR Tech request ' + pnum(id) + ' from your store', ptxt, '<pre style="font:15px/1.5 system-ui,sans-serif;white-space:pre-wrap">' + esc(ptxt) + '</pre>'); } catch (e) {}
  }
  return json({ ok: true, number: pnum(id) });
}

// ---------- job timer (12-01-2026): either side starts/stops; every start and stop is kept with its time and who pressed it ----------
async function timerAct(env, pid, action, plan, by) {
  await ensure(env); const now = Date.now();
  const run = await env.DB.prepare('SELECT id FROM timers WHERE project_id=? AND stopped IS NULL').bind(pid).first();
  if (action === 'start') {
    if (run) return bad('The timer is already running.');
    const pm = [15, 30, 60].includes(Number(plan)) ? Number(plan) : 0;
    await env.DB.prepare('INSERT INTO timers (project_id, plan_min, started, stopped, start_by, stop_by) VALUES (?,?,?,NULL,?,NULL)').bind(pid, pm, now, by).run();
  } else if (action === 'stop') {
    if (!run) return bad('The timer is not running.');
    await env.DB.prepare('UPDATE timers SET stopped=?, stop_by=? WHERE id=?').bind(now, by, run.id).run();
  } else return bad('Bad request');
  await env.DB.prepare('UPDATE projects SET updated=? WHERE id=?').bind(now, pid).run();
  const timers = (await env.DB.prepare('SELECT id, project_id, plan_min, started, stopped, start_by, stop_by FROM timers WHERE project_id=? ORDER BY id').bind(pid).all()).results;
  return json({ ok: true, timers, now });
  await alertOwner(env, 'New quote request ' + pnum(id) + ': ' + title, `${pnum(id)} · ${title}\n\nName: ${name}\nEmail: ${email || '-'}\nPhone: ${phone || '-'}\nAddress: ${address || '-'}\n${slot ? 'Booked time: ' + slotLabel(slot) + (mode === 'remote' ? ' · REMOTE' : '') : 'Best date: ' + (date || '-')}${photos.length ? '\nPhotos: ' + photos.length : ''}${biz ? '\nBusiness: ' + biz : ''}\n\n${ans}\n\n${details}\n\nA draft quote is ready to price: https://muirtech.net/admin`);
  return json({ ok: true, number: pnum(id), when: slot ? slotLabel(slot) : '' });
}

// ---------- David's view ----------
async function admin(path, req, env) {
  await qensure(env);
  if (!(await adminUnlocked(env, req))) return json({ ok: false, locked: true, error: 'Enter your owner passcode.' }, 401);
  const signed = await userOf(env, req);
  const email = signed && owners(env).includes(signed) ? signed : owners(env)[0];
  if (path === '/api/admin/export') return qbExport(env, new URL(req.url));
  if (path === '/api/admin/photo') {
    const r = await env.DB.prepare('SELECT data FROM photos WHERE id=?').bind(+new URL(req.url).searchParams.get('id') || 0).first();
    if (!r) return bad('Not found', 404); const m = /^data:(image\/\w+);base64,(.*)$/.exec(r.data); if (!m) return bad('Bad photo', 500);
    return new Response(Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)), { headers: { 'content-type': m[1], 'cache-control': 'private, max-age=86400' } });
  }
  if (path === '/api/admin' && req.method === 'GET') {
    const users = (await env.DB.prepare('SELECT email, name, phone, notify, address, created, last_in FROM users ORDER BY last_in DESC LIMIT 1000').all()).results;
    const projects = (await env.DB.prepare('SELECT id, email, title, kind, status, details, created, updated, extra FROM projects ORDER BY updated DESC LIMIT 2000').all()).results;
    const messages = (await env.DB.prepare('SELECT id, email, project_id, sender, body, created, seen_muir FROM messages ORDER BY id DESC LIMIT 5000').all()).results;
    const quotes = (await env.DB.prepare('SELECT project_id, lines, status, notes, updated FROM quotes').all()).results;
    const timers = (await env.DB.prepare('SELECT id, project_id, plan_min, started, stopped, start_by, stop_by FROM timers ORDER BY id DESC LIMIT 5000').all()).results;
    return json({ ok: true, me: email, users, projects, messages, quotes, timers, now: Date.now(), pricebook: await pricebook(env), catalog: await catalog(env), emailOn: emailOn(env), textOn: textOn(env) });
    const photos = (await env.DB.prepare('SELECT id, project_id FROM photos ORDER BY id').all()).results;
    const bookings = (await env.DB.prepare('SELECT slot, project_id, mode FROM bookings ORDER BY slot').all()).results;
    return json({ ok: true, me: email, users, projects, messages, quotes, photos, bookings, booking: await bookSet(env), pricebook: await pricebook(env), catalog: await catalog(env), emailOn: emailOn(env), textOn: textOn(env), pushOn: !!(env.APNS_KEY || env.FCM_SA) });
  }
  if (path === '/api/admin/print/info' && req.method === 'GET') {
    const sent = (await env.DB.prepare('SELECT project_id, od_id, lines, ship, sent FROM print_orders ORDER BY id DESC LIMIT 500').all()).results;
    return json({ ok: true, connected: !!(env.ORDERDESK_STORE_ID && env.ORDERDESK_API_KEY), markup: 1.5, sent });
  }
  let d; try { d = await req.json(); } catch { return bad('Bad request'); }
  const cust = String(d.email || '').toLowerCase().trim();
  if (path === '/api/admin/print/send') return printSend(env, d);
  if (path === '/api/admin/timer') { const pid = Number(d.projectId); const p = await env.DB.prepare('SELECT id FROM projects WHERE id=?').bind(pid).first(); if (!p) return bad('That job was not found.', 404); return timerAct(env, pid, d.action, d.plan, 'muir'); }
  if (path === '/api/admin/seen') { await env.DB.prepare("UPDATE messages SET seen_muir=1 WHERE email=? AND sender='customer'").bind(cust).run(); return json({ ok: true }); }
  if (path === '/api/admin/project') {
    const now = Date.now(), title = clean(d.title, 100);
    if (d.id) {
      const was = await env.DB.prepare('SELECT email, status FROM projects WHERE id=?').bind(Number(d.id)).first();
      await env.DB.prepare('UPDATE projects SET title=COALESCE(NULLIF(?,\'\'),title), status=COALESCE(NULLIF(?,\'\'),status), details=COALESCE(?,details), updated=? WHERE id=?').bind(title, clean(d.status, 40), d.details == null ? null : clean(d.details, 4000), now, Number(d.id)).run();
      if (d.status) { const p = await env.DB.prepare('SELECT email, title FROM projects WHERE id=?').bind(Number(d.id)).first(); if (p && d.tell) await notifyCustomer(env, p.email, 'Your job "' + p.title + '" is now: ' + clean(d.status, 40), p.title); }
      if (was && was.status === 'New request' && d.status && clean(d.status, 40) !== 'New request' && realEmail(was.email) && !(await env.DB.prepare('SELECT 1 FROM pins WHERE email=?').bind(was.email).first())) await sendPinLink(env, was.email, false).catch(() => {});
      return json({ ok: true });
    }
    if (!okEmail(cust) || title.length < 2) return bad('Customer email and a job name are needed.');
    await env.DB.prepare('INSERT OR IGNORE INTO users (email, created, last_in, notify) VALUES (?,?,0,\'email\')').bind(cust, now).run();
    const r = await env.DB.prepare('INSERT INTO projects (email, title, kind, status, details, created, updated) VALUES (?,?,?,?,?,?,?)').bind(cust, title, KINDS.includes(d.kind) ? d.kind : 'Something else', clean(d.status, 40) || 'Scheduled', clean(d.details, 4000), now, now).run();
    return json({ ok: true, id: r.meta && r.meta.last_row_id });
  }
  if (path === '/api/admin/quote') {
    const pid = Number(d.projectId); const p = await env.DB.prepare('SELECT email, title FROM projects WHERE id=?').bind(pid).first(); if (!p) return bad('Job not found.', 404);
    const lines = cleanLines(d.lines), st = QSTAT.includes(d.status) ? d.status : 'draft', now = Date.now();
    const old = await env.DB.prepare('SELECT status FROM quotes WHERE project_id=?').bind(pid).first();
    await env.DB.prepare('INSERT INTO quotes (project_id, lines, status, notes, updated) VALUES (?,?,?,?,?) ON CONFLICT(project_id) DO UPDATE SET lines=excluded.lines, status=excluded.status, notes=excluded.notes, updated=excluded.updated').bind(pid, JSON.stringify(lines), st, clean(d.notes, 2000), now).run();
    await env.DB.prepare('UPDATE projects SET updated=? WHERE id=?').bind(now, pid).run();
    if (d.tell && st !== 'draft' && (!old || old.status !== st)) { const t = totals(lines); await notifyCustomer(env, p.email, (st === 'sent' ? 'Your quote ' : st === 'invoiced' ? 'Your bill ' : 'Your quote ') + pnum(pid) + ' for "' + p.title + '" is ready: $' + t.t.toFixed(2) + '. See it in your account.', p.title); }
    return json({ ok: true });
  }
  if (path === '/api/admin/booking') {
    const v = d.booking || {}; const hm = (x, def) => /^\d\d:\d\d$/.test(x || '') ? x : def;
    const b = { days: (Array.isArray(v.days) ? v.days : []).map(Number).filter((x) => x >= 0 && x <= 6), start: hm(v.start, '09:00'), end: hm(v.end, '17:00'), len: Math.min(240, Math.max(15, +v.len || 60)), lead: Math.min(168, Math.max(0, +v.lead || 0)), ahead: Math.min(60, Math.max(1, +v.ahead || 21)),
      blocked: (Array.isArray(v.blocked) ? v.blocked : []).filter((x) => /^\d{4}-\d\d-\d\d$/.test(x)).slice(0, 200), remote: !!v.remote, onsite: !!v.onsite };
    await putSet(env, 'booking', JSON.stringify(b)); return json({ ok: true, booking: b });
  }
  if (path === '/api/admin/unbook') { await env.DB.prepare('DELETE FROM bookings WHERE slot=?').bind(clean(d.slot, 20)).run(); return json({ ok: true }); }
  if (path === '/api/admin/checklist') {
    const id = +d.id; const row = id && await env.DB.prepare('SELECT extra FROM projects WHERE id=?').bind(id).first();
    if (!row) return json({ ok: false, error: 'Job not found.' });
    let x = {}; try { x = JSON.parse(row.extra || '{}') || {}; } catch {}
    const o = {}; Object.entries(d.owner || {}).slice(0, 40).forEach(([k, v]) => { o[clean(k, 40)] = Array.isArray(v) ? v.slice(0, 30).map((y) => clean(y, 120)) : clean(v, 600); });
    x.owner = o; x.ownerNotes = clean(d.notes, 3000);
    await env.DB.prepare('UPDATE projects SET extra=?, updated=? WHERE id=?').bind(JSON.stringify(x), Date.now(), id).run();
    return json({ ok: true });
  }
  if (path === '/api/admin/catalog') {
    const c = cleanCat(d.catalog, 0, { n: 0 }); const t = JSON.stringify(c);
    if (!c.length) return json({ ok: false, error: 'The catalog is empty.' });
    if (t.length > 900000) return json({ ok: false, error: 'The catalog is too big to save.' });
    await putSet(env, 'catalog', t); return json({ ok: true });
  }
  if (path === '/api/admin/pricebook') {
    const pb = (Array.isArray(d.items) ? d.items : []).slice(0, 300).map((x, i) => ({ key: clean(x.key, 40) || 'item-' + i, group: clean(x.group, 40) || 'General', desc: clean(x.desc, 200), m: money(x.m), l: money(x.l) })).filter((x) => x.desc);
    await putSet(env, 'pricebook', JSON.stringify(pb)); return json({ ok: true });
  }
  if (path === '/api/admin/contacts') {
    const now = Date.now(); let n = 0;
    for (const c of (Array.isArray(d.contacts) ? d.contacts : []).slice(0, 2000)) {
      const name = clean(c.name, 100), phone = clean(c.phone, 30); let em = clean(c.email, 190).toLowerCase();
      if (!okEmail(em)) { if (phone.replace(/\D/g, '').length < 10) continue; em = 'phone-' + phone.replace(/\D/g, '') + '@no-email.muirtech.net'; }
      await env.DB.prepare("INSERT OR IGNORE INTO users (email, created, last_in, notify) VALUES (?,?,0,'email')").bind(em, now).run();
      await env.DB.prepare("UPDATE users SET name=COALESCE(NULLIF(name,''),?), phone=COALESCE(NULLIF(phone,''),?), address=COALESCE(NULLIF(address,''),?) WHERE email=?").bind(name, phone, clean(c.address, 200), em).run(); n++;
    }
    return json({ ok: true, added: n });
  }
  if (path === '/api/admin/message') {
    const body = clean(d.body, 4000); if (!okEmail(cust) || !body) return bad('Customer and message are needed.');
    await env.DB.prepare("INSERT OR IGNORE INTO users (email, created, last_in, notify) VALUES (?,?,0,'email')").bind(cust, Date.now()).run();
    const pid = d.projectId ? Number(d.projectId) : null; let title = '';
    if (pid) { const p = await env.DB.prepare('SELECT title FROM projects WHERE id=? AND email=?').bind(pid, cust).first(); title = p ? p.title : ''; }
    const now = Date.now();
    await env.DB.prepare('INSERT INTO messages (email, project_id, sender, body, created, seen_customer, seen_muir) VALUES (?,?,?,?,?,0,1)').bind(cust, pid, 'muir', body, now).run();
    if (pid) await env.DB.prepare('UPDATE projects SET updated=? WHERE id=?').bind(now, pid).run();
    await notifyCustomer(env, cust, body, title);
    return json({ ok: true });
  }
  return bad('Not found', 404);
}

const REVIEW_URL = 'https://www.google.com/search?q=MUIR+Tech+Wolfeboro+NH+reviews';

export default {
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname.replace(/\/+$/, '') || '/';
    // 12-01-2026: muirtechco.com is the main address; send muirtech.net and www to it
    if (url.hostname !== 'muirtechco.com' && /(^|\.)(muirtech\.net|muirtechco\.com)$/.test(url.hostname)) return Response.redirect('https://muirtechco.com' + url.pathname + url.search, 301);
    // 12-15-2026: /review sends customers to Google to leave a review (set REVIEW_URL to the profile's review link)
    if (path === '/review') return Response.redirect(REVIEW_URL, 302);
    if (path === '/api/translate') {
      if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
      try {
        const b = await req.json(); const src = LANGS[b.lang]; const text = String(b.text || '').slice(0, 2000);
        if (!src || !text.trim()) return Response.json({ ok: true, text });
        const r = await env.AI.run('@cf/meta/m2m100-1.2b', { text, source_lang: src, target_lang: 'english' });
        return Response.json({ ok: true, text: (r && r.translated_text) || text });
      } catch (e) { return Response.json({ ok: false, error: 'translate failed' }, { status: 500 }); }
    }
    if (path === '/api/contact') {
      if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
      try {
        const b = await req.json().catch(() => ({}));
        if (b.website) return Response.json({ ok: true });
        const name = String(b.name || '').slice(0, 120).trim(), contact = String(b.contact || '').slice(0, 160).trim();
        const topic = String(b.topic || '').slice(0, 120), msg = String(b.message || '').slice(0, 4000).trim();
        if (!msg && !contact) return Response.json({ ok: false, error: 'Please add a message and how to reach you.' }, { status: 400 });
        if (env.DB) {
          await ensure(env); const ip = await sha('ip|' + ipOf(req)), now = Date.now();
          const n = await env.DB.prepare("SELECT COUNT(*) c FROM sends WHERE ip=? AND email='contact' AND t>?").bind(ip, now - 3600e3).first();
          if (n && n.c >= 8) return Response.json({ ok: false, error: 'Too many messages. Please call or text (603) 600-2843.' }, { status: 429 });
          await env.DB.prepare("INSERT INTO sends (email, ip, t) VALUES ('contact', ?, ?)").bind(ip, now).run();
        }
        const text = 'New message from the MUIR Tech website\n\n' + (b.senior ? 'SENIOR CITIZEN: take 10% off any service.\n\n' : '') + 'Name: ' + (name || '-') + '\nPhone or email: ' + (contact || '-') + '\nTopic: ' + (topic || '-') + '\n\n' + (msg || '(no message)');
        const to = env.OWNER_EMAIL || 'dave@muirtechco.com';
        const ok = await sendEmail(env, to, 'Website message' + (name ? ' from ' + name : ''), text, '<pre style="font:15px/1.5 system-ui,sans-serif;white-space:pre-wrap">' + esc(text) + '</pre>');
        if (!ok) return Response.json({ ok: false, error: 'Email is not going through right now. Please call or text (603) 600-2843.' }, { status: 502 });
        return Response.json({ ok: true });
      } catch (e) { return Response.json({ ok: false, error: 'Something went wrong. Please call or text (603) 600-2843.' }, { status: 500 }); }
    }
    if (path === '/api/apply') {
      if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
      try {
        const b = await req.json().catch(() => ({}));
        if (b.website) return Response.json({ ok: true });
        const g = (k, n) => String(b[k] || '').slice(0, n).trim();
        const name = g('name', 120), phone = g('phone', 40), email = g('email', 160);
        if (!name || !phone || !email) return Response.json({ ok: false, error: 'Please add your name, phone and email.' }, { status: 400 });
        if (env.DB) {
          await ensure(env); const ip = await sha('ip|' + ipOf(req)), now = Date.now();
          const n = await env.DB.prepare("SELECT COUNT(*) c FROM sends WHERE ip=? AND email='apply' AND t>?").bind(ip, now - 3600e3).first();
          if (n && n.c >= 5) return Response.json({ ok: false, error: 'Too many tries. Please email hello@muirtechco.com.' }, { status: 429 });
          await env.DB.prepare("INSERT INTO sends (email, ip, t) VALUES ('apply', ?, ?)").bind(ip, now).run();
        }
        const text = 'New job application from the MUIR Tech website\n\nName: ' + name + '\nPhone: ' + phone + '\nEmail: ' + email + '\nTown: ' + (g('town', 80) || '-') + '\nJobs: ' + (g('roles', 400) || '-') + '\nReliable vehicle and license: ' + (g('vehicle', 10) || '-') + '\nAvailable: ' + (g('availability', 300) || '-') + '\nOK with background check: ' + (b.bgok ? 'Yes' : 'No') + '\n\nWhat they know:\n' + (g('experience', 3000) || '-') + '\n\nWhy they would be great:\n' + (g('why', 3000) || '-');
        const to = env.OWNER_EMAIL || 'dave@muirtechco.com';
        let att = [];
        if (b.resume && b.resume.data) { const fn = String(b.resume.name || 'resume').replace(/[^\w .-]/g, '').slice(0, 80) || 'resume'; const data = String(b.resume.data).replace(/^data:[^,]*,/, ''); if (/\.(pdf|docx?|rtf|txt|pages|odt)$/i.test(fn) && data.length < 7e6) att = [{ filename: fn, content: data }]; }
        const ok = await sendEmail(env, to, 'Job application from ' + name, text + (att.length ? '\n\nResume attached: ' + att[0].filename : ''), '<pre style="font:15px/1.5 system-ui,sans-serif;white-space:pre-wrap">' + esc(text) + '</pre>', att);
        if (!ok) return Response.json({ ok: false, error: 'Email is not going through right now. Please email hello@muirtechco.com.' }, { status: 502 });
        return Response.json({ ok: true });
      } catch (e) { return Response.json({ ok: false, error: 'Something went wrong. Please email hello@muirtechco.com.' }, { status: 500 }); }
    }
    if (path === '/api/slots') { if (!env.DB) return Response.json({ ok: true, slots: [] }); try { await qensure(env); const mode = url.searchParams.get('mode') === 'remote' ? 'remote' : 'onsite'; return Response.json({ ok: true, slots: await openSlots(env, mode) }, { headers: { 'cache-control': 'no-store' } }); } catch (e) { return bad('Could not load times.', 500); } }
    if (path === '/api/push/register' && req.method === 'POST') {
      if (!env.DB) return bad('Not ready', 503);
      try { await qensure(env); const b = await req.json().catch(() => ({})); const tok = clean(b.token, 300), plat = b.platform === 'ios' ? 'ios' : 'android';
        if (!/^[\w:\-.]{20,300}$/.test(tok)) return bad('Bad token'); const email = await userOf(env, req) || null, now = Date.now();
        await env.DB.prepare('INSERT INTO devices (token, email, platform, created, updated) VALUES (?,?,?,?,?) ON CONFLICT(token) DO UPDATE SET email=COALESCE(excluded.email, devices.email), platform=excluded.platform, updated=excluded.updated').bind(tok, email, plat, now, now).run();
        return Response.json({ ok: true, linked: !!email }); } catch (e) { return bad('Something went wrong.', 500); }
    }
    if (path === '/api/quote' && req.method === 'POST') { try { return await quoteRequest(req, env); } catch (e) { return bad('Something went wrong. Please call (603) 600-2843.', 500); } }
    if (path === '/api/stripe/webhook') { try { return await stripeHook(req, env); } catch (e) { return new Response('error', { status: 500 }); } }
    if (path.startsWith('/api/adminpw')) { if (!env.DB) return bad('Not ready', 503); try { return await adminPw(path, req, env); } catch (e) { return bad('Something went wrong.', 500); } }
    if (path.startsWith('/api/auth') || path.startsWith('/api/portal') || path.startsWith('/api/admin')) {
      if (!env.DB) return bad('Customer accounts are being set up. Please call or email us for now.', 503);
      try {
        if (path.startsWith('/api/auth')) return await auth(path, req, env, url);
        if (path.startsWith('/api/portal')) return await portal(path, req, env);
        return await admin(path, req, env);
      } catch (e) { return bad('Something went wrong. Please try again.', 500); }
    }
    return env.ASSETS.fetch(req);
  },
};

// ---------- Printing: send a paid print job to Order Desk, which passes it on to 4over (12-02-2026) ----------
// Nothing is printed until David checks the artwork and presses "Send to printer" in /admin.
// Needs the secrets ORDERDESK_STORE_ID and ORDERDESK_API_KEY (Order Desk > Settings > API). Order Desk sends
// each item to 4over by its SKU (set up once in Order Desk's 4over integration) and ships it blind to the customer.
async function printSend(env, d) {
  if (!env.ORDERDESK_STORE_ID || !env.ORDERDESK_API_KEY) return bad('The printer is not connected yet. Add the Order Desk keys first.');
  const pid = Number(d.projectId);
  const p = await env.DB.prepare('SELECT id, email, title FROM projects WHERE id=?').bind(pid).first();
  if (!p) return bad('Job not found.', 404);
  const done = await env.DB.prepare('SELECT od_id FROM print_orders WHERE project_id=?').bind(pid).first();
  if (done && !d.again) return bad('This job was already sent to the printer (Order Desk ' + done.od_id + ').');
  const url = (v) => { const u = clean(v, 600); return /^https:\/\//.test(u) ? u : ''; };
  const lines = (Array.isArray(d.lines) ? d.lines : []).slice(0, 30).map((l) => ({ name: clean(l.name, 120), sku: clean(l.sku, 80), qty: Math.max(1, Math.min(100000, parseInt(l.qty, 10) || 0)), price: Math.max(0, Math.round((parseFloat(l.price) || 0) * 100) / 100), front: url(l.front), back: url(l.back) })).filter((l) => l.name);
  if (!lines.length) return bad('Add at least one item.');
  const miss = lines.find((l) => !l.sku || !l.front);
  if (miss) return bad('"' + miss.name + '" needs a 4over product code (SKU) and a front artwork link.');
  const a = d.ship || {}; const sh = { first_name: clean(a.first, 60), last_name: clean(a.last, 60), company: clean(a.company, 80), address1: clean(a.line1, 120), address2: clean(a.line2, 120), city: clean(a.city, 60), state: clean(a.state, 30), postal_code: clean(a.zip, 15), country: 'US', phone: clean(a.phone, 30) };
  if (!sh.first_name || !sh.address1 || !sh.city || !sh.state || !sh.postal_code) return bad('Fill in the shipping name, street, city, state and ZIP.');
  const body = { source_id: 'MT-' + (1000 + pid) + (d.again ? '-' + Date.now().toString(36) : ''), email: p.email.endsWith('@no-email.muirtech.net') ? '' : p.email, shipping: sh,
    customer: { first_name: sh.first_name, last_name: sh.last_name, company: sh.company, address1: sh.address1, address2: sh.address2, city: sh.city, state: sh.state, postal_code: sh.postal_code, country: 'US', phone: sh.phone },
    return_address: { company: 'MUIR TECH', address1: '12 Harvey Brook Rd', city: 'Wolfeboro', state: 'NH', postal_code: '03894', country: 'US' },
    order_items: lines.map((l) => ({ name: l.name, code: l.sku, quantity: l.qty, price: l.price, metadata: { print_url: l.front, print_url_2: l.back } })),
    order_metadata: { muir_job: 'MT-' + (1000 + pid), blind_ship: 'yes' } };
  const res = await fetch('https://app.orderdesk.me/api/v2/orders', { method: 'POST', headers: { 'ORDERDESK-STORE-ID': env.ORDERDESK_STORE_ID, 'ORDERDESK-API-KEY': env.ORDERDESK_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  const out = res ? await res.json().catch(() => ({})) : {};
  if (!res || !res.ok || out.status === 'error') return bad('Order Desk said: ' + clean(out.message || (res ? res.status : 'no answer'), 200));
  const odId = String((out.order && out.order.id) || '');
  const now = Date.now();
  await env.DB.prepare('INSERT INTO print_orders (project_id, od_id, lines, ship, sent, by) VALUES (?,?,?,?,?,?)').bind(pid, odId, JSON.stringify(lines), JSON.stringify(sh), now, 'muir').run();
  await env.DB.prepare("UPDATE projects SET status='In progress', updated=? WHERE id=?").bind(now, pid).run();
  await notifyCustomer(env, p.email, 'Your print order "' + p.title + '" has gone to print. We will send tracking as soon as it ships.', p.title).catch(() => {});
  return json({ ok: true, orderDeskId: odId });
}
