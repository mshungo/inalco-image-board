// 管理画面（オーサーだけ）: 各ルームの写真・反応・いる人と、すべての動きを 2 秒ごとに取りに行って見せる
const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const two = (n) => String(n).padStart(2, '0');
const hms = (t) => {
  const d = new Date(t);
  return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
};
const hm = (t) => {
  const d = new Date(t);
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
};

// ------------------------------------------------------------ 時計（ボードと同じ。開いた時刻はタブの中で覚えておく）
const OPENED_KEY = 'inalco.adminOpenedAt';
let openedAt = Number(sessionStorage.getItem(OPENED_KEY)) || 0;
if (!openedAt || openedAt > Date.now()) {
  openedAt = Date.now();
  sessionStorage.setItem(OPENED_KEY, String(openedAt));
}
const tzF = (tz) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fmtJa = tzF('Asia/Tokyo');
const fmtFr = tzF('Europe/Paris');
function paintClock() {
  const ja = fmtJa.format(Date.now()); // 秒は出さない
  const fr = fmtFr.format(Date.now());
  if ($('#aNow').textContent !== ja) $('#aNow').textContent = ja;
  if ($('#aNowFr').textContent !== fr) $('#aNowFr').textContent = fr;
  const s = Math.floor(Math.max(0, Date.now() - openedAt) / 60000);
  $('#aSince').textContent = `${Math.floor(s / 60)}:${two(s % 60)}`; // 時間:分
}
$('#aReset').addEventListener('click', () => {
  openedAt = Date.now();
  sessionStorage.setItem(OPENED_KEY, String(openedAt));
  paintClock();
});
paintClock();
setInterval(paintClock, 250);

// ------------------------------------------------------------ 状態
let seq = 0;
let serverOffset = 0; // サーバー時刻 - 端末時刻
let rooms = [];
let onlineNow = [];
let filter = 'all';
const feed = new Map(); // key -> 動き
const lastSig = new Map(); // 写真 id -> 数のまとめ（変わったら光らせる）
const flashUntil = new Map(); // 写真 id -> 光らせる時刻まで
let firstLoad = true;

const titleText = (t) => [t?.ja, t?.fr].filter(Boolean).join(' / ');
const photoTitle = (m) => [m.titleJa, m.titleFr].filter(Boolean).join(' / ');
const who = (a) => a.who || '名前なし';

// 動きを 1 行の文にする
function describe(a) {
  const idea = a.idea ? `「${titleText(a.idea)}」` : '';
  switch (a.type) {
    case 'join': return [`${who(a)} が入室`, ''];
    case 'open': return [`${who(a)} がボードを開いた`, '👋'];
    case 'name': return [a.from ? `${a.from} が名前を「${who(a)}」に変えた` : `${who(a)} が名前を入れた`, '👋'];
    case 'upload': return [`${who(a)} が写真をアップロード`, '📷'];
    case 'like': return [a.on ? `${who(a)} が ❤️` : `${who(a)} が ❤️ を取り消し`, ''];
    case 'react': return [a.on ? `${who(a)} が ${a.emoji}` : `${who(a)} が ${a.emoji} を取り消し`, ''];
    case 'cheer': return [`${who(a)} が 🎉 ×${a.n}`, ''];
    case 'idea': return [`${who(a)} がタイトルのアイデア ${idea}`, '💡'];
    case 'vote': return [a.on ? `${who(a)} が ${idea} に +1` : `${who(a)} が ${idea} の +1 を取り消し`, ''];
    case 'ideaEdit': return [`${who(a)} がアイデアを直した ${idea}`, '✎'];
    case 'ideaDel': return [`${who(a)} がアイデアを消した ${idea}`, ''];
    case 'edit': return [a.from ? `${who(a)} が写真をルーム ${a.from} からうつした` : `${who(a)} が写真の情報を直した`, '✎'];
    case 'delete': return [`${who(a)} が写真を消した`, '🗑'];
    case 'clear': return [`${who(a)} がルームの写真を全部消した（${a.n}枚）`, '🗑'];
    default: return [a.type, ''];
  }
}

// ------------------------------------------------------------ 描く
function renderTotals() {
  const all = rooms.flatMap((r) => r.images);
  const people = onlineNow.filter((p) => p.live).length;
  const sum = (f) => all.reduce((n, m) => n + f(m), 0);
  const items = [
    ['👥', people, '人がいます'],
    ['📷', all.length, '枚'],
    ['❤️', sum((m) => m.likes), ''],
    ['🎉', sum((m) => m.cheers), ''],
    ['😊', sum((m) => Object.values(m.reactions || {}).reduce((a, b) => a + b, 0)), ''],
    ['💡', sum((m) => m.ideas), 'アイデア'],
    ['+1', sum((m) => m.votes), ''],
  ];
  $('#aTotals').replaceChildren(
    ...items.map(([icon, n, label]) => {
      const d = el('div', 'a-total');
      d.append(el('span', 'a-total-i', icon), el('b', 'a-total-n', String(n)));
      if (label) d.append(el('span', 'a-total-l', label));
      return d;
    }),
  );
}

