// INALCO 交流会 画像ボード — クライアント側
// 表示はすべて日本語とフランス語の併記（I18N の各項目は [日本語, Français] の対）

const $ = (s, root = document) => root.querySelector(s);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pad2 = (n) => String(n).padStart(2, '0');

// 練習用デモ（GitHub Pages の /demo/）では、ページの場所が /…/demo/ の下になり、
// 画像はブラウザの中のデモ用サーバー（demo-backend.js）が持つ。ふだんは BASE = ''
const BASE = (document.documentElement.dataset.base || '').replace(/\/+$/, '');
const fileUrl = (id, kind) => window.DEMO?.fileUrl(id, kind) ?? `/f/${id}/${kind}`;
const pagePath = () => (location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) || '/' : location.pathname);

// ------------------------------------------------------------ 文言（日本語・フランス語）
const I18N = {
  lead: ['ルームを選んでください', 'Choisissez votre salle'],
  room: (r) => [`ルーム ${r}`, `Salle ${r}`],
  count: (n) => [`${n} 枚`, `${n} image${n > 1 ? 's' : ''}`],
  ttlNote: (h) => [`画像は ${h} 時間後に自動で消えます`, `Les images disparaissent automatiquement après ${h} h`],
  dropTitle: ['ここに画像をドラッグ＆ドロップ', 'Glissez-déposez vos images ici'],
  mobilePick: ['写真を選ぶ・撮る', 'Choisir ou prendre une photo'],
  dropHint: ['クリックで選択・Ctrl+V で貼り付け', 'Cliquez pour choisir · Ctrl+V pour coller'],
  dropNow: ['ドロップしてアップロード', 'Déposez pour envoyer'],
  formats: ['HEIC・JPEG・PNG・GIF・WebP・RAW など、どの形式でもOK', 'Tous les formats : HEIC, JPEG, PNG, GIF, WebP, RAW…'],
  pasteBtn: ['クリップボードから貼り付け', 'Coller depuis le presse-papiers'],
  uploadPw: ['アップロード用パスワード', 'Mot de passe d’envoi'],
  back: ['ルーム一覧へ', 'Toutes les salles'],
  empty: ['まだ画像はありません。最初の1枚をどうぞ！', 'Aucune image pour l’instant. Partagez la première !'],
  sortNew: ['新着順', 'Récentes'],
  sortTop: ['イイネ順', 'Les plus aimées'],
  tagFilter: (tag) => [`タグ「${tag}」の画像`, `Images avec le tag « ${tag} »`],
  clearFilter: ['すべて表示', 'Tout afficher'],
  uploading: (p) => [`アップロード中 ${p}%`, `Envoi ${p} %`],
  converting: ['変換中…', 'Conversion…'],
  done: ['完了', 'Terminé'],
  leftTitle: (h, m) => [`残り ${h}時間${m}分`, `encore ${h} h ${pad2(m)}`],
  soon: ['まもなく削除', 'bientôt supprimée'],
  anonymous: ['名無し', 'Anonyme'],
  download: ['原本を保存', 'Télécharger l’original'],
  downloadWebp: ['画像を保存', 'Télécharger l’image'],
  copy: ['リンクをコピー', 'Copier le lien'],
  copied: ['リンクをコピーしました', 'Lien copié'],
  copyFail: ['コピーできませんでした', 'Impossible de copier'],
  del: ['削除', 'Supprimer'],
  edit: ['編集', 'Modifier'],
  confirmDel: ['この画像を削除しますか？（元に戻せません）', 'Supprimer cette image ? (irréversible)'],
  deleted: ['削除しました', 'Image supprimée'],
  notFound: ['この画像は見つかりません（期限切れか削除済み）', 'Image introuvable (expirée ou supprimée)'],
  noRoom: ['このルームはありません', 'Cette salle n’existe pas'],
  noClipboardImage: ['クリップボードに画像がありません', 'Aucune image dans le presse-papiers'],
  authorLogin: ['オーサーとしてログイン', 'Connexion auteur'],
  logout: ['ログアウト', 'Déconnexion'],
  authorBadge: (l) => [`オーサー: ${l}`, `Auteur : ${l}`],
  adminPwPrompt: ['オーサーのパスワード', 'Mot de passe de l’auteur'],
  loginFail: ['ログインできませんでした', 'Échec de la connexion'],
  deviceTitle: ['GitHub でオーサーとしてログイン', 'Connexion auteur avec GitHub'],
  deviceStep1: ['1. GitHub のコード入力ページを開きます', '1. Ouvrez la page de saisie du code sur GitHub'],
  deviceOpen: ['GitHub を開く', 'Ouvrir GitHub'],
  deviceStep2: ['2. このコードを入力して承認します', '2. Saisissez ce code et autorisez l’accès'],
  copyCode: ['コードをコピー', 'Copier le code'],
  codeCopied: ['コードをコピーしました', 'Code copié'],
  close: ['閉じる', 'Fermer'],
  deviceWaiting: ['GitHub での承認を待っています…', 'En attente de l’autorisation sur GitHub…'],
  deviceOk: (l) => [`${l} としてログインしました`, `Connecté en tant que ${l}`],
  deviceExpired: ['コードの有効期限が切れました。もう一度ログインしてください', 'Le code a expiré. Veuillez recommencer'],
  deviceDenied: ['GitHub でキャンセルされました', 'Annulé sur GitHub'],
  deviceForbidden: ['この GitHub アカウントはオーサーではありません', 'Ce compte GitHub n’est pas l’auteur'],
  deviceDisabled: ['GitHub の OAuth App で「Enable Device Flow」がオンになっていません', 'Le « Device Flow » n’est pas activé dans l’OAuth App GitHub'],
  deviceError: ['ログインに失敗しました。もう一度お試しください', 'Échec de la connexion. Veuillez réessayer'],
  like: ['イイネ', 'J’aime'],
  likeFail: ['イイネできませんでした', 'Impossible d’enregistrer le « j’aime »'],
  confirmTitle: ['これでいいですか？', 'Est-ce que c’est bon ?'],
  confirmCount: (n) => [`${n} 枚の画像をアップロードします`, `${n} image${n > 1 ? 's' : ''} à envoyer`],
  editTitle: ['画像の情報を編集', 'Modifier les informations'],
  yourName: ['お名前', 'Votre nom'],
  // 作品のタイトル（美術館のプレート）
  untitled: ['無題', 'Sans titre'],
  provTitle: ['仮タイトル', 'Titre provisoire'],
  provTitleHint: [
    '写真に仮タイトルを付けてください（日本語・フランス語）。みんなの案と投票で、最終的なタイトルが決まります',
    'Donnez un titre provisoire à chaque photo (japonais et français). Le titre final sera choisi par vote parmi les propositions',
  ],
  titleJaPh: ['日本語のタイトル', 'Titre en japonais'],
  titleFrPh: ['フランス語のタイトル', 'Titre en français'],
  proposals: ['タイトル案', 'Propositions de titre'],
  proposalCount: (n) => [`案 ${n}`, `${n} proposition${n > 1 ? 's' : ''}`],
  voteHint: [
    'いちばん票が多い案が作品のタイトルになります。投票は1枚につき1人1票（別の案に移せます）',
    'Le titre le plus voté devient le titre de l’œuvre. Une voix par personne et par photo (modifiable)',
  ],
  vote: ['投票', 'Voter'],
  myVote: ['投票済み', 'Mon vote'],
  votes: (n) => [`${n} 票`, `${n} voix`],
  leading: ['いまのタイトル', 'Titre actuel'],
  byUploader: ['投稿者の仮タイトル', 'titre provisoire de l’auteur·e'],
  propose: ['案を出す', 'Proposer'],
  proposeHint: ['日本語とフランス語、片方だけでもOK', 'En japonais, en français, ou les deux'],
  proposeFail: ['案を出せませんでした', 'Impossible d’envoyer la proposition'],
  proposeEmpty: ['日本語かフランス語でタイトル案を書いてください', 'Écrivez une proposition en japonais ou en français'],
  duplicate: ['同じ案がもうあります。そちらに投票してください', 'Cette proposition existe déjà : votez pour elle'],
  confirmDelProposal: ['このタイトル案を削除しますか？', 'Supprimer cette proposition ?'],
  voteFail: ['投票できませんでした', 'Impossible d’enregistrer le vote'],
  photoBy: (n) => [`写真: ${n}`, `Photo : ${n}`],
  optional: ['任意', 'facultatif'],
  tags: ['タグ', 'Tags'],
  tagsHint: ['# かカンマで区切る・8個まで', 'séparés par # ou virgules, 8 max'],
  yesUpload: ['はい、アップロード', 'Oui, envoyer'],
  cancel: ['やめる', 'Annuler'],
  save: ['保存', 'Enregistrer'],
  saved: ['保存しました', 'Enregistré'],
  saveFail: ['保存できませんでした', 'Échec de l’enregistrement'],
  removeFile: ['外す', 'Retirer'],
  comments: ['コメント', 'Commentaires'],
  noComments: ['まだコメントはありません', 'Pas encore de commentaire'],
  commentPh: ['コメントを書く…', 'Écrire un commentaire…'],
  namePh: ['お名前（任意）', 'Nom (facultatif)'],
  send: ['送信', 'Envoyer'],
  commentFail: ['コメントを送れませんでした', 'Impossible d’envoyer le commentaire'],
  confirmDelComment: ['このコメントを削除しますか？', 'Supprimer ce commentaire ?'],
  err: {
    too_big: (mb) => [`ファイルが大きすぎます（上限 ${mb}MB）`, `Fichier trop volumineux (max ${mb} Mo)`],
    not_image: ['画像ファイルではないようです', 'Ce fichier ne semble pas être une image'],
    rate: ['操作が多すぎます。しばらく待ってください', 'Trop de requêtes, patientez un peu'],
    full: ['サーバーの容量がいっぱいです。時間をおいて試してください', 'Le serveur est plein, réessayez plus tard'],
    password: ['アップロード用パスワードが違います', 'Mot de passe d’envoi incorrect'],
    process: ['画像の変換に失敗しました', 'Échec de la conversion de l’image'],
    upload: ['アップロードに失敗しました', 'Échec de l’envoi'],
    no_file: ['ファイルを読み込めませんでした。もう一度選び直してください', 'Fichier illisible, choisissez-le à nouveau'],
    room: ['このルームは見つかりません', 'Salle introuvable'],
    network: ['通信エラーです', 'Erreur réseau'],
    forbidden: ['これができるのはアップロードした人とオーサーだけです', 'Réservé à la personne qui a envoyé l’image et à l’auteur'],
  },
};

