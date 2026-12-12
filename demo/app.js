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
// 日本語は、日本語学科の 2 年生くらいでも読めるように、やさしい漢字とことばで書く（むずかしい熟語はひらがなか、やさしい言い方に）
const I18N = {
  lead: ['ルームを選んでください', 'Choisissez votre salle'],
  room: (r) => [`ルーム ${r}`, `Salle ${r}`],
  count: (n) => [`${n}枚`, `${n} image${n > 1 ? 's' : ''}`],
  // 実際にはサーバーの TTL_HOURS（ふつう 24 時間）で消える。画面ではイベントの終わりとして伝える
  ttlNote: () => ['写真はアクティヴィティが終わると、自動で消えます', 'Les images disparaissent automatiquement à la fin de l’activité'],
  addPhotos: ['写真を追加', 'Ajouter des photos'],
  dropNow: ['ドロップしてアップロード', 'Déposez pour envoyer'],
  uploadPw: ['アップロードのパスワード', 'Mot de passe d’envoi'],
  back: ['ルームのリストへ', 'Toutes les salles'],
  empty: ['まだ写真はありません。最初の1枚をどうぞ！', 'Aucune image pour l’instant. Partagez la première !'],
  sortNew: ['新しい順', 'Récentes'],
  sortTop: ['イイネ順', 'Les plus aimées'],
  uploading: (p) => [`アップロード中 ${p}%`, `Envoi ${p} %`],
  converting: ['へんかん中…', 'Conversion…'],
  done: ['できました', 'Terminé'],
  // 投稿からの経過時間（プレートのいちばん上）
  justNow: ['たった今', 'à l’instant'],
  agoMin: (n) => [`${n}分前`, `il y a ${n} min`],
  agoHour: (h, m) => [m ? `${h}時間${m}分前` : `${h}時間前`, `il y a ${h} h ${pad2(m)}`],
  postedAt: (at) => [`${at}にアップロード`, `publiée à ${at}`],
  anonymous: ['名前なし', 'Anonyme'],
  copy: ['リンクをコピー', 'Copier le lien'],
  copied: ['リンクをコピーしました', 'Lien copié'],
  copyFail: ['コピーできませんでした', 'Impossible de copier'],
  del: ['消す', 'Supprimer'],
  edit: ['直す', 'Modifier'],
  prevPhoto: ['前の写真', 'Photo précédente'],
  nextPhoto: ['次の写真', 'Photo suivante'],
  swipeHint: ['← 左右にスワイプすると、前・次の写真へ →', '← Glissez à gauche ou à droite pour changer de photo →'],
  confirmDel: ['この写真を消しますか？（元にもどせません）', 'Supprimer cette image ? (irréversible)'],
  deleted: ['消しました', 'Image supprimée'],
  // オーサーだけ: ルームの写真をまとめて消す（リハーサルのあとや、終了後）
  clearRoom: (r) => [`ルーム ${r} の写真を全部消す`, `Supprimer toutes les photos de la salle ${r}`],
  confirmClearRoom: (r, n) => [`ルーム ${r} の写真${n}枚を全部消しますか？（元にもどせません）`, `Supprimer les ${n} photo(s) de la salle ${r} ? (irréversible)`],
  cleared: (n) => [`${n}枚を消しました`, `${n} photo(s) supprimée(s)`],
  notFound: ['この写真は見つかりません（時間が過ぎたか、消されました）', 'Image introuvable (expirée ou supprimée)'],
  noRoom: ['このルームはありません', 'Cette salle n’existe pas'],
  authorLogin: ['オーサーとしてログイン', 'Connexion auteur'],
  logout: ['ログアウト', 'Déconnexion'],
  authorBadge: (l) => [`オーサー: ${l}`, `Auteur : ${l}`],
  adminPwPrompt: ['オーサーのパスワード', 'Mot de passe de l’auteur'],
  loginFail: ['ログインできませんでした', 'Échec de la connexion'],
  loginLocked: (n) => [`まちがいが多いので、今はログインできません。${n}分ほど待ってください`, `Trop d’essais. Réessayez dans environ ${n} min`],
  deviceTitle: ['GitHub でオーサーとしてログイン', 'Connexion auteur avec GitHub'],
  deviceStep1: ['1. GitHub のコードを入れるページを開きます', '1. Ouvrez la page de saisie du code sur GitHub'],
  deviceOpen: ['GitHub を開く', 'Ouvrir GitHub'],
  deviceStep2: ['2. このコードを入れて、しょうにんします', '2. Saisissez ce code et autorisez l’accès'],
  copyCode: ['コードをコピー', 'Copier le code'],
  codeCopied: ['コードをコピーしました', 'Code copié'],
  close: ['閉じる', 'Fermer'],
  deviceWaiting: ['GitHub でのしょうにんを待っています…', 'En attente de l’autorisation sur GitHub…'],
  deviceOk: (l) => [`${l} としてログインしました`, `Connecté en tant que ${l}`],
  deviceExpired: ['コードの期限が切れました。もう一度ログインしてください', 'Le code a expiré. Veuillez recommencer'],
  deviceDenied: ['GitHub でキャンセルされました', 'Annulé sur GitHub'],
  deviceForbidden: ['この GitHub アカウントはオーサーではありません', 'Ce compte GitHub n’est pas l’auteur'],
  deviceDisabled: ['GitHub の OAuth App で「Enable Device Flow」がオンになっていません', 'Le « Device Flow » n’est pas activé dans l’OAuth App GitHub'],
  deviceError: ['ログインできませんでした。もう一度ためしてください', 'Échec de la connexion. Veuillez réessayer'],
  like: ['イイネ', 'J’aime'],
  ownLike: ['自分の写真にはイイネできません', 'Impossible d’aimer sa propre photo'],
  likeFail: ['イイネできませんでした', 'Impossible d’enregistrer le « j’aime »'],
  react: ['絵文字を送る', 'Réagir avec un emoji'],
  cheer: ['たくさん押してもり上げる', 'Tapez pour applaudir'],
  reactFail: ['絵文字を送れませんでした', 'Impossible d’envoyer la réaction'],
  confirmCount: (n) => [`${n}枚をアップロード`, `Envoyer ${n} image${n > 1 ? 's' : ''}`],
  // 入るときの合言葉（アクティヴィティのあと）
  entryTitle: ['アクティヴィティは終了しました', 'L’activité est terminée'],
  entryLeft: (h) => h <= 1
    ? ['写真は、あと1時間ほどで自動で消えます', 'Les photos seront supprimées automatiquement dans moins d’une heure environ']
    : [`写真は、あと約${h}時間で自動で消えます`, `Les photos seront supprimées automatiquement dans environ ${h} heures`],
  entrySoon: ['写真は、しばらくすると自動で消えます', 'Les photos seront bientôt supprimées automatiquement'],
  entryHelp: [
    '入るにはパスワードを入れてください。INALCOの担当の先生の名前か、奈良女子大学の先生の名字です（ローマ字で）',
    'Pour entrer, saisissez le mot de passe : le nom de l’enseignant·e responsable à l’INALCO, ou le nom de famille de l’enseignant·e de l’Université féminine de Nara (en lettres latines)',
  ],
  entryWord: ['パスワード', 'Mot de passe'],
  entryGo: ['入る', 'Entrer'],
  entryBad: ['ちがいます。もう一度入れてください', 'Ce n’est pas le bon mot de passe. Réessayez.'],
  entryLocked: (m) => [`まちがいが多いので、${m}分ほど待ってください`, `Trop d’essais. Réessayez dans ${m} min environ.`],
  entryNet: ['つながりません。少し待ってから、もう一度押してください', 'Connexion impossible. Réessayez dans un instant.'],
  goneTitle: ['写真は削除しました', 'Les photos ont été supprimées'],
  goneText: [
    '安全上の理由から、プライバシー保護のため、写真はすべて削除しました',
    'Pour des raisons de sécurité et afin de protéger la vie privée, toutes les photos ont été supprimées.',
  ],
  // 名前: はじめに聞く（下の名前をアルファベットで。呼びやすいように）
  nameTitle: ['名前を教えてください', 'Comment vous appelez-vous ?'],
  nameHelp: ['下の名前をアルファベットで（例: Hanako, Léa）', 'Votre prénom en lettres latines (ex. : Hanako, Léa)'],
  yourName: ['下の名前', 'Prénom'],
  nameBad: ['アルファベットで書いてください（例: Hanako）', 'Écrivez-le en lettres latines (ex. : Hanako)'],
  nameStart: ['はじめる', 'Commencer'],
  changeName: ['名前を変える', 'Changer de nom'],
  // 画像のタイトル。みんなが「タイトルのアイデア」を出し、いいと思うものに +1。いちばん多いものがタイトルになる
  untitled: ['タイトルなし', 'Sans titre'],
  tempTitle: ['かりのタイトル', 'Titre provisoire'],
  ideasH: ['タイトルのアイデア', 'Propositions de titre'],
  ideasHelp: ['いいと思うアイデアに「+1」（自分のアイデアには押せません）。+1 がいちばん多いアイデアがタイトルになります', 'Votez « +1 » pour vos préférées (pas pour les vôtres) : la plus votée devient le titre'],
  noIdeas: ['まだアイデアはありません', 'Pas encore de proposition'],
  propose: ['アイデアを出す', 'Proposer'],
  vote: ['このアイデアに +1', 'Voter +1 pour ce titre'],
  nowTitle: ['今のタイトル', 'Titre actuel'],
  delIdea: ['このアイデアを消す', 'Retirer cette proposition'],
  editIdea: ['このアイデアを直す', 'Modifier cette proposition'],
  ownIdea: ['自分のアイデアには +1 できません', 'Impossible de voter pour sa propre proposition'],
  // タイトルは日本語・フランス語の両方がのぞましい。片方だけ・どちらもないなら確かめる
  noJa: ['日本語のタイトルがありません。このままでいいですか？', 'Il manque le titre en japonais. Continuer quand même ?'],
  noFr: ['フランス語のタイトルがありません。このままでいいですか？', 'Il manque le titre en français. Continuer quand même ?'],
  noTitle: ['日本語／フランス語のタイトルどちらもないですが、いいですか？', 'Il n’y a de titre ni en japonais ni en français. Continuer quand même ?'],
  noTitleMany: (n) => [`日本語／フランス語のタイトルどちらもない写真が${n}枚ありますが、いいですか？`, `${n} photo(s) n’ont de titre ni en japonais ni en français. Continuer quand même ?`],
  oneLangMany: (n) => [`かりのタイトルが日本語かフランス語のどちらかだけの写真が${n}枚あります。このままでいいですか？`, `${n} photo(s) n’ont un titre provisoire que dans une seule langue. Continuer quand même ?`],
  // 時計の下: ページを開いてからの時間
  openedFor: ['開いてから', 'page ouverte depuis'],
  adminLink: ['管理画面', 'Tableau de bord'],
  // 名前を変えたとき
  renamed: (n) => [`アップロードした写真と出したアイデアの名前も「${n}」にしました`, `Vos photos et propositions sont maintenant au nom de « ${n} »`],
  // 写真の感想や質問を、日本語・フランス語で話してみるよう、うながす
  zoomNote: ['写真の感想や質問を、日本語／フランス語で投げかけてみよう！', 'N’hésitez pas à partager vos impressions ou vos questions sur les photos, en japonais ou en français !'],
  confirmDelIdea: ['このアイデアを消しますか？', 'Retirer cette proposition ?'],
  ideaFail: ['アイデアを送れませんでした', 'Impossible d’envoyer la proposition'],
  titleJaPh: ['日本語', 'japonais'],
  titleFrPh: ['フランス語', 'français'],
  // 作品ラベルの見出し。フランス語のことば（Titre・Légende）を覚えられるように、日本語と並べて出す
  titleL: ['タイトル', 'Titre'],
  legendL: ['解説', 'Légende'],
  noticeAll: ['みんなへ', 'À tout le monde'],
  noticeHide: ['このメッセージを閉じる', 'Masquer ce message'],
  authorL: ['作者', 'Auteur·rice'],
  roomL: ['ルーム', 'Salle'],
  ideaByL: ['出した人', 'Proposé par'],
  movedRoom: (r) => [`ルーム ${r} にうつしました`, `Photo déplacée dans la salle ${r}`],
  // 解説（写真の説明）。アップロードした人が書く
  captionPh: ['書かなくてもいい', 'facultatif'],
  yesUpload: ['アップロード', 'Envoyer'],
  cancel: ['やめる', 'Annuler'],
  save: ['保存', 'Enregistrer'],
  saved: ['保存しました', 'Enregistré'],
  saveFail: ['保存できませんでした', 'Échec de l’enregistrement'],
  removeFile: ['はずす', 'Retirer'],
  err: {
    too_big: (mb) => [`ファイルが大きすぎます（${mb}MB まで）`, `Fichier trop volumineux (max ${mb} Mo)`],
    not_image: ['写真のファイルではないようです', 'Ce fichier ne semble pas être une image'],
    rate: ['少し待ってから、もう一度ためしてください', 'Trop de requêtes, patientez un peu'],
    full: ['サーバーがいっぱいです。あとでためしてください', 'Le serveur est plein, réessayez plus tard'],
    password: ['アップロードのパスワードがちがいます', 'Mot de passe d’envoi incorrect'],
    process: ['写真をへんかんできませんでした', 'Échec de la conversion de l’image'],
    upload: ['アップロードできませんでした', 'Échec de l’envoi'],
    no_file: ['ファイルを読めませんでした。もう一度選んでください', 'Fichier illisible, choisissez-le à nouveau'],
    room: ['このルームは見つかりません', 'Salle introuvable'],
    network: ['つうしんエラーです', 'Erreur réseau'],
    forbidden: ['これができるのは、アップロードした人とオーサーだけです', 'Réservé à la personne qui a envoyé l’image et à l’auteur'],
    own: ['自分の写真にはイイネできません', 'Impossible d’aimer sa propre photo'],
    own_idea: ['自分のアイデアには +1 できません', 'Impossible de voter pour sa propre proposition'],
    empty: ['日本語かフランス語のどちらかを書いてください', 'Écrivez en japonais ou en français'],
    ideas_full: ['アイデアがいっぱいです。いらないアイデアを消してください', 'Trop de propositions : retirez-en une'],
    idea: ['このアイデアは見つかりません', 'Proposition introuvable'],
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
  voter: loadVoter(),
  sort: localStorage.getItem('inalco.sort') === 'top' ? 'top' : 'new',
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

// 名前は、はじめに聞いた「下の名前（アルファベット）」。アップロードとタイトル案に使う
const NAME_RE = /^\p{Script=Latin}+(?:[ '’.-]\p{Script=Latin}+)*$/u;
const tidyName = (n) => {
  const s = String(n || '').normalize('NFC').trim().replace(/\s+/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const validName = (n) => n.length >= 1 && n.length <= 20 && NAME_RE.test(n);
const myName = () => {
  const n = localStorage.getItem('inalco.name') || '';
  return validName(n) ? n : '';
};
const setMyName = (n) => localStorage.setItem('inalco.name', n);
const serverNow = () => Date.now() + state.offset;
const canEdit = (m) => state.me.admin || Boolean(state.keys[m.id]);
const isOwnPhoto = (m) => Boolean(m.mine || state.keys[m.id]);
const byId = (id) => state.images.find((m) => m.id === id);
const authorLabel = (name) => name || t('anonymous');

function fmtSize(b) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

// 投稿からの経過時間（「12分前 / il y a 12 min」）。投稿した時刻はツールチップに
function paintWhen(node, m) {
  const min = Math.max(0, Math.floor((serverNow() - m.createdAt) / 60_000));
  if (min < 1) bi(node, 'justNow');
  else if (min < 60) bi(node, 'agoMin', min);
  else bi(node, 'agoHour', Math.floor(min / 60), min % 60);
  const d = new Date(m.createdAt);
  node.title = t('postedAt', `${d.getHours()}:${pad2(d.getMinutes())}`);
  node.dataset.whenId = m.id;
  return node;
}

let toastTimer;
function toast(msg) {
  const box = $('#toast');
  box.textContent = msg;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 3200);
}

async function api(url, opts = {}) {
  let res;
  const name = myName();
  if (name) opts = { ...opts, headers: { ...(opts.headers || {}), 'X-Name': encodeURIComponent(name) } };
  try {
    res = await fetch(url, opts);
  } catch {
    return { ok: false, status: 0, data: null }; // 回線が一瞬切れた場合など（次の更新で回復する）
  }
  let data = null;
  try {
    data = await res.json();
  } catch {}
  if (res.status === 401 && data?.error === 'entry' && !url.startsWith('/api/entry')) askEntry().then(() => location.reload());
  if (res.status === 410 && data?.error === 'deleted') showGone();
  return { ok: res.ok, status: res.status, data };
}

// ------------------------------------------------------------ 画面の文言
function applyTexts() {
  for (const n of document.querySelectorAll('[data-i18n]')) bi(n, n.dataset.i18n);
  if (state.config) bi($('#ttlNote'), 'ttlNote', state.config.ttlHours);
  if (state.room) {
    bi($('#roomTitle'), 'room', state.room);
    document.title = `${t('room', state.room)} — INALCO`;
  }
  $('#tJa').placeholder = t('titleJaPh');
  $('#tFr').placeholder = t('titleFrPh');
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
  $('#adminLink').hidden = !me.admin;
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
  if (r.status === 429) return toast(t('loginLocked', r.data?.minutes || 15));
  if (!r.ok) return toast(t('loginFail'));
  await afterLoginChange();
});

$('#logoutBtn').addEventListener('click', async () => {
  await api('/auth/logout', { method: 'POST' });
  await afterLoginChange();
});

// ------------------------------------------------------------ 入口（ルーム選択）
let lobbyCounts = {};
let roomInfos = {}; // ルームの名前と、そこにいる人（サーバーの rooms.local.json から）
async function loadRoomInfo() {
  const r = await api('/api/rooms');
  if (!r.ok) return false;
  lobbyCounts = Object.fromEntries(r.data.rooms.map((x) => [x.id, x.count]));
  roomInfos = Object.fromEntries(r.data.rooms.filter((x) => x.info).map((x) => [x.id, x.info]));
  return true;
}
async function loadLobby() {
  await loadRoomInfo();
  renderLobby();
}

// 日本語とフランス語を並べる（同じなら 1 つだけ。例: INALCO）
function biText(node, ja, fr) {
  node.classList.add('bi');
  if (!ja || !fr || ja === fr) node.replaceChildren(el('span', 'one', ja || fr));
  else node.replaceChildren(el('span', 'ja', ja), el('span', 'fr', fr));
  return node;
}
// ルームにいる人: 「INALCO  Léa · Hugo」「奈良女 グループB / Narajo groupe B  山田 · 佐藤」（名前は例）
function roomMembers(info, cls) {
  const ul = el('ul', cls);
  for (const g of info.groups) {
    const li = el('li');
    if (g.ja || g.fr) li.append(biText(el('span', 'rm-label'), g.ja, g.fr));
    if (g.names.length) li.append(el('span', 'rm-names', g.names.join(' · ')));
    else li.append(biText(el('span', 'rm-names rm-who'), g.whoJa, g.whoFr));
    ul.append(li);
  }
  return ul;
}

function renderLobby() {
  $('#rooms').replaceChildren(
    ...state.config.rooms.map((id, i) => {
      const a = el('a', `room-card c${i % 6}`);
      a.href = `${BASE}/r/${encodeURIComponent(id)}`;
      a.append(el('span', 'room-num', id), bi(el('span', 'room-name bi-block'), 'room', id));
      const info = roomInfos[id];
      if (info?.ja || info?.fr) a.append(biText(el('span', 'room-place'), info.ja, info.fr));
      if (info?.groups.length) a.append(roomMembers(info, 'room-members'));
      a.append(bi(el('span', 'room-count'), 'count', lobbyCounts[id] ?? 0));
      return a;
    }),
  );
}

// ルームのページの見出しの下: 場所と、そこにいる人（まちがったルームに入っていないか確かめられるように）
async function renderRoomInfo() {
  await loadRoomInfo();
  const info = roomInfos[state.room];
  const box = $('#roomInfo');
  box.hidden = !info;
  if (!info) return;
  const kids = [];
  if (info.ja || info.fr) kids.push(biText(el('p', 'ri-place'), info.ja, info.fr));
  if (info.groups.length) kids.push(roomMembers(info, 'ri-members'));
  box.replaceChildren(...kids);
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
  setNotices(r.data.notices);
  const fresh = r.data.images;

  // 画像の顔ぶれが同じなら、変わったカードだけ書き換える（画面がちらつかない）
  const cur = new Map(state.images.map((m) => [m.id, m]));
  if (rendered && fresh.length === state.images.length && fresh.every((m) => cur.has(m.id))) {
    for (const m of fresh) {
      const old = cur.get(m.id);
      if (m.updatedAt !== old.updatedAt) {
        Object.assign(old, m, pendingLikes.get(m.id) || {});
        replaceCard(old);
        if (state.viewerId === m.id) renderPanel(old);
        continue;
      }
      if (!reactPending(m.id) && !sameReacts(old, m)) onRemoteReact(m);
      if (!cheerQueue.has(m.id) && (old.cheers || 0) !== (m.cheers || 0)) {
        if ((m.cheers || 0) > (old.cheers || 0)) onRemoteCheer(m);
        else {
          old.cheers = m.cheers;
          refreshCheers(m.id);
        }
      }
      if (pendingLikes.has(m.id)) continue;
      if (old.liked !== m.liked) {
        old.liked = m.liked;
        refreshLikes(m.id);
      }
      if (old.likes !== m.likes) onRemoteLike({ id: m.id, likes: m.likes });
    }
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

const visibleImages = () => state.images;

// 画像のタイトル（1 枚に 1 つ）。まだなければ「無題 / Sans titre」
const hasTitle = (m) => Boolean(m.titleJa || m.titleFr);
const titleText = (m) => [m.titleJa, m.titleFr].filter(Boolean).join(' / ');
function plaqueTitle(m, node) {
  node.replaceChildren();
  if (hasTitle(m)) {
    if (m.titleJa) node.append(el('span', 'p-ja', m.titleJa));
    if (m.titleFr) node.append(el('span', 'p-fr', m.titleFr));
  } else {
    const [ja, fr] = pair('untitled');
    node.append(el('span', 'p-ja untitled', ja), el('span', 'p-fr untitled', fr));
  }
  return node;
}

// 作品番号（ルームに出た順）
const workNo = (m) => `No. ${1 + state.images.filter((x) => x.createdAt < m.createdAt || (x.createdAt === m.createdAt && x.id < m.id)).length}`;

// 美術館の壁に掛かった金の額縁と、その真下の作品ラベル（番号・作者・タイトル・時間・キャプション）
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
  plaque.append(el('p', 'p-no', workNo(m)), el('p', 'p-who', authorLabel(m.author)), bi(el('p', 'c-label'), 'titleL'), plaqueTitle(m, el('p', 'p-title')), paintWhen(el('p', 'p-when'), m));
  if (m.caption) plaque.append(bi(el('p', 'c-label p-legend-l'), 'legendL'), el('p', 'p-caption', m.caption));
  li.append(plaque);
  // イイネなどはラベルの外（壁の上）に
  const actions = el('div', 'p-actions');
  actions.append(likeButton(m), cheerButton(m), reactionBar(m));
  li.append(actions);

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

function replaceCard(m) {
  const old = document.querySelector(`.card[data-id="${m.id}"]`);
  if (old) old.replaceWith(card(m));
}

function renderGrid() {
  const list = visibleImages();
  $('#grid').replaceChildren(...list.map(card));
  $('#empty').hidden = list.length > 0;
  bi($('#count'), 'count', state.images.length);
  $('#clearRoom').hidden = !state.me.admin || !state.images.length;
  if (state.room) bi($('#clearRoom'), 'clearRoom', state.room);
}

$('#clearRoom').addEventListener('click', async () => {
  const n = state.images.length;
  if (!n || !confirm(pair('confirmClearRoom', state.room, n).join('\n'))) return;
  const r = await api(`/api/rooms/${encodeURIComponent(state.room)}/images`, { method: 'DELETE' });
  if (!r.ok) return toast(errText(r.status === 403 ? 'forbidden' : 'network'));
  closeViewer();
  toast(t('cleared', r.data.deleted));
  await loadImages();
});

function tick() {
  if (state.images.some((m) => m.expiresAt <= serverNow())) {
    state.images = state.images.filter((m) => m.expiresAt > serverNow());
    renderGrid();
  }
  for (const s of document.querySelectorAll('[data-when-id]')) {
    const m = byId(s.dataset.whenId);
    if (m) paintWhen(s, m);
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
  // イイネ順: ハートの数が多い順（「いちばんチルで賞」はイイネの数で決める）
  const score = (m) => m.likes || 0;
  state.images.sort(state.sort === 'top' ? (a, b) => score(b) - score(a) || byNew(a, b) : byNew);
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
  b.classList.toggle('own', isOwnPhoto(m));
  b.title = isOwnPhoto(m) ? t('ownLike') : t('like');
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
    // 画面のいちばん上にあるボタン（スマホのビューアなど）からは、上ではなく下へ舞わせる
    st.setProperty('--h', `${(y < 160 ? -1 : 1) * height * calm * (0.65 + Math.random() * 0.7)}px`);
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
  if (want && isOwnPhoto(m)) return toast(t('ownLike'));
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
  else if (r.data?.error === 'own') toast(t('ownLike'));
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

// ------------------------------------------------------------ 絵文字のリアクション（ハートのほかに）
// 1 人が同じ絵文字を押せるのは 1 回。もう一度押すと取り消し。数が 0 の絵文字は出さない
const REACTIONS_DEFAULT = ['🌿', '☕', '🎧', '🌙', '🌊', '✨'];
const reactionList = () => state.config?.reactions || REACTIONS_DEFAULT;
const pendingReacts = new Set(); // "id 絵文字"（送信中）
const reactPending = (id) => [...pendingReacts].some((k) => k.startsWith(`${id} `));
const sameReacts = (a, b) => JSON.stringify(a.reactions || {}) === JSON.stringify(b.reactions || {}) && String(a.myReactions || []) === String(b.myReactions || []);

// 「きらり＋」のアイコン（絵文字を選ぶボタン）
function addFaceSvg() {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'react-add-icon');
  s.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of [
    ['path', { d: 'M10 5l1.9 5.1L17 12l-5.1 1.9L10 19l-1.9-5.1L3 12l5.1-1.9z', 'stroke-linejoin': 'round' }],
    ['path', { d: 'M19 2.5v6M16 5.5h6' }],
  ]) {
    const n = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    s.append(n);
  }
  return s;
}

function reactionBar(m) {
  const box = el('span', 'reacts');
  box.dataset.reactId = m.id;
  paintReacts(box, m);
  return box;
}

function paintReacts(box, m) {
  const counts = m.reactions || {};
  const mine = new Set(m.myReactions || []);
  const kids = [];
  for (const e of reactionList()) {
    const n = counts[e] || 0;
    if (!n) continue;
    const b = el('button', 'react');
    b.type = 'button';
    b.dataset.emoji = e;
    b.setAttribute('aria-pressed', String(mine.has(e)));
    b.setAttribute('aria-label', `${e} ${n}`);
    b.append(el('span', 'react-e', e), el('span', 'react-n', String(n)));
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      toggleReact(box.dataset.reactId, e, b);
    });
    kids.push(b);
  }
  const add = el('button', 'react-add');
  add.type = 'button';
  add.title = t('react');
  add.setAttribute('aria-label', t('react'));
  add.setAttribute('aria-haspopup', 'true');
  add.append(addFaceSvg());
  add.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (pickerFor === box.dataset.reactId && !picker.hidden) closePicker();
    else openPicker(box.dataset.reactId, add);
  });
  kids.push(add);
  box.replaceChildren(...kids);
}

function refreshReacts(id) {
  const m = byId(id);
  if (!m) return;
  for (const box of document.querySelectorAll(`[data-react-id="${id}"]`)) paintReacts(box, m);
}

// 絵文字を選ぶ小さな窓（画面に 1 つだけ。押したボタンのそばに出す）
const picker = el('div', 'react-picker');
picker.hidden = true;
picker.setAttribute('role', 'menu');
document.body.append(picker);
let pickerFor = null;
function openPicker(id, anchor) {
  const m = byId(id);
  if (!m) return;
  pickerFor = id;
  const mine = new Set(m.myReactions || []);
  picker.replaceChildren(
    ...reactionList().map((e) => {
      const b = el('button', 'pick', e);
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.setAttribute('aria-pressed', String(mine.has(e)));
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const r = b.getBoundingClientRect();
        closePicker();
        toggleReact(id, e, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
      });
      return b;
    }),
  );
  picker.hidden = false;
  const a = anchor.getBoundingClientRect();
  const w = picker.offsetWidth;
  const h = picker.offsetHeight;
  const left = Math.min(Math.max(8, a.left + a.width / 2 - w / 2), innerWidth - w - 8);
  const top = a.top - h - 8 >= 8 ? a.top - h - 8 : Math.min(a.bottom + 8, innerHeight - h - 8);
  picker.style.left = `${left}px`;
  picker.style.top = `${top}px`;
  picker.querySelector('.pick')?.focus({ preventScroll: true });
}
function closePicker() {
  pickerFor = null;
  picker.hidden = true;
}
document.addEventListener('pointerdown', (e) => {
  if (!picker.hidden && !picker.contains(e.target) && !e.target.closest('.react-add')) closePicker();
});
document.addEventListener(
  'keydown',
  (e) => {
    if (e.key === 'Escape' && !picker.hidden) {
      e.stopPropagation();
      closePicker();
    }
  },
  true,
);
addEventListener('resize', closePicker);
addEventListener('scroll', closePicker, true);

// 絵文字をひらひら舞い上がらせる（ハートと同じ動き）
function burstEmoji(origin, emoji, { count = 7, size = 24, spread = 40, height = 160 } = {}) {
  let x;
  let y;
  if (origin instanceof Element) {
    const r = origin.getBoundingClientRect();
    x = r.left + r.width / 2;
    y = r.top + r.height / 2;
  } else {
    ({ x, y } = origin);
  }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const calm = reduce ? 0.5 : 1;
  const n = reduce ? Math.min(count, 3) : count;
  for (let i = 0; i < n; i++) {
    const s = el('span', 'fly fly-emoji', emoji);
    const st = s.style;
    st.setProperty('--x', `${x}px`);
    st.setProperty('--y', `${y}px`);
    st.setProperty('--s', `${size * (0.6 + Math.random() * 0.7)}px`);
    st.setProperty('--dx', `${(Math.random() * 2 - 1) * spread * calm}px`);
    // 画面のいちばん上にあるボタン（スマホのビューアなど）からは、上ではなく下へ舞わせる
    st.setProperty('--h', `${(y < 160 ? -1 : 1) * height * calm * (0.65 + Math.random() * 0.7)}px`);
    st.setProperty('--r', reduce ? '0deg' : `${(Math.random() * 2 - 1) * 30}deg`);
    st.setProperty('--d', `${1.2 + Math.random() * 1}s`);
    st.animationDelay = `${i === 0 ? 0 : Math.random() * 0.35}s`;
    s.addEventListener('animationend', () => s.remove());
    $('#hearts').append(s);
  }
}

async function toggleReact(id, emoji, origin) {
  const m = byId(id);
  const key = `${id} ${emoji}`;
  if (!m || pendingReacts.has(key)) return;
  const mine = new Set(m.myReactions || []);
  const on = !mine.has(emoji);
  if (on && origin) burstEmoji(origin, emoji);
  const counts = { ...(m.reactions || {}) };
  counts[emoji] = Math.max(0, (counts[emoji] || 0) + (on ? 1 : -1));
  if (!counts[emoji]) delete counts[emoji];
  if (on) mine.add(emoji);
  else mine.delete(emoji);
  m.reactions = counts;
  m.myReactions = reactionList().filter((e) => mine.has(e));
  pendingReacts.add(key);
  refreshReacts(id);

  const r = await api(`/api/images/${id}/react`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Voter': state.voter },
    body: JSON.stringify({ emoji, on }),
  });
  pendingReacts.delete(key);
  const now = byId(id);
  if (r.ok && now) {
    now.reactions = r.data.reactions;
    now.myReactions = r.data.myReactions;
    refreshReacts(id);
  } else if (!r.ok) {
    if (r.status !== 404) toast(t('reactFail'));
    loadImages();
  }
}