// いまつないでいる人: 名前と、いる場所（ルームのリスト / ルーム N）。少し前までいた人はうすく
function renderOnline() {
  const live = onlineNow.filter((p) => p.live);
  $('#aOnlineN').textContent = `${live.length}人`;
  const ul = $('#aOnline');
  if (!onlineNow.length) return ul.replaceChildren(el('li', 'a-none', 'だれもいません'));
  ul.replaceChildren(
    ...onlineNow.map((p) => {
      const li = el('li', `a-on${p.live ? '' : ' gone'}`);
      li.append(el('span', 'a-on-dot'), el('b', 'a-on-name', p.name || '（名前まだ）'), el('span', 'a-on-where', p.where ? `ルーム ${p.where}` : 'ルームのリスト'));
      li.title = p.live ? `${hm(p.since - serverOffset)} から` : `${hm(p.at - serverOffset)} まで（いまはいない）`;
      return li;
    }),
  );
}

function counts(m) {
  const box = el('div', 'a-counts');
  const add = (icon, n, cls = '') => {
    const s = el('span', `a-count ${cls}`);
    s.append(el('span', 'a-count-i', icon), el('b', '', String(n)));
    box.append(s);
  };
  add('❤️', m.likes);
  add('🎉', m.cheers);
  for (const [e, n] of Object.entries(m.reactions || {})) add(e, n);
  add('💡', m.ideas, 'a-ideas');
  if (m.votes) add('+1', m.votes, 'a-votes');
  return box;
}

function photoRow(m, room) {
  const li = el('li', 'a-photo');
  if ((flashUntil.get(m.id) || 0) > Date.now()) li.classList.add('flash');
  const a = el('a', 'a-photo-link');
  a.href = `/r/${encodeURIComponent(room)}/i/${m.id}`;
  a.target = '_blank';
  a.rel = 'noopener';
  if (m.hasPreview) {
    const img = el('img', 'a-thumb');
    img.src = `/f/${m.id}/thumb`;
    img.alt = '';
    img.loading = 'lazy';
    a.append(img);
  } else a.append(el('span', 'a-thumb ph', '?'));
  const body = el('div', 'a-photo-body');
  const t = photoTitle(m);
  body.append(el('p', t ? 'a-title' : 'a-title untitled', t || 'タイトルなし'));
  body.append(el('p', 'a-meta', `${m.author || '名前なし'} ・ ${hm(m.createdAt - serverOffset)}`));
  body.append(counts(m));
  a.append(body);
  li.append(a);
  return li;
}

function renderRooms() {
  $('#aRooms').replaceChildren(
    ...rooms.map((r) => {
      const col = el('section', 'a-room');
      const head = el('div', 'a-room-head');
      head.append(el('h2', '', `ルーム ${r.id}`));
      const stats = el('p', 'a-room-stats');
      stats.append(el('span', 'a-people-n', `👥 ${r.people.length}人`), el('span', '', `📷 ${r.images.length}枚`));
      head.append(stats);
      col.append(head);
      const people = el('ul', 'a-people');
      if (!r.people.length) people.append(el('li', 'a-none', 'だれもいません'));
      for (const p of r.people) {
        const li = el('li', 'a-person', p.name || '名前なし');
        li.title = `${hm(p.since - serverOffset)} から`;
        people.append(li);
      }
      col.append(people);
      const list = el('ol', 'a-photos');
      if (!r.images.length) list.append(el('li', 'a-none', 'まだ写真はありません'));
      for (const m of r.images) list.append(photoRow(m, r.id));
      col.append(list);
      return col;
    }),
  );
}

function renderFilter() {
  const opts = [['all', 'すべて'], ...rooms.map((r) => [r.id, `ルーム ${r.id}`])];
  $('#aFilter').replaceChildren(
    ...opts.map(([id, label]) => {
      const b = el('button', 'a-chip', label);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(filter === id));
      b.addEventListener('click', () => {
        filter = id;
        renderFilter();
        renderFeed();
      });
      return b;
    }),
  );
}

function renderFeed() {
  const list = [...feed.values()]
    .filter((a) => filter === 'all' || a.room === filter)
    .sort((a, b) => b.seq - a.seq)
    .slice(0, 200);
  const ol = $('#aFeedList');
  if (!list.length) return ol.replaceChildren(el('li', 'a-none', 'まだ動きはありません'));
  ol.replaceChildren(
    ...list.map((a) => {
      const li = el('li', `a-act t-${a.type}`);
      if (a.fresh) li.classList.add('fresh');
      const [text] = describe(a);
      li.append(el('time', 'a-act-t', hms(a.at - serverOffset)), el('span', 'a-act-room', `ルーム ${a.room}`));
      const body = el('div', 'a-act-body');
      body.append(el('p', 'a-act-text', text));
      // どの写真か（入室・全部消したときはなし）
      if (a.id) {
        const target = a.title ? titleText(a.title) : '';
        body.append(el('p', 'a-act-target', target ? `写真「${target}」` : '写真（タイトルなし）'));
      }
      li.append(body);
      return li;
    }),
  );
}

