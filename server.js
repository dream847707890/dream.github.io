/* GPT All · 同源服务
   1) 静态站点
   2) /api/chat  AI 中继：浏览器只连本站，由服务端转发到免费/自定义 OpenAI 兼容端点
      —— 解决国内直连境外匿名端点不稳、CORS、DNS 被干扰导致的「调用失败」
   3) /api/mail/*  站内自建邮箱：账号 / 会话 / 邮件由本站服务端保存，不外接任何外部邮箱
   仅用 Node 内置模块，无框架、无外部邮箱依赖。
*/
'use strict';
const http = require('http');
const net = require('net');
const fs = require('fs');
const path = require('path');
const EDGE = require('./edgeos');

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const ZERO_UP = 'https://text.pollinations.ai/openai';

const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8',
  '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.ico':'image/x-icon',
  '.txt':'text/plain; charset=utf-8', '.webm':'video/webm', '.map':'application/json', '.wasm':'application/wasm' };

function send(res, code, body, type, extra) {
  const b = Buffer.isBuffer(body) ? body : Buffer.from(String(body ?? ''));
  res.writeHead(code, Object.assign({ 'Content-Type': type || 'application/json; charset=utf-8',
    'Content-Length': b.length, 'Cache-Control': 'no-store' }, extra || {}));
  res.end(b);
}
function readJson(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', c => { n += c.length; if (n > limit) { reject(new Error('请求体过大')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(new Error('JSON 格式错误')); } });
    req.on('error', reject);
  });
}
function errMsg(e) { return String((e && e.message) || e || '未知错误').slice(0, 400); }
function fail(res, e, code = 400) { send(res, code, JSON.stringify({ error: { message: errMsg(e) } })); }
function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
}

/* ---------- 静态文件 ---------- */
function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.resolve(ROOT, '.' + rel);
  if (!file.startsWith(ROOT + path.sep)) return send(res, 403, 'forbidden', 'text/plain');
  fs.stat(file, (e, st) => {
    if (e || !st.isFile()) return send(res, 404, 'not found: ' + rel, 'text/plain; charset=utf-8');
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    /* 前端资源禁用强缓存：每次打开都向服务端确认版本，避免用户卡在旧 JS 上 */
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size,
      'Cache-Control': 'no-store, no-cache, must-revalidate', 'Pragma': 'no-cache', 'Expires': '0' });
    fs.createReadStream(file).pipe(res);
  });
}

/* ---------- AI 中继 ----------
   白名单外只允许 https 公网 OpenAI 兼容端点；禁止内网/本地地址，避免被当跳板。
   只转发 /chat/completions 语义的 POST，body 必须是 {messages:[...]}。 */
function safeUpstream(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return null;
    const h = u.hostname.toLowerCase();
    if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[::|::1)/.test(h)) return null;
    return u;
  } catch (_) { return null; }
}
async function relayChat(req, res, body) {
  const relay = body._relay || { up: 'zero' };
  delete body._relay;
  if (!Array.isArray(body.messages)) return fail(res, new Error('缺少 messages'));
  let url, headers = { 'Content-Type': 'application/json' };
  if (relay.up === 'custom') {
    const u = safeUpstream(relay.base || '');
    if (!u) return fail(res, new Error('自定义端点必须是 https 公网地址（不支持内网/本地地址）'));
    let p = u.pathname.replace(/\/$/, '');
    if (!/\/chat\/completions$/.test(p)) p += '/chat/completions';
    url = u.origin + p;
    if (relay.key) headers['Authorization'] = 'Bearer ' + String(relay.key).slice(0, 400);
  } else if (relay.up === 'auto') {
    // 用户在输入栏直接选通道，Key 由服务端自动配置；没配 Key 的通道自动回退到免 Key 官方兼容层
    const c = AUTO_CHANNELS.find(x => x.id === String(relay.ch || ''));
    const key = c && AUTO_KEYS[c.id];
    if (!c || (c.id !== 'auto' && !key)) { url = ZERO_UP; body.model = 'openai'; }
    else if (c.id === 'auto') {
      url = ZERO_UP;
      if (!/^(openai|openai-fast|gpt-oss|gpt-oss-20b)$/.test(String(body.model || ''))) body.model = 'openai';
    } else {
      const u = safeUpstream(c.base);
      if (!u) { url = ZERO_UP; body.model = 'openai'; }
      else {
        let pp = u.pathname.replace(/\/$/, '');
        if (!/\/chat\/completions$/.test(pp)) pp += '/chat/completions';
        url = u.origin + pp;
        headers['Authorization'] = 'Bearer ' + key;
      }
    }
  } else {
    url = ZERO_UP;
    // 匿名层只认这两个别名，其它模型名会被免费层拒绝
    if (!/^(openai|openai-fast|gpt-oss|gpt-oss-20b)$/.test(String(body.model || ''))) body.model = 'openai';
  }
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 60000);
  req.on('close', () => ac.abort());
  try {
    const up = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: ac.signal });
    if (!up.ok) {
      const t = await up.text();
      let msg = t.slice(0, 400);
      try { const j = JSON.parse(t); msg = (j.error && j.error.message) || j.message || msg; } catch (_) {}
      return fail(res, new Error('HTTP ' + up.status + '：' + msg), 502);
    }
    res.writeHead(200, { 'Content-Type': up.headers.get('content-type') || 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
    if (!up.body) { res.end(); return; }
    const reader = up.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!res.write(Buffer.from(value))) await new Promise(r => res.once('drain', r));
    }
    res.end();
  } catch (e) {
    if (!res.headersSent) fail(res, e.name === 'AbortError' ? new Error('上游超时（60 秒无响应）') : e, 502);
    else res.end();
  } finally { clearTimeout(timer); }
}

/* ---------- 站内自建邮箱（完整 Webmail） ----------
   账号 / 会话 / 邮件 / 附件 / 通讯录 / 设置都由本站服务端保存（data/mail.json），
   完全不外接 QQ / 163 / Gmail 等外部邮箱。站内域名 @gptall.mail。
   一封邮件对每个账号有独立 per 状态（文件夹 / 已读 / 星标 / 置顶 / 标签），
   所以多收件人、抄送、删除进回收站、跨设备登录同步都能正确工作。 */
const MAIL_DOMAIN = 'gptall.mail';
const MAIL_FILE = path.join(ROOT, 'data', 'mail.json');
const crypto = require('crypto');
const MAIL_MAX_ATT = 4 * 1024 * 1024;   // 单封附件累计上限
const MAIL_MAX_MAILS = 4000;
let MDB = { users: {}, sessions: {}, mails: [], contacts: {}, settings: {} };
try { MDB = Object.assign(MDB, JSON.parse(fs.readFileSync(MAIL_FILE, 'utf8'))); } catch (_) {}
MDB.contacts = MDB.contacts || {}; MDB.settings = MDB.settings || {};
function mailSave() {
  try { fs.mkdirSync(path.dirname(MAIL_FILE), { recursive: true });
    fs.writeFileSync(MAIL_FILE, JSON.stringify(MDB)); } catch (e) { console.error('mail save:', e.message); }
}
function mHash(pass, salt) { return crypto.scryptSync(String(pass), salt, 32).toString('hex'); }
function mCheckPass(pass, stored) {
  try { const [salt, h] = String(stored).split(':');
    const a = Buffer.from(h, 'hex'), b2 = Buffer.from(mHash(pass, salt), 'hex');
    return a.length === b2.length && crypto.timingSafeEqual(a, b2); } catch (_) { return false; }
}
function mToken() { return crypto.randomBytes(24).toString('hex'); }
function mUser(token) { const e = MDB.sessions[token]; return e && MDB.users[e] ? { email: e, u: MDB.users[e] } : null; }
function mNeed(res, b) { const x = mUser(b.token); if (!x) { fail(res, new Error('登录状态已失效，请重新登录'), 401); return null; } return x; }
function mAddr(a) {
  a = String(a || '').trim().toLowerCase();
  if (a && !a.includes('@')) a += '@' + MAIL_DOMAIN;
  return a;
}
function mAddrList(v) {
  return String(v || '').split(/[,;，；\s]+/).map(x => x.trim()).filter(Boolean).map(mAddr)
    .filter((x, i, arr) => x && arr.indexOf(x) === i).slice(0, 20);
}
function mAttachments(list) {
  if (!Array.isArray(list)) return [];
  let total = 0; const out = [];
  for (const a of list) {
    const name = String((a && a.name) || '附件').slice(0, 120).replace(/[\\/\r\n]/g, '_');
    const data = String((a && a.data) || '');
    const size = Number(a && a.size) || Math.floor(data.length * 0.75);
    if (!data || total + size > MAIL_MAX_ATT) continue;
    total += size;
    out.push({ name, type: String((a && a.type) || 'application/octet-stream').slice(0, 100), size, data });
  }
  return out.slice(0, 10);
}
function mMail(from, toList, ccList, subject, text, opts) {
  opts = opts || {};
  const m = { id: 'm' + Date.now() + crypto.randomBytes(4).toString('hex'),
    from, fromName: opts.fromName || '', to: toList || [], cc: ccList || [],
    subject: String(subject || '(无主题)').slice(0, 200), text: String(text || '').slice(0, 50000),
    date: new Date().toISOString(),
    thread: opts.thread || ('t' + Date.now() + crypto.randomBytes(3).toString('hex')),
    replyTo: opts.replyTo || null, attachments: mAttachments(opts.attachments), per: {} };
  m.per[from] = { box: opts.draft ? 'drafts' : 'sent', read: true, star: false, pinned: false, labels: [] };
  if (!opts.draft) [...(toList || []), ...(ccList || [])].forEach(e => {
    if (!m.per[e]) m.per[e] = { box: 'inbox', read: false, star: false, pinned: false, labels: [] };
  });
  MDB.mails.push(m);
  if (MDB.mails.length > MAIL_MAX_MAILS) MDB.mails = MDB.mails.slice(-MAIL_MAX_MAILS);
  return m;
}
function mFlat(m, email, full) {
  const p = m.per[email] || {}, { per, ...r } = m;
  return Object.assign(r, { toStr: (m.to || []).join(', '), ccStr: (m.cc || []).join(', '),
    read: !!p.read, star: !!p.star, pinned: !!p.pinned, box: p.box || 'none', labels: p.labels || [],
    attachments: (m.attachments || []).map(a => full ? a : { name: a.name, type: a.type, size: a.size }) });
}
function mSettings(e) {
  return Object.assign({ displayName: '', signature: '', autoReply: false, autoReplyText: '' }, MDB.settings[e] || {});
}
function mailRegister(res, b) {
  const name = String(b.name || '').trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
  if (name.length < 3 || name.length > 24) return fail(res, new Error('账号名需 3–24 位字母、数字、下划线或点'));
  const email = name + '@' + MAIL_DOMAIN;
  if (MDB.users[email]) return fail(res, new Error('这个账号已经被注册了，换一个名字或直接登录'));
  const pass = String(b.pass || '');
  if (pass.length < 6) return fail(res, new Error('密码至少 6 位'));
  const salt = crypto.randomBytes(12).toString('hex');
  MDB.users[email] = { email, phone: String(b.phone || '').replace(/\D/g, '').slice(0, 20),
    hash: salt + ':' + mHash(pass, salt), createdAt: new Date().toISOString() };
  const token = mToken(); MDB.sessions[token] = email;
  mMail('system@' + MAIL_DOMAIN, [email], [], '欢迎使用 AI 邮箱',
    '你的站内邮箱已创建成功。\n账号：' + email + '\n\n' +
    '这里和 QQ 邮箱一样：账号密码登录、收件箱/星标/草稿/已发送/回收站、多收件人与抄送、附件、搜索、通讯录、签名与自动回复，' +
    '还能用「模拟注册」收到真实投递的验证码；AI 与你共用这个账号，能直接读出验证码并代发邮件。\n\n' +
    '账号、密码、会话、邮件、附件都由本站服务端保存，换设备登录同一个账号内容仍在。\n\n' +
    '注意：@' + MAIL_DOMAIN + ' 是站内域名，只在本站账号之间投递，不能接收来自互联网的外部邮件。');
  mailSave();
  send(res, 200, JSON.stringify({ ok: true, email, token, domain: MAIL_DOMAIN }));
}
function mailLogin(res, b) {
  const email = mAddr(b.email);
  const u = MDB.users[email];
  if (!u || !mCheckPass(b.pass || '', u.hash)) return fail(res, new Error('账号或密码不对'));
  const token = mToken(); MDB.sessions[token] = email; mailSave();
  send(res, 200, JSON.stringify({ ok: true, email, token, phone: u.phone }));
}
function mailLogout(res, b) { if (b.token) { delete MDB.sessions[b.token]; mailSave(); } send(res, 200, JSON.stringify({ ok: true })); }
function mailBox(res, b) {
  const x = mNeed(res, b); if (!x) return;
  const e = x.email, box = ['inbox', 'star', 'sent', 'drafts', 'trash', 'all'].includes(b.box) ? b.box : 'inbox';
  const q = String(b.q || '').trim().toLowerCase().slice(0, 100);
  const all = MDB.mails.filter(m => m.per[e] && m.per[e].box !== 'none');
  const counts = { inbox: 0, sent: 0, drafts: 0, trash: 0, star: 0, unread: 0 };
  all.forEach(m => { const p = m.per[e];
    if (p.box === 'inbox') { counts.inbox++; if (!p.read) counts.unread++; }
    else if (p.box === 'sent') counts.sent++;
    else if (p.box === 'drafts') counts.drafts++;
    else if (p.box === 'trash') counts.trash++;
    if (p.star && p.box !== 'trash') counts.star++;
  });
  let list = all.filter(m => { const p = m.per[e];
    if (box === 'star') return p.star && p.box !== 'trash';
    if (box === 'all') return p.box !== 'trash';
    return p.box === box;
  });
  if (q) list = list.filter(m => [m.subject, m.text, m.from, m.fromName, (m.to || []).join(','),
    (m.cc || []).join(','), (m.attachments || []).map(a => a.name).join(',')]
    .join(' ').toLowerCase().includes(q));
  list.sort((a, c) => {
    const pa = a.per[e], pc = c.per[e];
    if (!!pc.pinned !== !!pa.pinned) return pc.pinned ? 1 : -1;
    return new Date(c.date) - new Date(a.date);
  });
  const quotaUsed = all.reduce((n, m) => n + (m.attachments || []).reduce((s, a) => s + (a.size || 0), 0), 0);
  send(res, 200, JSON.stringify({ ok: true, email: e, box, domain: MAIL_DOMAIN,
    mails: list.slice(0, 300).map(m => mFlat(m, e, false)), counts,
    users: Object.keys(MDB.users).filter(v => v !== e),
    contacts: MDB.contacts[e] || [], settings: mSettings(e),
    quota: { used: quotaUsed, max: MAIL_MAX_ATT * 20 },
    account: { phone: x.u.phone, createdAt: x.u.createdAt } }));
}
function mailRead(res, b) {
  const x = mNeed(res, b); if (!x) return;
  const m = MDB.mails.find(v => v.id === b.id && v.per[x.email]);
  if (!m) return fail(res, new Error('找不到这封邮件'));
  m.per[x.email].read = true; mailSave();
  send(res, 200, JSON.stringify({ ok: true, mail: mFlat(m, x.email, true) }));
}
function mailAction(res, b) {
  const x = mNeed(res, b); if (!x) return;
  const e = x.email, ids = Array.isArray(b.ids) ? b.ids.slice(0, 300) : [], act = String(b.act || '');
  let n = 0;
  ids.forEach(id => {
    const m = MDB.mails.find(v => v.id === id && v.per[e]); if (!m) return;
    const p = m.per[e];
    if (act === 'read') p.read = true;
    else if (act === 'unread') p.read = false;
    else if (act === 'star' || act === 'unstar') p.star = act === 'star';
    else if (act === 'pin') p.pinned = !p.pinned;
    else if (act === 'trash') p.box = 'trash';
    else if (act === 'restore') p.box = (m.from === e ? 'sent' : 'inbox');
    else if (act === 'purge') {
      delete m.per[e];
      if (!Object.keys(m.per).length) MDB.mails = MDB.mails.filter(v => v !== m);
    } else if (act === 'label') {
      const l = String(b.label || '').slice(0, 20); p.labels = p.labels || [];
      if (l && !p.labels.includes(l)) p.labels.push(l);
    }
    n++;
  });
  if (n) mailSave();
  send(res, 200, JSON.stringify({ ok: true, count: n }));
}
function mailDraft(res, b) {
  const x = mNeed(res, b); if (!x) return;
  const e = x.email, id = String(b.id || '');
  let d = id ? MDB.mails.find(m => m.id === id && m.per[e] && m.per[e].box === 'drafts') : null;
  const to = mAddrList(b.to), cc = mAddrList(b.cc);
  if (d) {
    d.to = to; d.cc = cc; d.subject = String(b.subject || '').slice(0, 200);
    d.text = String(b.text || '').slice(0, 50000); d.attachments = mAttachments(b.attachments);
    d.date = new Date().toISOString();
  } else {
    d = mMail(e, to, cc, b.subject, b.text, { draft: true, attachments: b.attachments });
  }
  mailSave();
  send(res, 200, JSON.stringify({ ok: true, id: d.id }));
}
function mailSend(res, b) {
  const x = mNeed(res, b); if (!x) return;
  const e = x.email, to = mAddrList(b.to), cc = mAddrList(b.cc);
  if (!to.length) return fail(res, new Error('请填至少一个收件人'));
  const bad = [...to, ...cc].filter(a => !MDB.users[a] || !a.endsWith('@' + MAIL_DOMAIN));
  if (bad.length) return fail(res, new Error('这些收件人不是本站账号：' + bad.join('、') + '。站内邮箱只在本站账号之间投递，不外接外部邮箱。'));
  const st = mSettings(e);
  let text = String(b.text || '');
  if (st.signature && !text.includes(st.signature)) text += '\n\n--\n' + st.signature;
  if (b.draftId) {
    const d = MDB.mails.find(m => m.id === b.draftId && m.per[e] && m.per[e].box === 'drafts');
    if (d) delete d.per[e];
  }
  const m = mMail(e, to, cc, b.subject, text,
    { fromName: st.displayName, thread: b.thread || null, replyTo: b.replyTo || null, attachments: b.attachments });
  let auto = 0;
  [...new Set([...to, ...cc])].forEach(a => {
    const s = MDB.settings[a];
    if (s && s.autoReply && a !== e) {
      mMail(a, [e], [], '自动回复：' + (m.subject || ''),
        String(s.autoReplyText || '您好，我现在不方便回复，稍后会处理您的邮件。').slice(0, 5000),
        { thread: m.thread });
      auto++;
    }
  });
  mailSave();
  send(res, 200, JSON.stringify({ ok: true, id: m.id, to: to.join(', '), cc: cc.join(', '), autoReplies: auto, thread: m.thread }));
}
/* 模拟「用 AI 邮箱去注册一个东西」：真实投递一封带 6 位验证码的站内邮件 */
function mailVerify(res, b) {
  const x = mNeed(res, b); if (!x) return;
  const site = String(b.site || '示例站点').trim().slice(0, 40).replace(/[<>]/g, '');
  const code = String(crypto.randomInt(100000, 999999));
  mMail('noreply@' + MAIL_DOMAIN, [x.email], [], site + ' · 注册验证码',
    '你（或 AI）正在用 ' + x.email + ' 注册 ' + site + '。\n本次验证码是 ' + code + '，10 分钟内有效。\n\n' +
    '这是站内邮箱系统发出的真实站内邮件，AI 和你共用这个账号，可以直接读出这个验证码。',
    { fromName: site + ' 安全中心' });
  mailSave();
  send(res, 200, JSON.stringify({ ok: true, sent: true, site }));
}
function mailContacts(res, b) {
  const x = mNeed(res, b); if (!x) return;
  const e = x.email, act = String(b.act || 'list'), addr = mAddr(b.email), name = String(b.name || '').slice(0, 40);
  MDB.contacts[e] = MDB.contacts[e] || [];
  if (act === 'add') {
    if (!MDB.users[addr]) return fail(res, new Error(addr + ' 不是本站邮箱账号'));
    if (!MDB.contacts[e].some(c => c.email === addr))
      MDB.contacts[e].push({ email: addr, name: name || addr.split('@')[0] });
  } else if (act === 'del') MDB.contacts[e] = MDB.contacts[e].filter(c => c.email !== addr);
  mailSave();
  send(res, 200, JSON.stringify({ ok: true, contacts: MDB.contacts[e] }));
}
function mailSettings(res, b) {
  const x = mNeed(res, b); if (!x) return;
  const e = x.email;
  if (b.save) {
    MDB.settings[e] = Object.assign(MDB.settings[e] || {}, {
      displayName: String(b.displayName || '').slice(0, 40),
      signature: String(b.signature || '').slice(0, 500),
      autoReply: !!b.autoReply,
      autoReplyText: String(b.autoReplyText || '').slice(0, 2000) });
    mailSave();
  }
  send(res, 200, JSON.stringify({ ok: true, settings: mSettings(e) }));
}

