// INALCO 交流会 画像ボード — クライアント側

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

// ------------------------------------------------------------ 文言（日本語 / フランス語）
const I18N = {
  ja: {
    title: 'INALCO 交流会 画像ボード',
    subtitle: '日仏オンライン交流会',
    lead: 'ルームを選んでください',
    room: (r) => `ルーム ${r}`,
    count: (n) => `${n} 枚`,
    ttlNote: (h) => `画像は ${h} 時間後に自動で消えます`,
    dropTitle: 'ここに画像をドラッグ＆ドロップ',
    mobilePick: '写真を選ぶ / 撮る',
    dropHint: 'クリックで選択 ・ Ctrl+V で貼り付け',
    dropNow: 'ドロップしてアップロード',
    formats: 'HEIC・JPEG・PNG・GIF・WebP・AVIF・TIFF・BMP・SVG・RAW など、どの形式でもOK',
    yourName: 'お名前（任意）',
    pasteBtn: 'クリップボードから貼り付け',
    uploadPw: 'アップロード用パスワード',
    back: '← ルーム一覧へ',
    empty: 'まだ画像はありません。最初の1枚をどうぞ！',
    uploading: (p) => `アップロード中 ${p}%`,
    converting: '変換中…',
    done: '完了',
    left: (h, m) => (h > 0 ? `残り ${h}時間${m}分` : `残り ${m}分`),
    soon: 'まもなく削除',
    download: '原本を保存',
    downloadWebp: '画像を保存',
    copy: 'リンクをコピー',
    copied: 'リンクをコピーしました',
    copyFail: 'コピーできませんでした',
    del: '削除',
    confirmDel: 'この画像を削除しますか？（元に戻せません）',
    deleted: '削除しました',
    notFound: 'この画像は見つかりません（期限切れか削除済み）',
    noRoom: 'このルームはありません',
    noClipboardImage: 'クリップボードに画像がありません',
    authorLogin: 'オーサーとしてログイン',
    logout: 'ログアウト',
    authorBadge: (l) => `オーサー: ${l}`,
    adminPwPrompt: 'オーサーのパスワード',
    loginFail: 'ログインできませんでした',
    by: (n) => `by ${n}`,
    deviceTitle: 'GitHub でオーサーとしてログイン',
    deviceStep1: '1. GitHub のコード入力ページを開きます',
    deviceOpen: 'GitHub を開く',
    deviceStep2: '2. このコードを入力して承認します',
    copyCode: 'コードをコピー',
    codeCopied: 'コードをコピーしました',
    close: '閉じる',
    deviceWaiting: 'GitHub での承認を待っています…',
    deviceOk: (l) => `${l} としてログインしました`,
    deviceExpired: 'コードの有効期限が切れました。もう一度ログインしてください',
    deviceDenied: 'GitHub でキャンセルされました',
    deviceForbidden: 'この GitHub アカウントはオーサーではありません',
    deviceDisabled: 'GitHub の OAuth App で「Enable Device Flow」がオンになっていません',
    deviceError: 'ログインに失敗しました。もう一度お試しください',
    like: 'イイネ',
    likeFail: 'イイネできませんでした',
    sortNew: '新着順',
    sortTop: 'イイネ順',
    err: {
      too_big: (mb) => `ファイルが大きすぎます（上限 ${mb}MB）`,
      not_image: '画像ファイルではないようです',
      rate: 'アップロードが多すぎます。しばらく待ってください',
      full: 'サーバーの容量がいっぱいです。時間をおいて試してください',
      password: 'アップロード用パスワードが違います',
      process: '画像の変換に失敗しました',
      upload: 'アップロードに失敗しました',
      network: '通信エラーです',
      forbidden: '削除できるのはアップロードした人とオーサーだけです',
    },
  },
  fr: {
    title: 'Échange INALCO — tableau d’images',
    subtitle: 'Échange en ligne franco-japonais',
    lead: 'Choisissez votre salle',
    room: (r) => `Salle ${r}`,
    count: (n) => `${n} image${n > 1 ? 's' : ''}`,
    ttlNote: (h) => `Les images sont supprimées automatiquement après ${h} h`,
    dropTitle: 'Glissez-déposez vos images ici',
    mobilePick: 'Choisir / prendre une photo',
    dropHint: 'Cliquez pour choisir · Ctrl+V pour coller',
    dropNow: 'Déposez pour envoyer',
    formats: 'HEIC, JPEG, PNG, GIF, WebP, AVIF, TIFF, BMP, SVG, RAW… tous les formats sont acceptés',
    yourName: 'Votre nom (facultatif)',
    pasteBtn: 'Coller depuis le presse-papiers',
    uploadPw: 'Mot de passe d’envoi',
    back: '← Toutes les salles',
    empty: 'Aucune image pour l’instant. Partagez la première !',
    uploading: (p) => `Envoi ${p} %`,
    converting: 'Conversion…',
    done: 'Terminé',
    left: (h, m) => (h > 0 ? `encore ${h} h ${String(m).padStart(2, '0')}` : `encore ${m} min`),
    soon: 'bientôt supprimée',
    download: 'Télécharger l’original',
    downloadWebp: 'Télécharger',
    copy: 'Copier le lien',
    copied: 'Lien copié',
    copyFail: 'Impossible de copier',
    del: 'Supprimer',
    confirmDel: 'Supprimer cette image ? (irréversible)',
    deleted: 'Image supprimée',
    notFound: 'Image introuvable (expirée ou supprimée)',
    noRoom: 'Cette salle n’existe pas',
    noClipboardImage: 'Aucune image dans le presse-papiers',
    authorLogin: 'Connexion auteur',
    logout: 'Déconnexion',
    authorBadge: (l) => `Auteur : ${l}`,
    adminPwPrompt: 'Mot de passe de l’auteur',
    loginFail: 'Échec de la connexion',
    by: (n) => `par ${n}`,
    deviceTitle: 'Connexion auteur avec GitHub',
    deviceStep1: '1. Ouvrez la page de saisie du code sur GitHub',
    deviceOpen: 'Ouvrir GitHub',
    deviceStep2: '2. Saisissez ce code et autorisez l’accès',
    copyCode: 'Copier le code',
    codeCopied: 'Code copié',
    close: 'Fermer',
    deviceWaiting: 'En attente de l’autorisation sur GitHub…',
    deviceOk: (l) => `Connecté en tant que ${l}`,
    deviceExpired: 'Le code a expiré. Veuillez recommencer',
    deviceDenied: 'Annulé sur GitHub',
    deviceForbidden: 'Ce compte GitHub n’est pas l’auteur',
    deviceDisabled: 'Le « Device Flow » n’est pas activé dans l’OAuth App GitHub',
    deviceError: 'Échec de la connexion. Veuillez réessayer',
    like: 'J’aime',
    likeFail: 'Impossible d’enregistrer le « j’aime »',
    sortNew: 'Récentes',
    sortTop: 'Les plus aimées',
    err: {
      too_big: (mb) => `Fichier trop volumineux (max ${mb} Mo)`,
      not_image: 'Ce fichier ne semble pas être une image',
      rate: 'Trop d’envois, patientez un peu',
      full: 'Le serveur est plein, réessayez plus tard',
      password: 'Mot de passe d’envoi incorrect',
      process: 'Échec de la conversion de l’image',
      upload: 'Échec de l’envoi',
      network: 'Erreur réseau',
      forbidden: 'Seuls l’auteur de l’envoi et l’administrateur peuvent supprimer',
    },
  },
};