// ------------------------------------------------------------ 取りに行く
// ------------------------------------------------------------ メッセージを送る
let noticeList = [];
let noticeSigA = '';
const noticeToName = (t) => (t === 'all' ? '全部のルーム' : `ルーム ${t}`);
function setAdminNotices(list) {
  if (!Array.isArray(list)) return;
  // 送り先の選択肢（はじめの 1 回）
  const sel = $('#aNoticeTo');
  if (sel.options.length === 1) for (const r of rooms) sel.append(Object.assign(el('option', null, `ルーム ${r.id}`), { value: r.id }));
  noticeList = list;
  const sig = JSON.stringify(list);
  if (sig === noticeSigA) return;
  noticeSigA = sig;
  const ul = $('#aNoticeList');
  if (!list.length) return ul.replaceChildren(el('li', 'a-none', 'いま出ているメッセージはありません'));
  ul.replaceChildren(
    ...[...list].sort((x, y) => y.at - x.at).map((n) => {
      const li = el('li', 'a-notice-item');
      const head = el('div', 'a-notice-head');
      head.append(el('b', null, noticeToName(n.target)), el('span', 'a-notice-at', `${fmtJa.format(n.at)}（フランス ${fmtFr.format(n.at)}）に送信`));
      const del = el('button', 'a-notice-del', '消す');
      del.type = 'button';
      del.addEventListener('click', () => sendNotice(n.target, '', ''));
      head.append(del);
      li.append(head);
      if (n.ja) li.append(el('p', 'a-notice-text', n.ja));
      if (n.fr) li.append(el('p', 'a-notice-text', n.fr));
      return li;
    }),
  );
}
async function sendNotice(target, ja, fr) {
  const r = await fetch('/api/admin/notice', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target, ja, fr }) });
  if (!r.ok) return alert('送れませんでした（' + r.status + '）');
  setAdminNotices((await r.json()).notices);
}
$('#aNoticeForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const ja = $('#aNoticeJa').value.trim();
  const fr = $('#aNoticeFr').value.trim();
  if (!ja && !fr) return $('#aNoticeJa').focus();
  const btn = e.submitter || $('#aNoticeForm button');
  btn.disabled = true;
  await sendNotice($('#aNoticeTo').value, ja, fr);
  btn.disabled = false;
  $('#aNoticeJa').value = '';
  $('#aNoticeFr').value = '';
});

async function load() {
  let r;
  try {
    r = await fetch(`/api/admin/overview?since=${seq}`, { cache: 'no-store' });
  } catch {
    $('#aLive').textContent = 'つながりません…';
    $('#aLive').className = 'a-live off';
    return;
  }
  if (r.status === 403) {
    $('#aLogin').hidden = false;
    $('#aMain').hidden = true;
    $('#aLive').textContent = 'ログインしていません';
    $('#aLive').className = 'a-live off';
    return;
  }
  if (!r.ok) return;
  const d = await r.json();
  $('#aLogin').hidden = true;
  $('#aMain').hidden = false;
  $('#aLive').textContent = `● リアルタイム（${hms(Date.now())} 更新）`;
  $('#aLive').className = 'a-live on';
  serverOffset = d.now - Date.now();

  // 数が変わった写真を少し光らせる
  for (const room of d.rooms) {
    for (const m of room.images) {
      const sig = JSON.stringify([m.likes, m.cheers, m.reactions, m.ideas, m.votes, m.titleJa, m.titleFr]);
      if (!firstLoad && lastSig.has(m.id) && lastSig.get(m.id) !== sig) flashUntil.set(m.id, Date.now() + 2500);
      if (!firstLoad && !lastSig.has(m.id)) flashUntil.set(m.id, Date.now() + 2500);
      lastSig.set(m.id, sig);
    }
  }
  rooms = d.rooms;
  onlineNow = d.online || [];
  setAdminNotices(d.notices);
  for (const f of feed.values()) f.fresh = false;
  for (const a of d.activity) feed.set(a.key, { ...a, fresh: !firstLoad });
  if (feed.size > 800) {
    const keep = [...feed.values()].sort((a, b) => b.seq - a.seq).slice(0, 600);
    feed.clear();
    for (const a of keep) feed.set(a.key, a);
  }
  seq = d.seq;
  firstLoad = false;
  renderTotals();
  renderOnline();
  renderRooms();
  renderFilter();
  renderFeed();
}

let busy = false;
async function tick() {
  if (busy) return;
  busy = true;
  try {
    await load();
  } finally {
    busy = false;
  }
}
tick();
setInterval(tick, 2000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) tick();
});