/* ---------- 忘记密码（站内邮箱） ---------- */
function mailRecover(res, b) {
  const email = mAddr(b.email);
  const u = MDB.users[email];
  if (!u) return fail(res, new Error('没有这个邮箱账号'));
  const phone = String(b.phone || '').replace(/\D/g, '');
  if (!u.phone || u.phone !== phone) return fail(res, new Error('手机号与注册时登记的不一致'));
  const pass = String(b.newPass || '');
  if (pass.length < 6) return fail(res, new Error('新密码至少 6 位'));
  const salt = crypto.randomBytes(12).toString('hex');
  u.hash = salt + ':' + mHash(pass, salt);
  for (const [t, e] of Object.entries(MDB.sessions)) if (e === email) delete MDB.sessions[t];
  mailSave();
  send(res, 200, JSON.stringify({ ok: true, email }));
}

/* ---------- 工作台账号系统（「我的」） ---------- */
const USER_FILE = path.join(ROOT, 'data', 'users.json');
let UDB = { users: {}, sessions: {} };
try { UDB = Object.assign(UDB, JSON.parse(fs.readFileSync(USER_FILE, 'utf8'))); } catch (_) {}
function userSave() { try { fs.mkdirSync(path.dirname(USER_FILE), { recursive: true });
  fs.writeFileSync(USER_FILE, JSON.stringify(UDB)); } catch (e) { console.error('user save:', e.message); } }
function uFind(account) {
  const a = String(account || '').trim().toLowerCase();
  if (UDB.users[a]) return { name: a, u: UDB.users[a] };
  for (const [name, u] of Object.entries(UDB.users)) {
    if ((u.phone && u.phone === a) || (u.email && u.email.toLowerCase() === a)) return { name, u };
  }
  return null;
}
function uToken() { return crypto.randomBytes(24).toString('hex'); }
function uMe(token) { const n = UDB.sessions[token]; return n && UDB.users[n] ? { name: n, u: UDB.users[n] } : null; }
function uPublic(name, u) { return { name, nick: u.nick || name, avatar: u.avatar || '', phone: u.phone || '',
  email: u.email || '', settings: u.settings || {}, createdAt: u.createdAt }; }
function userRegister(res, b) {
  const name = String(b.name || '').trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
  if (name.length < 2 || name.length > 24) return fail(res, new Error('账号名需 2–24 位字母、数字、下划线或点（也可用姓名拼音）'));
  if (UDB.users[name]) return fail(res, new Error('这个账号名已被使用'));
  const pass = String(b.pass || ''); if (pass.length < 6) return fail(res, new Error('密码至少 6 位'));
  const phone = String(b.phone || '').replace(/\D/g, '').slice(0, 20);
  const email = String(b.email || '').trim().toLowerCase().slice(0, 120);
  if (phone && Object.values(UDB.users).some(u => u.phone === phone)) return fail(res, new Error('这个手机号已被注册'));
  if (email && Object.values(UDB.users).some(u => u.email && u.email.toLowerCase() === email)) return fail(res, new Error('这个邮箱已被注册'));
  const salt = crypto.randomBytes(12).toString('hex');
  UDB.users[name] = { name, hash: salt + ':' + mHash(pass, salt), phone, email,
    avatar: String(b.avatar || '').slice(0, 200000), nick: String(b.nick || name).slice(0, 30),
    settings: b.settings && typeof b.settings === 'object' ? b.settings : {}, createdAt: new Date().toISOString() };
  const token = uToken(); UDB.sessions[token] = name; userSave();
  send(res, 200, JSON.stringify({ ok: true, token, user: uPublic(name, UDB.users[name]) }));
}
function userLogin(res, b) {
  const x = uFind(b.account); if (!x) return fail(res, new Error('账号不存在'));
  if (!mCheckPass(b.pass || '', x.u.hash)) return fail(res, new Error('密码不对'));
  const token = uToken(); UDB.sessions[token] = x.name; userSave();
  send(res, 200, JSON.stringify({ ok: true, token, user: uPublic(x.name, x.u) }));
}
function userRecover(res, b) {
  const x = uFind(b.account); if (!x) return fail(res, new Error('账号不存在'));
  const phone = String(b.phone || '').replace(/\D/g, '');
  if (!x.u.phone || x.u.phone !== phone) return fail(res, new Error('手机号与注册时登记的不一致'));
  const pass = String(b.newPass || ''); if (pass.length < 6) return fail(res, new Error('新密码至少 6 位'));
  const salt = crypto.randomBytes(12).toString('hex'); x.u.hash = salt + ':' + mHash(pass, salt);
  for (const [t, n] of Object.entries(UDB.sessions)) if (n === x.name) delete UDB.sessions[t];
  userSave(); send(res, 200, JSON.stringify({ ok: true, name: x.name }));
}
function uNeed(res, b) { const x = uMe(b.token); if (!x) { fail(res, new Error('登录已失效，请重新登录'), 401); return null; } return x; }
function userMe(res, b) { const x = uNeed(res, b); if (x) send(res, 200, JSON.stringify({ ok: true, user: uPublic(x.name, x.u) })); }
function userUpdate(res, b) {
  const x = uNeed(res, b); if (!x) return;
  if (b.nick !== undefined) x.u.nick = String(b.nick).slice(0, 30);
  if (b.avatar !== undefined) x.u.avatar = String(b.avatar).slice(0, 200000);
  if (b.phone !== undefined) x.u.phone = String(b.phone).replace(/\D/g, '').slice(0, 20);
  if (b.email !== undefined) x.u.email = String(b.email).trim().toLowerCase().slice(0, 120);
  if (b.settings && typeof b.settings === 'object') x.u.settings = Object.assign(x.u.settings || {}, b.settings);
  userSave(); send(res, 200, JSON.stringify({ ok: true, user: uPublic(x.name, x.u) }));
}
function userLogout(res, b) { if (b.token) { delete UDB.sessions[b.token]; userSave(); } send(res, 200, JSON.stringify({ ok: true })); }

/* ---------- 桌面版 / 快捷方式下载 ----------
   把整站静态资源内联成单文件 HTML，API 指向当前站点域名，双击即可打开，功能与网页版一致。*/
const PLATFORMS = ['windows','mac','iphone','ipad','android','harmony','linux','chromeos'];
function platformOf(ua) {
  const u = String(ua || '').toLowerCase();
  if (/harmony|harmonyos|hongmeng/.test(u)) return 'harmony';
  if (/iphone|ipod/.test(u)) return 'iphone';
  if (/ipad/.test(u)) return 'ipad';
  if (/android/.test(u)) return 'android';
  if (/macintosh|mac os x/.test(u)) return 'mac';
  if (/cros/.test(u)) return 'chromeos';
  if (/windows/.test(u)) return 'windows';
  if (/linux/.test(u)) return 'linux';
  return 'windows';
}
const SHARE_HOST = 'a067473a40711b7b9.app.workbuddy.host';
const SHARE_CODE = 'J5ARSIYNDK';
function siteOrigin(req) {
  const h = String((req && req.headers && (req.headers.host || req.headers['x-forwarded-host'])) || '');
  // 内部探测/转发带的 127.0.0.1 不能写进桌面版，固定用对外分享域名
  if (!h || /^(localhost|127\.|0\.0\.0\.0|\[::|\s*$)/i.test(h)) return 'https://' + SHARE_HOST;
  return 'https://' + h;
}
function desktopHTML(req) {
  let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  html = html.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + css + '\n</style>');
  ['app.js','device.js','browser.js','mail.js','mine.js','attach.js','modes.js','video2.js','extcenter.js','sync.js'].forEach(f => {
    const js = fs.readFileSync(path.join(ROOT, f), 'utf8');
    // 用函数式替换，避免 JS 内容里的 $& / $' 被当成替换模式
    html = html.replace('<script src="' + f + '"></script>', () => '<script>\n' + js + '\n</script>');
  });
  // 单文件从本机打开时是 file:// 源，这里把所有 /api/ 请求改成带 sharecode 的站点绝对地址
  const bridge = '<script>\n(function(){var O=' + JSON.stringify(siteOrigin(req)) +
    ',S="sharecode=' + SHARE_CODE + '",F=window.fetch;window.fetch=function(u,o){var s=String(u);' +
    'if(s.charAt(0)==="/")s=O+s;if(s.indexOf(O)===0&&s.indexOf("/api/")>-1&&s.indexOf("sharecode=")<0)' +
    's+=(s.indexOf("?")>-1?"&":"?")+S;return F.call(this,s,o)};})();\n</script>';
  html = html.replace('<style>', bridge + '\n<style>');
  html = html.replace(/<title>[^<]*<\/title>/, '<title>GPT All · 桌面版</title>');
  return Buffer.from(html, 'utf8');
}
function downloadDesktop(req, res, b) {
  const pf = PLATFORMS.includes(b.platform) ? b.platform : platformOf(req.headers['user-agent']);
  const buf = desktopHTML(req);
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': buf.length,
    'Content-Disposition': 'attachment; filename="GPT-All-Desktop-' + pf + '.html"' });
  res.end(buf);
}
/* 桌面应用安装包清单：打包产物放 downloads/，同时给出 SHA256 与签名状态 */
const DOWNLOAD_DIR = path.join(ROOT, 'downloads');
function appList(res) {
  let files = [];
  try { files = fs.readdirSync(DOWNLOAD_DIR).filter(f => !f.startsWith('.') && f !== 'checksums.json'); } catch (_) {}
  let sums = {}, note = '';
  try { const j = JSON.parse(fs.readFileSync(path.join(DOWNLOAD_DIR, 'checksums.json'), 'utf8'));
    sums = j.files || {}; note = j.note || ''; } catch (_) {}
  const items = files.map(f => {
    const st = fs.statSync(path.join(DOWNLOAD_DIR, f));
    const c = sums[f] || {};
    return { name: f, size: st.size, sha256: c.sha256 || '', signed: !!c.sig,
      sig: c.sig || '', platform: /\.exe$/i.test(f) ? 'windows' : /AppImage$/i.test(f) ? 'linux' : /\.html$/i.test(f) ? 'web' : 'other' };
  });
  send(res, 200, JSON.stringify({ ok: true, items, note, signed: items.some(x => x.signed) }));
}
function downloadShortcut(req, res, b) {
  const pf = PLATFORMS.includes(b.platform) ? b.platform : platformOf(req.headers['user-agent']);
  const url = siteOrigin(req) + '/?sharecode=' + SHARE_CODE;
  let body, name, type;
  if (pf === 'windows') { body = '[InternetShortcut]\r\nURL=' + url + '\r\nIconIndex=0\r\n'; name = 'GPT-All-Windows.url'; type = 'application/octet-stream'; }
  else { body = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n' +
    '<plist version="1.0"><dict><key>URL</key><string>' + url + '</string></dict></plist>\n'; name = 'GPT-All-Mac.webloc'; type = 'application/octet-stream'; }
  send(res, 200, body, type, { 'Content-Disposition': 'attachment; filename="' + name + '"' });
}
/* Mojang 官方版本元数据代理（只放行 Mojang 域名，避免被当通用代理） */
async function mcMeta(res, b) {
  const u = safeUpstream(String(b.url || ''));
  if (!u || !/(mojang\.com|minecraft\.net)$/.test(u.hostname)) return fail(res, new Error('只允许 Mojang 官方版本元数据地址'));
  try { const r = await fetch(u.href, { signal: AbortSignal.timeout(15000) });
    const t = await r.text(); send(res, 200, t, 'application/json; charset=utf-8');
  } catch (e) { fail(res, e); }
}

/* ---------- 拓展中心：发布 / 不发布 / 所有人可见 ----------
   发布后任何打开本站的人都能在「拓展中心」看到并安装；不发布则只在本机 EXTS 里自用。*/
const EXT_FILE = path.join(ROOT, 'data', 'exts.json');
let EDB = { items: [] };
try { EDB = Object.assign(EDB, JSON.parse(fs.readFileSync(EXT_FILE, 'utf8'))); } catch (_) {}
function extSave(){ try{ fs.mkdirSync(path.dirname(EXT_FILE),{recursive:true});
  fs.writeFileSync(EXT_FILE, JSON.stringify(EDB)); }catch(e){ console.error('ext save:',e.message); } }
function extPublic(e){ return { id:e.id, name:e.name, desc:e.desc, code:e.code,
  author:e.author, at:e.at, installs:e.installs||0 }; }
function extList(res){ send(res,200,JSON.stringify({ok:true,items:EDB.items.slice().reverse().map(extPublic),domain:SHARE_HOST})); }
function extPublish(res,b){
  const code=String(b.code||'').slice(0,30000), name=String(b.name||'').trim().slice(0,60);
  const desc=String(b.desc||'').trim().slice(0,160);
  if(!code||!name) return fail(res,new Error('扩展名和代码不能为空'));
  const me=b.token?uMe(b.token):null;
  const author=me?(me.u.nick||me.name):'匿名访客';
  let e;
  if(b.ownerKey){ e=EDB.items.find(x=>x.id===b.id&&x.ownerKey===b.ownerKey); }
  if(e){ e.name=name; e.desc=desc; e.code=code; e.at=Date.now(); }
  else {
    if(EDB.items.length>=300) return fail(res,new Error('拓展中心已满（300 个），请稍后再发布'));
    e={id:'ex'+Date.now().toString(36)+crypto.randomBytes(3).toString('hex'),
       name,desc,code,author,at:Date.now(),installs:0,ownerKey:crypto.randomBytes(16).toString('hex')};
    EDB.items.push(e);
  }
  extSave(); send(res,200,JSON.stringify({ok:true,id:e.id,ownerKey:e.ownerKey,published:true}));
}
function extUnpublish(res,b){
  const i=EDB.items.findIndex(x=>x.id===b.id&&x.ownerKey===b.ownerKey);
  if(i<0) return fail(res,new Error('找不到这个已发布扩展，或管理码不匹配'));
  EDB.items.splice(i,1); extSave(); send(res,200,JSON.stringify({ok:true}));
}
function extInstall(res,b){
  const e=EDB.items.find(x=>x.id===b.id); if(!e) return fail(res,new Error('这个扩展已被作者下架'));
  e.installs=(e.installs||0)+1; extSave(); send(res,200,JSON.stringify({ok:true,installs:e.installs}));
}