// 他の人のリアクション（増えた絵文字を、見えているところから小さく出す）
function onRemoteReact({ id, reactions, myReactions }) {
  const m = byId(id);
  if (!m || reactPending(id)) return;
  const before = m.reactions || {};
  const grown = Object.keys(reactions || {}).filter((e) => (reactions[e] || 0) > (before[e] || 0));
  m.reactions = reactions || {};
  if (myReactions) m.myReactions = myReactions;
  refreshReacts(id);
  for (const e of grown) {
    for (const b of document.querySelectorAll(`[data-react-id="${id}"] .react[data-emoji="${e}"]`)) {
      const r = b.getBoundingClientRect();
      if (r.width && r.bottom > 0 && r.top < innerHeight) burstEmoji(b, e, { count: 3, size: 16, height: 110, spread: 24 });
    }
  }
}

// ------------------------------------------------------------ 連打ボタン（🎉）
// 押すたびに紙吹雪。速く連打するほど量が増え、「×12」のようにコンボが出る
// 数に入るのは 1 人 1 枚につき cheerMax 回まで（それ以上はアニメーションだけ）
const CHEER_PARTS = ['🎉', '✨', '🎊', '💫', '🌟', '🎶', '🌿', '🌙'];
const cheerMax = () => state.config?.cheerMax ?? 50;
const cheerQueue = new Map(); // id -> まだ送っていない回数
let cheerTimer = null;
let combo = { id: null, n: 0, at: 0 };