const pair = (key, ...a) => {
  const v = I18N[key];
  return typeof v === 'function' ? v(...a) : v;
};
// 文字だけで出す場所（お知らせ・ツールチップ・確認ダイアログ）用
const t = (key, ...a) => pair(key, ...a).join(' / ');
// 画面に出す場所用: <span class="ja">…</span><span class="fr">…</span>
function bi(node, key, ...a) {
  const [ja, fr] = pair(key, ...a);
  node.classList.add('bi');
  node.replaceChildren(el('span', 'ja', ja), el('span', 'fr', fr));
  return node;
}
const errPair = (code) => {
  const v = I18N.err[code] || I18N.err.upload;
  return typeof v === 'function' ? v(state.config?.maxFileMb) : v;
};
const errText = (code) => errPair(code).join(' / ');

// ------------------------------------------------------------ 状態
const state = {
  config: null,
  me: { admin: false },
  room: null,
  images: [],
  offset: 0, // サーバー時刻 - 端末時刻
  viewerId: null,
  keys: loadStore('inalco.keys'), // 自分がアップロードした画像の削除・編集キー
  ckeys: loadStore('inalco.ckeys'), // 自分が書いたコメントの削除キー
  tkeys: loadStore('inalco.tkeys'), // 自分が出したタイトル案の削除キー
  voter: loadVoter(),
  sort: localStorage.getItem('inalco.sort') === 'top' ? 'top' : 'new',
  tag: null, // タグでの絞り込み
};

function loadStore(name) {
  try {
    const obj = JSON.parse(localStorage.getItem(name) || '{}');
    for (const [k, v] of Object.entries(obj)) if (!v || v.exp < Date.now()) delete obj[k];
    return obj;
  } catch {
    return {};
  }
}
const saveStore = (name, obj) => localStorage.setItem(name, JSON.stringify(obj));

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