/* ---------- 对话云同步：登录后跨设备，退出后回本机 ---------- */
const CLOUD_FILE=path.join(ROOT,'data','cloud.json');
let CDB={}; try{ CDB=JSON.parse(fs.readFileSync(CLOUD_FILE,'utf8'))||{}; }catch(_){ }
function cloudSave(){ try{ fs.mkdirSync(path.dirname(CLOUD_FILE),{recursive:true});
  fs.writeFileSync(CLOUD_FILE,JSON.stringify(CDB)); }catch(e){ console.error('cloud save:',e.message); } }
function syncPull(res,b){
  const x=uMe(b.token); if(!x) return fail(res,new Error('登录已失效，请重新登录'),401);
  const c=CDB[x.name]||{chats:[],at:0};
  send(res,200,JSON.stringify({ok:true,chats:c.chats||[],at:c.at||0,name:x.name}));
}
function syncPush(res,b){
  const x=uMe(b.token); if(!x) return fail(res,new Error('登录已失效，请重新登录'),401);
  const chats=Array.isArray(b.chats)?b.chats.slice(0,200):[];
  if(JSON.stringify(chats).length>4*1024*1024) return fail(res,new Error('云端会话过大（>4MB），请删掉一些旧对话'));
  const prev=CDB[x.name]||{chats:[],at:0};
  if(b.at&&b.at<prev.at) return send(res,200,JSON.stringify({ok:true,at:prev.at,skipped:true}));
  const at=Date.now(); CDB[x.name]={chats,at}; cloudSave();
  send(res,200,JSON.stringify({ok:true,at}));
}

/* ---------- 上传日志上报（只记录文件名/类型/大小/动作，不收文件内容） ---------- */
const LOG_FILE=path.join(ROOT,'data','logs.json');
let LDB={items:[]}; try{ LDB=Object.assign(LDB,JSON.parse(fs.readFileSync(LOG_FILE,'utf8'))); }catch(_){}
function logSave(){ try{ fs.mkdirSync(path.dirname(LOG_FILE),{recursive:true});
  fs.writeFileSync(LOG_FILE,JSON.stringify(LDB)); }catch(e){ console.error('log save:',e.message); } }
function logReport(res,b){
  const arr=Array.isArray(b.entries)?b.entries.slice(0,100):[];
  const me=b.token?uMe(b.token):null;
  arr.forEach(x=>LDB.items.push({t:Number(x.t)||Date.now(),act:String(x.act||'').slice(0,40),
    name:String(x.name||'').slice(0,160),size:Number(x.size)||0,by:me?me.name:'guest'}));
  if(LDB.items.length>1000) LDB.items=LDB.items.slice(-1000);
  logSave(); send(res,200,JSON.stringify({ok:true,count:LDB.items.length,added:arr.length}));
}
function logList(res,b){
  const me=b.token?uMe(b.token):null;
  const items=LDB.items.filter(x=>!me||x.by===me.name).slice(-100).reverse();
  send(res,200,JSON.stringify({ok:true,items}));
}

/* ---------- 虚拟机实例状态：单台 GPT ALL OS 的服务端开机/关机记录 ---------- */
const VM_FILE=path.join(ROOT,'data','vm.json');
const VM_IDS=['gbtallui'];
let VDB={instances:{}};
try{ VDB=Object.assign(VDB,JSON.parse(fs.readFileSync(VM_FILE,'utf8'))||{}); }catch(_){}
if(!VDB.instances) VDB.instances={};
VM_IDS.forEach((id,i)=>{ if(!VDB.instances[id]) VDB.instances[id]={id:'VM-'+String(i+1).padStart(3,'0'),boots:0,lastBoot:0,on:false}; });
function vmSave(){ try{ fs.mkdirSync(path.dirname(VM_FILE),{recursive:true});
  fs.writeFileSync(VM_FILE,JSON.stringify(VDB)); }catch(e){ console.error('vm save:',e.message); } }
function vmState(res){
  const machines={}; VM_IDS.forEach(id=>{ const x=vmUrl(id); machines[id]={configured:!!x.url,source:x.source}; });
  send(res,200,JSON.stringify({ok:true,instances:VDB.instances,machines}));
}
function vmBoot(res,b){
  const id=String(b.os||'');
  if(!VM_IDS.includes(id)) return fail(res,new Error('未知虚拟机实例'));
  const x=VDB.instances[id], on=b.on!==false;
  if(on){ x.boots=(x.boots||0)+1; x.lastBoot=Date.now(); }
  x.on=on; vmSave();
  send(res,200,JSON.stringify({ok:true,instances:VDB.instances}));
}

/* ---------- 真实系统自动接入：服务端预置地址 / 保存地址 / 一键配置脚本 ----------
   真正的 Windows 虚拟机需要 CPU 虚拟化 + 系统镜像 + 授权，网页与本站的托管 Node 服务都没有这些能力。
   能自动化的部分全部自动化：服务端预置/记住真实远程桌面地址、生成一键装机脚本、网页自动接管并直入。 */
const VM_ENV = {
  gbtallui: String(process.env.VM_GBTALLUI_URL || '').trim(),
  win7:  String(process.env.VM_WIN7_URL || '').trim(),
  win10: String(process.env.VM_WIN10_URL || '').trim(),
  win11: String(process.env.VM_WIN11_URL || '').trim()
};
const VM_PORTS = [6080, 6081, 8080, 8006, 5900, 9222];
function vmUrl(id) {
  if (VM_ENV[id]) return { url: VM_ENV[id], source: 'env' };
  const s = String((VDB.instances[id] && VDB.instances[id].remote) || '').trim();
  if (s) return { url: s, source: 'saved' };
  return { url: '', source: 'none' };
}
function safeRemote(u) {
  const s = String(u || '').trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s) || s.length > 600) return null;
  return s;
}
function vmAuto(res) {
  const machines = {};
  VM_IDS.forEach(id => {
    const x = vmUrl(id), inst = VDB.instances[id] || {};
    machines[id] = { url: x.url, source: x.source, configured: !!x.url,
      instance: inst.id, boots: inst.boots || 0, on: !!inst.on };
  });
  send(res, 200, JSON.stringify({ ok: true, machines, ports: VM_PORTS, host: SHARE_HOST }));
}
function vmRemoteSave(res, b) {
  const id = String(b.os || '');
  if (!VM_IDS.includes(id)) return fail(res, new Error('未知虚拟机实例'));
  const u = safeRemote(b.url);
  if (u === null) return fail(res, new Error('地址必须是 http:// 或 https:// 开头，且不超过 600 字符'));
  if (u) VDB.instances[id].remote = u; else delete VDB.instances[id].remote;
  vmSave();
  send(res, 200, JSON.stringify({ ok: true, url: u, source: vmUrl(id).source }));
}
async function vmProbe(res, b) {
  const id = String(b.os || '');
  if (!VM_IDS.includes(id)) return fail(res, new Error('未知虚拟机实例'));
  const u = vmUrl(id).url;
  if (!u) return send(res, 200, JSON.stringify({ ok: true, ready: false, reason: 'none' }));
  try {
    const r = await fetch(u, { method: 'GET', signal: AbortSignal.timeout(4000) });
    send(res, 200, JSON.stringify({ ok: true, ready: true, status: r.status }));
  } catch (e) { send(res, 200, JSON.stringify({ ok: true, ready: false, reason: errMsg(e) })); }
}

/* 一键配置脚本：在本机自动装 VirtualBox、下载微软官方 ISO、无人值守装好真实 Windows、
   启动网页版接入网关，最后带接入地址自动打开本站。用户只需运行这一次。 */
function vmSetupScript(os) {
  const cfg = {
    win11: { label: 'Windows 11', ostype: 'Windows11_64', isoUrl: 'https://go.microsoft.com/fwlink/?LinkId=2382601&clcid=0x804&culture=zh-cn&country=cn',
      isoName: 'Win11-Enterprise-Eval-zh-cn.iso', official: 'https://www.microsoft.com/zh-cn/evalcenter/download-windows-11-enterprise',
      note: '微软评估中心官方 90 天评估 ISO（简体中文，约 8.5 GB，正版且不需要产品密钥）' },
    win10: { label: 'Windows 10', ostype: 'Windows10_64', isoUrl: '', isoName: '',
      official: 'https://www.microsoft.com/zh-cn/software-download/windows10ISO',
      note: '微软不提供可脚本直链下载的 ISO，脚本会打开官方下载页，你下载后把 ISO 路径告诉脚本一次即可' },
    win7: { label: 'Windows 7', ostype: 'Windows7_64', isoUrl: '', isoName: '',
      official: 'https://support.microsoft.com/zh-cn/windows/windows-7-%E6%94%AF%E6%8C%81%E5%B7%B2%E7%BB%93%E6%9D%9F-3cf9c7c0-b5ad-0c00-8d97-7a3a7c8c2f57',
      note: '微软已结束支持且不再提供官方 ISO，需要你自备正版安装介质 / ISO' }
  }[os];
  if (!cfg) return '';
  const site = 'https://' + SHARE_HOST + '/?sharecode=' + SHARE_CODE;
  const L = [];
  const p = s => L.push(s);
  p('# GPT All · 一键配置真实 ' + cfg.label + ' 虚拟机');
  p('# 来源：本站自动生成 | 官方镜像：' + cfg.official);
  p('# 用法：右键「使用 PowerShell 运行」，或管理员 PowerShell 里执行：');
  p('#   powershell -ExecutionPolicy Bypass -File .\\GPTAll-' + os.toUpperCase() + '-Setup.ps1');
  p('# 运行一次后，本站侧栏对应虚拟机点开就直接进入这台真实 Windows。');
  p('param(');
  p("  [ValidateSet('win7','win10','win11')][string]$Os = '" + os + "',");
  p("  [string]$IsoPath = ''");
  p(')');
  p("$ErrorActionPreference = 'Stop'");
  p("$Site = '" + site + "'");
  p("$Vm = 'GPTAll-' + $Os.ToUpper()");
  p("$Dir = Join-Path $env:USERPROFILE 'GPTAll-VM'");
  p("$null = New-Item -ItemType Directory -Force -Path $Dir");
  p("function Say($t){ Write-Host ''; Write-Host ('== ' + $t) -ForegroundColor Cyan }");
  p("function Need($t){ Write-Host ('[!] ' + $t) -ForegroundColor Yellow }");
  p("Say 'GPT All · 自动配置真实 " + cfg.label + " 虚拟机（" + cfg.note + "）'");
  p("Write-Host '要求：本机开启 CPU 虚拟化（BIOS 里 Intel VT-x / AMD-V）、内存 >= 8 GB、可用磁盘 >= 60 GB。'");
  p('');
  p("Say '1/7 检查 VirtualBox'");
  p("$Vbm = @('C:\\Program Files\\Oracle\\VirtualBox\\VBoxManage.exe', 'D:\\Program Files\\Oracle\\VirtualBox\\VBoxManage.exe') | Where-Object { Test-Path $_ } | Select-Object -First 1");
  p('if (-not $Vbm) {');
  p("  Say '未装 VirtualBox，正在通过 winget 自动安装（会弹一次 UAC，确认即可）'");
  p('  winget install -e --id Oracle.VirtualBox --accept-source-agreements --accept-package-agreements');
  p("  $Vbm = 'C:\\Program Files\\Oracle\\VirtualBox\\VBoxManage.exe'");
  p('}');
  p("if (-not (Test-Path $Vbm)) { throw '未找到 VBoxManage.exe：请手动安装 VirtualBox 后重跑本脚本' }");
  p('');
  p("Say '2/7 准备微软官方 / 正版 Windows 镜像'");
  p("if (-not $IsoPath) {");
  if (cfg.isoUrl) {
    p("  $IsoPath = Join-Path $Dir '" + cfg.isoName + "'");
    p("  if (-not (Test-Path $IsoPath) -or (Get-Item $IsoPath).Length -lt 1000000000) {");
    p("    Say '从微软评估中心下载官方 ISO（约 8.5 GB，取决于网速，可最小化窗口等待）'");
    p("    & curl.exe -L --fail --retry 3 -o $IsoPath '" + cfg.isoUrl + "'");
    p('  }');
  } else {
    p("  Start-Process '" + cfg.official + "'");
    p("  $IsoPath = (Read-Host '请从上面打开的微软官方页面下载正版 ISO，然后把 ISO 完整路径粘贴到这里并回车').Trim('\"')");
  }
  p('}');
  p("if (-not (Test-Path $IsoPath)) { throw ('找不到 ISO 文件：' + $IsoPath + '。可重跑脚本并用 -IsoPath 指定路径') }");
  p('');
  p("Say '3/7 创建虚拟机（4 GB 内存 / 2 核 / 60 GB 磁盘）'");
  p("$Old = & $Vbm list vms | Select-String ('\"' + $Vm + '\"')");
  p("if ($Old) { & $Vbm controlvm $Vm poweroff 2>$null; Start-Sleep -Seconds 2; & $Vbm unregistervm $Vm --delete }");
  p("& $Vbm createvm --name $Vm --ostype '" + cfg.ostype + "' --register");
  p("& $Vbm modifyvm $Vm --memory 4096 --cpus 2 --vram 128 --ioapic on --graphicscontroller vboxsvga --nic1 nat --natpf1 'vnc,tcp,,5901,,5900' --natpf1 'rdp,tcp,,33891,,3389' --vrde on --vrdeport 5001 --clipboard bidirectional --draganddrop bidirectional");
  p("$Vdi = Join-Path $Dir ($Vm + '.vdi')");
  p("if (-not (Test-Path $Vdi)) { & $Vbm createhd --filename $Vdi --size 60000 --format VDI }");
  p("& $Vbm storagectl $Vm --name SATA --add sata --controller IntelAhci");
  p("& $Vbm storageattach $Vm --storagectl SATA --port 0 --device 0 --type hdd --medium $Vdi");
  p("& $Vbm storagectl $Vm --name IDE --add ide");
  p('');
  p("Say '4/7 无人值守安装真实 Windows（自动应答、自动装 Guest Additions）'");
  p("& $Vbm unattended install $Vm \"--iso=$IsoPath\" --user=GPTAll --password='GptAll@2026' --full-user-name='GPT All' --hostname='GPTALLVM' --install-additions --locale=zh-CN --country=CN --start-vm=gui");
  p("Need '安装窗口已启动，首次约 15-40 分钟；期间不用操作，脚本会自动等待。'");
  p('');
  p("Say '5/7 等待客户机系统就绪'");
  p('$Ready = $false');
  p('for ($i = 0; $i -lt 120; $i++) {');
  p('  Start-Sleep -Seconds 30');
  p('  try {');
  p("    $o = (& $Vbm guestcontrol $Vm run --exe 'C:\\Windows\\System32\\cmd.exe' --username GPTAll --password 'GptAll@2026' --wait-stdout -- 'cmd' '/c' 'echo GPTALL_READY') 2>$null");
  p("    if ($o -match 'GPTALL_READY') { $Ready = $true; break }");
  p('  } catch { }');
  p("  if ($i % 6 -eq 5) { Write-Host ('   已等待约 ' + [int](($i + 1) * 0.5) + ' 分钟…') }");
  p('}');
  p("if (-not $Ready) { Need '客户机自动检测超时，系统可能仍在安装；接入网关照常配置，装好后网页点开即可。' }");
  p('');
  p("Say '6/7 在真实 Windows 内启用远程接入（RDP + VNC）'");
  p("if ($Ready) {");
  p('  try {');
  p("    & $Vbm guestcontrol $Vm run --exe 'C:\\Windows\\System32\\reg.exe' --username GPTAll --password 'GptAll@2026' --wait-stdout -- 'reg' 'add' 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server' '/v' 'fDenyTSConnections' '/t' 'REG_DWORD' '/d' '0' '/f'");
  p("    & $Vbm guestcontrol $Vm run --exe 'C:\\Windows\\System32\\netsh.exe' --username GPTAll --password 'GptAll@2026' --wait-stdout -- 'netsh' 'advfirewall' 'firewall' 'set' 'rule' 'group=远程桌面' 'new' 'enable=Yes'");
  p('  } catch { Need "RDP 自动启用失败，可在 VM 窗口里手动开启远程桌面" }');
  p("  $Tight = Join-Path $Dir 'tightvnc.msi'");
  p("  if (-not (Test-Path $Tight)) { & curl.exe -L --fail -o $Tight 'https://www.tightvnc.com/download/2.8.85/tightvnc-2.8.85-gpl-setup-64bit.msi' }");
  p("  if (Test-Path $Tight) {");
  p('    try {');
  p("      & $Vbm guestcontrol $Vm copyto $Tight --target-directory 'C:\\Windows\\Temp' --username GPTAll --password 'GptAll@2026'");
  p("      & $Vbm guestcontrol $Vm run --exe 'C:\\Windows\\System32\\msiexec.exe' --username GPTAll --password 'GptAll@2026' --wait-stdout -- 'msiexec' '/i' 'C:\\Windows\\Temp\\tightvnc.msi' '/quiet' '/norestart' 'ADDLOCAL=Server' 'SET_USEVNCAUTHENTICATION=1' 'VALUE_OF_USEVNCAUTHENTICATION=1' 'SET_PASSWORD=1' 'VALUE_OF_PASSWORD=GptAll@2026' 'SET_USECONTROLAUTHENTICATION=1' 'VALUE_OF_USECONTROLAUTHENTICATION=0'");
  p("      & $Vbm guestcontrol $Vm run --exe 'C:\\Windows\\System32\\net.exe' --username GPTAll --password 'GptAll@2026' --wait-stdout -- 'net' 'start' 'tvnserver'");
  p("    } catch { Need 'VNC 服务自动安装未完成，可打开 VM 窗口手动安装 C:\\GPTAll-VM 下的 tightvnc.msi' }");
  p('  }');
  p('}');
  p('');
  p("Say '7/7 启动网页接入网关并自动绑定本站'");
  p("$Py = Get-Command python -ErrorAction SilentlyContinue");
  p("if (-not $Py) { Need '未检测到 Python，尝试 winget 自动安装'; winget install -e --id Python.Python.3.12 --accept-source-agreements --accept-package-agreements }");
  p('try { & python -m pip install --quiet websockify } catch { Need "websockify 安装失败，可手动运行：python -m pip install websockify" }');
  p("$NoVnc = Join-Path $Dir 'noVNC'");
  p("if (-not (Test-Path (Join-Path $NoVnc 'vnc.html'))) {");
  p("  $Zip = Join-Path $Dir 'noVNC.zip'");
  p("  & curl.exe -L --fail -o $Zip 'https://github.com/novnc/noVNC/archive/refs/tags/v1.5.0.zip'");
  p('  Expand-Archive -Path $Zip -DestinationPath $Dir -Force');
  p("  if (Test-Path (Join-Path $Dir 'noVNC-1.5.0')) { Move-Item (Join-Path $Dir 'noVNC-1.5.0') $NoVnc -Force }");
  p('}');
  p('Start-Process -WindowStyle Hidden python -ArgumentList @("-m","websockify","--web",$NoVnc,"6080","localhost:5901")');
  p("Start-Sleep -Seconds 3");
  p("$Url = 'http://localhost:6080/vnc.html?autoconnect=true&resize=scale&reconnect=true'");
  p("$Back = $Site + '&vmready=' + $Os + '&vmurl=' + [uri]::EscapeDataString($Url)");
  p('Start-Process $Back');
  p("Write-Host ''");
  p("Write-Host ('完成！真实 " + cfg.label + " 已自动装好，接入地址：' + $Url) -ForegroundColor Green");
  p("Write-Host '以后直接在本站侧栏点「" + cfg.label + "」即可进入这台真实电脑，不用再配置。' -ForegroundColor Green");
  p("Write-Host ('账号 GPTAll / 密码 GptAll@2026（VM 内）；VM 的 RDP 端口：localhost:33891 或 VRDE localhost:5001')");
  return L.join('\r\n') + '\r\n';
}
function vmSetup(res, b) {
  const os = String(b.os || 'win11');
  const s = vmSetupScript(os);
  if (!s) return fail(res, new Error('未知系统'));
  const name = 'GPTAll-' + os.toUpperCase() + '-Setup.ps1';
  send(res, 200, s, 'text/plain; charset=utf-8',
    { 'Content-Disposition': 'attachment; filename="' + name + '"' });
}