function cheerButton(m) {
  const b = el('button', 'cheer');
  b.type = 'button';
  b.dataset.cheerId = m.id;
  b.append(el('span', 'cheer-e', '🎉'), el('span', 'cheer-n'));
  paintCheer(b, m);
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    cheer(b.dataset.cheerId, b);
  });
  return b;
}

function paintCheer(b, m) {
  const n = m.cheers || 0;
  b.querySelector('.cheer-n').textContent = n;
  b.title = t('cheer');
  b.setAttribute('aria-label', `${t('cheer')} ${n}`);
  b.classList.toggle('mine', (m.myCheers || 0) > 0);
}

function refreshCheers(id) {
  const m = byId(id);
  if (!m) return;
  for (const b of document.querySelectorAll(`[data-cheer-id="${id}"]`)) paintCheer(b, m);
}

function cheer(id, origin) {
  const m = byId(id);
  if (!m) return;
  const now = Date.now();
  combo = combo.id === id && now - combo.at < 700 ? { id, n: combo.n + 1, at: now } : { id, n: 1, at: now };
  cheerBurst(origin, combo.n);
  origin.classList.remove('pop');
  void origin.offsetWidth; // アニメーションを最初から再生し直す
  origin.classList.add('pop');
  if ((m.myCheers || 0) < cheerMax()) {
    m.myCheers = (m.myCheers || 0) + 1;
    m.cheers = (m.cheers || 0) + 1;
    cheerQueue.set(id, (cheerQueue.get(id) || 0) + 1);
    refreshCheers(id);
    clearTimeout(cheerTimer);
    cheerTimer = setTimeout(sendCheers, 600);
  }
}