const myName = () => localStorage.getItem('inalco.author') || '';
const setMyName = (n) => localStorage.setItem('inalco.author', n.trim());
const serverNow = () => Date.now() + state.offset;
const canEdit = (m) => state.me.admin || Boolean(state.keys[m.id]);
const byId = (id) => state.images.find((m) => m.id === id);
const authorLabel = (name) => name || t('anonymous');

function fmtSize(b) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

// 残り時間は ⏳ 23:59 の形（どちらの言語でも読める）。詳しい文はツールチップに
function remaining(m) {
  const ms = m.expiresAt - serverNow();
  if (ms <= 60_000) return { short: '⏳ 0:00', long: t('soon') };
  const total = Math.floor(ms / 60_000);
  const h = Math.floor(total / 60);
  const min = total % 60;
  return { short: `⏳ ${h}:${pad2(min)}`, long: t('leftTitle', h, min) };
}

const fmtTime = (ts) => {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

let toastTimer;
function toast(msg) {
  const box = $('#toast');
  box.textContent = msg;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 3200);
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

// タグの区切り方（サーバーと同じ）:「#」かカンマがあればそれで、なければ空白で
function parseTags(s) {
  const parts = /[#＃,、，]/.test(s) ? s.split(/[#＃,、，\n]+/) : s.split(/\s+/);
  const out = [];
  for (const p of parts) {
    const tag = p.replace(/\s+/g, ' ').trim().slice(0, 24);
    if (tag && !out.some((o) => o.toLowerCase() === tag.toLowerCase())) out.push(tag);
    if (out.length >= 8) break;
  }
  return out;
}

function tagChip(tag, onClick) {
  const c = el(onClick ? 'button' : 'span', 'chip', `#${tag}`);
  if (onClick) {
    c.type = 'button';
    c.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick(tag);
    });
  }
  return c;
}

// ------------------------------------------------------------ 画面の文言
function applyTexts() {
  for (const n of document.querySelectorAll('[data-i18n]')) bi(n, n.dataset.i18n);
  if (state.config) {
    bi($('#ttlNote'), 'ttlNote', state.config.ttlHours);
    bi($('#lobbyNote'), 'ttlNote', state.config.ttlHours);
  }
  if (state.room) {
    bi($('#roomTitle'), 'room', state.room);
    document.title = `${t('room', state.room)} — INALCO`;
  }
  $('#fTags').placeholder = '#夕日 #音楽 #café';
  $('#cText').placeholder = t('commentPh');
  $('#cName').placeholder = t('namePh');
  $('#pJa').placeholder = t('titleJaPh');
  $('#pFr').placeholder = t('titleFrPh');
  $('#pName').placeholder = t('namePh');
  $('#vLike').title = t('like');
  $('#vCopy').title = t('copy');
  $('#vDelete').title = t('del');
  renderAuthor();
  paintSort();
}

// ------------------------------------------------------------ オーサー
function renderAuthor() {
  const c = state.config;
  const me = state.me;
  $('#authorBadge').hidden = !me.admin;
  if (me.admin) bi($('#authorBadge'), 'authorBadge', me.login);
  $('#logoutBtn').hidden = !me.admin;
  $('#loginBtn').hidden = me.admin || !c || (!c.githubLogin && !c.passwordLogin);
}

async function loadMe() {
  const r = await api('/api/me');
  state.me = r.ok ? r.data : { admin: false };
}

async function afterLoginChange() {
  await loadMe();
  renderAuthor();
  if (state.room) {
    renderGrid();
    if (state.viewerId) showViewer(state.viewerId);
  }
}

// GitHub デバイスフロー: コードを表示し、GitHub で承認されるまで待つ
let deviceRun = 0;
async function deviceLogin() {
  const dlg = $('#loginDlg');
  const run = ++deviceRun;
  const status = (key, ...a) => (key ? bi($('#dlgStatus'), key, ...a) : $('#dlgStatus').replaceChildren());
  $('#dlgCode').textContent = '…';
  status(null);
  dlg.showModal();
  const r = await api('/auth/device/start', { method: 'POST' });
  if (run !== deviceRun) return;
  if (!r.ok) return status(r.data?.error === 'device_flow_disabled' ? 'deviceDisabled' : 'deviceError');
  $('#dlgCode').textContent = r.data.userCode;
  $('#dlgOpen').href = r.data.verificationUri || 'https://github.com/login/device';
  status('deviceWaiting');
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
      status('deviceOk', p.data.login);
      await afterLoginChange();
      setTimeout(() => dlg.open && dlg.close(), 1500);
      return;
    }
    return status({ expired: 'deviceExpired', denied: 'deviceDenied', forbidden: 'deviceForbidden' }[s] || 'deviceError');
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
  await afterLoginChange();
});

$('#logoutBtn').addEventListener('click', async () => {
  await api('/auth/logout', { method: 'POST' });
  await afterLoginChange();
});

// ------------------------------------------------------------ 入口（ルーム選択）
let lobbyCounts = {};
async function loadLobby() {
  const r = await api('/api/rooms');
  if (r.ok) lobbyCounts = Object.fromEntries(r.data.rooms.map((x) => [x.id, x.count]));
  renderLobby();
}