let lang = localStorage.getItem('inalco.lang');
if (!I18N[lang]) lang = (navigator.language || '').toLowerCase().startsWith('fr') ? 'fr' : 'ja';
const t = (k, ...a) => {
  const v = I18N[lang][k];
  return typeof v === 'function' ? v(...a) : v;
};
const errText = (code) => {
  const v = I18N[lang].err[code] || I18N[lang].err.upload;
  return typeof v === 'function' ? v(state.config?.maxFileMb) : v;
};

// ------------------------------------------------------------ 状態
const state = {
  config: null,
  me: { admin: false },
  room: null,
  images: [],
  offset: 0, // サーバー時刻 - 端末時刻
  viewer: -1,
  keys: loadKeys(),
  voter: loadVoter(),
  sort: localStorage.getItem('inalco.sort') === 'top' ? 'top' : 'new',
};

// イイネ用の投票者ID（この端末のブラウザに保存。1人1票の判定に使う）
function loadVoter() {
  let v = localStorage.getItem('inalco.voter');
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(v || '')) {
    const bytes = crypto.getRandomValues(new Uint8Array(18));
    v = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    localStorage.setItem('inalco.voter', v);
  }
  return v;
}

function loadKeys() {
  try {
    const keys = JSON.parse(localStorage.getItem('inalco.keys') || '{}');
    for (const [id, v] of Object.entries(keys)) if (!v || v.exp < Date.now()) delete keys[id];
    return keys;
  } catch {
    return {};
  }
}
const saveKeys = () => localStorage.setItem('inalco.keys', JSON.stringify(state.keys));
const serverNow = () => Date.now() + state.offset;
const canDelete = (m) => state.me.admin || Boolean(state.keys[m.id]);

function remaining(m) {
  const ms = m.expiresAt - serverNow();
  if (ms <= 60_000) return t('soon');
  const total = Math.floor(ms / 60_000);
  return t('left', Math.floor(total / 60), total % 60);
}

function fmtSize(b) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

let toastTimer;
function toast(msg) {
  const box = $('#toast');
  box.textContent = msg;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 2800);
}