/* ---------- 微软官方云电脑：网页里打开「正版 Windows」的唯一合法路径 ----------
   Windows 365 / Azure Virtual Desktop / Microsoft Dev Box 由微软在云端跑真正的授权 Windows，
   官方 Web 客户端把画面串流到浏览器。需要自己的组织账号与订阅，本站不代购、不分发、不嵌入其登录页。 */
const CLOUD_PC = [
  {id:'w365-web',name:'Windows 365 · 官方 Web 客户端',kind:'云电脑 Web 客户端',
   url:'https://windows.cloud.microsoft',official:'Microsoft',
   note:'微软官方云电脑网页入口：登录后选「在浏览器中打开」即可直接进正版 Windows 11/10 云电脑。需要 Windows 365 订阅与组织账号。'},
  {id:'avd-web',name:'Azure Virtual Desktop · 官方 Web 客户端',kind:'云电脑 Web 客户端',
   url:'https://rdweb.wvd.microsoft.com/arm/webclient',official:'Microsoft',
   note:'微软官方 AVD HTML5 Web 客户端，浏览器内直接进入 Azure 上运行的正版 Windows。需要 AVD 部署与账号。'},
  {id:'windows-app',name:'Windows App · 官方客户端下载',kind:'官方客户端',
   url:'https://www.microsoft.com/zh-cn/windows-app',official:'Microsoft',
   note:'微软统一客户端，Windows / macOS / iOS / iPadOS / Android / ChromeOS / 网页浏览器均可连 Windows 365、AVD、Dev Box 与远程电脑。手机端与桌面版建议用它。'},
  {id:'devbox',name:'Microsoft Dev Box · 官方说明',kind:'官方说明',
   url:'https://learn.microsoft.com/zh-cn/dev-box/',official:'Microsoft Learn',
   note:'微软官方开发者云电脑（预配置开发环境的正版 Windows），需 Microsoft Entra ID 与 Dev Box 许可。'},
  {id:'w365-faq',name:'Windows 365 · 官方方案与许可说明',kind:'官方说明',
   url:'https://www.microsoft.com/zh-cn/windows-365/',official:'Microsoft',
   note:'微软官方云电脑产品页：商业版 / 企业版 / Flex 均为按月订阅，由微软托管基础设施与授权。'},
  {id:'w365-trial',name:'Windows 365 · 30 天免费试用',kind:'官方免费试用',
   url:'https://www.microsoft.com/en-us/windows-365/business/windows-365-free-trial-b',official:'Microsoft',
   note:'官方 2 vCPU / 8GB / 128GB 云电脑免费试用最多 30 天，浏览器里「在浏览器中打开」即正版 Windows 11 桌面。需信用卡验证，试用后自动按订阅收费，可随时取消。'},
  {id:'azure-free',name:'Azure 免费账户 · 12 个月免费 Windows VM',kind:'官方免费额度',
   url:'https://azure.microsoft.com/zh-cn/free/',official:'Microsoft Azure',
   note:'新用户 30 天 $200 额度 + 12 个月每月 750 小时 B1s Windows Server VM（1 vCPU / 1GB），可用 RDP / noVNC 接进虚拟机中心。需银行卡验证，规格较低。'},
  {id:'azure-student',name:'Azure for Students · 无需信用卡',kind:'官方免费额度',
   url:'https://azure.microsoft.com/zh-cn/free/students/',official:'Microsoft Azure',
   note:'学生邮箱验证即可得 $100 / 12 个月额度，无需信用卡，可开 Windows VM 后用远程桌面接入。仅限全日制学生。'},
  {id:'win11arm-iso',name:'Windows 11 ARM64 · 官方安装镜像',kind:'官方镜像',
   url:'https://www.microsoft.com/en-us/software-download/windows11arm64',official:'Microsoft',
   note:'微软自 2024-12 起公开提供官方 Windows 11 ARM64 ISO。适合在你自己支持硬件虚拟化的电脑上用 UTM / QEMU 装正版系统；本站服务器无 KVM，跑不动。'}
];
function cloudPc(res){ send(res,200,JSON.stringify({ok:true,items:CLOUD_PC})); }

/* ---------- 站内视频社区：可发、可看别人发的（合规替代，不冒充任何外部平台） ---------- */
const VIDEO_FILE=path.join(ROOT,'data','videos.json');
let VDBV={items:[]}; try{ VDBV=Object.assign(VDBV,JSON.parse(fs.readFileSync(VIDEO_FILE,'utf8'))||{}); }catch(_){ }
if(!Array.isArray(VDBV.items)) VDBV.items=[];
function videoSave(){ try{ fs.mkdirSync(path.dirname(VIDEO_FILE),{recursive:true});
  fs.writeFileSync(VIDEO_FILE,JSON.stringify(VDBV)); }catch(e){ console.error('video save:',e.message); } }