function renderLobby() {
  $('#rooms').replaceChildren(
    ...state.config.rooms.map((id, i) => {
      const a = el('a', `room-card c${i % 6}`);
      a.href = `${BASE}/r/${encodeURIComponent(id)}`;
      a.append(el('span', 'room-num', id), bi(el('span', 'room-name bi-block'), 'room', id), bi(el('span', 'room-count'), 'count', lobbyCounts[id] ?? 0));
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

  // 画像の顔ぶれが同じなら、変わったカードだけ書き換える（画面がちらつかない）
  const cur = new Map(state.images.map((m) => [m.id, m]));
  if (rendered && fresh.length === state.images.length && fresh.every((m) => cur.has(m.id))) {
    let needGrid = false;
    for (const m of fresh) {
      const old = cur.get(m.id);
      if (m.updatedAt !== old.updatedAt) {
        Object.assign(old, m, pendingLikes.get(m.id) || {});
        if (state.tag) needGrid = true;
        else replaceCard(old);
        if (state.viewerId === m.id) renderPanel(old);
        continue;
      }
      if (pendingLikes.has(m.id)) continue;
      if (old.liked !== m.liked) {
        old.liked = m.liked;
        refreshLikes(m.id);
      }
      if (old.likes !== m.likes) onRemoteLike({ id: m.id, likes: m.likes });
    }
    if (needGrid) renderGrid();
    return;
  }

  state.images = fresh;
  rendered = true;
  // 自分のイイネを送信中の画像は、画面上の状態を保つ
  for (const m of state.images) if (pendingLikes.has(m.id)) Object.assign(m, pendingLikes.get(m.id));
  sortImages();
  renderGrid();
  if (state.viewerId) {
    if (byId(state.viewerId)) showViewer(state.viewerId);
    else closeViewer();
  }
}

const hasTag = (m, tag) => (m.tags || []).some((x) => x.toLowerCase() === tag.toLowerCase());
const visibleImages = () => (state.tag ? state.images.filter((m) => hasTag(m, state.tag)) : state.images);

// 作品のタイトル（いちばん票が多い案）。まだなければ「無題 / Sans titre」
const titleText = (m) => (m.title ? [m.title.ja, m.title.fr].filter(Boolean).join(' / ') : '');
function plaqueTitle(m, node) {
  const tt = m.title;
  node.replaceChildren();
  if (tt && (tt.ja || tt.fr)) {
    if (tt.ja) node.append(el('span', 'p-ja', tt.ja));
    if (tt.fr) node.append(el('span', 'p-fr', tt.fr));
  } else {
    const [ja, fr] = pair('untitled');
    node.append(el('span', 'p-ja untitled', ja), el('span', 'p-fr untitled', fr));
  }
  return node;
}

// 美術館の壁に掛かった額縁と、その下の作品プレート
function card(m) {
  const li = el('li', 'card artwork');
  li.dataset.id = m.id;
  const slot = el('button', 'wall-slot');
  slot.type = 'button';
  slot.title = titleText(m) || t('untitled');
  slot.addEventListener('click', () => openViewer(m.id));
  if (m.hasPreview) {
    const img = el('img', 'framed');
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = titleText(m) || m.name;
    // 読み込み前から縦横比どおりの場所を取る
    if (m.width && m.height) {
      img.width = m.width;
      img.height = m.height;
    }
    img.src = fileUrl(m.id, 'thumb');
    slot.append(img);
  } else {
    slot.append(el('div', 'framed ph', (m.ext || '?').toUpperCase()));
  }
  if (m.animated) slot.append(el('span', 'tag', 'GIF'));
  li.append(slot);

  const plaque = el('div', 'plaque');
  plaque.append(plaqueTitle(m, el('p', 'p-title')));
  const by = el('p', 'p-by');
  by.append(el('span', 'who', authorLabel(m.author)));
  const left = el('span', 'left');
  left.dataset.leftId = m.id;
  const rem = remaining(m);
  left.textContent = rem.short;
  left.title = rem.long;
  by.append(left);
  plaque.append(by);
  if (m.tags?.length) {
    const chips = el('div', 'chips');
    for (const tag of m.tags.slice(0, 3)) chips.append(tagChip(tag, setTagFilter));
    if (m.tags.length > 3) chips.append(el('span', 'chip more', `+${m.tags.length - 3}`));
    plaque.append(chips);
  }
  const actions = el('div', 'p-actions');
  const pc = el('button', 'ccount');
  pc.type = 'button';
  pc.title = t('proposals');
  pc.append(iconSvg('M5 5h14M12 5v14M8 19h8'), el('span', null, String(m.proposals?.length || 0)));
  pc.addEventListener('click', () => openViewer(m.id, true, 'title'));
  const cc = el('button', 'ccount');
  cc.type = 'button';
  cc.title = t('comments');
  cc.append(iconSvg('M4 5h16v11H8l-4 4z'), el('span', null, String(m.comments?.length || 0)));
  cc.addEventListener('click', () => openViewer(m.id, true, 'comment'));
  actions.append(pc, cc, likeButton(m));
  plaque.append(actions);
  li.append(plaque);

  if (canEdit(m)) {
    const del = el('button', 'card-del', '✕');
    del.type = 'button';
    del.title = t('del');
    del.setAttribute('aria-label', `${t('del')}: ${m.name}`);
    del.addEventListener('click', () => deleteImage(m));
    li.append(del);
  }
  return li;
}

function iconSvg(d) {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', 'cc-icon');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', d);
  s.append(p);
  return s;
}

function replaceCard(m) {
  const old = document.querySelector(`.card[data-id="${m.id}"]`);
  if (old) old.replaceWith(card(m));
}

function renderGrid() {
  const list = visibleImages();
  $('#grid').replaceChildren(...list.map(card));
  $('#empty').hidden = list.length > 0;
  bi($('#count'), 'count', state.images.length);
  $('#filterBar').hidden = !state.tag;
  if (state.tag) bi($('#filterText'), 'tagFilter', state.tag);
}

function setTagFilter(tag) {
  state.tag = tag;
  if (state.viewerId) closeViewer();
  renderGrid();
  $('#filterBar').scrollIntoView({ block: 'nearest' });
}
$('#filterClear').addEventListener('click', () => {
  state.tag = null;
  renderGrid();
});

function tick() {
  if (state.images.some((m) => m.expiresAt <= serverNow())) {
    state.images = state.images.filter((m) => m.expiresAt > serverNow());
    renderGrid();
  }
  for (const s of document.querySelectorAll('[data-left-id]')) {
    const m = byId(s.dataset.leftId);
    if (!m) continue;
    const rem = remaining(m);
    s.textContent = rem.short;
    s.title = rem.long;
  }
}

async function deleteImage(m) {
  if (!confirm(pair('confirmDel').join('\n'))) return;
  const headers = {};
  if (state.keys[m.id]) headers['X-Delete-Key'] = state.keys[m.id].key;
  const r = await api(`/api/images/${m.id}`, { method: 'DELETE', headers });
  if (r.ok || r.status === 404) {
    delete state.keys[m.id];
    saveStore('inalco.keys', state.keys);
    if (state.viewerId === m.id) closeViewer();
    toast(t('deleted'));
    await loadImages();
  } else {
    toast(errText(r.data?.error));
  }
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
  const m = byId(id);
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
  const m = byId(id);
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
  const r = await api(`/api/images/${id}/like`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Voter': state.voter },
    body: JSON.stringify({ like: want }),
  });
  if (r.ok) result = { liked: r.data.liked, likes: r.data.likes };
  else if (r.status !== 404) toast(t('likeFail'));
  pendingLikes.delete(id);
  const now = byId(id);
  if (now) Object.assign(now, result);
  refreshLikes(id);
}

// 他の人のイイネ
function onRemoteLike({ id, likes }) {
  const m = byId(id);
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

// ------------------------------------------------------------ 「これでいいですか？」と情報の編集
const infoDlg = $('#infoDlg');
let info = { mode: null, files: [], titles: [], urls: [], id: null };

function renderTagChips() {
  const tags = parseTags($('#fTags').value);
  $('#fTagChips').replaceChildren(...tags.map((tag) => tagChip(tag)));
}
$('#fTags').addEventListener('input', renderTagChips);

// 1 枚ごとの行: 左にプレビュー、右に仮タイトル（日本語・フランス語）の欄
function titleFields(i) {
  const box = el('div', 'pv-fields');
  for (const [lang, ph] of [['ja', 'titleJaPh'], ['fr', 'titleFrPh']]) {
    const inp = el('input');
    inp.type = 'text';
    inp.maxLength = 60;
    inp.lang = lang;
    inp.autocomplete = 'off';
    inp.placeholder = t(ph);
    inp.value = info.titles[i]?.[lang] || '';
    inp.addEventListener('input', () => (info.titles[i][lang] = inp.value));
    box.append(inp);
  }
  return box;
}

function renderPreviews() {
  for (const u of info.urls) URL.revokeObjectURL(u);
  info.urls = [];
  const ul = $('#previews');
  if (info.mode === 'edit') {
    const m = byId(info.id);
    const li = el('li', 'pv-row');
    const pv = el('div', 'pv');
    if (m?.hasPreview) {
      const img = el('img');
      img.src = fileUrl(m.id, 'thumb');
      img.alt = '';
      pv.append(img);
    } else pv.append(el('div', 'ph', (m?.ext || '?').toUpperCase()));
    li.append(pv, titleFields(0));
    ul.replaceChildren(li);
    return;
  }
  bi($('#infoCount'), 'confirmCount', info.files.length);
  ul.replaceChildren(
    ...info.files.map((f, i) => {
      const li = el('li', 'pv-row');
      const pv = el('div', 'pv');
      const ext = (f.name.split('.').pop() || '?').toUpperCase();
      if (!f.type || f.type.startsWith('image/')) {
        const img = el('img');
        const url = URL.createObjectURL(f);
        info.urls.push(url);
        img.src = url;
        img.alt = f.name;
        // ブラウザが表示できない形式（HEIC・RAW など）は拡張子で表示（アップロード後はサーバーで変換される）
        img.addEventListener('error', () => img.replaceWith(el('div', 'ph', ext)));
        pv.append(img);
      } else pv.append(el('div', 'ph', ext));
      const x = el('button', 'pv-x', '✕');
      x.type = 'button';
      x.title = t('removeFile');
      x.addEventListener('click', () => {
        info.files.splice(i, 1);
        info.titles.splice(i, 1);
        if (!info.files.length) infoDlg.close();
        else renderPreviews();
      });
      pv.append(x);
      const fields = titleFields(i);
      const cap = el('span', 'pv-name', f.name);
      cap.title = `${f.name} (${fmtSize(f.size)})`;
      fields.prepend(cap);
      li.append(pv, fields);
      return li;
    }),
  );
}

function openUploadDialog(files) {
  if (infoDlg.open) {
    if (info.mode === 'upload') {
      info.files.push(...files); // 確認中に追加で貼り付け・ドロップされた分
      info.titles.push(...files.map(() => ({ ja: '', fr: '' })));
      renderPreviews();
    }
    return;
  }
  info = { mode: 'upload', files: [...files], titles: files.map(() => ({ ja: '', fr: '' })), urls: [], id: null };
  bi($('#infoTitle'), 'confirmTitle');
  bi($('#infoOk'), 'yesUpload');
  $('#infoCount').hidden = false;
  $('#fName').value = myName();
  $('#fTags').value = '';
  renderTagChips();
  renderPreviews();
  infoDlg.showModal();
}

function openEditDialog(m) {
  if (infoDlg.open) return;
  info = { mode: 'edit', files: [], titles: [{ ja: m.titleJa || '', fr: m.titleFr || '' }], urls: [], id: m.id };
  bi($('#infoTitle'), 'editTitle');
  bi($('#infoOk'), 'save');
  $('#infoCount').hidden = true;
  $('#fName').value = m.author || '';
  $('#fTags').value = (m.tags || []).map((x) => `#${x}`).join(' ');
  renderTagChips();
  renderPreviews();
  infoDlg.showModal();
}

infoDlg.addEventListener('close', () => {
  for (const u of info.urls) URL.revokeObjectURL(u);
  info = { mode: null, files: [], titles: [], urls: [], id: null };
  $('#previews').replaceChildren();
});
$('#infoCancel').addEventListener('click', () => infoDlg.close());

$('#infoForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fields = {
    author: $('#fName').value.trim(),
    tags: parseTags($('#fTags').value),
  };
  setMyName(fields.author);
  const titles = info.titles.map((x) => ({ titleJa: x.ja.trim(), titleFr: x.fr.trim() }));
  if (info.mode === 'upload') {
    const files = info.files;
    infoDlg.close();
    enqueue(files.map((file, i) => ({ file, ...titles[i] })), fields);
    return;
  }
  if (info.mode === 'edit') {
    const id = info.id;
    const headers = { 'Content-Type': 'application/json' };
    if (state.keys[id]) headers['X-Delete-Key'] = state.keys[id].key;
    $('#infoOk').disabled = true;
    const r = await api(`/api/images/${id}`, { method: 'PATCH', headers, body: JSON.stringify({ ...fields, ...titles[0] }) });
    $('#infoOk').disabled = false;
    if (!r.ok) return toast(r.status === 403 ? errText('forbidden') : t('saveFail'));
    applyServerImage(r.data.image);
    infoDlg.close();
    toast(t('saved'));
  }
});