async function api(url, opts) {
  let res;
  try {
    res = await fetch(url, opts);
  } catch {
    return { ok: false, status: 0, data: null }; // 回線が一瞬切れた場合など（次の更新で回復する）
  }
  let data = null;
  try {
    data = await res.json();
  } catch {}
  return { ok: res.ok, status: res.status, data };
}

// ------------------------------------------------------------ 画面の文言
function applyLang() {
  document.documentElement.lang = lang;
  document.title = t('title');
  for (const n of document.querySelectorAll('[data-i18n]')) n.textContent = t(n.dataset.i18n);
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
  if (state.config) {
    $('#ttlNote').textContent = t('ttlNote', state.config.ttlHours);
    $('#lobbyNote').textContent = t('ttlNote', state.config.ttlHours);
  }
  if (state.room) {
    $('#roomTitle').textContent = t('room', state.room);
    document.title = `${t('room', state.room)} — ${t('title')}`;
  }
  renderAuthor();
  paintSort();
  $('#vLike').title = t('like');
  if (!$('#lobby').hidden) renderLobby();
  if (!$('#board').hidden) renderGrid();
  if (state.viewer >= 0) showViewer(state.viewer);
}

for (const b of document.querySelectorAll('[data-lang]')) {
  b.addEventListener('click', () => {
    lang = b.dataset.lang;
    localStorage.setItem('inalco.lang', lang);
    applyLang();
  });
}

// ------------------------------------------------------------ オーサー
function renderAuthor() {
  const c = state.config;
  const me = state.me;
  $('#authorBadge').hidden = !me.admin;
  $('#authorBadge').textContent = me.admin ? t('authorBadge', me.login) : '';
  $('#logoutBtn').hidden = !me.admin;
  $('#loginBtn').hidden = me.admin || !c || (!c.githubLogin && !c.passwordLogin);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// GitHub デバイスフロー: コードを表示し、GitHub で承認されるまで待つ
let deviceRun = 0;
async function deviceLogin() {
  const dlg = $('#loginDlg');
  const run = ++deviceRun;
  const status = (msg) => ($('#dlgStatus').textContent = msg);
  $('#dlgCode').textContent = '…';
  status('');
  dlg.showModal();
  const r = await api('/auth/device/start', { method: 'POST' });
  if (run !== deviceRun) return;
  if (!r.ok) return status(r.data?.error === 'device_flow_disabled' ? t('deviceDisabled') : t('deviceError'));
  $('#dlgCode').textContent = r.data.userCode;
  $('#dlgOpen').href = r.data.verificationUri || 'https://github.com/login/device';
  status(t('deviceWaiting'));
  let interval = r.data.interval || 5;
  while (run === deviceRun && dlg.open) {
    await sleep(interval * 1000 + 300);
    if (run !== deviceRun || !dlg.open) return;
    const p = await api('/auth/device/poll', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle: r.data.handle }),
    });
    const s = p.data?.status || 'pending';
    if (s === 'pending') {
      interval = p.data?.interval || interval;
      continue;
    }
    if (s === 'ok') {
      status(t('deviceOk', p.data.login));
      await loadMe();
      applyLang();
      setTimeout(() => dlg.open && dlg.close(), 1500);
      return;
    }
    return status(t({ expired: 'deviceExpired', denied: 'deviceDenied', forbidden: 'deviceForbidden' }[s] || 'deviceError'));
  }
}
$('#loginDlg').addEventListener('close', () => deviceRun++);
$('#dlgClose').addEventListener('click', () => $('#loginDlg').close());
$('#dlgCopy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('#dlgCode').textContent);
    toast(t('codeCopied'));
  } catch {}
});