// 連打が止まってから、まとめて送る
async function sendCheers() {
  const batch = [...cheerQueue];
  cheerQueue.clear();
  for (const [id, n] of batch) {
    const r = await api(`/api/images/${id}/cheer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Voter': state.voter },
      body: JSON.stringify({ n }),
    });
    const m = byId(id);
    if (!m || cheerQueue.has(id)) continue;
    if (r.ok) {
      m.cheers = r.data.cheers;
      m.myCheers = r.data.myCheers;
      refreshCheers(id);
    } else if (r.status !== 404) loadImages();
  }
}

// コンボが続くほど、たくさん・大きく・高く。10 回ごとに大きな輪
function cheerBurst(origin, n) {
  const r = origin.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const level = Math.min(n, 30);
  // 画面に舞っている数が多すぎると重くなるので、上限を超えた分は出さない
  const count = Math.min(3 + Math.floor(level / 2), Math.max(0, 240 - $('#hearts').childElementCount));
  for (let i = 0; i < count; i++) {
    const e = CHEER_PARTS[Math.floor(Math.random() * CHEER_PARTS.length)];
    burstEmoji({ x, y }, e, { count: 1, size: 18 + level * 0.6, spread: 30 + level * 4, height: 120 + level * 8 });
  }
  if (n >= 2) {
    const c = el('span', 'combo', `×${n}`);
    c.style.setProperty('--x', `${x}px`);
    c.style.setProperty('--y', `${y < 160 ? y + 70 : y - 26}px`);
    c.style.setProperty('--k', String(1 + Math.min(n, 40) / 40));
    c.addEventListener('animationend', () => c.remove());
    $('#hearts').append(c);
  }
  if (n % 10 === 0) {
    const ring = el('span', 'cheer-ring');
    ring.style.setProperty('--x', `${x}px`);
    ring.style.setProperty('--y', `${y}px`);
    ring.addEventListener('animationend', () => ring.remove());
    $('#hearts').append(ring);
    for (let i = 0; i < 16; i++) burstEmoji({ x, y }, CHEER_PARTS[i % CHEER_PARTS.length], { count: 1, size: 30, spread: 160, height: 260 });
  }
}

// 他の人の連打（増えた分だけ、見えているボタンから小さく出す）
function onRemoteCheer({ id, cheers }) {
  const m = byId(id);
  if (!m || cheerQueue.has(id) || (m.cheers || 0) >= cheers) return;
  const more = cheers - (m.cheers || 0);
  m.cheers = cheers;
  refreshCheers(id);
  for (const b of document.querySelectorAll(`[data-cheer-id="${id}"]`)) {
    const r = b.getBoundingClientRect();
    if (!r.width || r.bottom < 0 || r.top > innerHeight) continue;
    for (let i = 0; i < Math.min(more, 6); i++) {
      burstEmoji(b, CHEER_PARTS[Math.floor(Math.random() * CHEER_PARTS.length)], { count: 1, size: 16, spread: 26, height: 110 });
    }
  }
}

// ------------------------------------------------------------ 「これでいいですか？」と情報の編集
const infoDlg = $('#infoDlg');
let info = { mode: null, files: [], captions: [], titles: [], urls: [], id: null };

// 1 枚ごとの行: 左にプレビュー、右に仮タイトル（日本語・フランス語。あとで「編集」で直せる）とキャプション
function titleInput(i, lang) {
  const inp = el('input');
  inp.type = 'text';
  inp.lang = lang;
  inp.maxLength = 120;
  inp.autocomplete = 'off';
  inp.placeholder = t(lang === 'ja' ? 'titleJaPh' : 'titleFrPh');
  inp.value = info.titles[i][lang];
  inp.addEventListener('input', () => (info.titles[i][lang] = inp.value));
  return inp;
}
function captionField(i) {
  const box = el('div', 'pv-fields');
  info.titles[i] ||= { ja: '', fr: '' };
  box.append(bi(el('span', 'pv-label'), 'tempTitle'), titleInput(i, 'ja'), titleInput(i, 'fr'));
  box.append(bi(el('span', 'pv-label'), 'legendL'));
  const ta = el('textarea');
  ta.rows = 3;
  ta.maxLength = 600;
  ta.placeholder = t('captionPh');
  ta.value = info.captions[i] || '';
  ta.addEventListener('input', () => (info.captions[i] = ta.value));
  box.append(ta);
  return box;
}

// オーサーだけ：作者の名前とルームも直せる
function adminFields() {
  const name = el('input');
  name.type = 'text';
  name.maxLength = 40;
  name.autocomplete = 'off';
  name.value = info.author;
  name.addEventListener('input', () => (info.author = name.value));
  const room = el('select');
  for (const r of state.config.rooms) {
    const o = el('option', null, pair('room', r).join(' / '));
    o.value = r;
    room.append(o);
  }
  room.value = info.room;
  room.addEventListener('change', () => (info.room = room.value));
  return [bi(el('span', 'pv-label'), 'authorL'), name, bi(el('span', 'pv-label'), 'roomL'), room];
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
    const fields = captionField(0);
    if (state.me.admin) fields.prepend(...adminFields());
    li.append(pv, fields);
    ul.replaceChildren(li);
    return;
  }
  bi($('#infoTitle'), 'confirmCount', info.files.length);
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
        info.captions.splice(i, 1);
        info.titles.splice(i, 1);
        if (!info.files.length) infoDlg.close();
        else renderPreviews();
      });
      pv.append(x);
      pv.title = `${f.name} (${fmtSize(f.size)})`;
      li.append(pv, captionField(i));
      return li;
    }),
  );
}

function openUploadDialog(files) {
  if (!myName()) return askName(); // 名前がまだなら先に聞く
  if (infoDlg.open) {
    if (info.mode === 'upload') {
      info.files.push(...files); // 確認中に追加で貼り付け・ドロップされた分
      info.captions.push(...files.map(() => ''));
      info.titles.push(...files.map(() => ({ ja: '', fr: '' })));
      renderPreviews();
    }
    return;
  }
  info = { mode: 'upload', files: [...files], captions: files.map(() => ''), titles: files.map(() => ({ ja: '', fr: '' })), urls: [], id: null };
  bi($('#infoOk'), 'yesUpload');
  renderPreviews();
  infoDlg.showModal();
}

function openEditDialog(m) {
  if (infoDlg.open) return;
  const first = (m.ideas || []).find((x) => x.initial);
  info = { mode: 'edit', files: [], captions: [m.caption || ''], titles: [{ ja: first?.ja || '', fr: first?.fr || '' }], urls: [], id: m.id, author: m.author || '', room: m.room };
  bi($('#infoTitle'), 'edit');
  bi($('#infoOk'), 'save');
  renderPreviews();
  infoDlg.showModal();
}

infoDlg.addEventListener('close', () => {
  for (const u of info.urls) URL.revokeObjectURL(u);
  info = { mode: null, files: [], captions: [], titles: [], urls: [], id: null };
  $('#previews').replaceChildren();
});
$('#infoCancel').addEventListener('click', () => infoDlg.close());

$('#infoForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const captions = info.captions.map((c) => c.trim());
  const titles = info.titles.map((x) => ({ titleJa: (x?.ja || '').trim(), titleFr: (x?.fr || '').trim() }));
  // 仮タイトルが日本語・フランス語のどちらもないなら「いいですか？」
  const none = titles.filter((x) => !x.titleJa && !x.titleFr);
  if (none.length) {
    const msg = titles.length === 1 ? pair('noTitle') : pair('noTitleMany', none.length);
    if (!confirm(msg.join('\n'))) return;
  }
  // 仮タイトルが日本語・フランス語の片方だけなら「このままでいいですか？」
  const oneLang = titles.filter((x) => Boolean(x.titleJa) !== Boolean(x.titleFr));
  if (oneLang.length) {
    const msg = titles.length === 1 ? pair(oneLang[0].titleJa ? 'noFr' : 'noJa') : pair('oneLangMany', oneLang.length);
    if (!confirm(msg.join('\n'))) return;
  }
  if (info.mode === 'upload') {
    const files = info.files;
    infoDlg.close();
    enqueue(files.map((file, i) => ({ file, caption: captions[i], ...titles[i] })), { author: myName() });
    return;
  }
  if (info.mode === 'edit') {
    const id = info.id;
    const headers = { 'Content-Type': 'application/json' };
    if (state.keys[id]) headers['X-Delete-Key'] = state.keys[id].key;
    $('#infoOk').disabled = true;
    const body = { caption: captions[0], ...titles[0] };
    if (state.me.admin) Object.assign(body, { author: (info.author || '').trim(), room: info.room });
    const r = await api(`/api/images/${id}`, { method: 'PATCH', headers, body: JSON.stringify(body) });
    $('#infoOk').disabled = false;
    if (!r.ok) return toast(r.status === 403 ? errText('forbidden') : t('saveFail'));
    infoDlg.close();
    if (r.data.image.room !== state.room) {
      // ほかのルームにうつした：このルームからは消える
      closeViewer();
      await loadImages();
      return toast(pair('movedRoom', r.data.image.room).join(' / '));
    }
    applyServerImage(r.data.image);
    toast(t('saved'));
  }
});

// サーバーから返った最新の画像情報を画面に反映
function applyServerImage(img) {
  const m = byId(img.id);
  if (!m) return;
  Object.assign(m, img, pendingLikes.get(img.id) || {});
  replaceCard(m);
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

// entries: [{ file, caption, titleJa, titleFr }]、fields: 全部に共通（名前）
function enqueue(entries, fields) {
  for (const { file: f, caption, titleJa, titleFr } of entries) {
    const row = el('li', 'q');
    const status = el('span', 'q-status');
    const bar = el('progress');
    bar.max = 1;
    bar.value = 0;
    row.append(el('span', 'q-name', f.name), status, bar);
    $('#queue').prepend(row);
    const item = { file: f, fields: { ...fields, caption, titleJa, titleFr }, row, status, bar };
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
    fd.append('caption', item.fields.caption || '');
    fd.append('titleJa', item.fields.titleJa || '');
    fd.append('titleFr', item.fields.titleFr || '');
    fd.append('file', item.file, item.file.name);
    xhr.open('POST', `/api/rooms/${encodeURIComponent(state.room)}/upload`);
    xhr.setRequestHeader('X-Voter', state.voter); // 自分の写真にイイネできないようにするため
    if (myName()) xhr.setRequestHeader('X-Name', encodeURIComponent(myName()));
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
}

// ------------------------------------------------------------ ビューア（画像・タイトル・キャプション）
const viewer = $('#viewer');
const roomPath = () => `${BASE}/r/${encodeURIComponent(state.room)}`;

function openViewer(id, push = true) {
  if (!byId(id)) return;
  if (push) history.pushState({ id }, '', `${roomPath()}/i/${id}`);
  showViewer(id);
  // はじめて開いたときだけ、スワイプで移れることを知らせる（写真が 2 枚以上のとき）
  if (visibleImages().length > 1 && !localStorage.getItem('inalco.swipeHint')) {
    localStorage.setItem('inalco.swipeHint', '1');
    setTimeout(() => toast(t('swipeHint')), 600);
  }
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
  $('#vDelete').hidden = !canEdit(m);
  $('#vLike').dataset.likeId = m.id;
  paintLike($('#vLike'), m);
  $('#vCheer').dataset.cheerId = m.id;
  paintCheer($('#vCheer'), m);
  $('#vReacts').dataset.reactId = m.id;
  paintReacts($('#vReacts'), m);
  paintStrip();
  if (changed) {
    $('.v-panel').scrollTop = 0;
    $('.v-body').scrollTop = 0;
    $('#vStage').scrollTop = 0;
    $('#vCartel').scrollTop = 0;
    $('#tJa').value = '';
    $('#tFr').value = '';
    ideaEdit = null;
  }
  renderPanel(m);
  fitWork();
}

// ------------------------------------------------------------ 額縁の大きさ
// 壁（ステージ）の中に、額縁と、その真下の作品ラベルが収まるように、写真の大きさを決める。
// 広い画面では額縁の右にイイネなどのボタンと「前へ・次へ」の場所をとり、せまい画面では写真の上に重ねる
const STACKED = matchMedia('(max-width: 820px) and (orientation: portrait), (max-width: 560px)'); // 上に壁、下にアイデア（全体をスクロール）
const SHORT = matchMedia('(orientation: landscape) and (max-height: 560px)'); // 横向きのスマホ（壁をスクロール）
const HOVER = matchMedia('(hover: hover) and (pointer: fine)'); // 「前へ・次へ」の矢印が出る
function fitWork() {
  if (viewer.hidden) return;
  const m = byId(state.viewerId);
  if (!m) return;
  const stage = $('#vStage');
  const hang = $('#vHang');
  const work = $('#vWork');
  const img = $('#vImg');
  const side = $('.v-side');
  const cartel = $('#vCartel');
  const hasCaption = !$('#vLegend').hidden;
  const px = (node, ...keys) => {
    const cs = getComputedStyle(node);
    return keys.reduce((a, k) => a + (parseFloat(cs[k]) || 0), 0);
  };
  const roomy = stage.clientWidth >= 760; // 額縁の左右に、ボタンと矢印の場所をとる
  stage.classList.toggle('roomy', roomy);
  const stageW = stage.clientWidth - px(stage, 'paddingLeft', 'paddingRight');
  const stageH = stage.clientHeight - px(stage, 'paddingTop', 'paddingBottom');
  // ボタンや矢印は、写真には重ねない。額縁の右に場所がなければ、額縁の下に横一列で並べる
  let row = false;
  let rowH = 0;
  let extra = 0;
  // 額縁の大きさ → ラベルの幅 → ラベルの高さ → 額縁の大きさ… と、落ち着くまで（多くて 5 回）計算し直す
  for (let pass = 0; pass < 5; pass++) {
    const usedCartelH = cartel.offsetHeight;
    const usedRowH = rowH;
    work.classList.toggle('row', row);
    hang.style.paddingRight = roomy && extra ? `${64 + extra}px` : '';
    const availW = Math.max(120, stageW - px(hang, 'paddingLeft', 'paddingRight'));
    // 額縁の下のボタンの列。スマホ（壁やページがスクロールする）では 1 行分だけ空ける（2 行目からはスクロールで）
    const scrolls = STACKED.matches || SHORT.matches;
    const below = row ? (scrolls ? Math.min(rowH, 66) : rowH) + 10 : 0;
    let availH;
    if (STACKED.matches) availH = $('.v-body').clientHeight * 0.64 - below; // 下のラベルとアイデアはスクロールで
    else if (SHORT.matches) availH = stageH - 40 - below; // ラベルの頭が少し見えるように
    else availH = stageH - usedCartelH - px(hang, 'rowGap') - below;
    availH = Math.max(140, availH);
    let w;
    let h;
    if (m.hasPreview) {
      const fx = px(img, 'borderLeftWidth', 'borderRightWidth', 'paddingLeft', 'paddingRight');
      const fy = px(img, 'borderTopWidth', 'borderBottomWidth', 'paddingTop', 'paddingBottom');
      const nw = m.width || img.naturalWidth || 4;
      const nh = m.height || img.naturalHeight || 3;
      // 小さい写真も、壁があきすぎないように 1.5 倍までは大きくする
      const k = Math.min((availW - fx) / nw, (availH - fy) / nh, 1.5);
      w = Math.round(nw * k + fx);
      h = Math.round(nh * k + fy);
    } else {
      w = h = Math.round(Math.min(availW, availH, 320));
    }
    work.style.width = `${w}px`;
    work.style.height = `${h}px`;
    // ラベルの幅は額縁に合わせる（せますぎず、広すぎず）。スマホのたて向きは画面いっぱい
    const cw = STACKED.matches ? 0 : Math.round(Math.min(Math.max(w, 440), 620, availW));
    cartel.style.width = cw ? `${cw}px` : '';
    // 幅があれば、解説を右の列に置いて、ラベルを低くする（そのぶん写真を大きく）
    cartel.classList.toggle('wide', hasCaption && (cw || cartel.clientWidth) >= 420);
    let changed = false;
    if (row) {
      // 額縁の下に横一列。せまい写真でも、列は 560px までは広げて、なるべく 1 行に収める
      const rw = Math.round(Math.min(stageW, Math.max(w, 560)));
      work.style.setProperty('--row-w', `${rw}px`);
      side.style.maxHeight = '';
      rowH = side.offsetHeight;
      work.style.setProperty('--row-h', `${rowH}px`);
      work.style.marginBottom = `${rowH + 10}px`;
    } else {
      work.style.marginBottom = '';
      // 額縁の右にたてに並べる。列の高さは、壁の上の端から額縁の下の端まで（入りきらなければ、となりの列へ）
      const top = work.getBoundingClientRect().top - stage.getBoundingClientRect().top;
      side.style.maxHeight = `${Math.max(132, Math.round(top + h - 10))}px`;
      const box = side.getBoundingClientRect();
      let sideW = 50;
      for (const c of side.querySelectorAll('button')) sideW = Math.max(sideW, Math.round(c.getBoundingClientRect().right - box.left));
      work.style.setProperty('--side-w', `${sideW}px`);
      if (roomy && !extra && sideW > 54) {
        extra = sideW - 50; // 列が 2 列以上なら、右の場所を広げる
        changed = true;
      } else if (!roomy && (stageW - w) / 2 < 12 + sideW + 4) {
        row = true; // 額縁の右にボタンと矢印の場所がない
        changed = true;
      }
    }
    if (!changed && Math.abs(cartel.offsetHeight - usedCartelH) < 2 && Math.abs(rowH - usedRowH) < 2) break;
  }
}
if ('ResizeObserver' in window) {
  const ro = new ResizeObserver(() => fitWork());
  ro.observe($('#vStage'));
  ro.observe($('#vCartel'));
}
// 絵文字が増えるとボタンの列が長くなるので、そのたびに合わせ直す
new MutationObserver(() => fitWork()).observe($('#vReacts'), { childList: true, subtree: true });
window.addEventListener('resize', fitWork);
$('#vImg').addEventListener('load', fitWork);

function renderPanel(m) {
  $('#vName').textContent = titleText(m) || t('untitled');
  $('#vNo').textContent = workNo(m);
  // 作品プレート
  $('#vPlaque').replaceChildren(plaqueTitle(m, el('p', 'p-title')));
  $('#vAuthor').textContent = authorLabel(m.author);
  $('#vCaption').textContent = m.caption || '';
  $('#vLegend').hidden = !m.caption;
  paintWhen($('#vWhen'), m);
  renderIdeas(m);
  // 仮タイトル・キャプションは、投稿した人（とオーサー）だけ
  $('#vEdit').hidden = !canEdit(m);
}

$('#vEdit').addEventListener('click', () => {
  const m = byId(state.viewerId);
  if (m) openEditDialog(m);
});

// タイトル案: みんなが出し、いいと思う案に +1。票がいちばん多い案がタイトル（同じ票なら先に出た案）
function topIdeaOf(m) {
  let best = null;
  for (const x of m.ideas || []) if (!best || x.votes > best.votes) best = x;
  return best;
}


// 直している案（{ imageId, ideaId, ja, fr }）。直しているあいだは一覧を描き直さない（入力が消えないように）
let ideaEdit = null;
const canFixIdea = (m, x) => x.own || state.me.admin || (x.initial && Boolean(state.keys[m.id]));

function ideaEditor(m, x) {
  const f = el('form', 'idea-edit');
  const input = (lang) => {
    const inp = el('input');
    inp.type = 'text';
    inp.lang = lang;
    inp.maxLength = 120;
    inp.autocomplete = 'off';
    inp.placeholder = t(lang === 'ja' ? 'titleJaPh' : 'titleFrPh');
    inp.value = ideaEdit[lang];
    inp.addEventListener('input', () => (ideaEdit[lang] = inp.value));
    return inp;
  };
  const ja = input('ja');
  const fr = input('fr');
  let by = null;
  if (state.me.admin) {
    by = el('input', 'idea-by-input');
    by.type = 'text';
    by.maxLength = 40;
    by.autocomplete = 'off';
    by.placeholder = pair('ideaByL').join(' / ');
    by.title = by.placeholder;
    by.value = ideaEdit.by ?? x.by ?? '';
    by.addEventListener('input', () => (ideaEdit.by = by.value));
  }
  const row = el('div', 'idea-edit-actions');
  const cancel = bi(el('button', 'btn small'), 'cancel');
  cancel.type = 'button';
  cancel.addEventListener('click', () => closeIdeaEdit(m.id));
  const save = bi(el('button', 'btn small primary'), 'save');
  save.type = 'submit';
  row.append(cancel, save);
  f.append(ja, fr);
  if (by) f.append(by);
  f.append(row);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const a = ja.value.trim();
    const b = fr.value.trim();
    if (!a && !b) return toast(errText('empty')); // アイデアは日本語・フランス語のどちらか一方だけでもいい
    save.disabled = true;
    const r = await api(`/api/images/${m.id}/ideas/${x.id}`, { method: 'PATCH', headers: ideaHeaders(m.id), body: JSON.stringify(by ? { ja: a, fr: b, by: by.value.trim() } : { ja: a, fr: b }) });
    save.disabled = false;
    if (!r.ok) return ideaError(r);
    ideaEdit = null;
    applyServerImage(r.data.image);
  });
  f.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      closeIdeaEdit(m.id);
    }
  });
  return f;
}
function closeIdeaEdit(id) {
  ideaEdit = null;
  const m = byId(id);
  if (m && state.viewerId === id) renderIdeas(m);
}

function renderIdeas(m) {
  const list = $('#vIdeas');
  if (ideaEdit && ideaEdit.imageId === m.id && list.querySelector('.idea-editing')) return;
  const ideas = m.ideas || [];
  if (!ideas.length) return list.replaceChildren(bi(el('li', 'idea-empty'), 'noIdeas'));
  const top = topIdeaOf(m);
  list.replaceChildren(
    ...ideas.map((x, n) => {
      const li = el('li', x === top ? 'idea top' : 'idea');
      // 番号（「3 番に +1」と話しやすいように。出た順）
      li.append(el('span', 'idea-no', String(n + 1)));
      if (ideaEdit && ideaEdit.imageId === m.id && ideaEdit.ideaId === x.id) {
        li.classList.add('idea-editing');
        const f = ideaEditor(m, x);
        li.append(f);
        queueMicrotask(() => f.querySelector('input')?.focus());
        return li;
      }
      const text = el('div', 'idea-text');
      if (x.ja) text.append(el('span', 'i-ja', x.ja));
      if (x.fr) text.append(el('span', 'i-fr', x.fr));
      const meta = el('div', 'idea-meta');
      if (x === top) meta.append(bi(el('span', 'idea-tag now'), 'nowTitle'));
      if (x.initial) meta.append(bi(el('span', 'idea-tag'), 'tempTitle'));
      if (x.by) meta.append(el('span', 'idea-by', x.by));
      if (meta.childElementCount) text.append(meta);
      const v = el('button', 'idea-vote');
      v.type = 'button';
      v.title = t('vote');
      v.setAttribute('aria-pressed', String(Boolean(x.voted)));
      v.setAttribute('aria-label', `${t('vote')} ${x.votes}`);
      v.append(el('span', 'iv-plus', '+1'), el('span', 'iv-n', String(x.votes)));
      if (x.own) {
        // 自分の案には +1 できない
        v.classList.add('own');
        v.title = t('ownIdea');
        v.setAttribute('aria-disabled', 'true');
        v.addEventListener('click', () => toast(t('ownIdea')));
      } else v.addEventListener('click', () => voteIdea(m.id, x.id, !x.voted, v));
      li.append(text, v);
      if (canFixIdea(m, x)) {
        const fix = el('button', 'idea-fix', '✎');
        fix.type = 'button';
        fix.title = t('editIdea');
        fix.setAttribute('aria-label', t('editIdea'));
        fix.addEventListener('click', () => {
          ideaEdit = { imageId: m.id, ideaId: x.id, ja: x.ja || '', fr: x.fr || '' };
          renderIdeas(m);
        });
        li.append(fix);
      }
      if (canFixIdea(m, x)) {
        const d = el('button', 'idea-del', '✕');
        d.type = 'button';
        d.title = t('delIdea');
        d.setAttribute('aria-label', t('delIdea'));
        d.addEventListener('click', () => deleteIdea(m.id, x.id));
        li.append(d);
      }
      return li;
    }),
  );
}

const ideaHeaders = (id) => {
  const h = { 'Content-Type': 'application/json', 'X-Voter': state.voter };
  if (state.keys[id]) h['X-Delete-Key'] = state.keys[id].key;
  return h;
};
const ideaError = (r) => toast(r.data?.error && I18N.err[r.data.error] ? errText(r.data.error) : t('ideaFail'));

async function voteIdea(id, ideaId, on, btn) {
  btn.disabled = true;
  if (on) burstEmoji(btn, '✨', { count: 5, size: 16, spread: 40, height: 120 });
  const r = await api(`/api/images/${id}/ideas/${ideaId}/vote`, { method: 'POST', headers: ideaHeaders(id), body: JSON.stringify({ on }) });
  btn.disabled = false;
  if (!r.ok) return ideaError(r);
  applyServerImage(r.data.image);
}

async function deleteIdea(id, ideaId) {
  if (!confirm(t('confirmDelIdea'))) return;
  const r = await api(`/api/images/${id}/ideas/${ideaId}`, { method: 'DELETE', headers: ideaHeaders(id) });
  if (!r.ok) return ideaError(r);
  applyServerImage(r.data.image);
}

$('#ideaForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = state.viewerId;
  if (!id) return;
  const ja = $('#tJa').value.trim();
  const fr = $('#tFr').value.trim();
  if (!ja && !fr) {
    $('#tJa').focus();
    return toast(errText('empty'));
  }
  const btn = $('#tSave');
  btn.disabled = true;
  const r = await api(`/api/images/${id}/ideas`, { method: 'POST', headers: ideaHeaders(id), body: JSON.stringify({ ja, fr, name: myName() }) });
  btn.disabled = false;
  if (!r.ok) return ideaError(r);
  if (state.viewerId === id) {
    $('#tJa').value = '';
    $('#tFr').value = '';
  }
  applyServerImage(r.data.image);
});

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
  goTo(next.id);
}
function goTo(id) {
  if (id === state.viewerId) return;
  history.replaceState({}, '', `${roomPath()}/i/${id}`);
  showViewer(id);
}

// 下の帯: このルームの写真を小さく並べる（ボードと同じ順）。今の写真に金の枠。押すとその写真へ
let stripKey = '';
function paintStrip() {
  const list = visibleImages();
  const i = list.findIndex((x) => x.id === state.viewerId);
  $('#vPrev').disabled = i <= 0;
  $('#vNext').disabled = i < 0 || i >= list.length - 1;
  $('#vPos').textContent = i < 0 ? '' : `${i + 1} / ${list.length}`;
  const box = $('#vThumbs');
  const key = list.map((x) => `${x.id}:${x.hasPreview ? 1 : 0}:${x.titleJa || ''}:${x.titleFr || ''}`).join('|');
  if (key !== stripKey) {
    stripKey = key;
    box.replaceChildren(
      ...list.map((x) => {
        const b = el('button', 'thumb');
        b.type = 'button';
        b.dataset.id = x.id;
        b.title = [workNo(x), titleText(x) || t('untitled'), x.author].filter(Boolean).join(' — ');
        b.setAttribute('aria-label', b.title);
        if (x.hasPreview) {
          const img = el('img');
          img.alt = '';
          img.loading = 'lazy';
          img.src = fileUrl(x.id, 'thumb');
          b.append(img);
        } else b.append(el('span', 't-ext', (x.ext || '?').toUpperCase()));
        b.append(el('span', 't-no', workNo(x).replace(/^No\.\s*/, '')));
        b.addEventListener('click', () => goTo(x.id));
        const li = el('li');
        li.append(b);
        return li;
      }),
    );
  }
  let cur = null;
  for (const b of box.querySelectorAll('.thumb')) {
    const on = b.dataset.id === state.viewerId;
    b.classList.toggle('cur', on);
    if (on) {
      b.setAttribute('aria-current', 'true');
      cur = b;
    } else b.removeAttribute('aria-current');
  }
  // 今の写真が帯のまん中に来るように（帯だけを横にスクロール）
  if (cur) {
    const left = cur.parentElement.offsetLeft - (box.clientWidth - cur.offsetWidth) / 2;
    box.scrollTo({ left: Math.max(0, left), behavior: viewer.hidden ? 'auto' : 'smooth' });
  }
}

$('#vClose').addEventListener('click', () => closeViewer());
$('#vPrev').addEventListener('click', () => step(-1));
$('#vNext').addEventListener('click', () => step(1));
// 壁の余白を押しても閉じない（閉じるのは ✕・Esc・ブラウザの「戻る」だけ）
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
$('#vCheer').addEventListener('click', (e) => cheer(e.currentTarget.dataset.cheerId, e.currentTarget));

// 画像をダブルクリック / ダブルタップでイイネ
let lastGesture = 0;
function likeByGesture(x, y) {
  const now = Date.now();
  if (now - lastGesture < 600) return; // タップとダブルクリックの二重発火を防ぐ
  lastGesture = now;
  if (!state.viewerId) return;
  const own = byId(state.viewerId);
  if (own && isOwnPhoto(own)) return toast(t('ownLike'));
  bigHeart(x, y);
  burstHearts({ x, y }, { count: 14, size: 28, spread: 90, height: 240 });
  toggleLike(state.viewerId, null, { force: true });
}
$('#vImg').addEventListener('dblclick', (e) => likeByGesture(e.clientX, e.clientY));

const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
document.addEventListener('keydown', (e) => {
  if (viewer.hidden || infoDlg.open || nameDlg.open || typing(e)) return;
  if (e.key === 'Escape') closeViewer();
  else if (e.key === 'ArrowLeft') step(-1);
  else if (e.key === 'ArrowRight') step(1);
});

// スマホ：写真をダブルタップ → イイネ（左右のスワイプは下の pointer で）
let touchX = null;
let touchY = 0;
let lastTap = { t: 0, x: 0, y: 0 };
const stage = $('#vStage');
stage.addEventListener('touchstart', (e) => {
  touchX = e.touches.length === 1 ? e.touches[0].clientX : null;
  touchY = e.touches.length === 1 ? e.touches[0].clientY : 0;
}, { passive: true });
stage.addEventListener('touchend', (e) => {
  if (touchX == null) return;
  const touch = e.changedTouches[0];
  const dx = touch.clientX - touchX;
  const dy = touch.clientY - touchY;
  touchX = null;
  if (Math.abs(dx) > 12 || Math.abs(dy) > 12) return;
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

// 左右にスワイプ（指・ペン・マウスのドラッグ）→ 前・次の写真。写真は指について動き、離すとすべって入れかわる
const hang = $('#vHang');
let drag = null;
let dragged = false;
const neighbor = (d) => {
  const list = visibleImages();
  const i = list.findIndex((x) => x.id === state.viewerId);
  return i < 0 ? null : list[i + d] || null;
};
function settleHang(fromX) {
  hang.style.transition = 'none';
  hang.style.transform = fromX ? `translateX(${fromX}px)` : '';
  if (fromX) hang.style.opacity = '0';
  requestAnimationFrame(() => {
    hang.style.transition = 'transform .22s ease-out, opacity .22s ease-out';
    hang.style.transform = '';
    hang.style.opacity = '';
  });
}
stage.addEventListener('pointerdown', (e) => {
  if (viewer.hidden || !e.isPrimary || e.button !== 0) return;
  if (e.target.closest('button, a, input, textarea, select, .react-picker')) return;
  if (e.pointerType === 'mouse' && e.target.closest('.cartel')) return; // マウスではラベルの文字を選べるように
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, on: false };
});
stage.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  if (!drag.on) {
    if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) drag = null; // たてのスクロール
    if (!drag || Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    drag.on = true;
    try {
      stage.setPointerCapture(e.pointerId);
    } catch {}
    hang.style.transition = 'none';
  }
  // 先に写真がないほうへは、重く少しだけ動く
  drag.dx = neighbor(dx < 0 ? 1 : -1) ? dx : dx / 4;
  hang.style.transform = `translateX(${drag.dx}px)`;
  hang.style.opacity = String(1 - Math.min(Math.abs(drag.dx) / 700, 0.35));
});
function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null;
  if (!d.on) return;
  dragged = true;
  setTimeout(() => (dragged = false), 0);
  const dir = d.dx < 0 ? 1 : -1;
  const w = stage.clientWidth;
  const go = e.type === 'pointerup' && Math.abs(d.dx) > Math.min(80, w * 0.15) && neighbor(dir);
  if (!go) return settleHang(0);
  hang.style.transition = 'transform .16s ease-in, opacity .16s ease-in';
  hang.style.transform = `translateX(${-dir * w * 0.5}px)`;
  hang.style.opacity = '0';
  setTimeout(() => {
    step(dir);
    settleHang(dir * w * 0.35);
  }, 160);
}
stage.addEventListener('pointerup', endDrag);
stage.addEventListener('pointercancel', endDrag);
// ドラッグのあとのクリックは、ボタンなどに届けない
stage.addEventListener('click', (e) => {
  if (dragged) {
    e.stopPropagation();
    e.preventDefault();
  }
}, true);
// トラックパッドの 2 本指の横スワイプでも移る（勢いで 2 枚とばないように、止まるまで待つ）
let wheelAcc = 0;
let wheelLock = 0;
let wheelTimer;
stage.addEventListener('wheel', (e) => {
  if (viewer.hidden || Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.2) return;
  e.preventDefault(); // ブラウザの「戻る」にならないように
  const now = Date.now();
  if (now < wheelLock) {
    wheelLock = now + 250;
    return;
  }
  wheelAcc += e.deltaX;
  clearTimeout(wheelTimer);
  wheelTimer = setTimeout(() => (wheelAcc = 0), 220);
  if (Math.abs(wheelAcc) < 110) return;
  const dir = wheelAcc > 0 ? 1 : -1;
  wheelAcc = 0;
  wheelLock = now + 450;
  if (!neighbor(dir)) return;
  step(dir);
  settleHang(dir * stage.clientWidth * 0.3);
}, { passive: false });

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
    const es = new EventSource(`/api/rooms/${encodeURIComponent(state.room)}/events?v=${encodeURIComponent(state.voter)}&n=${encodeURIComponent(myName())}`);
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
    es.addEventListener('cheer', (e) => {
      alive();
      try {
        onRemoteCheer(JSON.parse(e.data));
      } catch {}
    });
    es.addEventListener('react', (e) => {
      alive();
      try {
        onRemoteReact(JSON.parse(e.data));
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

// ------------------------------------------------------------ 入るときの合言葉（閉じられない。通ったら先へ進む）
const entryDlg = $('#entryDlg');
let entryWait = null;
function askEntry() {
  if (entryWait) return entryWait;
  entryWait = new Promise((resolve) => {
    const at = state.config?.entry?.deleteAt;
    const h = at ? Math.max(1, Math.round((at - Date.now()) / 3600_000)) : 0;
    for (const n of entryDlg.querySelectorAll('[data-i18n]')) bi(n, n.dataset.i18n); // まだ applyTexts() の前なので
    bi($('#entryLeft'), at ? 'entryLeft' : 'entrySoon', h);
    $('#entryErr').textContent = '';
    $('#eWord').value = '';
    entryDlg.addEventListener('cancel', (e) => e.preventDefault());
    $('#entryForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const word = $('#eWord').value.trim();
      if (!word) return $('#eWord').focus();
      const btn = $('#entryGo');
      btn.disabled = true;
      const r = await api('/api/entry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ word }) });
      btn.disabled = false;
      if (r.ok) {
        entryDlg.close();
        resolve();
        return;
      }
      $('#entryErr').textContent = pair(r.status === 429 ? 'entryLocked' : r.status === 401 ? 'entryBad' : 'entryNet', r.data?.minutes || 15).join(' / ');
      $('#eWord').select();
    });
    entryDlg.showModal();
    $('#eWord').focus();
  });
  return entryWait;
}

// 時間が来て写真を消したあと: パスワードの欄は出さず、消したことだけを伝える（閉じられない）
function showGone() {
  const d = $('#goneDlg');
  if (d.open) return;
  for (const x of document.querySelectorAll('dialog[open]')) x.close();
  for (const n of d.querySelectorAll('[data-i18n]')) bi(n, n.dataset.i18n);
  d.addEventListener('cancel', (e) => e.preventDefault());
  d.showModal();
}

// ------------------------------------------------------------ 名前（はじめに聞く。下の名前をアルファベットで）
const nameDlg = $('#nameDlg');
function renderMe() {
  const n = myName();
  $('#meBtn').hidden = !n;
  $('#meBtn').textContent = n ? `👤 ${n}` : '';
  $('#meBtn').title = t('changeName');
}
function askName() {
  if (nameDlg.open) return;
  const first = !myName();
  $('#nName').value = myName();
  $('#nName').placeholder = 'Hanako';
  $('#nameErr').textContent = '';
  $('#nameCancel').hidden = first; // はじめのときは閉じられない
  nameDlg.showModal();
  $('#nName').focus();
}
// 名前がまだないときは、Esc で閉じない
nameDlg.addEventListener('cancel', (e) => {
  if (!myName()) e.preventDefault();
});
$('#nameCancel').addEventListener('click', () => nameDlg.close());
$('#nameForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const n = tidyName($('#nName').value);
  if (!validName(n)) {
    $('#nameErr').textContent = t('nameBad');
    $('#nName').focus();
    return;
  }
  const before = myName();
  setMyName(n);
  renderMe();
  nameDlg.close();
  hello();
  if (before && before !== n) renameMine(n);
});

// 「ここにいます」を送る（管理画面の「いまつないでいる人」に出る）。ルームでは写真の読み込みが同じ役目をする
async function hello() {
  const q = state.room ? `?room=${encodeURIComponent(state.room)}` : '';
  const r = await api(`/api/hello${q}`, { method: 'POST', headers: { 'X-Voter': state.voter } });
  if (r.ok) setNotices(r.data.notices);
}

// ------------------------------------------------------------ オーサーからのメッセージ（時計のすぐ下に出す）
const NOTICE_HIDDEN_KEY = 'inalco.noticeHidden';
let notices = [];
let noticeSig = '';
const seenNotices = new Set();
let noticesLoaded = false;
const hiddenNotices = new Set((() => {
  try {
    return JSON.parse(localStorage.getItem(NOTICE_HIDDEN_KEY) || '[]');
  } catch {
    return [];
  }
})());
function setNotices(list) {
  if (!Array.isArray(list)) return;
  notices = list;
  renderNotices();
}
function renderNotices() {
  const vis = notices.filter((n) => !hiddenNotices.has(n.id));
  const sig = JSON.stringify(vis);
  if (sig === noticeSig) return;
  noticeSig = sig;
  for (const box of document.querySelectorAll('[data-notices]')) {
    box.hidden = !vis.length;
    box.replaceChildren(
      ...vis.map((n) => {
        const d = el('div', 'notice');
        if (noticesLoaded && !seenNotices.has(n.id)) d.classList.add('new'); // 新しく届いたものは少し光らせる
        d.append(el('span', 'n-icon', '📣'));
        const body = el('div', 'n-body');
        const at = new Date(n.at);
        const to = n.room ? pair('room', n.room).join(' / ') : pair('noticeAll').join(' / ');
        body.append(el('span', 'n-head', `${to} · ${tzTime(at, 'Asia/Tokyo')} 日本 / ${tzTime(at, 'Europe/Paris')} France`));
        if (n.ja) body.append(el('p', 'n-text n-ja', n.ja));
        if (n.fr) body.append(el('p', 'n-text n-fr', n.fr));
        const x = el('button', 'n-x', '✕');
        x.type = 'button';
        x.title = pair('noticeHide').join(' / ');
        x.setAttribute('aria-label', x.title);
        x.addEventListener('click', () => {
          hiddenNotices.add(n.id);
          localStorage.setItem(NOTICE_HIDDEN_KEY, JSON.stringify([...hiddenNotices].slice(-50)));
          renderNotices();
        });
        d.append(body, x);
        return d;
      }),
    );
  }
  for (const n of vis) seenNotices.add(n.id);
  noticesLoaded = true;
}

// 名前を変えたら、この端末でアップロードした写真と、出したアイデアの名前も変える
async function renameMine(n) {
  const r = await api('/api/me/name', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Voter': state.voter }, body: JSON.stringify({ name: n }) });
  if (!r.ok) return toast(errText(r.status === 429 ? 'rate' : 'network'));
  if (!r.data.photos && !r.data.ideas) return;
  toast(t('renamed', n));
  if (state.room) await loadImages();
}
$('#meBtn').addEventListener('click', askName);

// ------------------------------------------------------------ 起動
// ------------------------------------------------------------ 時計（現在時刻と、ページを開いてからの時間）
const OPENED_KEY = 'inalco.openedAt';
let OPENED_AT = Number(sessionStorage.getItem(OPENED_KEY)) || 0;
if (!OPENED_AT || OPENED_AT > Date.now()) {
  OPENED_AT = Date.now();
  sessionStorage.setItem(OPENED_KEY, String(OPENED_AT));
}
const two = (n) => String(n).padStart(2, '0');
// 日本時間とフランス時間を両方出す（端末の時刻のずれに関係なく、それぞれの国の時刻）
const tzFmt = new Map();
function tzTime(t, tz) {
  if (!tzFmt.has(tz)) tzFmt.set(tz, new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
  return tzFmt.get(tz).format(t);
}
function paintClock() {
  const e = Math.max(0, Math.floor((Date.now() - OPENED_AT) / 1000));
  const hh = Math.floor(e / 3600);
  const mm = Math.floor((e % 3600) / 60);
  const since = `${hh}:${two(mm)}`; // 時間:分（秒は出さない）
  for (const n of document.querySelectorAll('[data-clock-tz]')) {
    const v = tzTime(Date.now(), n.dataset.clockTz); // 秒は出さない
    if (n.textContent !== v) n.textContent = v;
  }
  for (const n of document.querySelectorAll('[data-clock-since]')) if (n.textContent !== since) n.textContent = since;
}
function startClock() {
  for (const n of document.querySelectorAll('[data-i18n="openedFor"]')) bi(n, 'openedFor');
  for (const b of document.querySelectorAll('[data-clock-reset]')) {
    b.addEventListener('click', () => {
      OPENED_AT = Date.now();
      sessionStorage.setItem(OPENED_KEY, String(OPENED_AT));
      paintClock();
    });
  }
  paintClock();
  setInterval(paintClock, 250); // 秒の変わり目からずれないように細かく見る（変わったときだけ書き換える）
}

async function main() {
  startClock();
  // サーバーにつながるまで数秒おきに再試行
  while (!(state.config = (await api('/api/config')).data)) await sleep(3000);
  if (state.config.entry?.deleted) return showGone();
  if (state.config.entry && !state.config.entry.ok) await askEntry();
  await loadMe();
  $('#pwField').hidden = !state.config.uploadPasswordRequired;
  renderMe();
  if (!myName()) askName();

  const m = pagePath().match(/^\/r\/([^/]+)(?:\/i\/([A-Za-z0-9_-]{12}))?\/?$/);
  const room = m && decodeURIComponent(m[1]);

  if (!room || !state.config.rooms.includes(room)) {
    $('#lobby').hidden = false;
    applyTexts();
    await loadLobby();
    if (room) toast(t('noRoom'));
    setInterval(loadLobby, 30_000);
    hello();
    setInterval(hello, 15_000);
    return;
  }

  state.room = room;
  document.body.classList.add('museum');
  $('#board').hidden = false;
  applyTexts();
  setupUpload();
  renderRoomInfo();
  setInterval(renderRoomInfo, 60_000);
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