// サーバーから返った最新の画像情報を画面に反映
function applyServerImage(img) {
  const m = byId(img.id);
  if (!m) return;
  Object.assign(m, img, pendingLikes.get(img.id) || {});
  if (state.tag) renderGrid();
  else replaceCard(m);
  if (state.viewerId === m.id) renderPanel(m);
}

// ------------------------------------------------------------ アップロード
const queue = [];
let active = 0;
const PARALLEL = 3;

$('#pwInput').value = sessionStorage.getItem('inalco.pw') || '';
$('#pwInput').addEventListener('change', () => sessionStorage.setItem('inalco.pw', $('#pwInput').value));

// 選ぶ・ドロップ・貼り付けたファイルは、まず「これでいいですか？」を出す
function addFiles(files) {
  const list = [...files].filter((f) => f && f.size);
  if (list.length) openUploadDialog(list);
}

// entries: [{ file, titleJa, titleFr }]、fields: 全部に共通（名前・タグ）
function enqueue(entries, fields) {
  for (const { file: f, titleJa, titleFr } of entries) {
    const row = el('li', 'q');
    const status = el('span', 'q-status');
    const bar = el('progress');
    bar.max = 1;
    bar.value = 0;
    row.append(el('span', 'q-name', [titleJa, titleFr].filter(Boolean).join(' / ') || f.name), status, bar);
    $('#queue').prepend(row);
    const item = { file: f, fields: { ...fields, titleJa, titleFr }, row, status, bar };
    if (f.size > state.config.maxFileMb * 1024 * 1024) fail(item, 'too_big');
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

// detail: 原因の手がかり（HTTP の番号など）。うまくいかないときに伝えてもらえるよう小さく出す
function fail(item, code, detail = '') {
  item.row.classList.add('error');
  const [ja, fr] = errPair(code);
  item.status.classList.add('bi');
  item.status.replaceChildren(el('span', 'ja', ja), el('span', 'fr', fr));
  if (detail) {
    item.status.append(el('small', 'q-detail', `(${detail})`));
    console.warn('upload failed:', item.file.name, detail);
  }
  item.bar.remove();
  const x = el('button', 'q-close', '✕');
  x.type = 'button';
  x.setAttribute('aria-label', t('close'));
  x.addEventListener('click', () => item.row.remove());
  item.row.append(x);
}

function uploadOne(item) {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    const fd = new FormData();
    fd.append('author', item.fields.author);
    fd.append('titleJa', item.fields.titleJa || '');
    fd.append('titleFr', item.fields.titleFr || '');
    fd.append('tags', JSON.stringify(item.fields.tags));
    fd.append('file', item.file, item.file.name);
    xhr.open('POST', `/api/rooms/${encodeURIComponent(state.room)}/upload`);
    const pw = $('#pwInput').value;
    if (pw) xhr.setRequestHeader('X-Upload-Password', encodeURIComponent(pw));
    bi(item.status, 'uploading', 0);
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      const p = e.loaded / e.total;
      item.bar.value = p * 0.9;
      if (p < 1) bi(item.status, 'uploading', Math.round(p * 100));
    };
    xhr.upload.onload = () => {
      bi(item.status, 'converting');
      item.bar.removeAttribute('value'); // 変換中は不定表示
    };
    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status === 201) {
        state.keys[data.id] = { key: data.deleteKey, exp: data.expiresAt };
        saveStore('inalco.keys', state.keys);
        item.row.classList.add('ok');
        bi(item.status, 'done');
        item.bar.value = 1;
        setTimeout(() => item.row.remove(), 2500);
        loadImages();
      } else {
        if (data.error === 'password') $('#pwField').hidden = false;
        const known = data.error && data.error !== 'upload' && I18N.err[data.error];
        fail(item, data.error || 'upload', known ? '' : [`HTTP ${xhr.status}`, data.detail].filter(Boolean).join(' · '));
      }
      resolve();
    };
    xhr.onerror = () => {
      fail(item, 'network', `${item.file.type || '?'} · ${Math.round(item.file.size / 1024)} KB`);
      resolve();
    };
    xhr.send(fd);
  });
}