$('#loginBtn').addEventListener('click', async () => {
  if (state.config.githubLogin === 'device') return deviceLogin();
  if (state.config.githubLogin === 'web') {
    location.href = `/auth/github?back=${encodeURIComponent(location.pathname)}`;
    return;
  }
  const password = prompt(t('adminPwPrompt'));
  if (!password) return;
  const r = await api('/auth/password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  if (!r.ok) return toast(t('loginFail'));
  await loadMe();
  applyLang();
});

$('#logoutBtn').addEventListener('click', async () => {
  await api('/auth/logout', { method: 'POST' });
  await loadMe();
  applyLang();
});

async function loadMe() {
  const r = await api('/api/me');
  state.me = r.ok ? r.data : { admin: false };
}

// ------------------------------------------------------------ 入口（ルーム選択）
let lobbyCounts = {};
async function loadLobby() {
  const r = await api('/api/rooms');
  if (r.ok) lobbyCounts = Object.fromEntries(r.data.rooms.map((x) => [x.id, x.count]));
  renderLobby();
}

function renderLobby() {
  const nav = $('#rooms');
  nav.replaceChildren(
    ...state.config.rooms.map((id, i) => {
      const a = el('a', `room-card c${i % 6}`);
      a.href = `/r/${encodeURIComponent(id)}`;
      a.append(el('span', 'room-num', id), el('span', 'room-name', t('room', id)), el('span', 'room-count', t('count', lobbyCounts[id] ?? 0)));
      return a;
    }),
  );
}

// ------------------------------------------------------------ ボード
// 同時に何度も呼ばれても、読み込みは1本ずつ（終わったあとにもう1回だけ追いかける）
let loading = false;
let loadAgain = false;
let rendered = false;
async function loadImages() {
  if (loading) {
    loadAgain = true;
    return;
  }
  loading = true;
  try {
    do {
      loadAgain = false;
      await fetchImages();
    } while (loadAgain);
  } finally {
    loading = false;
  }
}

async function fetchImages() {
  const r = await api(`/api/rooms/${encodeURIComponent(state.room)}/images`, { headers: { 'X-Voter': state.voter } });
  if (!r.ok) return;
  state.offset = r.data.now - Date.now();
  const fresh = r.data.images;

  // 画像の顔ぶれが同じなら、作り直さずにイイネ数だけ書き換える（画面がちらつかない）
  const byId = new Map(state.images.map((m) => [m.id, m]));
  if (rendered && fresh.length === state.images.length && fresh.every((m) => byId.has(m.id))) {
    for (const m of fresh) {
      if (pendingLikes.has(m.id)) continue;
      const cur = byId.get(m.id);
      if (cur.liked !== m.liked) {
        cur.liked = m.liked;
        refreshLikes(m.id);
      }
      if (cur.likes !== m.likes) onRemoteLike({ id: m.id, likes: m.likes });
    }
    return;
  }

  const openId = state.viewer >= 0 ? state.images[state.viewer]?.id : null;
  state.images = fresh;
  rendered = true;
  // 自分のイイネを送信中の画像は、画面上の状態を保つ
  for (const m of state.images) if (pendingLikes.has(m.id)) Object.assign(m, pendingLikes.get(m.id));
  sortImages();
  renderGrid();
  if (openId) {
    const i = state.images.findIndex((m) => m.id === openId);
    if (i >= 0) showViewer(i);
    else closeViewer();
  }
}

function card(m, i) {
  const li = el('li', 'card');
  const b = el('button', 'thumb');
  b.type = 'button';
  b.title = m.name;
  b.addEventListener('click', () => openViewer(i));
  if (m.hasPreview) {
    const img = el('img');
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = m.name;
    img.src = `/f/${m.id}/thumb`;
    b.append(img);
  } else {
    b.append(el('div', 'ph', (m.ext || '?').toUpperCase()));
  }
  if (m.animated) b.append(el('span', 'tag', 'GIF'));
  const info = el('div', 'info');
  const text = el('div', 'meta');
  text.append(el('span', 'who', m.author ? t('by', m.author) : m.name));
  const left = el('span', 'left', remaining(m));
  left.dataset.id = m.id;
  text.append(left);
  info.append(text, likeButton(m));
  li.append(b, info);
  if (canDelete(m)) {
    const del = el('button', 'card-del', '✕');
    del.type = 'button';
    del.title = t('del');
    del.setAttribute('aria-label', `${t('del')}: ${m.name}`);
    del.addEventListener('click', () => deleteImage(m));
    li.append(del);
  }
  return li;
}

function renderGrid() {
  $('#grid').replaceChildren(...state.images.map(card));
  $('#empty').hidden = state.images.length > 0;
  $('#count').textContent = t('count', state.images.length);
}

// ------------------------------------------------------------ 並べ替え（新着順 / イイネ順）
function sortImages() {
  const byNew = (a, b) => b.createdAt - a.createdAt;
  state.images.sort(state.sort === 'top' ? (a, b) => b.likes - a.likes || byNew(a, b) : byNew);
}

function paintSort() {
  for (const b of document.querySelectorAll('[data-sort]')) b.setAttribute('aria-pressed', String(b.dataset.sort === state.sort));
}

for (const b of document.querySelectorAll('[data-sort]')) {
  b.addEventListener('click', () => {
    state.sort = b.dataset.sort;
    localStorage.setItem('inalco.sort', state.sort);
    paintSort();
    sortImages();
    renderGrid();
  });
}

// ------------------------------------------------------------ イイネ
const SVG_NS = 'http://www.w3.org/2000/svg';
const HEART_PATH =
  'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';
const HEART_COLORS = ['#ff3b6b', '#ff6b8b', '#ff8fab', '#e11d48', '#ff4d94', '#ffb3c6', '#f43f5e'];
const pendingLikes = new Map(); // id -> { liked, likes }（送信中）

function heartSvg(cls) {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', cls);
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', HEART_PATH);
  s.append(p);
  return s;
}

function likeButton(m) {
  const b = el('button', 'like');
  b.type = 'button';
  b.dataset.likeId = m.id;
  b.append(heartSvg('like-icon'), el('span', 'like-n'));
  paintLike(b, m);
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleLike(b.dataset.likeId, b);
  });
  return b;
}