function videoList(res){ send(res,200,JSON.stringify({ok:true,items:VDBV.items.slice().reverse().slice(0,100)})); }
function videoPublish(res,b){
  const title=String(b.title||'').trim().slice(0,80), url=String(b.url||'').trim().slice(0,400);
  if(!title) return fail(res,new Error('请填视频标题'));
  if(!/^https?:\/\//i.test(url)) return fail(res,new Error('视频地址必须是 http(s) 开头的合规视频链接'));
  const by=String(b.by||'guest').slice(0,32);
  if(VDBV.items.filter(x=>x.by===by).length>=50) return fail(res,new Error('每人最多发布 50 条视频'));
  VDBV.items.push({id:'v'+Date.now()+Math.random().toString(36).slice(2,6),title,url,by,at:Date.now()});
  if(VDBV.items.length>500) VDBV.items=VDBV.items.slice(-500);
  videoSave(); send(res,200,JSON.stringify({ok:true,count:VDBV.items.length}));
}

/* ---------- 官方正版 Windows 镜像（微软官方来源，服务端只给入口，不分发镜像文件） ---------- */
const OFFICIAL_IMAGES=[
  {id:'win11-eval-cn',os:'win11',name:'Windows 11 企业版 · 官方 90 天评估 ISO（简体中文）',kind:'ISO 镜像',
   url:'https://go.microsoft.com/fwlink/?LinkId=2382601&clcid=0x804&culture=zh-cn&country=cn',
   note:'微软评估中心官方直链，正版官方镜像，90 天评估、不需要产品密钥，可直接新建虚拟机加载。',official:'Microsoft 评估中心'},
  {id:'win11-eval-ltsc',os:'win11',name:'Windows 11 企业版 LTSC · 官方评估 ISO（简体中文）',kind:'ISO 镜像',
   url:'https://go.microsoft.com/fwlink/?linkid=2288085&clcid=0x804&culture=zh-cn&country=cn',
   note:'微软评估中心官方直链，LTSC 长期服务版评估镜像。',official:'Microsoft 评估中心'},
  {id:'win11-iso',os:'win11',name:'下载 Windows 11 官方 ISO / 安装介质',kind:'官方下载页',
   url:'https://www.microsoft.com/zh-cn/software-download/windows11',
   note:'微软官方多版本 ISO，用你的正版产品密钥解锁对应版本，也可用于创建虚拟机。',official:'Microsoft 软件下载'},
  {id:'win10-iso',os:'win10',name:'下载 Windows 10 官方光盘映像（ISO）',kind:'官方下载页',
   url:'https://www.microsoft.com/zh-cn/software-download/windows10ISO',
   note:'微软官方 ISO 下载页，需要正版产品密钥或数字许可证。Windows 10 已于 2025-10-14 结束支持。',official:'Microsoft 软件下载'},
  {id:'win10-dl',os:'win10',name:'Windows 10 官方下载与安装介质',kind:'官方下载页',
   url:'https://www.microsoft.com/zh-cn/software-download/windows10',
   note:'微软官方安装助手 / 媒体创建工具入口。',official:'Microsoft 软件下载'},
  {id:'win7-key',os:'win7',name:'Windows 7 · 官方支持生命周期说明',kind:'官方说明',
   url:'https://learn.microsoft.com/zh-cn/lifecycle/products/windows-7',
   note:'Windows 7 支持已于 2020-01-14 结束，微软官方不再提供 ISO 下载；正版镜像只能凭你自己的零售密钥或 Visual Studio 订阅获取。',official:'Microsoft Learn'},
  {id:'win7-findkey',os:'win7',name:'查找你的 Windows 产品密钥',kind:'官方说明',
   url:'https://support.microsoft.com/zh-cn/windows/查找-windows-产品密钥-9b2c62e3-3db6-4cd9-b8e1-0f4fb3a2b5d0',
   note:'微软官方帮助：找到设备内置或购买的正版密钥后才能使用对应官方介质。',official:'Microsoft 支持'}
];
function vmImages(res){ send(res,200,JSON.stringify({ok:true,images:OFFICIAL_IMAGES})); }
function vmImage(res,b){
  const x=OFFICIAL_IMAGES.find(i=>i.id===String(b.id||''));
  if(!x) return fail(res,new Error('没有这个官方镜像入口'));
  send(res,200,JSON.stringify({ok:true,url:x.url,name:x.name,official:x.official}));
}

/* ---------- 自动配置通道：Key 由服务端从环境变量读取，用户端无需配置 ---------- */
const AUTO_CHANNELS=[
  {id:'auto',name:'自动配置（免 Key · 推荐）',base:ZERO_UP,model:'openai',free:true,note:'服务端已配置的官方兼容匿名层，开箱即用'},
  {id:'groq',name:'Groq',base:'https://api.groq.com/openai/v1',model:'llama-3.1-8b-instant',free:true,note:'速度极快，有免费额度'},
  {id:'cerebras',name:'Cerebras',base:'https://api.cerebras.ai/v1',model:'llama3.1-8b',free:true,note:'推理芯片加速，有免费额度'},
  {id:'mistral',name:'Mistral AI',base:'https://api.mistral.ai/v1',model:'mistral-small-latest',free:true,note:'含免费实验层'},
  {id:'siliconflow',name:'硅基流动 SiliconFlow',base:'https://api.siliconflow.cn/v1',model:'Qwen/Qwen2.5-7B-Instruct',free:true,note:'国内可直连，多个免费模型'},
  {id:'github',name:'GitHub Models',base:'https://models.github.ai/inference',model:'openai/gpt-4o-mini',free:true,note:'GitHub 账号免费额度'},
  {id:'together',name:'Together AI',base:'https://api.together.xyz/v1',model:'meta-llama/Llama-3.3-70B-Instruct-Turbo',free:false,note:'开源模型聚合'},
  {id:'fireworks',name:'Fireworks AI',base:'https://api.fireworks.ai/inference/v1',model:'accounts/fireworks/models/llama-v3p1-8b-instruct',free:false,note:'开源模型高速推理'},
  {id:'deepinfra',name:'DeepInfra',base:'https://api.deepinfra.com/v1/openai',model:'meta-llama/Meta-Llama-3.1-8B-Instruct',free:false,note:'开源模型聚合'},
  {id:'sambanova',name:'SambaNova',base:'https://api.sambanova.ai/v1',model:'Meta-Llama-3.1-8B-Instruct',free:true,note:'有试用额度'},
  {id:'nvidia',name:'NVIDIA NIM',base:'https://integrate.api.nvidia.com/v1',model:'meta/llama3-8b-instruct',free:true,note:'官方 NIM 端点，有试用额度'},
  {id:'dashscope',name:'阿里云百炼（兼容模式）',base:'https://dashscope.aliyuncs.com/compatible-mode/v1',model:'qwen-plus',free:false,note:'国内可直连，通义千问系列'},
  {id:'ark',name:'火山方舟',base:'https://ark.cn-beijing.volces.com/api/v3',model:'doubao-pro-32k',free:false,note:'国内可直连，豆包系列'},
  {id:'qianfan',name:'百度千帆',base:'https://qianfan.baidubce.com/v2',model:'ernie-speed-128k',free:false,note:'国内可直连，文心系列'},
  {id:'hunyuan',name:'腾讯混元（兼容）',base:'https://api.hunyuan.cloud.tencent.com/v1',model:'hunyuan-turbo',free:false,note:'腾讯官方 OpenAI 兼容端点'},
  {id:'perplexity',name:'Perplexity',base:'https://api.perplexity.ai',model:'sonar',free:false,note:'联网搜索型模型'},
  {id:'novita',name:'Novita AI',base:'https://api.novita.ai/v3/openai',model:'meta-llama/llama-3.1-8b-instruct',free:false,note:'开源模型聚合'}
];
/* 部署时设了 <ID>_API_KEY 环境变量即自动配置好对应通道，Key 永不下发到浏览器 */
const AUTO_KEYS={};
AUTO_CHANNELS.forEach(c=>{ const k=process.env[c.id.toUpperCase().replace(/-/g,'_')+'_API_KEY']; if(k) AUTO_KEYS[c.id]=String(k).slice(0,400); });
function autoChannels(res){
  send(res,200,JSON.stringify({ok:true,channels:AUTO_CHANNELS.map(c=>({
    id:c.id,name:c.name,model:c.model,free:c.free,note:c.note,
    auto:c.id==='auto'||!!AUTO_KEYS[c.id], keySet:!!AUTO_KEYS[c.id]
  }))}));
}

/* ---------- GPT ALL OS：安卓式框架的 UI / ROM / 安装包发布与下载中心 ----------
   发布的是「界面配置包(ui)」「系统包/ROM(rom)」「应用安装包(apk)」，内容真实可用，
   数据落盘 data/gbtallui.json，所有人共用一份清单。 */
const GBT_FILE=path.join(ROOT,'data','gbtallui.json');
let GDB={items:[]};
try{ GDB=Object.assign(GDB,JSON.parse(fs.readFileSync(GBT_FILE,'utf8'))||{}); }catch(_){}
if(!Array.isArray(GDB.items)) GDB.items=[];
function gbtSave(){ try{ fs.mkdirSync(path.dirname(GBT_FILE),{recursive:true});
  fs.writeFileSync(GBT_FILE,JSON.stringify(GDB)); }catch(e){ console.error('gbt save:',e.message); } }
function gbtPublic(x){ return {id:x.id,type:x.type,name:x.name,by:x.by,at:x.at,desc:x.desc||'',version:x.version||'1.0',size:x.size||0}; }

/* 下载中心内置应用：真正的 HTML/JS 应用包，安装后可在系统里运行 */
const GBT_BUILTIN=[
  {id:'calc',name:'计算器',icon:'🧮',version:'1.0',desc:'四则运算 + 键盘输入，标准安卓风格计算器',
   payload:{package:'cn.gbtallui.calc',html:'<div class="scr" id="scr">0</div><div class="grid" id="g"></div>',
     css:'body{margin:0;background:#0f172a;color:#e2e8f0;font-family:system-ui;height:100vh;display:flex;flex-direction:column}.scr{flex:1;display:flex;align-items:flex-end;justify-content:flex-end;padding:24px;font-size:38px;word-break:break-all}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:8px}.grid button{height:54px;border:0;border-radius:14px;background:#1e293b;color:#e2e8f0;font-size:19px}.grid button.op{background:#7c3aed;color:#fff}',
     js:"var s='0',g=document.getElementById('g');['C','(',')','/','7','8','9','*','4','5','6','-','1','2','3','+','0','.','⌫','='].forEach(function(k){var b=document.createElement('button');b.textContent=k;if('(/)/*-+='.indexOf(k)>-1&&k!=='('&&k!==')')b.className='op';b.onclick=function(){var d=document.getElementById('scr');if(k==='C')s='0';else if(k==='⌫')s=s.length>1?s.slice(0,-1):'0';else if(k==='='){try{s=String(Function('return ('+s.replace(/×/g,'*').replace(/÷/g,'/')+')')())}catch(e){s='错误'}}else s=(s==='0'||s==='错误')?k:s+k;d.textContent=s};g.appendChild(b)});"}},
  {id:'paint',name:'画板',icon:'🎨',version:'1.0',desc:'手指 / 鼠标画画，可调颜色和粗细，能导出 PNG',
   payload:{package:'cn.gbtallui.paint',html:'<div class="bar"><input type="color" id="c" value="#7c3aed"><input type="range" id="w" min="1" max="30" value="6"><button id="clr">清空</button><button id="dl">下载 PNG</button></div><canvas id="cv"></canvas>',
     css:'body{margin:0;background:#fff;font-family:system-ui;height:100vh;display:flex;flex-direction:column}.bar{display:flex;gap:8px;padding:8px;background:#f1f5f9;align-items:center}canvas{flex:1;width:100%;touch-action:none}button{border:0;border-radius:8px;padding:6px 10px;background:#7c3aed;color:#fff}',
     js:"var cv=document.getElementById('cv'),x=cv.getContext('2d'),on=false;function size(){cv.width=cv.clientWidth;cv.height=cv.clientHeight;x.lineCap='round';x.lineJoin='round'}size();addEventListener('resize',size);cv.onpointerdown=function(e){on=true;x.beginPath();x.moveTo(e.offsetX,e.offsetY)};cv.onpointermove=function(e){if(!on)return;x.strokeStyle=document.getElementById('c').value;x.lineWidth=+document.getElementById('w').value;x.lineTo(e.offsetX,e.offsetY);x.stroke()};addEventListener('pointerup',function(){on=false});document.getElementById('clr').onclick=function(){x.clearRect(0,0,cv.width,cv.height)};document.getElementById('dl').onclick=function(){var a=document.createElement('a');a.href=cv.toDataURL();a.download='GPT ALL OS-画板.png';a.click()};"}},
  {id:'notes',name:'便签',icon:'📝',version:'1.0',desc:'本地保存的随手记，关掉再开内容还在',
   payload:{package:'cn.gbtallui.notes',html:'<div class="bar"><b>📝 便签</b><span id="st">自动保存</span></div><textarea id="t" placeholder="写点什么…"></textarea>',
     css:'body{margin:0;font-family:system-ui;background:#fffbeb;height:100vh;display:flex;flex-direction:column}.bar{padding:10px 14px;background:#fde68a;display:flex;justify-content:space-between;font-size:13px}span{color:#92400e;font-size:11px}textarea{flex:1;border:0;outline:none;background:transparent;padding:16px;font-size:15px;line-height:1.8;resize:none}',
     js:"var t=document.getElementById('t'),k='gbtallui_note';t.value=localStorage.getItem(k)||'';t.oninput=function(){localStorage.setItem(k,t.value);document.getElementById('st').textContent='已保存 '+new Date().toLocaleTimeString()};"}},
  {id:'timer',name:'计时器',icon:'⏱',version:'1.0',desc:'秒表 / 倒计时，可自定义分钟数',
   payload:{package:'cn.gbtallui.timer',html:'<div class="v" id="v">00:00</div><div class="bar"><button id="st">开始</button><button id="rs">重置</button><input id="m" type="number" value="1" min="1"> 分钟 <button id="cd">倒计时</button></div>',
     css:'body{margin:0;background:#0f172a;color:#fff;font-family:system-ui;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center}.v{font-size:64px;font-variant-numeric:tabular-nums}.bar{display:flex;gap:8px;align-items:center;margin-top:20px;font-size:13px}button{border:0;border-radius:10px;padding:8px 14px;background:#7c3aed;color:#fff}input{width:60px;padding:6px;border-radius:8px;border:0}',
     js:"var n=0,t=null,d=document.getElementById('v');function f(s){var m=Math.floor(s/60),q=s%60;return String(m).padStart(2,'0')+':'+String(q).padStart(2,'0')}d.textContent=f(0);function tick(){n++;d.textContent=f(n);if(n<=0)clearInterval(t)}document.getElementById('st').onclick=function(){if(t)return;t=setInterval(tick,1000)};document.getElementById('rs').onclick=function(){clearInterval(t);t=null;n=0;d.textContent=f(0)};document.getElementById('cd').onclick=function(){clearInterval(t);t=null;n=0;var end=Date.now()+(+document.getElementById('m').value||1)*60000;t=setInterval(function(){var left=Math.max(0,Math.round((end-Date.now())/1000));d.textContent=f(left);if(!left){clearInterval(t);t=null}},250)};"}},
  {id:'md',name:'Markdown 预览',icon:'📄',version:'1.0',desc:'左边写 Markdown，右边实时预览',
   payload:{package:'cn.gbtallui.md',html:'<div class="wrap"><textarea id="i" placeholder="# 标题"># GPT ALL OS\n\n这是一个**真正能运行**的应用包。</textarea><div id="o"></div></div>',
     css:'body{margin:0;font-family:system-ui;height:100vh}.wrap{display:flex;height:100%}textarea{width:50%;border:0;border-right:1px solid #ddd;padding:16px;resize:none;font:14px/1.7 monospace}#o{width:50%;padding:16px;overflow:auto;line-height:1.8}#o pre{background:#f1f5f9;padding:10px;border-radius:8px;overflow:auto}',
     js:"function r(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/^### (.*)$/gm,'<h3>$1</h3>').replace(/^## (.*)$/gm,'<h2>$1</h2>').replace(/^# (.*)$/gm,'<h1>$1</h1>').replace(/\\*\\*(.*?)\\*\\*/g,'<b>$1</b>').replace(/`(.*?)`/g,'<code>$1</code>').replace(/^- (.*)$/gm,'<li>$1</li>').replace(/\\n/g,'<br>')}var i=document.getElementById('i');function go(){document.getElementById('o').innerHTML=r(i.value)}i.oninput=go;go();"}},
  {id:'jsrun',name:'JS 运行器',icon:'›_',version:'1.0',desc:'写 JavaScript 当场运行，控制台输出直接可见',
   payload:{package:'cn.gbtallui.jsrun',html:'<div class="bar"><b>›_ JS 运行器</b><button id="go">▶ 运行</button></div><textarea id="c">console.log("Hello GPT ALL OS");\nconsole.log(1+1);</textarea><pre id="o"></pre>',
     css:'body{margin:0;background:#0b1220;color:#e2e8f0;font-family:system-ui;height:100vh;display:flex;flex-direction:column}.bar{padding:8px 12px;display:flex;justify-content:space-between;background:#111c33}button{border:0;border-radius:8px;padding:6px 14px;background:#7c3aed;color:#fff}textarea{flex:1;background:transparent;color:#a5f3fc;border:0;outline:none;padding:12px;font:13px/1.7 monospace;resize:none}pre{height:38%;margin:0;padding:12px;overflow:auto;background:#050a14;color:#86efac;font:12px/1.6 monospace;white-space:pre-wrap}',
     js:"var o=document.getElementById('o');document.getElementById('go').onclick=function(){o.textContent='';var log=console.log;console.log=function(){o.textContent+=Array.from(arguments).map(function(a){return typeof a==='object'?JSON.stringify(a):String(a)}).join(' ')+'\\n'};try{Function(document.getElementById('c').value)()}catch(e){o.textContent+='错误：'+e.message}console.log=log};"}},
  {id:'weather',name:'桌面时钟',icon:'🕒',version:'1.0',desc:'全屏时钟 + 日期，可当桌面小组件用',
   payload:{package:'cn.gbtallui.clock',html:'<div class="t" id="t"></div><div class="d" id="d"></div>',
     css:'body{margin:0;background:linear-gradient(135deg,#1e3a5f,#312e81);color:#fff;font-family:system-ui;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center}.t{font-size:15vw;font-weight:200;font-variant-numeric:tabular-nums}.d{font-size:2.4vw;opacity:.7}',
     js:"function go(){var d=new Date();document.getElementById('t').textContent=d.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'});document.getElementById('d').textContent=d.toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'})}go();setInterval(go,1000);"}}
];
const GBT_APK_KEYS=['package','name','icon','version','html','css','js','permissions'];
function gbtList(res,b){
  const type=String((b&&b.type)||'').trim();
  const mine=String((b&&b.by)||'').trim();
  const it=GDB.items.filter(x=>x.public!==false||(mine&&x.by===mine))
    .filter(x=>!type||x.type===type).slice().reverse().slice(0,200);
  send(res,200,JSON.stringify({ok:true,items:it.map(gbtPublic),total:GDB.items.length}));
}
function gbtPublish(res,b){
  const type=['ui','rom','apk'].includes(String(b.type))?String(b.type):'ui';
  const name=String(b.name||'').trim().slice(0,60);
  if(!name) return fail(res,new Error('请填名称'));
  const payload=b.payload;
  if(!payload||typeof payload!=='object'||Array.isArray(payload)) return fail(res,new Error('包内容格式不对'));
  const size=JSON.stringify(payload).length;
  if(size>900000) return fail(res,new Error('包太大（超过 900KB），请精简后再发布'));
  const by=String(b.by||'guest').trim().slice(0,32)||'guest';
  if(GDB.items.filter(x=>x.by===by).length>=60) return fail(res,new Error('每人最多发布 60 个包'));
  const item={id:'g'+Date.now()+Math.random().toString(36).slice(2,6),type,name,by,
    at:Date.now(),desc:String(b.desc||'').slice(0,160),version:String(b.version||'1.0').slice(0,20),
    public:b.public!==false,size,payload};
  GDB.items.push(item); if(GDB.items.length>800) GDB.items=GDB.items.slice(-800);
  gbtSave();
  send(res,200,JSON.stringify({ok:true,item:gbtPublic(item),public:item.public}));
}
function gbtUnpublish(res,b){
  const id=String(b.id||''), by=String(b.by||'guest').slice(0,32);
  const i=GDB.items.findIndex(x=>x.id===id);
  if(i<0) return fail(res,new Error('找不到这个包'));
  if(GDB.items[i].by!==by) return fail(res,new Error('只能下架自己发布的包'));
  GDB.items.splice(i,1); gbtSave();
  send(res,200,JSON.stringify({ok:true}));
}
function gbtInstall(res,b){
  const x=GDB.items.find(q=>q.id===String(b.id||''));
  if(!x) return fail(res,new Error('包不存在或已下架'));
  send(res,200,JSON.stringify({ok:true,item:Object.assign(gbtPublic(x),{payload:x.payload})}));
}
function gbtStore(res){
  send(res,200,JSON.stringify({ok:true,apps:GBT_BUILTIN.map(a=>({id:a.id,name:a.name,icon:a.icon,
    version:a.version,desc:a.desc})),published:GDB.items.filter(x=>x.public!==false&&x.type==='apk').slice().reverse().slice(0,50).map(gbtPublic)}));
}
function gbtApp(res,b){
  const a=GBT_BUILTIN.find(x=>x.id===String(b.id||''));
  if(!a) return fail(res,new Error('内置应用不存在'));
  send(res,200,JSON.stringify({ok:true,item:{id:a.id,name:a.name,icon:a.icon,version:a.version,desc:a.desc,payload:a.payload}}));
}
/* 站内网页代理：让系统浏览器真实打开网页（禁止内网 / 非 HTTP 协议） */
async function gbtWeb(res,b){
  let u=String((b&&b.url)||'').trim();
  if(!u) return fail(res,new Error('请填网址'));
  if(!/^https?:\/\//i.test(u)) u='https://'+u;
  let x; try{ x=new URL(u); }catch(e){ return fail(res,new Error('网址格式不对')); }
  const h=x.hostname.toLowerCase();
  if(h==='localhost'||h==='0.0.0.0'||h==='::1'||/^127\.|^10\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\./.test(h))
    return fail(res,new Error('不允许访问内网地址'));
  try{
    const r=await fetch(u,{signal:AbortSignal.timeout(12000),redirect:'follow',
      headers:{'User-Agent':'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36',
        'Accept':'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8'}});
    if(!r.ok) return fail(res,new Error('目标站点返回 HTTP '+r.status));
    const ct=r.headers.get('content-type')||'';
    if(ct&&!/html|text\/plain|xml/i.test(ct)) return fail(res,new Error('这个地址不是网页（'+ct+'），请用「外部打开」'));
    let html=(await r.text()).slice(0,900000);
    send(res,200,JSON.stringify({ok:true,url:r.url||u,html}));
  }catch(e){ fail(res,new Error('打开失败：'+errMsg(e))); }
}

/* ---------- 官方系统模板：成套 .gbrom 刷机包（界面皮肤 + 真实可运行应用） ----------
   模板是「这个系统的一套完整界面 + 一套装好就能用的应用」，刷入后整机真的换掉。
   不是厂商 ROM 镜像：真正的 HarmonyOS / Windows 需要真实设备、虚拟化与授权，
   网页不加载也不分发系统镜像；模板区给出官方系统入口。 */
function romApp(kind,o){
  const A=o.accent, BG=o.bg, FG=o.fg, SUB=o.sub, CARD=o.card, R=o.radius, F=o.font;
  const base='body{margin:0;height:100vh;overflow:hidden;font-family:'+F+';background:'+BG+';color:'+FG+'}'+
    'button,input,textarea,select{font-family:inherit}'+
    '.top{height:46px;display:flex;align-items:center;gap:8px;padding:0 14px;background:'+A+';color:#fff;font-size:13px;font-weight:600}'+
    '.btn{border:0;border-radius:'+R+'px;background:'+A+';color:#fff;padding:7px 13px;font-size:12px}'+
    '.btn.ghost{background:'+CARD+';color:'+FG+'}'+
    '.wrap{padding:14px;height:calc(100% - 46px);box-sizing:border-box;overflow:auto}'+
    'input,textarea,select{border:1px solid '+SUB+';border-radius:'+R+'px;padding:7px 9px;background:'+CARD+';color:'+FG+';outline:none;font-size:12px}';
  const K={};
  K.calc={icon:'🧮',html:'<div class="top">🧮 计算器</div><div class="scr" id="s">0</div><div class="g" id="g"></div>',
    css:base+'.scr{height:34%;display:flex;align-items:flex-end;justify-content:flex-end;padding:18px;font-size:36px;font-weight:300;word-break:break-all;color:'+A+'}'+
      '.g{height:calc(66% - 46px);display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:8px;box-sizing:border-box}'+
      '.g button{border:0;border-radius:'+R+'px;background:'+CARD+';color:'+FG+';font-size:18px}.g button.op{background:'+A+';color:#fff}',
    js:["var s='0',g=document.getElementById('g'),d=document.getElementById('s');",
        "['C','(',')','/','7','8','9','*','4','5','6','-','1','2','3','+','0','.','⌫','='].forEach(function(k){",
        "var b=document.createElement('button');b.textContent=k;if('/*-+='.indexOf(k)>-1)b.className='op';",
        "b.onclick=function(){if(k==='C')s='0';else if(k==='⌫')s=s.length>1?s.slice(0,-1):'0';",
        "else if(k==='='){try{s=String(Function('return ('+s+')')())}catch(e){s='错误'}}",
        "else s=(s==='0'||s==='错误')?k:s+k;d.textContent=s};g.appendChild(b)});",
        "addEventListener('keydown',function(e){if(/[0-9+\\-*/.=]/.test(e.key)){var k=e.key==='='?'=':e.key;",
        "var bs=[...g.children],t=bs.find(function(x){return x.textContent===k});if(t)t.click()}if(e.key==='Enter'){",
        "var t=[...g.children].find(function(x){return x.textContent==='='});if(t)t.click()}});"].join('\n')};
  K.notes={icon:'📝',html:'<div class="top">📝 <span id="tname">笔记</span><span style="flex:1"></span><span id="st" style="font-size:10px;font-weight:400;opacity:.85">自动保存</span></div>'+
    '<div class="wrap" style="padding:0;display:flex;flex-direction:column"><div style="padding:10px;display:flex;gap:6px"><input id="n" placeholder="新笔记标题" style="flex:1"><button class="btn" id="add">＋ 新建</button></div>'+
    '<div id="list" style="padding:0 10px;display:flex;gap:6px;flex-wrap:wrap"></div>'+
    '<textarea id="c" placeholder="写点什么…" style="flex:1;margin:10px;border:0;background:transparent;border-radius:0;font-size:14px;line-height:1.8;padding:4px"></textarea></div>',
    css:base+'#list button{font-size:11px;padding:5px 9px;border-radius:'+R+'px;border:1px solid '+SUB+';background:'+CARD+';color:'+FG+'}#list button.on{background:'+A+';color:#fff;border-color:transparent}'+
      'textarea{resize:none;color:'+FG+'}',
    js:["var k='rom_notes',db=JSON.parse(localStorage.getItem(k)||'{}'),cur=localStorage.getItem(k+'_cur')||'';",
      "function names(){return Object.keys(db)}function draw(){var l=document.getElementById('list');",
      "l.innerHTML=names().map(function(n){return '<button data-n=\"'+n+'\" class=\"'+(n===cur?'on':'')+'\">'+n+'</button>'}).join('')||'<span style=\"font-size:11px;opacity:.6\">还没有笔记，新建一个</span>';",
      "[...l.querySelectorAll('button')].forEach(function(b){b.onclick=function(){cur=b.dataset.n;localStorage.setItem(k+'_cur',cur);draw();show()}})}",
      "function show(){document.getElementById('c').value=db[cur]||'';document.getElementById('tname').textContent=cur||'笔记'}",
      "document.getElementById('add').onclick=function(){var n=document.getElementById('n').value.trim();if(!n)return;db[n]='';cur=n;",
      "document.getElementById('n').value='';localStorage.setItem(k,JSON.stringify(db));localStorage.setItem(k+'_cur',cur);draw();show()};",
      "document.getElementById('c').oninput=function(){if(!cur)return;db[cur]=this.value;localStorage.setItem(k,JSON.stringify(db));",
      "document.getElementById('st').textContent='已保存 '+new Date().toLocaleTimeString()};",
      "if(!cur&&names().length)cur=names()[0];draw();show();"].join('\n')};
  K.paint={icon:'🎨',html:'<div class="top">🎨 画板</div><div style="padding:8px;display:flex;gap:6px;align-items:center;flex-wrap:wrap">'+
    '<input type="color" id="c" value="'+A+'" style="width:38px;height:30px;padding:2px"><input type="range" id="w" min="1" max="30" value="6" style="flex:1;min-width:70px">'+
    '<button class="btn ghost" id="clr">清空</button><button class="btn" id="dl">↓ PNG</button></div><canvas id="cv" style="width:100%;height:calc(100% - 100px);touch-action:none;display:block"></canvas>',
    css:base+'canvas{background:#fff}',
    js:["var cv=document.getElementById('cv'),x=cv.getContext('2d'),on=false;",
      "function size(){var d=cv.getBoundingClientRect();cv.width=d.width;cv.height=d.height;x.lineCap='round';x.lineJoin='round'}size();addEventListener('resize',size);",
      "cv.onpointerdown=function(e){on=true;x.beginPath();x.moveTo(e.offsetX,e.offsetY)};",
      "cv.onpointermove=function(e){if(!on)return;x.strokeStyle=document.getElementById('c').value;x.lineWidth=+document.getElementById('w').value;x.lineTo(e.offsetX,e.offsetY);x.stroke()};",
      "addEventListener('pointerup',function(){on=false});",
      "document.getElementById('clr').onclick=function(){x.clearRect(0,0,cv.width,cv.height)};",
      "document.getElementById('dl').onclick=function(){var a=document.createElement('a');a.href=cv.toDataURL();a.download='画图.png';a.click()};"].join('\n')};
  K.clock={icon:'🕒',html:'<div class="top">🕒 时钟</div><div class="v" id="t"></div><div class="d" id="d"></div>'+
    '<div class="row"><button class="btn" id="sw">▶ 秒表</button><span id="sv" style="font-size:14px">00:00.0</span></div>',
    css:base+'.v{height:40%;display:flex;align-items:center;justify-content:center;font-size:min(15vw,72px);font-weight:200;font-variant-numeric:tabular-nums;color:'+A+'}'+
      '.d{text-align:center;opacity:.65;font-size:13px}.row{display:flex;gap:10px;align-items:center;justify-content:center;margin-top:22px}',
    js:["function go(){var d=new Date();document.getElementById('t').textContent=d.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit'});",
      "document.getElementById('d').textContent=d.toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'})}go();setInterval(go,1000);",
      "var n=0,tm=null;document.getElementById('sw').onclick=function(){if(tm){clearInterval(tm);tm=null;this.textContent='▶ 秒表';return}",
      "this.textContent='⏸ 暂停';var t0=Date.now()-n*100;tm=setInterval(function(){n=Date.now()-t0;",
      "document.getElementById('sv').textContent=String(Math.floor(n/60000)).padStart(2,'0')+':'+String(Math.floor(n/1000)%60).padStart(2,'0')+'.'+Math.floor(n/100)%10},50)};"].join('\n')};
  K.files={icon:'📁',html:'<div class="top">📁 文件管理 <span style="flex:1"></span><button class="btn" id="new" style="padding:4px 10px">＋ 新建</button></div>'+
    '<div class="wrap"><div id="list" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:10px"></div>'+
    '<div id="ed" style="display:none;margin-top:14px"><input id="fn" style="width:100%;box-sizing:border-box;margin-bottom:6px"><textarea id="fc" style="width:100%;height:140px;box-sizing:border-box;resize:vertical"></textarea>'+
    '<div style="margin-top:6px;display:flex;gap:6px"><button class="btn" id="sv">保存</button><button class="btn ghost" id="del">删除</button></div></div></div>',
    css:base+'.f{background:'+CARD+';border-radius:'+R+'px;padding:12px 8px;text-align:center;font-size:11px;cursor:pointer;border:1px solid '+SUB+'}'+
      '.f b{display:block;font-size:26px;margin-bottom:6px}.f:hover{border-color:'+A+'}',
    js:["var k='rom_files',db=JSON.parse(localStorage.getItem(k)||'{}'),cur='';",
      "if(!Object.keys(db).length){db={'欢迎.txt':'这是本机真实的文件系统应用。\\n文件保存在浏览器本地，关掉再开还在。','示例.md':'# 可以编辑\\n\\n点「＋ 新建」创建自己的文件。'};localStorage.setItem(k,JSON.stringify(db))}",
      "function draw(){document.getElementById('list').innerHTML=Object.keys(db).map(function(n){return '<div class=\"f\" data-n=\"'+n+'\"><b>📄</b>'+n+'</div>'}).join('');",
      "[...document.querySelectorAll('.f')].forEach(function(e){e.onclick=function(){cur=e.dataset.n;open()}})}",
      "function open(){document.getElementById('ed').style.display='block';document.getElementById('fn').value=cur;document.getElementById('fc').value=db[cur]||''}",
      "document.getElementById('new').onclick=function(){cur='新文件'+(Object.keys(db).length+1)+'.txt';db[cur]='';localStorage.setItem(k,JSON.stringify(db));draw();open()};",
      "document.getElementById('sv').onclick=function(){var n=document.getElementById('fn').value.trim();if(!n)return;",
      "if(n!==cur){delete db[cur];cur=n}db[cur]=document.getElementById('fc').value;localStorage.setItem(k,JSON.stringify(db));draw();alert('已保存')};",
      "document.getElementById('del').onclick=function(){delete db[cur];localStorage.setItem(k,JSON.stringify(db));cur='';document.getElementById('ed').style.display='none';draw()};draw();"].join('\n')};
  K.browser={icon:'🌐',html:'<div class="top">🌐 浏览器</div><div style="display:flex;gap:6px;padding:8px"><input id="u" value="https://example.com" style="flex:1"><button class="btn" id="go">打开</button><button class="btn ghost" id="ext">↗</button></div>'+
    '<div id="st" style="font-size:10.5px;opacity:.6;padding:0 10px 6px">可直接打开网页；站点禁止嵌入时点 ↗ 在新标签打开</div>'+
    '<iframe id="f" style="width:100%;height:calc(100% - 106px);border:0;background:#fff" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" referrerpolicy="no-referrer"></iframe>',
    css:base,
    js:["function url(){var u=document.getElementById('u').value.trim();if(!/^https?:\\/\\//i.test(u))u='https://'+u;document.getElementById('u').value=u;return u}",
      "document.getElementById('go').onclick=function(){document.getElementById('f').src=url();document.getElementById('st').textContent='正在打开 '+url()};",
      "document.getElementById('ext').onclick=function(){window.open(url(),'_blank')};",
      "document.getElementById('u').onkeydown=function(e){if(e.key==='Enter')document.getElementById('go').click()};",
      "document.getElementById('go').click();"].join('\n')};
  K.terminal={icon:'›_',html:'<div class="top">›_ 终端</div><pre id="o" style="margin:0;padding:12px;height:calc(100% - 92px);overflow:auto;font:12px/1.7 monospace;white-space:pre-wrap"></pre>'+
    '<div style="display:flex;gap:6px;padding:8px;border-top:1px solid '+SUB+'"><span style="color:'+A+';font:14px monospace">$</span><input id="i" placeholder="help / date / calc 1+1 / echo …" style="flex:1"></div>',
    css:base+'input{border:0;background:transparent}',
    js:["var o=document.getElementById('o'),h=[];function p(s){o.textContent+=s+'\\n';o.scrollTop=o.scrollHeight}",
      "p('GPT ALL OS 模板终端 · 输入 help 查看命令');",
      "function run(v){p('$ '+v);var a=v.trim().split(/\\s+/),c=a[0],r=v.slice(c.length).trim();",
      "if(c==='help')p('help / date / time / echo <文字> / calc <表达式> / clear / ver / ls');",
      "else if(c==='date')p(new Date().toLocaleString('zh-CN'));else if(c==='time')p(new Date().toLocaleTimeString('zh-CN'));",
      "else if(c==='echo')p(r);else if(c==='calc'){try{p(String(Function('return ('+r+')')()))}catch(e){p('错误：'+e.message)}}",
      "else if(c==='ver')p('系统模板 1.0 · 网页应用框架');else if(c==='ls')p('calc notes paint clock files browser terminal todo calendar settings');",
      "else if(c==='clear')o.textContent='';else if(c)p('未知命令：'+c);h.push(v)}",
      "document.getElementById('i').onkeydown=function(e){if(e.key!=='Enter')return;var v=this.value;this.value='';run(v)};"].join('\n')};
  K.todo={icon:'✓',html:'<div class="top">✓ 待办</div><div class="wrap"><div style="display:flex;gap:6px;margin-bottom:12px"><input id="i" placeholder="添加一项待办" style="flex:1"><button class="btn" id="a">添加</button></div><div id="l"></div>'+
    '<div style="margin-top:14px;font-size:11px;opacity:.6" id="s"></div></div>',
    css:base+'.t{display:flex;align-items:center;gap:9px;padding:9px 11px;margin-bottom:6px;background:'+CARD+';border-radius:'+R+'px;font-size:12.5px}'+
      '.t.done span{text-decoration:line-through;opacity:.5}.t span{flex:1}.t button{font-size:11px;color:'+A+'}',
    js:["var k='rom_todo',db=JSON.parse(localStorage.getItem(k)||'[]');",
      "function draw(){document.getElementById('l').innerHTML=db.map(function(x,i){return '<div class=\"t '+(x.d?'done':'')+'\"><input type=\"checkbox\" data-i=\"'+i+'\" '+(x.d?'checked':'')+'><span>'+x.t+'</span><button data-x=\"'+i+'\">×</button></div>'}).join('')||'<div style=\"font-size:12px;opacity:.6\">空空如也</div>';",
      "document.getElementById('s').textContent=db.filter(function(x){return x.d}).length+' / '+db.length+' 已完成';",
      "[...document.querySelectorAll('[data-i]')].forEach(function(c){c.onchange=function(){db[+c.dataset.i].d=c.checked;save();draw()}});",
      "[...document.querySelectorAll('[data-x]')].forEach(function(b){b.onclick=function(){db.splice(+b.dataset.x,1);save();draw()}})}",
      "function save(){localStorage.setItem(k,JSON.stringify(db))}",
      "document.getElementById('a').onclick=function(){var v=document.getElementById('i').value.trim();if(!v)return;db.push({t:v,d:false});document.getElementById('i').value='';save();draw()};",
      "document.getElementById('i').onkeydown=function(e){if(e.key==='Enter')document.getElementById('a').click()};draw();"].join('\n')};
  K.calendar={icon:'📅',html:'<div class="top">📅 日历</div><div class="wrap"><div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">'+
    '<button class="btn ghost" id="pv">‹</button><b id="m" style="flex:1;text-align:center"></b><button class="btn ghost" id="nx">›</button></div>'+
    '<div id="g" style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px"></div>'+
    '<div style="margin-top:12px"><b style="font-size:12px">📌 当日备忘</b><textarea id="n" style="width:100%;height:70px;box-sizing:border-box;margin-top:6px;resize:none"></textarea></div></div>',
    css:base+'.c{aspect-ratio:1;display:grid;place-items:center;border-radius:'+R+'px;background:'+CARD+';font-size:11.5px;cursor:pointer;border:1px solid transparent}'+
      '.c:hover{border-color:'+A+'}.c.today{background:'+A+';color:#fff}.c.h{background:transparent;opacity:.5;font-size:10px;cursor:default}',
    js:["var d=new Date(),y=d.getFullYear(),m=d.getMonth(),sel=d.getDate(),k='rom_cal';",
      "function go(){document.getElementById('m').textContent=y+' 年 '+(m+1)+' 月';",
      "var first=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate();",
      "var h=['日','一','二','三','四','五','六'].map(function(x){return '<div class=\"c h\">'+x+'</div>'}).join(''),cells='';",
      "for(var i=0;i<first;i++)cells+='<div></div>';for(var q=1;q<=days;q++)cells+='<div class=\"c '+(q===sel?'today':'')+'\" data-d=\"'+q+'\">'+q+'</div>';",
      "document.getElementById('g').innerHTML=h+cells;",
      "[...document.querySelectorAll('[data-d]')].forEach(function(e){e.onclick=function(){sel=+e.dataset.d;go();show()}});",
      "document.getElementById('n').value=JSON.parse(localStorage.getItem(k)||'{}')[y+'-'+(m+1)+'-'+sel]||''}",
      "function show(){var db=JSON.parse(localStorage.getItem(k)||'{}');db[y+'-'+(m+1)+'-'+sel]=document.getElementById('n').value;localStorage.setItem(k,JSON.stringify(db))}",
      "document.getElementById('n').oninput=show;",
      "document.getElementById('pv').onclick=function(){m--;if(m<0){m=11;y--}sel=1;go()};",
      "document.getElementById('nx').onclick=function(){m++;if(m>11){m=0;y++}sel=1;go()};go();"].join('\n')};
  K.settings={icon:'⚙',html:'<div class="top">⚙ 设置</div><div class="wrap">'+
    '<div style="margin:10px 0;font-size:12px"><b>主题色</b><div style="margin-top:8px;display:flex;gap:7px" id="cs"></div></div>'+
    '<div style="margin:14px 0;font-size:12px"><b>字号</b><input type="range" id="fs" min="11" max="20" value="13" style="width:100%"></div>'+
    '<div style="margin:14px 0;font-size:12px"><b>圆角</b><input type="range" id="rd" min="0" max="30" value="'+parseInt(R)+'" style="width:100%"></div>'+
    '<div style="margin-top:16px;padding:12px;background:'+CARD+';border-radius:'+R+'px;font-size:11.5px;line-height:1.9" id="info"></div></div>',
    css:base+'.sw{width:26px;height:26px;border-radius:50%;border:2px solid transparent;cursor:pointer}',
    js:["var cs=['"+A+"','#f87171','#fb923c','#facc15','#34d399','#22d3ee','#60a5fa','#a78bfa','#f472b6'];",
      "document.getElementById('cs').innerHTML=cs.map(function(c){return '<button class=\"sw\" data-c=\"'+c+'\" style=\"background:'+c+'\"></button>'}).join('');",
      "[...document.querySelectorAll('[data-c]')].forEach(function(b){b.onclick=function(){document.querySelector('.top').style.background=b.dataset.c;",
      "localStorage.setItem('rom_accent',b.dataset.c);b.style.borderColor='#fff'}});",
      "document.getElementById('fs').oninput=function(){document.body.style.fontSize=this.value+'px'};",
      "document.getElementById('rd').oninput=function(){[...document.querySelectorAll('.btn,.f,.t,.c')].forEach(function(e){e.style.borderRadius=this.value+'px'},this)};",
      "document.getElementById('info').innerHTML='设备：GPT ALL OS 模板系统<br>版本：1.0 · 网页应用框架<br>'+navigator.userAgent.slice(0,60);"].join('\n')};
  const x=K[kind]||K.notes;
  return {package:o.pkg+'.'+kind,name:o.name,icon:o.icon||x.icon,version:'1.0',html:x.html,css:x.css,js:x.js};
}

const ROM_DEFS=[
 {id:'harmony',name:'华为 HarmonyOS',short:'HUAWEI',ver:'4.2',icon:'🔷',skin:'harmony',
  desc:'鸿蒙风格：万象壁纸、鸿蒙桌面、底部 Dock、大文件夹、状态栏',accent:'#0a59f7',
  wall:'linear-gradient(150deg,#0b1e5b 0%,#4b3fb5 42%,#c65b9e 74%,#f0a5a0 100%)',
  bg:'#f7f9ff',fg:'#1a2340',sub:'#dbe3f5',card:'#fff',radius:22,font:'"HarmonyOS Sans","PingFang SC",system-ui,sans-serif',
  official:'https://consumer.huawei.com/cn/harmonyos/',officialName:'华为 HarmonyOS 官网',
  names:{calc:'计算器',notes:'备忘录',paint:'画板',clock:'时钟',files:'文件管理',browser:'浏览器',terminal:'终端',todo:'待办',calendar:'日历',settings:'设置'},
  apps:['clock','calc','notes','files','browser','todo','calendar','paint'],
  cfg:{bar:'bottom',barSize:62,radius:22,icon:58,fontSize:12,dark:false,status:true,dock:['drawer','browser','files','store','settings'],widgets:['clock','tip'],transparency:.05}},
 {id:'win11',name:'Microsoft Windows',short:'Windows',ver:'11 23H2',icon:'🪟',skin:'win11',
  desc:'Windows 历代版本：95 / 98 / XP / 7 / 10 / 11，选版本一键刷入，任务栏、开始菜单、窗口样式随版本真实变化',accent:'#0067c0',
  wall:'linear-gradient(135deg,#0b2b5c 0%,#1a5fb4 35%,#3b8ee8 62%,#8ec5f5 100%)',
  bg:'#f3f6fb',fg:'#1b1b1f',sub:'#d6dce8',card:'#fff',radius:9,font:'"Segoe UI",system-ui,sans-serif',
  official:'https://www.microsoft.com/zh-cn/software-download/windows11',officialName:'微软官方 Windows 11 下载',
  names:{calc:'计算器',notes:'记事本',paint:'画图',clock:'时钟',files:'文件资源管理器',browser:'Edge 风格浏览器',terminal:'终端',todo:'待办事项',calendar:'日历',settings:'设置'},
  apps:['files','notes','calc','paint','browser','terminal','todo','settings'],
  cfg:{bar:'bottom',barSize:52,radius:9,icon:52,fontSize:12,dark:false,status:false,dock:['drawer','browser','files','store','settings','term'],widgets:['clock'],transparency:.05}},
 {id:'hyperos',name:'小米 HyperOS',short:'Xiaomi',ver:'2.0',icon:'🟠',skin:'hyperos',
  desc:'澎湃 OS 风格：橙色点缀、大圆角卡片、居中时钟小组件、底部 Dock',accent:'#ff6900',
  wall:'linear-gradient(160deg,#2b1436 0%,#7c2d4f 45%,#e6653a 78%,#ffb26b 100%)',
  bg:'#f6f6f8',fg:'#1c1c1e',sub:'#e2e2e8',card:'#fff',radius:20,font:'"MiSans","PingFang SC",system-ui,sans-serif',
  official:'https://www.mi.com/shop/buy/detail?product_id=20648',officialName:'小米官网',
  names:{calc:'计算器',notes:'笔记',paint:'画板',clock:'时钟',files:'文件管理',browser:'浏览器',terminal:'终端',todo:'待办',calendar:'日历',settings:'设置'},
  apps:['clock','notes','calc','files','browser','calendar','todo','settings'],
  cfg:{bar:'bottom',barSize:60,radius:20,icon:56,fontSize:12,dark:false,status:true,dock:['drawer','browser','files','store','settings'],widgets:['clock','apps'],transparency:.08}},
 {id:'macos',name:'macOS',short:'',ver:'Sonoma',icon:'',skin:'macos',
  desc:'顶部菜单栏、底部 Dock、红黄绿窗口按钮、毛玻璃',accent:'#0a84ff',
  wall:'linear-gradient(150deg,#1b2a4a 0%,#3b4f8c 40%,#b06a9b 72%,#f0a37c 100%)',
  bg:'#f5f5f7',fg:'#1d1d1f',sub:'#d8d8dd',card:'#fff',radius:12,font:'-apple-system,"PingFang SC",system-ui,sans-serif',
  official:'https://www.apple.com.cn/macos/',officialName:'Apple macOS 官网',
  names:{calc:'计算器',notes:'备忘录',paint:'预览画板',clock:'时钟',files:'访达',browser:'Safari 风格',terminal:'终端',todo:'提醒事项',calendar:'日历',settings:'系统设置'},
  apps:['files','notes','calc','browser','terminal','calendar','todo','paint'],
  cfg:{bar:'bottom',barSize:64,radius:12,icon:54,fontSize:12,dark:false,status:true,dock:['drawer','browser','files','store','settings'],widgets:['clock'],transparency:.1}},
 {id:'android',name:'原生 Android',short:'Android',ver:'14',icon:'🤖',skin:'android',
  desc:'AOSP / Material You 风格：大圆角、动态取色、手势导航条',accent:'#4285f4',
  wall:'linear-gradient(160deg,#152a4e 0%,#2b5bb5 48%,#7aa8e8 78%,#c9e2ff 100%)',
  bg:'#fdfcff',fg:'#1b1b21',sub:'#dfe3ec',card:'#fff',radius:26,font:'Roboto,"PingFang SC",system-ui,sans-serif',
  official:'https://source.android.com/',officialName:'Android 开源项目',
  names:{calc:'计算器',notes:'Keep 笔记',paint:'画板',clock:'时钟',files:'文件',browser:'Chrome 风格',terminal:'终端',todo:'任务',calendar:'日历',settings:'设置'},
  apps:['clock','calc','notes','files','browser','todo','calendar','settings'],
  cfg:{bar:'bottom',barSize:58,radius:26,icon:56,fontSize:12,dark:false,status:true,dock:['drawer','browser','files','store','settings'],widgets:['clock','tip'],transparency:.06}},
 {id:'gbtallui',name:'GPT ALL OS 原始系统',short:'GPT ALL OS',ver:'1.0',icon:'◈',skin:'gbtallui',
  desc:'出厂系统：极光壁纸、绿色主题、安卓式框架与指令 / AI 改界面',accent:'#34d399',
  wall:'linear-gradient(160deg,#0b3d2e,#1b5e20 60%,#004d40)',
  bg:'#f8fafc',fg:'#0f172a',sub:'#dbe3ec',card:'#fff',radius:18,font:'system-ui,"PingFang SC",sans-serif',
  official:'',officialName:'',
  names:{calc:'计算器',notes:'便签',paint:'画板',clock:'时钟',files:'文件',browser:'浏览器',terminal:'终端',todo:'待办',calendar:'日历',settings:'设置'},
  apps:['clock','calc','notes','paint','browser','todo','terminal','settings'],
  cfg:{bar:'bottom',barSize:56,radius:18,icon:52,fontSize:13,dark:false,status:true,dock:['drawer','browser','store','files','settings'],widgets:['clock','tip'],transparency:.12}}
];
/* ---------- 各机型的历史版本（一键刷机可选版本，每个版本刷完整机界面/应用/开机画面都不同） ---------- */
function RV(id,ver,label,year,build,wall,accent,extra){ return Object.assign({id:id,ver:ver,label:label,year:year,build:build,wall:wall,accent:accent},extra||{}); }
const W='https://www.microsoft.com/zh-cn/software-download/windows11';
const ROM_REAL={
  win11:{real:W,realName:'微软官方 Windows 11（正版安装镜像）',realDesc:'微软官方下载页，可获取正版 Windows 11 安装介质；微软 Windows 365 / Azure 虚拟桌面可直接在浏览器里用正版 Windows。'},
  harmony:{real:'https://consumer.huawei.com/cn/harmonyos/',realName:'华为官方 HarmonyOS',realDesc:'华为消费者官方鸿蒙系统页与开发者联盟，正版鸿蒙需华为真机或官方开发者云。'},
  hyperos:{real:'https://www.mi.com/',realName:'小米官方 HyperOS',realDesc:'小米官网与澎湃 OS 官方升级通道。'},
  macos:{real:'https://www.apple.com.cn/macos/',realName:'Apple 官方 macOS',realDesc:'Apple 官方 macOS 页面与恢复安装。'},
  android:{real:'https://source.android.com/',realName:'Android 官方 AOSP',realDesc:'Android 开源项目官方站。'},
  gbtallui:{real:'',realName:'',realDesc:''}
};
const ROM_VERSIONS={
 win11:[
  RV('win95','95','Windows 95',1995,'4.00.950','linear-gradient(160deg,#008080,#0a6b6b 60%,#004d4d)','#000080',
    {radius:0,barSize:40,icon:46,skinVer:'win95',dark:false,status:false,apps:['files','notes','calc','paint','browser','terminal','settings'],boot:'Starting Windows 95…'}),
  RV('win98','98 SE','Windows 98 第二版',1999,'4.10.2222 A','linear-gradient(160deg,#0d5a8c,#1b7bb8 50%,#3aa0d8)','#1034a6',
    {radius:0,barSize:40,icon:46,skinVer:'win95',dark:false,status:false,apps:['files','notes','calc','paint','browser','terminal','settings'],boot:'Starting Windows 98…'}),
  RV('winxp','XP SP3','Windows XP',2001,'2600.xpsp.080413-2111','linear-gradient(180deg,#3a7bd5 0%,#78b7eb 54%,#58a83e 55%,#2b6b23 100%)','#245edb',
    {radius:3,barSize:42,icon:48,skinVer:'xp',dark:false,status:false,apps:['files','notes','calc','paint','browser','terminal','todo','settings'],boot:'Microsoft Windows XP · 正在启动…'}),
  RV('win7','7 SP1','Windows 7',2009,'7601.17514','linear-gradient(150deg,#0a1f44,#14508f 48%,#2e8bd8 78%,#8ec9f0)','#0072c6',
    {radius:6,barSize:48,icon:50,skinVer:'win7',dark:false,status:false,apps:['files','notes','calc','paint','browser','terminal','calendar','settings'],boot:'Windows 7 · Starting Windows…'}),
  RV('win10','10 22H2','Windows 10',2015,'19045.3693','linear-gradient(135deg,#08152e,#123f78 55%,#0078d4 100%)','#0078d4',
    {radius:4,barSize:46,icon:50,skinVer:'win10',dark:true,status:false,apps:['files','notes','calc','paint','browser','terminal','todo','settings'],boot:'Windows 10 · 正在准备…'}),
  RV('win11-23h2','11 23H2','Windows 11',2021,'22631.3155','linear-gradient(135deg,#0b2b5c 0%,#1a5fb4 35%,#3b8ee8 62%,#8ec5f5 100%)','#0067c0',
    {radius:9,barSize:52,skinVer:'win11',dark:false,status:false,boot:'Windows 11 · 正在启动…'}),
  RV('win11-24h2','11 24H2','Windows 11 24H2',2024,'26100.1742','linear-gradient(135deg,#071a3d,#16418f 42%,#4b8ff0 78%,#a9d3ff)','#005fb8',
    {radius:11,barSize:54,skinVer:'win11',dark:false,status:false,apps:['files','notes','calc','paint','browser','terminal','todo','calendar','settings'],boot:'Windows 11 24H2 · 正在启动…'})
 ],
 harmony:[
  RV('hmos1','1.0','HarmonyOS 1.0',2019,'1.0.0.108','linear-gradient(160deg,#05163f,#123a8c 60%,#2b62c9)','#0a59f7',
    {radius:16,barSize:58,skinVer:'hm1',apps:['clock','calc','notes','files','browser','settings'],boot:'HarmonyOS 1.0 · 智慧屏系统启动'}),
  RV('hmos2','2.0','HarmonyOS 2.0',2021,'2.0.0.216','linear-gradient(150deg,#0b1e5b,#3f4fae 45%,#b65a9e 76%,#f0a5a0)','#0a59f7',
    {radius:20,barSize:60,skinVer:'hm2',apps:['clock','calc','notes','files','browser','todo','calendar','settings'],boot:'HarmonyOS 2.0 · 万物互联'}),
  RV('hmos3','3.0','HarmonyOS 3.0',2022,'3.0.0.300','linear-gradient(150deg,#0b1e5b,#4b3fb5 42%,#c65b9e 74%,#f0a5a0)','#0a59f7',
    {radius:22,barSize:62,skinVer:'hm3',apps:['clock','calc','notes','files','browser','todo','calendar','paint'],boot:'HarmonyOS 3.0 · 常用常新'}),
  RV('hmos4','4.0','HarmonyOS 4.0',2023,'4.0.0.400','linear-gradient(150deg,#101a58,#4a3fb6 44%,#c65b9e 74%,#f4b0a0)','#3b6cff',
    {radius:22,barSize:62,skinVer:'hm4',boot:'HarmonyOS 4.0 · 鸿蒙原生'}),
  RV('hmos42','4.2','HarmonyOS 4.2',2024,'4.2.0.210','linear-gradient(150deg,#0b1e5b,#4b3fb5 42%,#c65b9e 74%,#f0a5a0)','#0a59f7',
    {radius:22,barSize:62,skinVer:'hm4',boot:'HarmonyOS 4.2 · 正在启动'}),
  RV('hmnext','NEXT 5.0','HarmonyOS NEXT',2024,'5.0.0.102','linear-gradient(155deg,#050f3d,#1d3ba8 45%,#6d5ce7 76%,#c7b8ff)','#4c6fff',
    {radius:24,barSize:64,skinVer:'hmnext',apps:['clock','calc','notes','files','browser','todo','calendar','paint','settings'],boot:'HarmonyOS NEXT · 纯血鸿蒙启动'})
 ],
 hyperos:[
  RV('hyper1','1.0','HyperOS 1.0',2023,'1.0.2.0','linear-gradient(160deg,#2b1436,#7c2d4f 45%,#e6653a 78%,#ffb26b)','#ff6900',
    {radius:20,barSize:60,skinVer:'hyper1',boot:'Xiaomi HyperOS · 人车家全生态'}),
  RV('hyper2','2.0','HyperOS 2.0',2024,'2.0.1.0','linear-gradient(160deg,#2b1436,#7c2d4f 45%,#e6653a 78%,#ffb26b)','#ff6900',
    {radius:20,barSize:60,skinVer:'hyper2',boot:'Xiaomi HyperOS 2 · 正在启动'})
 ],
 macos:[
  RV('mac13','Ventura 13','macOS Ventura',2022,'22A380','linear-gradient(150deg,#1b2a4a,#3b4f8c 40%,#b06a9b 72%,#f0a37c)','#0a84ff',
    {skinVer:'mac13',boot:'macOS Ventura · Starting…'}),
  RV('mac14','Sonoma 14','macOS Sonoma',2023,'23A344','linear-gradient(150deg,#1b2a4a,#3b4f8c 40%,#b06a9b 72%,#f0a37c)','#0a84ff',
    {skinVer:'mac14',boot:'macOS Sonoma · Starting…'}),
  RV('mac15','Sequoia 15','macOS Sequoia',2024,'24A335','linear-gradient(155deg,#101c3c,#2c468c 42%,#8d63b5 74%,#f0a37c)','#0a84ff',
    {skinVer:'mac15',apps:['files','notes','calc','browser','terminal','calendar','todo','paint','settings'],boot:'macOS Sequoia · Starting…'})
 ],
 android:[
  RV('and10','10','Android 10',2019,'QP1A.190711','linear-gradient(160deg,#152a4e,#2b5bb5 48%,#7aa8e8 78%,#c9e2ff)','#4285f4',
    {radius:20,barSize:54,skinVer:'and10',boot:'Android 10 · Powered by Android'}),
  RV('and11','11','Android 11',2020,'RQ2A.210505','linear-gradient(160deg,#152a4e,#2b5bb5 48%,#7aa8e8 78%,#c9e2ff)','#4285f4',
    {radius:22,barSize:56,skinVer:'and11',boot:'Android 11 · Powered by Android'}),
  RV('and12','12','Android 12',2021,'SP1A.210812','linear-gradient(160deg,#1b2352,#3f5bc4 48%,#8aa6e8 78%,#d9e6ff)','#3b62f6',
    {radius:24,barSize:58,skinVer:'and12',boot:'Android 12 · Material You'}),
  RV('and13','13','Android 13',2022,'TQ2A.230505','linear-gradient(160deg,#152a4e,#2b5bb5 48%,#7aa8e8 78%,#c9e2ff)','#4285f4',
    {radius:26,barSize:58,skinVer:'and13',boot:'Android 13 · Powered by Android'}),
  RV('and14','14','Android 14',2023,'UP1A.231005','linear-gradient(160deg,#152a4e,#2b5bb5 48%,#7aa8e8 78%,#c9e2ff)','#4285f4',
    {radius:26,barSize:58,skinVer:'and14',boot:'Android 14 · Powered by Android'}),
  RV('and15','15','Android 15',2024,'AP4A.240905','linear-gradient(160deg,#0e1f45,#3a62d0 48%,#8fb3f5 78%,#e2ecff)','#4285f4',
    {radius:28,barSize:60,skinVer:'and15',apps:['clock','calc','notes','files','browser','todo','calendar','settings','terminal'],boot:'Android 15 · Powered by Android'})
 ],
 gbtallui:[
  RV('gbt1','1.0','GPT ALL OS 原始系统',2026,'1.0.0','linear-gradient(160deg,#0b3d2e,#1b5e20 60%,#004d40)','#34d399',
    {skinVer:'gbt1',boot:'GPT ALL OS · 安卓式框架原始系统'}),
  RV('gbt11','1.1','GPT ALL OS 1.1',2026,'1.1.0','linear-gradient(160deg,#062c3a,#0f6b6b 55%,#25a18a)','#22d3ee',
    {skinVer:'gbt11',boot:'GPT ALL OS 1.1 · 正在启动'})
 ]
};
function romVerList(r){ return (ROM_VERSIONS[r.id]||[]).map(v=>({id:v.id,ver:v.ver,label:v.label,year:v.year,build:v.build,skinVer:v.skinVer||r.skin})); }
function gbtRomSummary(){ return ROM_DEFS.map(r=>({id:r.id,name:r.name,short:r.short,version:r.ver,icon:r.icon,
  skin:r.skin,desc:r.desc,accent:r.accent,apps:r.apps.length,official:r.official,officialName:r.officialName,
  versions:romVerList(r),real:(ROM_REAL[r.id]||{}).real,realName:(ROM_REAL[r.id]||{}).realName,
  realDesc:(ROM_REAL[r.id]||{}).realDesc})); }
function gbtRomPkg(id,verId){
  const r=ROM_DEFS.find(x=>x.id===String(id||'')); if(!r) return null;
  const list=ROM_VERSIONS[r.id]||[], v=list.find(x=>x.id===String(verId||''))||list[0]||{};
  const R=Object.assign({},r,v), names=Object.assign({},r.names,v.names||{}), apps=v.apps||r.apps||[];
  const o={accent:R.accent,bg:R.bg,fg:R.fg,sub:R.sub,card:R.card,radius:R.radius,font:R.font,
    pkg:'cn.'+r.id+'.'+(v.id||'base'),name:'',icon:''};
  const over={};
  ['radius','icon','barSize','bar'].forEach(k=>{ over[k]=v[k]!==undefined?v[k]:r.cfg[k]; });
  over.dark=v.dark!==undefined?v.dark:r.cfg.dark;
  over.status=v.status!==undefined?v.status:r.cfg.status;
  const cfg=Object.assign({},r.cfg,v.cfg||{},over,{wall:R.wall,accent:R.accent,skin:r.skin,
    skinVer:v.skinVer||r.skin,
    home:['browser','store','files','settings','maker','flash'],
    widgets:r.cfg.widgets,dock:r.cfg.dock});
  const pack=apps.map(k=>{ const a=Object.assign({},o,{name:names[k]||k}); return romApp(k,a); });
  const rl=ROM_REAL[r.id]||{};
  return {type:'rom',name:v.sysName||v.label||r.name,version:v.ver||r.ver,verId:v.id||'',label:v.label||r.name,
    year:v.year||'',build:v.build||'',boot:v.boot||('正在启动 '+r.name+'…'),
    framework:'android-like',skin:r.skin,skinVer:v.skinVer||r.skin,short:r.short,
    accent:R.accent,official:r.official,officialName:r.officialName,
    real:v.real||rl.real||'',realName:v.realName||rl.realName||'',realDesc:v.realDesc||rl.realDesc||'',
    cfg:cfg,apps:pack};
}
function gbtRoms(res){ send(res,200,JSON.stringify({ok:true,roms:gbtRomSummary()})); }
function gbtRom(res,b){
  const p=gbtRomPkg(b&&b.id,b&&b.ver);
  if(!p) return fail(res,new Error('没有这个机型/版本'));
  send(res,200,JSON.stringify({ok:true,item:{id:String(b.id)+(b.ver?'@'+b.ver:''),type:'rom',name:p.name,version:p.version,
    desc:'官方系统包 · '+p.apps.length+' 个真实可运行应用',by:'官方系统',at:0,size:JSON.stringify(p).length,payload:p}}));
}
/* ---------- 通用下载代理：浏览器里下载的安装包/网页可以真实装进系统 ---------- */
async function gbtFetch(res,b){
  let u=String((b&&b.url)||'').trim(); if(!/^https?:\/\//i.test(u)) u='https://'+u;
  let x; try{ x=new URL(u); }catch(e){ return fail(res,new Error('网址格式不对')); }
  const h=x.hostname.toLowerCase();
  if(h==='localhost'||h==='0.0.0.0'||h==='::1'||/^127\.|^10\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\./.test(h))
    return fail(res,new Error('不允许下载内网地址'));
  try{
    const r=await fetch(u,{signal:AbortSignal.timeout(15000),redirect:'follow',
      headers:{'User-Agent':'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36',
        'Accept':'*/*'}});
    if(!r.ok) return fail(res,new Error('目标返回 HTTP '+r.status));
    const ct=(r.headers.get('content-type')||'').split(';')[0];
    const buf=Buffer.from(await r.arrayBuffer());
    if(buf.length>6*1024*1024) return fail(res,new Error('文件超过 6MB，请用外部打开'));
    const name=(x.pathname.split('/').pop()||'download').slice(0,80);
    const textOk=/^(text\/|application\/(json|javascript|x-javascript)|image\/svg)/i.test(ct)||/\.(html?|js|json|css|txt|md|csv|xml|gbapk|gbrom|gbui)$/i.test(name);
    send(res,200,JSON.stringify({ok:true,url:r.url||u,name:name,type:ct||'application/octet-stream',
      size:buf.length,text:textOk?buf.toString('utf8'):null,data:textOk?null:buf.toString('base64')}));
  }catch(e){ fail(res,new Error('下载失败：'+errMsg(e))); }
}
/* ---------- 路由 ---------- */
/* v86 官方演示镜像 CDN 的同源代理。
   官方 i.copy.sh 只对 Origin: https://copy.sh 放行 CORS，本站域名直连分块会被浏览器拦住；
   这里由服务端转发 Range 请求，浏览器只连本站，镜像分块仍按需拉取（不整盘下载）。 */
async function vmCdnProxy(req, res, rel) {
  if (!/^[A-Za-z0-9._\/-]+$/.test(rel) || rel.indexOf('..') >= 0)
    return send(res, 400, 'bad path', 'text/plain; charset=utf-8');
  const headers = {};
  if (req.headers.range) headers.Range = req.headers.range;
  try {
    const r = await fetch('https://i.copy.sh/' + rel, { headers });
    const h = { 'Content-Type': r.headers.get('content-type') || 'application/octet-stream',
      'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=86400' };
    const cl = r.headers.get('content-length'); if (cl) h['Content-Length'] = cl;
    const cr = r.headers.get('content-range'); if (cr) h['Content-Range'] = cr;
    res.writeHead(r.status, h);
    if (r.body) require('stream').Readable.fromWeb(r.body).pipe(res);
    else res.end();
  } catch (e) {
    if (!res.headersSent) res.writeHead(502);
    try { res.end('vm cdn proxy: ' + e.message); } catch (_) {}
  }
}


/* ---------- Android 17 真机：wasmdroid 本地引擎同源代理 ----------
   本地 node local/run.mjs 在 127.0.0.1:8497 提供 LineageOS 24 (Android 17) 页面、
   983 MB 系统镜像、289 MB 开机快照；浏览器只连本站，由服务端透传 Range / 206 与
   COOP / COEP / CORP 隔离头，保证 JSPI + WebGL2 + OPFS 可用。 */
const AND17_PORT = 8497, AND17_HOST = '127.0.0.1';
const AND17_ROOTS = ['/assets/','/_android/','/files/','/lineage/','/session','/wisp/',
  '/share/','/link/','/__log','/__share','/relay.sh','/relay.ps1','/relay/',
  '/android.html','/ai.html','/ai'];
function and17Rel(p){
  if(p === '/and17' || p === '/and17/') return '/';
  if(p.startsWith('/and17/')) return p.slice('/and17'.length);
  return p;
}
function and17Match(p){
  return p === '/and17' || p.startsWith('/and17/') ||
    AND17_ROOTS.some(x => p === x || p.startsWith(x));
}
function and17Proxy(req, res, p){
  const u = new URL(req.url, 'http://localhost');
  const rel = and17Rel(p) + u.search;
  const headers = Object.assign({}, req.headers, { host: AND17_HOST + ':' + AND17_PORT });
  const rr = http.request({ host: AND17_HOST, port: AND17_PORT, path: rel,
    method: req.method, headers }, upstream => {
    res.writeHead(upstream.statusCode, upstream.headers);
    upstream.pipe(res);
  });
  rr.on('error', e => { if(!res.headersSent) res.writeHead(502);
    try{ res.end('android17 proxy: ' + e.message); }catch(_){} });
  if(req.method === 'POST' || req.method === 'PUT') req.pipe(rr); else rr.end();
}
function and17Upgrade(req, socket, head){
  const raw = req.url || '/';
  const q = raw.indexOf('?');
  const path = and17Rel(q < 0 ? raw : raw.slice(0, q)) + (q < 0 ? '' : raw.slice(q));
  const up = net.connect(AND17_PORT, AND17_HOST, () => {
    const keep = ['upgrade','connection','sec-websocket-key','sec-websocket-version',
      'sec-websocket-extensions','sec-websocket-protocol'];
    const lines = [req.method + ' ' + path + ' HTTP/1.1', 'Host: ' + AND17_HOST + ':' + AND17_PORT];
    for(const [k, v] of Object.entries(req.headers)){
      if(k === 'host' || keep.indexOf(k) >= 0) continue;
      if(Array.isArray(v)) v.forEach(x => lines.push(k + ': ' + x));
      else lines.push(k + ': ' + v);
    }
    keep.forEach(k => { if(req.headers[k]) lines.push(k + ': ' + req.headers[k]); });
    lines.push('', '');
    up.write(lines.join('\r\n'));
    if(head && head.length) up.write(head);
    socket.pipe(up); up.pipe(socket);
  });
  up.on('error', () => { try{ socket.destroy(); }catch(_){} });
  socket.on('error', () => { try{ up.destroy(); }catch(_){} });
}
/* ---------- 搜索引擎收录：主网址固定为 GitHub Pages ---------- */
const MAIN_SITE = 'https://dream847707890.github.io/dream.github.io/';
function seoFiles(res, p){
  if(p === '/robots.txt') return send(res, 200,
    'User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /novnc/\nSitemap: ' + MAIN_SITE + 'sitemap.xml\n',
    'text/plain; charset=utf-8');
  if(p === '/sitemap.xml'){
    const now = new Date().toISOString().slice(0,10);
    const urls = ['', '?from=seo', '#vm', '#vmreal', '#and17'];
    return send(res, 200,
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      urls.map(u => '<url><loc>' + MAIN_SITE + u + '</loc><lastmod>' + now + '</lastmod><changefreq>daily</changefreq><priority>' +
        (u === '' ? '1.0' : '0.8') + '</priority></url>').join('\n') + '\n</urlset>',
      'application/xml; charset=utf-8');
  }
  return false;
}

const server = http.createServer(async (req, res) => {
  cors(res);
  if (req.method === 'OPTIONS') return send(res, 204, '');
  const u = new URL(req.url, 'http://localhost');
  const p = u.pathname;
  if (p === '/api/and17/state') {
    return send(res, 200, JSON.stringify({ ok: true, engine: 'wasmdroid', android: 17,
      lineageos: '24', port: AND17_PORT, site: MAIN_SITE }));
  }
  if (p === '/robots.txt' || p === '/sitemap.xml') return seoFiles(res, p);
  if (and17Match(p)) return and17Proxy(req, res, p);
  if (p.startsWith('/novnc/') || p === '/novnc') return EDGE.noVncHttp(req, res, p);
  if (p.startsWith('/api/vmc/')) return vmCdnProxy(req, res, p.slice('/api/vmc/'.length));
  if (p.startsWith('/api/edge/')) {
    if (req.method !== 'POST') return fail(res, new Error('请用 POST'), 405);
    let eb; try { eb = await readJson(req, 2 * 1024 * 1024); } catch (e) { return fail(res, e); }
    try { return send(res, 200, JSON.stringify(await EDGE.api(p.slice('/api/edge/'.length), eb))); }
    catch (e) { return fail(res, e, 502); }
  }
  if (p.startsWith('/api/')) {
    if (req.method !== 'POST') return fail(res, new Error('请用 POST'), 405);
    let body;
    try { body = await readJson(req, 6 * 1024 * 1024); } catch (e) { return fail(res, e); }
    try {
      if (p === '/api/gbt/roms') return gbtRoms(res);
      if (p === '/api/gbt/rom') return gbtRom(res, body);
      if (p === '/api/gbt/list') return gbtList(res, body);
      if (p === '/api/gbt/publish') return gbtPublish(res, body);
      if (p === '/api/gbt/unpublish') return gbtUnpublish(res, body);
      if (p === '/api/gbt/install') return gbtInstall(res, body);
      if (p === '/api/gbt/store') return gbtStore(res);
      if (p === '/api/gbt/app') return gbtApp(res, body);
      if (p === '/api/gbt/web') return await gbtWeb(res, body);
      if (p === '/api/gbt/fetch') return await gbtFetch(res, body);
      if (p === '/api/health') return send(res, 200, JSON.stringify({ ok: true, relay: true, mail: true, t: Date.now() }));
      if (p === '/api/chat') return await relayChat(req, res, body);
      if (p === '/api/mail/register') return mailRegister(res, body);
      if (p === '/api/mail/login') return mailLogin(res, body);
      if (p === '/api/mail/logout') return mailLogout(res, body);
      if (p === '/api/mail/box') return mailBox(res, body);
      if (p === '/api/mail/read') return mailRead(res, body);
      if (p === '/api/mail/action') return mailAction(res, body);
      if (p === '/api/mail/draft') return mailDraft(res, body);
      if (p === '/api/mail/send') return mailSend(res, body);
      if (p === '/api/mail/contacts') return mailContacts(res, body);
      if (p === '/api/mail/settings') return mailSettings(res, body);
      if (p === '/api/mail/verify') return mailVerify(res, body);
      if (p === '/api/mail/recover') return mailRecover(res, body);
      if (p === '/api/user/register') return userRegister(res, body);
      if (p === '/api/user/login') return userLogin(res, body);
      if (p === '/api/user/recover') return userRecover(res, body);
      if (p === '/api/user/me') return userMe(res, body);
      if (p === '/api/user/update') return userUpdate(res, body);
      if (p === '/api/user/logout') return userLogout(res, body);
      if (p === '/api/download/desktop') return downloadDesktop(req, res, body);
      if (p === '/api/download/shortcut') return downloadShortcut(req, res, body);
      if (p === '/api/download/auto') return downloadDesktop(req, res, {});
      if (p === '/api/download/apps') return appList(res, body);
      if (p === '/api/ext/list') return extList(res, body);
      if (p === '/api/ext/publish') return extPublish(res, body);
      if (p === '/api/ext/unpublish') return extUnpublish(res, body);
      if (p === '/api/ext/install') return extInstall(res, body);
      if (p === '/api/sync/pull') return syncPull(res, body);
      if (p === '/api/sync/push') return syncPush(res, body);
      if (p === '/api/log/report') return logReport(res, body);
      if (p === '/api/log/list') return logList(res, body);
      if (p === '/api/mc/meta') return await mcMeta(res, body);
      if (p === '/api/vm/state') return vmState(res, body);
      if (p === '/api/vm/boot') return vmBoot(res, body);
      if (p === '/api/vm/auto') return vmAuto(res, body);
      if (p === '/api/vm/remote') return vmRemoteSave(res, body);
      if (p === '/api/vm/probe') return await vmProbe(res, body);
      if (p === '/api/vm/setup') return vmSetup(res, body);
      if (p === '/api/vm/images') return vmImages(res, body);
      if (p === '/api/vm/image') return vmImage(res, body);
      if (p === '/api/cloud/pc') return cloudPc(res, body);
      if (p === '/api/video/list') return videoList(res, body);
      if (p === '/api/video/publish') return videoPublish(res, body);
      if (p === '/api/channels') return autoChannels(res, body);
      return fail(res, new Error('未知接口 ' + p), 404);
    } catch (e) { return fail(res, e, 502); }
  }
  if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(req, res, p);
  return fail(res, new Error('不支持的请求'), 405);
});
server.on('upgrade', (req, socket, head) => {
  const _ap = (req.url || '/').split('?')[0];
  if (_ap === '/wisp/' || _ap.startsWith('/and17/wisp/') || _ap.startsWith('/share/') || _ap.startsWith('/link/'))
    return and17Upgrade(req, socket, head);
  if ((req.url || '').startsWith('/novnc/')) return EDGE.noVncUpgrade(req, socket, head);
  socket.destroy();
});
EDGE.startHealer();
server.listen(PORT, '0.0.0.0', () => console.log('GPT All server on ' + PORT));