// クリップボードの画像には名前がないので、日時の名前を付ける
function namedPaste(file) {
  if (file.name && file.name !== 'image.png' && file.name !== 'image.jpeg') return file;
  const d = new Date();
  const ext = (file.type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
  const stamp = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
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
  // ボード上の画像（サムネや拡大画像）をドラッグしたときは、ブラウザが画像を「ファイル」として
  // 持ち出すので、そのままだとアップロードになってしまう。ページの中から始まったドラッグは無視する
  // （デスクトップなどへ持ち出して保存することはできる）
  let innerDrag = false;
  document.addEventListener('dragstart', () => {
    innerDrag = true;
  });
  document.addEventListener('dragend', () => {
    innerDrag = false;
  });
  const hasFiles = (e) => !innerDrag && [...(e.dataTransfer?.types || [])].includes('Files');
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

  // Ctrl+V / ⌘V で貼り付け（文字の貼り付けは邪魔しない）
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

// ------------------------------------------------------------ ビューア（画像・なぜチル？・タグ・コメント）
const viewer = $('#viewer');
const roomPath = () => `${BASE}/r/${encodeURIComponent(state.room)}`;

// focus: 'comment' ならコメント欄へ、'title' ならタイトル案の欄へ
function openViewer(id, push = true, focus = null) {
  if (!byId(id)) return;
  if (push) history.pushState({ id }, '', `${roomPath()}/i/${id}`);
  showViewer(id);
  if (focus === 'comment') setTimeout(() => $('#cText').focus(), 50);
  if (focus === 'title') setTimeout(() => $('.v-proposals').scrollIntoView({ block: 'start' }), 50);
}

function showViewer(id) {
  const m = byId(id);
  if (!m) return closeViewer(false);
  const changed = state.viewerId !== id;
  state.viewerId = id;
  viewer.hidden = false;
  document.body.classList.add('noscroll');
  const img = $('#vImg');
  const ph = $('#vPh');
  if (m.hasPreview) {
    img.hidden = false;
    ph.hidden = true;
    if (img.dataset.id !== m.id) {
      img.removeAttribute('src');
      img.src = fileUrl(m.id, 'display');
      img.dataset.id = m.id;
    }
    img.alt = titleText(m) || m.name;
  } else {
    img.hidden = true;
    ph.hidden = false;
    ph.textContent = (m.ext || '?').toUpperCase();
  }
  const dl = $('#vDownload');
  if (m.hasOriginal) {
    dl.href = fileUrl(m.id, 'original');
    dl.download = m.name;
    bi(dl, 'download');
  } else {
    dl.href = fileUrl(m.id, 'display');
    dl.download = `${m.name.replace(/\.[^.]+$/, '')}.webp`;
    bi(dl, 'downloadWebp');
  }
  $('#vDelete').hidden = !canEdit(m);
  $('#vLike').dataset.likeId = m.id;
  paintLike($('#vLike'), m);
  const list = visibleImages();
  const i = list.findIndex((x) => x.id === id);
  $('#vPrev').hidden = i <= 0;
  $('#vNext').hidden = i < 0 || i >= list.length - 1;
  if (changed) {
    $('#cText').value = '';
    $('#cName').value = myName();
    $('#pJa').value = '';
    $('#pFr').value = '';
    $('#pName').value = myName();
    $('.v-panel').scrollTop = 0;
  }
  renderPanel(m);
}

function renderPanel(m) {
  $('#vName').textContent = titleText(m) || t('untitled');
  // 作品プレート
  const plaque = $('#vPlaque');
  plaque.replaceChildren(plaqueTitle(m, el('p', 'p-title')));
  if (m.title) {
    const note = el('p', 'p-note');
    note.textContent = `${t('votes', m.title.votes)}${m.title.uploader ? ` · ${t('byUploader')}` : ''}`;
    plaque.append(note);
  }
  $('#vAuthor').textContent = t('photoBy', authorLabel(m.author));
  const parts = [];
  if (m.width) parts.push(`${m.width}×${m.height}`);
  parts.push(fmtSize(m.size), remaining(m).short);
  $('#vInfo').textContent = parts.join(' · ');
  $('#vEdit').hidden = !canEdit(m);
  $('#vTags').replaceChildren(...(m.tags || []).map((tag) => tagChip(tag, setTagFilter)));

  // タイトル案: 票の多い順（同数なら先に出た順）
  const props = [...(m.proposals || [])].sort((a, b) => b.votes - a.votes);
  $('#vPCount').textContent = props.length ? `(${props.length})` : '';
  $('#vProposals').replaceChildren(
    ...props.map((p) => {
      const li = el('li', 'proposal');
      if (m.title?.id === p.id) li.classList.add('leading');
      const text = el('div', 'pr-text');
      if (p.ja) text.append(el('span', 'p-ja', p.ja));
      if (p.fr) text.append(el('span', 'p-fr', p.fr));
      const who = el('span', 'pr-who');
      who.textContent = p.uploader ? `${t('provTitle')} · ${authorLabel(p.name)}` : authorLabel(p.name);
      if (m.title?.id === p.id) who.prepend(el('strong', 'pr-lead', `★ ${t('leading')} · `));
      text.append(who);
      const vb = el('button', 'vote');
      vb.type = 'button';
      const mine = m.myTitleVote === p.id;
      vb.setAttribute('aria-pressed', String(mine));
      vb.title = mine ? t('myVote') : t('vote');
      vb.append(el('span', 'v-n', String(p.votes)), el('span', 'v-l', mine ? '✓' : '+1'));
      vb.addEventListener('click', () => voteTitle(m, p));
      li.append(text, vb);
      if (!p.uploader && (state.me.admin || state.tkeys[p.id])) {
        const x = el('button', 'c-del', '✕');
        x.type = 'button';
        x.title = t('del');
        x.addEventListener('click', () => deleteProposal(m, p));
        li.append(x);
      }
      return li;
    }),
  );

  const comments = m.comments || [];
  $('#vCount').textContent = comments.length ? `(${comments.length})` : '';
  $('#vNoComments').hidden = comments.length > 0;
  $('#vComments').replaceChildren(
    ...comments.map((c) => {
      const li = el('li', 'comment');
      const head = el('div', 'c-head');
      head.append(el('strong', null, authorLabel(c.name)), el('span', 'c-time', fmtTime(c.createdAt)));
      if (state.me.admin || state.ckeys[c.id]) {
        const x = el('button', 'c-del', '✕');
        x.type = 'button';
        x.title = t('del');
        x.addEventListener('click', () => deleteComment(m, c));
        head.append(x);
      }
      li.append(head, el('p', 'c-text', c.text));
      return li;
    }),
  );
}

$('#vEdit').addEventListener('click', () => {
  const m = byId(state.viewerId);
  if (m) openEditDialog(m);
});

$('#commentForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = state.viewerId;
  const text = $('#cText').value.trim();
  if (!id || !text) return;
  const name = $('#cName').value.trim();
  setMyName(name);
  const btn = $('#commentForm button[type="submit"]');
  btn.disabled = true;
  const r = await api(`/api/images/${id}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Voter': state.voter },
    body: JSON.stringify({ name, text }),
  });
  btn.disabled = false;
  if (!r.ok) return toast(r.data?.error === 'rate' ? errText('rate') : t('commentFail'));
  const m = byId(id);
  state.ckeys[r.data.commentId] = { key: r.data.commentKey, exp: m?.expiresAt ?? Date.now() + 86400_000 };
  saveStore('inalco.ckeys', state.ckeys);
  $('#cText').value = '';
  applyServerImage(r.data.image);
  const list = $('#vComments');
  list.lastElementChild?.scrollIntoView({ block: 'nearest' });
});

// ---- タイトル案を出す・投票する・消す
$('#proposalForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = state.viewerId;
  if (!id) return;
  const ja = $('#pJa').value.trim();
  const fr = $('#pFr').value.trim();
  if (!ja && !fr) return toast(t('proposeEmpty'));
  const name = $('#pName').value.trim();
  setMyName(name);
  const btn = $('#proposalForm button[type="submit"]');
  btn.disabled = true;
  const r = await api(`/api/images/${id}/titles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Voter': state.voter },
    body: JSON.stringify({ ja, fr, name }),
  });
  btn.disabled = false;
  if (!r.ok) {
    const e2 = r.data?.error;
    return toast(e2 === 'duplicate' ? t('duplicate') : e2 === 'rate' ? errText('rate') : t('proposeFail'));
  }
  const m = byId(id);
  state.tkeys[r.data.proposalId] = { key: r.data.titleKey, exp: m?.expiresAt ?? Date.now() + 86400_000 };
  saveStore('inalco.tkeys', state.tkeys);
  $('#pJa').value = '';
  $('#pFr').value = '';
  document.activeElement?.blur();
  applyServerImage(r.data.image);
});