function paintLike(b, m) {
  const n = m.likes || 0;
  b.setAttribute('aria-pressed', String(Boolean(m.liked)));
  b.setAttribute('aria-label', `${t('like')} ${n}`);
  b.title = t('like');
  b.querySelector('.like-n').textContent = n;
}

function refreshLikes(id) {
  const m = state.images.find((x) => x.id === id);
  if (!m) return;
  for (const b of document.querySelectorAll(`[data-like-id="${id}"]`)) paintLike(b, m);
}

function popLike(id) {
  for (const b of document.querySelectorAll(`[data-like-id="${id}"]`)) {
    b.classList.remove('pop');
    void b.offsetWidth; // アニメーションを最初から再生し直す
    b.classList.add('pop');
  }
}

// ハートをひらひら舞い上がらせる。origin は要素か {x, y}
function burstHearts(origin, { count = 9, size = 22, spread = 46, height = 170 } = {}) {
  let x;
  let y;
  if (origin instanceof Element) {
    const r = origin.getBoundingClientRect();
    x = r.left + r.width / 2;
    y = r.top + r.height / 2;
  } else {
    ({ x, y } = origin);
  }
  // 「動きを減らす」設定の端末では、数・高さ・揺れを控えめにする（回転なし）
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const layer = $('#hearts');
  const n = reduce ? Math.min(count, 4) : count;
  const calm = reduce ? 0.5 : 1;
  for (let i = 0; i < n; i++) {
    const s = heartSvg('fly');
    const st = s.style;
    st.setProperty('--x', `${x}px`);
    st.setProperty('--y', `${y}px`);
    st.setProperty('--s', `${size * (0.55 + Math.random() * 0.8)}px`);
    st.setProperty('--dx', `${(Math.random() * 2 - 1) * spread * calm}px`);
    st.setProperty('--h', `${height * calm * (0.65 + Math.random() * 0.7)}px`);
    st.setProperty('--r', reduce ? '0deg' : `${(Math.random() * 2 - 1) * 38}deg`);
    st.setProperty('--d', `${1.2 + Math.random() * 1}s`);
    st.setProperty('--c', HEART_COLORS[Math.floor(Math.random() * HEART_COLORS.length)]);
    st.animationDelay = `${i === 0 ? 0 : Math.random() * 0.35}s`;
    s.addEventListener('animationend', () => s.remove());
    layer.append(s);
  }
}

// 画像の上に大きなハートをポンと出す（ダブルタップ用）
function bigHeart(x, y) {
  const s = heartSvg('bigheart');
  s.style.setProperty('--x', `${x}px`);
  s.style.setProperty('--y', `${y}px`);
  s.addEventListener('animationend', () => s.remove());
  $('#hearts').append(s);
}