async function voteTitle(m, p) {
  const want = m.myTitleVote !== p.id;
  const r = await api(`/api/images/${m.id}/titles/${encodeURIComponent(p.id)}/vote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Voter': state.voter },
    body: JSON.stringify({ vote: want }),
  });
  if (!r.ok) return toast(r.data?.error === 'rate' ? errText('rate') : t('voteFail'));
  applyServerImage(r.data.image);
}

async function deleteProposal(m, p) {
  if (!confirm(pair('confirmDelProposal').join('\n'))) return;
  const headers = {};
  if (state.tkeys[p.id]) headers['X-Title-Key'] = state.tkeys[p.id].key;
  const r = await api(`/api/images/${m.id}/titles/${encodeURIComponent(p.id)}`, { method: 'DELETE', headers });
  if (!r.ok && r.status !== 404) return toast(errText(r.data?.error || 'forbidden'));
  delete state.tkeys[p.id];
  saveStore('inalco.tkeys', state.tkeys);
  if (r.ok) applyServerImage(r.data.image);
  else loadImages();
}

// Enter で送信、Shift+Enter で改行（日本語入力の変換中は送信しない）
$('#cText').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $('#commentForm').requestSubmit();
  }
});

async function deleteComment(m, c) {
  if (!confirm(pair('confirmDelComment').join('\n'))) return;
  const headers = {};
  if (state.ckeys[c.id]) headers['X-Comment-Key'] = state.ckeys[c.id].key;
  const r = await api(`/api/images/${m.id}/comments/${c.id}`, { method: 'DELETE', headers });
  if (!r.ok && r.status !== 404) return toast(errText(r.data?.error || 'forbidden'));
  delete state.ckeys[c.id];
  saveStore('inalco.ckeys', state.ckeys);
  m.comments = (m.comments || []).filter((x) => x.id !== c.id);
  replaceCard(m);
  if (state.viewerId === m.id) renderPanel(m);
  loadImages();
}

function closeViewer(push = true) {
  if (viewer.hidden) return;
  viewer.hidden = true;
  state.viewerId = null;
  document.body.classList.remove('noscroll');
  $('#vImg').removeAttribute('src');
  $('#vImg').dataset.id = '';
  if (push) history.pushState({}, '', roomPath());
}

function step(d) {
  const list = visibleImages();
  const i = list.findIndex((x) => x.id === state.viewerId);
  const next = list[i + d];
  if (i < 0 || !next) return;
  history.replaceState({}, '', `${roomPath()}/i/${next.id}`);
  showViewer(next.id);
}

$('#vClose').addEventListener('click', () => closeViewer());
$('#vPrev').addEventListener('click', () => step(-1));
$('#vNext').addEventListener('click', () => step(1));
$('#vStage').addEventListener('click', (e) => {
  if (e.target.id === 'vStage') closeViewer();
});
$('#vCopy').addEventListener('click', async () => {
  const url = `${location.origin}${roomPath()}/i/${state.viewerId}`;
  try {
    await navigator.clipboard.writeText(url);
    toast(t('copied'));
  } catch {
    prompt(t('copy'), url);
  }
});
$('#vDelete').addEventListener('click', () => {
  const m = byId(state.viewerId);
  if (m) deleteImage(m);
});
$('#vLike').addEventListener('click', (e) => toggleLike(e.currentTarget.dataset.likeId, e.currentTarget));

// 画像をダブルクリック / ダブルタップでイイネ
let lastGesture = 0;
function likeByGesture(x, y) {
  const now = Date.now();
  if (now - lastGesture < 600) return; // タップとダブルクリックの二重発火を防ぐ
  lastGesture = now;
  if (!state.viewerId) return;
  bigHeart(x, y);
  burstHearts({ x, y }, { count: 14, size: 28, spread: 90, height: 240 });
  toggleLike(state.viewerId, null, { force: true });
}
$('#vImg').addEventListener('dblclick', (e) => likeByGesture(e.clientX, e.clientY));

const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
document.addEventListener('keydown', (e) => {
  if (viewer.hidden || infoDlg.open || typing(e)) return;
  if (e.key === 'Escape') closeViewer();
  else if (e.key === 'ArrowLeft') step(-1);
  else if (e.key === 'ArrowRight') step(1);
});

// スマホ：画像の上で左右スワイプ → 前後の画像、ダブルタップ → イイネ
let touchX = null;
let lastTap = { t: 0, x: 0, y: 0 };
const stage = $('#vStage');
stage.addEventListener('touchstart', (e) => {
  touchX = e.touches.length === 1 ? e.touches[0].clientX : null;
}, { passive: true });
stage.addEventListener('touchend', (e) => {
  if (touchX == null) return;
  const touch = e.changedTouches[0];
  const dx = touch.clientX - touchX;
  touchX = null;
  if (Math.abs(dx) > 60) return step(dx < 0 ? 1 : -1);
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
  if (byId(m[1])) showViewer(m[1]);
});

// ------------------------------------------------------------ 更新の受け取り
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
  while (!(state.config = (await api('/api/config')).data)) await sleep(3000);
  await loadMe();
  $('#pwField').hidden = !state.config.uploadPasswordRequired;

  const m = pagePath().match(/^\/r\/([^/]+)(?:\/i\/([A-Za-z0-9_-]{12}))?\/?$/);
  const room = m && decodeURIComponent(m[1]);

  if (!room || !state.config.rooms.includes(room)) {
    $('#lobby').hidden = false;
    applyTexts();
    await loadLobby();
    if (room) toast(t('noRoom'));
    setInterval(loadLobby, 30_000);
    return;
  }

  state.room = room;
  document.body.classList.add('museum');
  $('#board').hidden = false;
  applyTexts();
  setupUpload();
  await loadImages();
  listen();
  setInterval(tick, 20_000);

  if (m[2]) {
    history.replaceState({}, '', roomPath());
    if (byId(m[2])) openViewer(m[2]);
    else toast(t('notFound'));
  }
}

main();