// force: true ならイイネするだけ（取り消さない）
async function toggleLike(id, origin, { force = false } = {}) {
  const m = state.images.find((x) => x.id === id);
  if (!m || pendingLikes.has(id)) return;
  const want = force ? true : !m.liked;
  if (want && origin) burstHearts(origin);
  if (want === Boolean(m.liked)) return;

  const prev = { liked: m.liked, likes: m.likes };
  const next = { liked: want, likes: Math.max(0, (m.likes || 0) + (want ? 1 : -1)) };
  Object.assign(m, next);
  pendingLikes.set(id, next);
  refreshLikes(id);
  if (want) popLike(id);

  let result = prev;
  try {
    const r = await api(`/api/images/${id}/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Voter': state.voter },
      body: JSON.stringify({ like: want }),
    });
    if (r.ok) result = { liked: r.data.liked, likes: r.data.likes };
    else if (r.status !== 404) toast(t('likeFail'));
  } catch {
    toast(t('likeFail'));
  }
  pendingLikes.delete(id);
  const cur = state.images.find((x) => x.id === id);
  if (cur) Object.assign(cur, result);
  refreshLikes(id);
}

// 他の人のイイネ（リアルタイム通知）
function onRemoteLike({ id, likes }) {
  const m = state.images.find((x) => x.id === id);
  if (!m || pendingLikes.has(id) || m.likes === likes) return;
  const more = likes > m.likes;
  m.likes = likes;
  refreshLikes(id);
  if (!more) return;
  // 画面に見えているボタンからだけ、小さくハートを出す
  for (const b of document.querySelectorAll(`[data-like-id="${id}"]`)) {
    const r = b.getBoundingClientRect();
    if (r.width && r.bottom > 0 && r.top < innerHeight) burstHearts(b, { count: 3, size: 16, height: 110, spread: 24 });
  }
}

function tick() {
  if (state.images.some((m) => m.expiresAt <= serverNow())) {
    state.images = state.images.filter((m) => m.expiresAt > serverNow());
    renderGrid();
  }
  const byId = new Map(state.images.map((m) => [m.id, m]));
  for (const s of document.querySelectorAll('.left[data-id]')) {
    const m = byId.get(s.dataset.id);
    if (m) s.textContent = remaining(m);
  }
}

async function deleteImage(m) {
  if (!confirm(t('confirmDel'))) return;
  const headers = {};
  if (state.keys[m.id]) headers['X-Delete-Key'] = state.keys[m.id].key;
  const r = await api(`/api/images/${m.id}`, { method: 'DELETE', headers });
  if (r.ok || r.status === 404) {
    delete state.keys[m.id];
    saveKeys();
    toast(t('deleted'));
    await loadImages();
  } else {
    toast(errText(r.data?.error));
  }
}

// ------------------------------------------------------------ アップロード
const queue = [];
let active = 0;
const PARALLEL = 3;

$('#author').value = localStorage.getItem('inalco.author') || '';
$('#author').addEventListener('change', () => localStorage.setItem('inalco.author', $('#author').value.trim()));
$('#pwInput').value = sessionStorage.getItem('inalco.pw') || '';
$('#pwInput').addEventListener('change', () => sessionStorage.setItem('inalco.pw', $('#pwInput').value));

function addFiles(files) {
  for (const f of files) {
    if (!f || !f.size) continue;
    const row = el('li', 'q');
    const name = el('span', 'q-name', f.name);
    const status = el('span', 'q-status');
    const bar = el('progress');
    bar.max = 1;
    bar.value = 0;
    row.append(name, status, bar);
    $('#queue').prepend(row);
    const item = { file: f, row, status, bar };
    if (f.size > state.config.maxFileMb * 1024 * 1024) fail(item, errText('too_big'));
    else queue.push(item);
  }
  pump();
}

function pump() {
  while (active < PARALLEL && queue.length) {
    const item = queue.shift();
    active++;
    uploadOne(item).finally(() => {
      active--;
      pump();
    });
  }
}

function fail(item, msg) {
  item.row.classList.add('error');
  item.status.textContent = msg;
  item.bar.remove();
  const x = el('button', 'q-close', '✕');
  x.type = 'button';
  x.setAttribute('aria-label', 'close');
  x.addEventListener('click', () => item.row.remove());
  item.row.append(x);
}

function uploadOne(item) {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    const fd = new FormData();
    fd.append('author', $('#author').value.trim());
    fd.append('file', item.file, item.file.name);
    xhr.open('POST', `/api/rooms/${encodeURIComponent(state.room)}/upload`);
    const pw = $('#pwInput').value;
    if (pw) xhr.setRequestHeader('X-Upload-Password', encodeURIComponent(pw));
    item.status.textContent = t('uploading', 0);
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      const p = e.loaded / e.total;
      item.bar.value = p * 0.9;
      item.status.textContent = p >= 1 ? t('converting') : t('uploading', Math.round(p * 100));
    };
    xhr.upload.onload = () => {
      item.status.textContent = t('converting');
      item.bar.removeAttribute('value'); // 変換中は不定表示
    };
    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status === 201) {
        state.keys[data.id] = { key: data.deleteKey, exp: data.expiresAt };
        saveKeys();
        item.row.classList.add('ok');
        item.status.textContent = t('done');
        item.bar.value = 1;
        setTimeout(() => item.row.remove(), 2500);
        loadImages();
      } else {
        if (data.error === 'password') $('#pwField').hidden = false;
        fail(item, errText(data.error));
      }
      resolve();
    };
    xhr.onerror = () => {
      fail(item, errText('network'));
      resolve();
    };
    xhr.send(fd);
  });
}

// クリップボードの画像には名前がないので、日時の名前を付ける
function namedPaste(file) {
  if (file.name && file.name !== 'image.png' && file.name !== 'image.jpeg') return file;
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const ext = (file.type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
  const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  return new File([file], `paste-${stamp}.${ext}`, { type: file.type });
}

// フォルダごとドロップされた場合も中の画像を全部拾う
async function filesFromDrop(dt) {
  const items = [...(dt.items || [])];
  const entries = items.map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.length || !entries.some((e) => e.isDirectory)) return [...dt.files];
  const out = [];
  const walk = async (entry) => {
    if (entry.isFile) {
      out.push(await new Promise((res, rej) => entry.file(res, rej)));
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      let batch;
      do {
        batch = await new Promise((res, rej) => reader.readEntries(res, rej));
        for (const e of batch) await walk(e);
      } while (batch.length);
    }
  };
  for (const e of entries) await walk(e);
  return out;
}

function setupUpload() {
  const drop = $('#drop');
  const input = $('#file');
  drop.addEventListener('click', () => input.click());
  drop.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      input.click();
    }
  });
  input.addEventListener('change', () => {
    addFiles([...input.files]);
    input.value = '';
  });

  // ページ全体をドロップ先にする
  let depth = 0;
  const overlay = $('#dragOverlay');
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  window.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth++;
    overlay.hidden = false;
  });
  window.addEventListener('dragover', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });
  window.addEventListener('dragleave', () => {
    depth = Math.max(0, depth - 1);
    if (!depth) overlay.hidden = true;
  });
  window.addEventListener('drop', async (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth = 0;
    overlay.hidden = true;
    addFiles(await filesFromDrop(e.dataTransfer));
  });

  // Ctrl+V / ⌘V で貼り付け（入力欄に文字を貼るときは邪魔しない）
  document.addEventListener('paste', (e) => {
    const files = [...(e.clipboardData?.files || [])];
    if (!files.length) return;
    e.preventDefault();
    addFiles(files.map(namedPaste));
  });

  // スマホ向け：クリップボードの画像を読むボタン
  if (navigator.clipboard?.read) {
    const btn = $('#pasteBtn');
    btn.hidden = false;
    btn.addEventListener('click', async () => {
      try {
        const files = [];
        for (const item of await navigator.clipboard.read()) {
          const type = item.types.find((x) => x.startsWith('image/'));
          if (type) files.push(namedPaste(new File([await item.getType(type)], '', { type })));
        }
        if (files.length) addFiles(files);
        else toast(t('noClipboardImage'));
      } catch {
        toast(t('noClipboardImage'));
      }
    });
  }
}

// ------------------------------------------------------------ ビューア
const viewer = $('#viewer');

function openViewer(i, push = true) {
  const m = state.images[i];
  if (!m) return;
  if (push) history.pushState({ id: m.id }, '', `/r/${encodeURIComponent(state.room)}/i/${m.id}`);
  showViewer(i);
}

function showViewer(i) {
  const m = state.images[i];
  if (!m) return closeViewer(false);
  state.viewer = i;
  viewer.hidden = false;
  document.body.classList.add('noscroll');
  $('#vName').textContent = m.name;
  const parts = [];
  if (m.author) parts.push(t('by', m.author));
  if (m.width) parts.push(`${m.width}×${m.height}`);
  parts.push(fmtSize(m.size), remaining(m));
  $('#vInfo').textContent = parts.join(' · ');
  const img = $('#vImg');
  const ph = $('#vPh');
  if (m.hasPreview) {
    img.hidden = false;
    ph.hidden = true;
    if (img.dataset.id !== m.id) {
      img.removeAttribute('src');
      img.src = `/f/${m.id}/display`;
      img.dataset.id = m.id;
    }
    img.alt = m.name;
  } else {
    img.hidden = true;
    ph.hidden = false;
    ph.textContent = (m.ext || '?').toUpperCase();
  }
  const dl = $('#vDownload');
  if (m.hasOriginal) {
    dl.href = `/f/${m.id}/original`;
    dl.download = m.name;
    dl.textContent = t('download');
  } else {
    dl.href = `/f/${m.id}/display`;
    dl.download = `${m.name.replace(/\.[^.]+$/, '')}.webp`;
    dl.textContent = t('downloadWebp');
  }
  $('#vDelete').hidden = !canDelete(m);
  $('#vLike').dataset.likeId = m.id;
  paintLike($('#vLike'), m);
  $('#vPrev').hidden = i <= 0;
  $('#vNext').hidden = i >= state.images.length - 1;
}

function closeViewer(push = true) {
  if (viewer.hidden) return;
  viewer.hidden = true;
  state.viewer = -1;
  document.body.classList.remove('noscroll');
  $('#vImg').removeAttribute('src');
  $('#vImg').dataset.id = '';
  if (push) history.pushState({}, '', `/r/${encodeURIComponent(state.room)}`);
}

const step = (d) => {
  const i = state.viewer + d;
  if (i < 0 || i >= state.images.length) return;
  history.replaceState({}, '', `/r/${encodeURIComponent(state.room)}/i/${state.images[i].id}`);
  showViewer(i);
};

$('#vClose').addEventListener('click', () => closeViewer());
$('#vPrev').addEventListener('click', () => step(-1));
$('#vNext').addEventListener('click', () => step(1));
$('#vStage').addEventListener('click', (e) => {
  if (e.target.id === 'vStage') closeViewer();
});
$('#vCopy').addEventListener('click', async () => {
  const m = state.images[state.viewer];
  const url = `${location.origin}/r/${encodeURIComponent(state.room)}/i/${m.id}`;
  try {
    await navigator.clipboard.writeText(url);
    toast(t('copied'));
  } catch {
    prompt(t('copy'), url);
  }
});
$('#vDelete').addEventListener('click', () => deleteImage(state.images[state.viewer]));
$('#vLike').addEventListener('click', (e) => toggleLike(e.currentTarget.dataset.likeId, e.currentTarget));

// 画像をダブルクリック / ダブルタップでイイネ
let lastGesture = 0;
function likeByGesture(x, y) {
  const now = Date.now();
  if (now - lastGesture < 600) return; // タップとダブルクリックの二重発火を防ぐ
  lastGesture = now;
  const m = state.images[state.viewer];
  if (!m) return;
  bigHeart(x, y);
  burstHearts({ x, y }, { count: 14, size: 28, spread: 90, height: 240 });
  toggleLike(m.id, null, { force: true });
}
$('#vImg').addEventListener('dblclick', (e) => likeByGesture(e.clientX, e.clientY));

document.addEventListener('keydown', (e) => {
  if (viewer.hidden) return;
  if (e.key === 'Escape') closeViewer();
  else if (e.key === 'ArrowLeft') step(-1);
  else if (e.key === 'ArrowRight') step(1);
});

// スマホ：左右スワイプで前後の画像へ
let touchX = null;
viewer.addEventListener('touchstart', (e) => {
  touchX = e.touches.length === 1 ? e.touches[0].clientX : null;
}, { passive: true });
let lastTap = { t: 0, x: 0, y: 0 };
viewer.addEventListener('touchend', (e) => {
  if (touchX == null) return;
  const touch = e.changedTouches[0];
  const dx = touch.clientX - touchX;
  touchX = null;
  if (Math.abs(dx) > 60) return step(dx < 0 ? 1 : -1);
  // ダブルタップ判定（画像の上で、短い間隔・近い位置）
  if (e.target.id !== 'vImg') return;
  const now = Date.now();
  if (now - lastTap.t < 320 && Math.hypot(touch.clientX - lastTap.x, touch.clientY - lastTap.y) < 40) {
    e.preventDefault();
    lastTap.t = 0;
    likeByGesture(touch.clientX, touch.clientY);
  } else {
    lastTap = { t: now, x: touch.clientX, y: touch.clientY };
  }
});

window.addEventListener('popstate', () => {
  const m = location.pathname.match(/\/i\/([A-Za-z0-9_-]{12})$/);
  if (!m) return closeViewer(false);
  const i = state.images.findIndex((x) => x.id === m[1]);
  if (i >= 0) showViewer(i);
});

// ------------------------------------------------------------ リアルタイム更新
// SSE（即時通知）が使えればそれで、使えなければ（Cloudflare Quick Tunnel など）4秒おきに取りに行く
let lastSse = 0;
function listen() {
  let timer;
  const refresh = () => {
    clearTimeout(timer);
    timer = setTimeout(loadImages, 300);
  };
  if (state.config.realtime === 'sse' && 'EventSource' in window) {
    const es = new EventSource(`/api/rooms/${encodeURIComponent(state.room)}/events`);
    const alive = () => (lastSse = Date.now());
    es.addEventListener('hello', alive);
    es.addEventListener('ping', alive);
    es.addEventListener('change', () => {
      alive();
      refresh();
    });
    es.addEventListener('like', (e) => {
      alive();
      try {
        onRemoteLike(JSON.parse(e.data));
      } catch {}
    });
  }
  setInterval(() => {
    if (!document.hidden && Date.now() - lastSse > 35_000) loadImages();
  }, 4000);
  setInterval(loadImages, 60_000); // 念のための定期更新
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) loadImages();
  });
}

// ------------------------------------------------------------ 起動
async function main() {
  // サーバーにつながるまで数秒おきに再試行
  while (!(state.config = (await api('/api/config')).data)) await new Promise((r) => setTimeout(r, 3000));
  await loadMe();
  $('#pwField').hidden = !state.config.uploadPasswordRequired;

  const m = location.pathname.match(/^\/r\/([^/]+)(?:\/i\/([A-Za-z0-9_-]{12}))?\/?$/);
  const room = m && decodeURIComponent(m[1]);

  if (!room || !state.config.rooms.includes(room)) {
    $('#lobby').hidden = false;
    applyLang();
    await loadLobby();
    if (room) toast(t('noRoom'));
    setInterval(loadLobby, 30_000);
    return;
  }

  state.room = room;
  $('#board').hidden = false;
  applyLang();
  setupUpload();
  await loadImages();
  listen();
  setInterval(tick, 20_000);

  if (m[2]) {
    const i = state.images.findIndex((x) => x.id === m[2]);
    if (i >= 0) {
      history.replaceState({}, '', `/r/${encodeURIComponent(room)}`);
      openViewer(i);
    } else {
      toast(t('notFound'));
      history.replaceState({}, '', `/r/${encodeURIComponent(room)}`);
    }
  }
}

main();
