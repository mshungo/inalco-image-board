// INALCO 交流会 画像ボード — 24時間で自動削除される画像共有サーバー
// 設定はすべて環境変数で変えられます（README.md 参照）。

import express from 'express';
import multer from 'multer';
import sharp from 'sharp';
import heicDecode from 'heic-decode';
import bmp from 'bmp-js';
import decodeIco from 'decode-ico';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { mkdirSync, rmSync, statSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MB = 1024 * 1024;

// ---------------------------------------------------------------- 設定
const str = (k, d = '') => (process.env[k] ?? d).trim();
// 全角・大文字で入れても通るように
function normWord(w) {
  return String(w || '').normalize('NFKC').trim().toLowerCase();
}
const num = (k, d) => {
  const v = Number(process.env[k]);
  return Number.isFinite(v) && v > 0 ? v : d;
};

const config = {
  port: num('PORT', 3000),
  dataDir: path.resolve(str('DATA_DIR') || path.join(__dirname, 'data')),
  ttlHours: num('TTL_HOURS', 24),
  rooms: str('ROOMS', '1,2,3').split(',').map((s) => s.trim()).filter((s) => /^[A-Za-z0-9_-]{1,20}$/.test(s)),
  maxFileMb: num('MAX_FILE_MB', 50),
  maxFilesPerHour: num('MAX_FILES_PER_HOUR', 300),
  maxTotalMb: num('MAX_TOTAL_MB', 5000),
  displayMaxPx: Math.min(num('DISPLAY_MAX_PX', 2560), 16000),
  uploadPassword: str('UPLOAD_PASSWORD'),
  // オーサー（管理者）: GitHub ログイン
  githubClientId: str('GITHUB_CLIENT_ID'),
  githubClientSecret: str('GITHUB_CLIENT_SECRET'),
  adminGithubUser: str('ADMIN_GITHUB_USER').toLowerCase(),
  // オーサー（管理者）: GitHub を使わない場合の予備パスワード
  adminPassword: str('ADMIN_PASSWORD'),
  publicUrl: str('PUBLIC_URL').replace(/\/+$/, ''),
  sessionSecret: str('SESSION_SECRET') || crypto.randomBytes(32).toString('hex'),
  trustProxy: str('TRUST_PROXY'),
  // sse: 即時通知（既定） / poll: 数秒おきに取りに行く（SSE を通さない Cloudflare Quick Tunnel 用）
  realtime: str('REALTIME', 'sse') === 'poll' ? 'poll' : 'sse',
  // 入るときの合言葉（カンマ区切り。大文字・小文字は区別しない）。空なら聞かない
  entryWords: str('ENTRY_WORDS').split(',').map((w) => normWord(w)).filter(Boolean),
  // 写真を消す時刻（ISO 形式。例: 2026-12-13T10:00+09:00）。TTL より早いときはこちらが先
  deleteAt: Date.parse(str('DELETE_AT')) || 0,
};
if (!config.rooms.length) config.rooms = ['1', '2', '3'];
const TTL_MS = config.ttlHours * 3600_000;
// GitHub ログインの方式: シークレットと公開 URL があれば通常の Web フロー、
// Client ID だけならデバイスフロー（URL が毎回変わるトンネルでも使える）
const githubLogin = !config.githubClientId || !config.adminGithubUser ? false : config.githubClientSecret ? 'web' : 'device';

const TMP_DIR = path.join(config.dataDir, '.tmp');
rmSync(TMP_DIR, { recursive: true, force: true });
mkdirSync(TMP_DIR, { recursive: true });

// ---------------------------------------------------------------- 画像の保管
const ID_RE = /^[A-Za-z0-9_-]{12}$/;
const images = new Map(); // id -> meta

const newId = () => crypto.randomBytes(9).toString('base64url');
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest();
const safeEqual = (a, b) => crypto.timingSafeEqual(sha256(a), sha256(b));
const dirOf = (id) => path.join(config.dataDir, id);
const expOf = (m) => (config.deleteAt ? Math.min(m.expiresAt, config.deleteAt) : m.expiresAt);
const isLive = (m) => expOf(m) > Date.now();

// voter: 閲覧者の投票者IDのハッシュ（その人がイイネ済みか、自分の写真かを返すため）
function publicMeta(m, voter = null) {
  // proposals / titleVotes / tags / comments / titleBy / titleAt は以前の版の名残。出さない
  const {
    deleteKeyHash, ownerVoter, voters = [], reactions = {}, cheers = {}, ideas = [],
    comments, proposals, titleVotes, tags, titleBy, titleAt, hasOriginal, ...rest
  } = m;
  const top = topIdea(ideas);
  return {
    ...rest,
    expiresAt: expOf(m),
    titleJa: top?.ja || '',
    titleFr: top?.fr || '',
    ideas: ideas.map((x) => ({
      id: x.id,
      ja: x.ja,
      fr: x.fr,
      by: x.by,
      at: x.at,
      initial: Boolean(x.initial),
      votes: x.voters.length,
      voted: Boolean(voter && x.voters.includes(voter)),
      own: Boolean(voter && x.byVoter === voter),
    })),
    mine: Boolean(voter && ownerVoter === voter),
    likes: voters.length,
    liked: Boolean(voter && voters.includes(voter)),
    ...reactionInfo(reactions, voter),
    cheers: cheerTotal(cheers),
    myCheers: (voter && cheers[voter]) || 0,
  };
}

// タイトル案（日本語／フランス語）。みんなが出し、いいと思う案に +1。票がいちばん多い案がタイトルになる
// ideas は [{ id, ja, fr, by: 名前, at, byVoter: 出した人, voters: [+1 した人], initial: アップロード時の仮タイトル }]
// 票が同じなら先に出た案（仮タイトルがいちばん先）
const IDEA_MAX = 40;
function topIdea(ideas) {
  let best = null;
  for (const x of ideas) if (!best || x.voters.length > best.voters.length) best = x;
  return best;
}
function cleanIdeas(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((x) => x && typeof x.id === 'string' && (x.ja || x.fr))
    .map((x) => ({ ...x, voters: Array.isArray(x.voters) ? x.voters : [] }))
    .sort((a, b) => (b.initial ? 1 : 0) - (a.initial ? 1 : 0) || a.at - b.at);
}
const newIdeaId = () => crypto.randomBytes(6).toString('base64url');

// 連打ボタン（🎉）。何回でも押せるが、数に入るのは 1 人 1 枚につき CHEER_MAX 回まで
// cheers は { 投票者IDのハッシュ: 回数 }
const CHEER_MAX = 50;
const cheerTotal = (cheers) => Object.values(cheers).reduce((a, n) => a + n, 0);

// ハート以外の絵文字のリアクション。1 人が同じ絵文字を押せるのは 1 回（もう一度押すと取り消し）
// reactions は { 絵文字: [投票者IDのハッシュ…] }。画面には数と、自分が押した絵文字だけを返す
const REACTIONS = ['🌿', '☕', '🎧', '🌙', '🌊', '✨'];
function reactionInfo(reactions, voter) {
  const counts = {};
  const mine = [];
  for (const e of REACTIONS) {
    const list = reactions[e] || [];
    if (list.length) counts[e] = list.length;
    if (voter && list.includes(voter)) mine.push(e);
  }
  return { reactions: counts, myReactions: mine };
}

// ---------------------------------------------------------------- 入力の整形（名前・タイトル・キャプション）
const oneLine = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const multiLine = (s, max) =>
  String(s ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);

const LIMITS = { author: 40, caption: 600, title: 120 };

// アップロードした本人か（アップロード時に渡した削除・編集キーを持っているか）
function isOwner(req, m) {
  const key = String(req.get('x-delete-key') || '');
  return Boolean(key) && safeEqual(sha256(key).toString('hex'), m.deleteKeyHash);
}

// 端末ごとのランダムな投票者ID（ブラウザが保存）を受け取り、ハッシュにして使う
function voterOf(req) {
  const v = String(req.get('x-voter') || '');
  return /^[A-Za-z0-9_-]{16,64}$/.test(v) ? sha256(`voter:${v}`).toString('hex').slice(0, 32) : null;
}

// 画面に入れた名前（下の名前）。X-Name ヘッダーで届く。管理画面の「誰が」に使うだけ
function nameOf(req) {
  let n = String(req.get('x-name') || req.query?.n || '');
  try {
    n = decodeURIComponent(n);
  } catch {
    n = '';
  }
  return oneLine(n, LIMITS.author);
}

// 同じ画像の meta.json への書き込みが重ならないよう順番に行う
const metaWrites = new Map();
function saveMeta(m) {
  const p = (metaWrites.get(m.id) || Promise.resolve())
    .then(() => fs.writeFile(path.join(dirOf(m.id), 'meta.json'), JSON.stringify(m)))
    .catch(() => {}); // 書き込み中に削除された場合など
  metaWrites.set(m.id, p);
  p.finally(() => {
    if (metaWrites.get(m.id) === p) metaWrites.delete(m.id);
  });
  return p;
}

function getLive(id) {
  if (!ID_RE.test(id)) return null;
  const m = images.get(id);
  if (!m) return null;
  if (!isLive(m)) {
    removeImage(id);
    return null;
  }
  return m;
}

async function removeImage(id) {
  const m = images.get(id);
  images.delete(id);
  await fs.rm(dirOf(id), { recursive: true, force: true });
  if (m) notifyRoom(m.room);
}

async function loadExisting() {
  const entries = await fs.readdir(config.dataDir, { withFileTypes: true });
  for (const e of entries) {
    if (!e.isDirectory() || !ID_RE.test(e.name)) continue;
    try {
      const meta = JSON.parse(await fs.readFile(path.join(dirOf(e.name), 'meta.json'), 'utf8'));
      if (meta.id !== e.name) throw new Error('id mismatch');
      if (!Array.isArray(meta.voters)) meta.voters = [];
      if (!meta.reactions || typeof meta.reactions !== 'object') meta.reactions = {};
      if (!meta.cheers || typeof meta.cheers !== 'object') meta.cheers = {};
      meta.caption ??= '';
      meta.ideas = cleanIdeas(meta.ideas);
      if (!meta.ideas.length && (meta.titleJa || meta.titleFr)) {
        meta.ideas.push({ id: newIdeaId(), ja: meta.titleJa || '', fr: meta.titleFr || '', by: meta.titleBy || '', at: meta.titleAt || meta.createdAt, byVoter: null, voters: [], initial: true });
      }
      delete meta.titleJa;
      delete meta.titleFr;
      meta.updatedAt ??= meta.createdAt;
      images.set(meta.id, meta);
    } catch {
      await fs.rm(dirOf(e.name), { recursive: true, force: true });
    }
  }
}

async function cleanup() {
  for (const [id, m] of images) if (!isLive(m)) await removeImage(id);
  // 時間が来て全部消えたら、写真のタイトルや名前が入った記録も消す
  if (isClosed()) {
    activity.length = 0;
    notices.clear();
  }
}
// アクティヴィティのあと（ENTRY_WORDS あり）で、消す時刻が過ぎたか、写真が1枚も残っていない
function isClosed() {
  if (!config.entryWords.length) return false;
  if (config.deleteAt && Date.now() >= config.deleteAt) return true;
  for (const m of images.values()) if (isLive(m)) return false;
  return true;
}

const totalBytes = () => [...images.values()].reduce((s, m) => s + (m.diskBytes || 0), 0);

// ---------------------------------------------------------------- 画像形式の判定と変換
// sharp（libvips）が読めない形式でも、拡張子がこれらなら「プレビューなし」で保管してダウンロードできるようにする
const KNOWN_IMAGE_EXT = new Set(
  ('jpg jpeg jpe jfif pjpeg pjp png apng gif webp avif heic heif hif tif tiff bmp dib ico cur svg svgz ' +
    'jxl jp2 j2k jpf jpx jpm psd psb xcf kra ora exr hdr dds tga pcx ppm pgm pbm pnm qoi ' +
    'dng cr2 cr3 crw nef nrw arw srf sr2 orf rw2 raf pef srw x3f 3fr erf kdc mrw rwl iiq mef mos dcr raw')
    .split(' '),
);
const HEIF_BRANDS = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'hevm', 'hevs', 'mif1', 'msf1', 'mif2']);
const JPEG_SOI = Buffer.from([0xff, 0xd8, 0xff]);

function fixName(raw) {
  const name = String(raw || 'image')
    .replace(/[\u0000-\u001f\u007f/\\]/g, '_')
    .trim()
    .slice(0, 200);
  return name || 'image';
}

const extOf = (name) => (/\.([A-Za-z0-9]{1,10})$/.exec(name)?.[1] || '').toLowerCase();
const isHeif = (b) => b.length > 12 && b.toString('latin1', 4, 8) === 'ftyp' && HEIF_BRANDS.has(b.toString('latin1', 8, 12));

// メタデータだけ読めて画素をデコードできない形式（HEVC の HEIC など）もあるので、実際に縮小して確かめる
async function trySharp(input, opts = {}) {
  const meta = await sharp(input, { ...opts, failOn: 'none' }).metadata();
  await sharp(input, { ...opts, failOn: 'none' }).resize(16, 16, { fit: 'inside' }).raw().toBuffer();
  return meta;
}

const rawInput = (width, height, data) => ({
  input: Buffer.from(data.buffer, data.byteOffset, data.byteLength),
  opts: { raw: { width, height, channels: 4 } },
  meta: { width, height, format: 'raw' },
});

// どんな画像ファイルでも sharp に渡せる形にそろえる。表示用に変換できなければ input: null
async function normalize(buf, ext, mime) {
  // 1) JPEG / PNG / GIF / WebP / AVIF / TIFF / SVG など
  try {
    const meta = await trySharp(buf);
    return { input: buf, opts: {}, meta, via: meta.format };
  } catch {}

  // 2) HEIC / HEIF（iPhone の写真）
  if (isHeif(buf)) {
    try {
      const { width, height, data } = await heicDecode({ buffer: buf });
      return { ...rawInput(width, height, data), via: 'heic' };
    } catch {}
  }

  // 3) BMP
  if (buf.length > 2 && buf.toString('latin1', 0, 2) === 'BM') {
    try {
      const { width, height, data } = bmp.decode(buf); // ABGR の並び
      const out = Buffer.alloc(width * height * 4);
      let anyAlpha = false;
      for (let i = 0; i < out.length; i += 4) if (data[i]) { anyAlpha = true; break; }
      for (let i = 0; i < out.length; i += 4) {
        out[i] = data[i + 3];
        out[i + 1] = data[i + 2];
        out[i + 2] = data[i + 1];
        out[i + 3] = anyAlpha ? data[i] : 255;
      }
      return { ...rawInput(width, height, out), via: 'bmp' };
    } catch {}
  }

  // 4) ICO / CUR
  if (buf.length > 4 && buf[0] === 0 && buf[1] === 0 && (buf[2] === 1 || buf[2] === 2) && buf[3] === 0) {
    try {
      const best = decodeIco(buf).sort((a, b) => b.width * b.height - a.width * a.height)[0];
      if (best.type === 'png') {
        const input = Buffer.from(best.data);
        return { input, opts: {}, meta: await trySharp(input), via: 'ico' };
      }
      return { ...rawInput(best.width, best.height, best.data), via: 'ico' };
    } catch {}
  }

  const looksLikeImage = KNOWN_IMAGE_EXT.has(ext) || String(mime).startsWith('image/');
  if (!looksLikeImage) {
    const e = new Error('画像ファイルではないようです');
    e.status = 415;
    e.expose = true;
    throw e;
  }

  // 5) カメラの RAW（CR2 / NEF / ARW / DNG …）や PSD などは、中に埋め込まれた JPEG プレビューを探す
  let best = null;
  for (let idx = buf.indexOf(JPEG_SOI), tries = 0; idx !== -1 && tries < 40; idx = buf.indexOf(JPEG_SOI, idx + 3), tries++) {
    const slice = buf.subarray(idx);
    try {
      const meta = await trySharp(slice);
      if (meta.format === 'jpeg' && (!best || meta.width * meta.height > best.meta.width * best.meta.height)) {
        best = { input: slice, opts: {}, meta, via: 'embedded-jpeg' };
      }
    } catch {}
  }
  if (best && best.meta.width >= 64) return best;

  // 6) それでも無理なら受け付けない（原本は保存しないので、表示できないファイルは置けない）
  return { input: null, via: 'none' };
}

function limiter(max) {
  let active = 0;
  const queue = [];
  const next = () => {
    if (active >= max || !queue.length) return;
    active++;
    const { fn, resolve, reject } = queue.shift();
    fn().then(resolve, reject).finally(() => {
      active--;
      next();
    });
  };
  return (fn) => new Promise((resolve, reject) => {
    queue.push({ fn, resolve, reject });
    next();
  });
}
const processLimit = limiter(2);

async function processFile(file, room, { author, caption, titleJa, titleFr, voter }) {
  const buf = await fs.readFile(file.path);
  const name = fixName(file.originalname);
  const ext = extOf(name);
  const norm = await normalize(buf, ext, file.mimetype);
  if (!norm.input) {
    const e = new Error('表示用に変換できませんでした');
    e.status = 422;
    e.expose = true;
    throw e;
  }

  const id = newId();
  const dir = dirOf(id);
  await fs.mkdir(dir);
  const deleteKey = crypto.randomBytes(18).toString('base64url');
  try {
    let width = null;
    let height = null;
    let animated = false;
    let diskBytes = 0;
    if (norm.input) {
      const m = norm.meta;
      animated = (m.pages || 1) > 1 && (m.format === 'gif' || m.format === 'webp');
      width = m.width;
      height = m.height;
      if ((m.orientation || 1) >= 5) [width, height] = [height, width];

      // 表示用（EXIF・位置情報は sharp が自動で取り除く）
      let d = sharp(norm.input, { ...norm.opts, failOn: 'none', animated });
      if (!animated) d = d.rotate();
      const max = config.displayMaxPx;
      const di = await d
        .resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 85 })
        .toFile(path.join(dir, 'display.webp'));
      // 一覧用サムネイル
      const ti = await sharp(norm.input, { ...norm.opts, failOn: 'none' })
        .rotate()
        .resize(600, 600, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 78 })
        .toFile(path.join(dir, 'thumb.webp'));
      diskBytes += di.size + ti.size;
    }

    const now = Date.now();
    const meta = {
      id,
      room,
      name,
      ext,
      author,
      caption,
      // 仮タイトル（あとで「編集」で直せる）。ほかの人の案と同じ並びに入り、票がいちばん多い案がタイトルになる
      ideas: titleJa || titleFr ? [{ id: newIdeaId(), ja: titleJa, fr: titleFr, by: author, at: now, byVoter: voter, voters: [], initial: true }] : [],
      size: buf.length,
      width,
      height,
      animated,
      hasPreview: true,
      format: norm.via,
      createdAt: now,
      updatedAt: now,
      expiresAt: now + TTL_MS,
      diskBytes,
      deleteKeyHash: sha256(deleteKey).toString('hex'),
      ownerVoter: voter,
      voters: [],
      reactions: {},
      cheers: {},
    };
    await fs.writeFile(path.join(dir, 'meta.json'), JSON.stringify(meta));
    images.set(id, meta);
    notifyRoom(room);
    return { ...publicMeta(meta), deleteKey };
  } catch (e) {
    await fs.rm(dir, { recursive: true, force: true });
    throw e;
  }
}

// ---------------------------------------------------------------- オーサー（管理者）のログイン
const COOKIE = 'inalco_admin';

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
const sign = (v) => crypto.createHmac('sha256', config.sessionSecret).update(v).digest('base64url');
function makeToken(obj) {
  const p = Buffer.from(JSON.stringify(obj)).toString('base64url');
  return `${p}.${sign(p)}`;
}
function readToken(t) {
  const [p, s] = String(t || '').split('.');
  if (!p || !s || !safeEqual(s, sign(p))) return null;
  try {
    const o = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
    return o.exp > Date.now() ? o : null;
  } catch {
    return null;
  }
}
const adminOf = (req) => readToken(parseCookies(req)[COOKIE]);
const cookieOpts = (req, maxAge) => ({ httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/', maxAge });
const baseUrl = (req) => config.publicUrl || `${req.protocol}://${req.get('host')}`;

// ---------------------------------------------------------------- リアルタイム更新（Server-Sent Events）
const listeners = new Map(); // room -> Set<res>
function notifyRoom(room) {
  for (const res of listeners.get(room) || []) res.write('event: change\ndata: {}\n\n');
}
// イイネは一覧を読み直さず、数だけを送る
function notifyLike(m) {
  const data = JSON.stringify({ id: m.id, likes: m.voters.length });
  for (const res of listeners.get(m.room) || []) res.write(`event: like\ndata: ${data}\n\n`);
}

// 絵文字のリアクションも、数だけを送る
function notifyReact(m) {
  const data = JSON.stringify({ id: m.id, reactions: reactionInfo(m.reactions, null).reactions });
  for (const res of listeners.get(m.room) || []) res.write(`event: react\ndata: ${data}\n\n`);
}

// 連打の数も、数だけを送る
function notifyCheer(m) {
  const data = JSON.stringify({ id: m.id, cheers: cheerTotal(m.cheers) });
  for (const res of listeners.get(m.room) || []) res.write(`event: cheer\ndata: ${data}\n\n`);
}

// ---------------------------------------------------------------- 管理画面用: 活動の記録と、各ルームにいる人
// 記録はメモリの中だけ（再起動で消える）。オーサーだけが /admin で見られる
const ACTIVITY_MAX = 600;
const activity = []; // [{ key, seq, at, room, id, title, type, who, voter, ...詳細 }]
let activitySeq = 0;
const titleOf = (m) => {
  const top = topIdea(m.ideas || []);
  return { ja: top?.ja || '', fr: top?.fr || '' };
};
function logActivity(req, m, type, extra = {}) {
  const now = Date.now();
  const voter = req ? voterOf(req) : null;
  const who = (req && nameOf(req)) || extra.who || '';
  // 連打は 20 秒以内の同じ人・同じ写真の分を 1 行にまとめる
  if (type === 'cheer') {
    for (let i = activity.length - 1; i >= 0 && now - activity[i].at < 20_000; i--) {
      const a = activity[i];
      if (a.type === 'cheer' && a.id === m.id && a.voter === voter) {
        a.n += extra.n;
        a.at = now;
        a.seq = ++activitySeq;
        return;
      }
    }
  }
  const seq = ++activitySeq;
  activity.push({ key: seq, seq, at: now, room: m.room, id: m.id, title: titleOf(m), type, voter, ...extra, who });
  if (activity.length > ACTIVITY_MAX) activity.splice(0, activity.length - ACTIVITY_MAX);
}

// 各ルームを見ている人: 一覧の読み込み（4 秒ごと）や SSE の接続で「いる」とみなす。25 秒来なければいない
const PRESENT_MS = 25_000;
const presence = new Map(); // room -> Map(voter -> { name, at, since })
// いまボードを開いている人（ルームのリストにいる人も）。管理画面の「いまつないでいる人」に出す
const online = new Map(); // voter -> { name, where (ルーム / null = ルームのリスト), at, since }
function touchOnline(voter, name, where) {
  if (!voter) return;
  const now = Date.now();
  const p = online.get(voter);
  const back = p && now - p.at < 5 * 60_000;
  if (back && name && p.name !== name) {
    // 名前を入れた・変えた
    const seq = ++activitySeq;
    activity.push({ key: seq, seq, at: now, room: where, id: null, title: null, type: 'name', voter, who: name, from: p.name || '' });
  } else if (!back && name && where == null) {
    const seq = ++activitySeq;
    activity.push({ key: seq, seq, at: now, room: null, id: null, title: null, type: 'open', voter, who: name });
  }
  if (activity.length > ACTIVITY_MAX) activity.splice(0, activity.length - ACTIVITY_MAX);
  online.set(voter, { name: name || p?.name || '', where, at: now, since: back ? p.since : now });
}
function onlineList() {
  const now = Date.now();
  return [...online.values()]
    .filter((p) => now - p.at < 3 * 60_000)
    .map((p) => ({ name: p.name, where: p.where, since: p.since, at: p.at, live: now - p.at < PRESENT_MS }))
    .sort((a, b) => a.since - b.since);
}
function markSeen(room, voter, name) {
  if (!voter) return;
  touchOnline(voter, name, room);
  if (!presence.has(room)) presence.set(room, new Map());
  const now = Date.now();
  const p = presence.get(room).get(voter);
  if (p && now - p.at < 5 * 60_000) {
    p.at = now;
    if (name) p.name = name;
    return;
  }
  presence.get(room).set(voter, { name: name || p?.name || '', at: now, since: p && now - p.at < PRESENT_MS ? p.since : now });
  // しばらくいなかった人が来たときだけ「入室」を記録する（画面を切り替えるたびに出ないように）
  const seq = ++activitySeq;
  activity.push({ key: seq, seq, at: now, room, id: null, title: null, type: 'join', voter, who: name || '' });
  if (activity.length > ACTIVITY_MAX) activity.splice(0, activity.length - ACTIVITY_MAX);
}
function peopleIn(room) {
  const now = Date.now();
  const out = [];
  for (const p of (presence.get(room) || new Map()).values()) if (now - p.at < PRESENT_MS) out.push({ name: p.name, since: p.since });
  return out.sort((a, b) => a.since - b.since);
}

// ---------------------------------------------------------------- アクセス制限
const hits = new Map();
function rateOk(key, limit = config.maxFilesPerHour) {
  const now = Date.now();
  let h = hits.get(key);
  if (!h || h.reset < now) hits.set(key, (h = { count: 0, reset: now + 3600_000 }));
  if (h.count >= limit) return false;
  h.count++;
  return true;
}

function checkUploadPassword(req, res, next) {
  if (!config.uploadPassword) return next();
  let got = '';
  try {
    got = decodeURIComponent(String(req.get('x-upload-password') || ''));
  } catch {}
  if (safeEqual(got, config.uploadPassword)) return next();
  res.status(401).json({ error: 'password' });
}

function roomParam(req, res, next) {
  if (config.rooms.includes(req.params.room)) return next();
  res.status(404).json({ error: 'room' });
}

// ---------------------------------------------------------------- ルーティング
const app = express();
app.disable('x-powered-by');
if (config.trustProxy) {
  const v = config.trustProxy;
  app.set('trust proxy', v === 'true' ? true : /^\d+$/.test(v) ? Number(v) : v);
}

app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy':
      "default-src 'self'; img-src 'self' blob: data:; style-src 'self'; script-src 'self'; " +
      "connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self' https://github.com",
  });
  next();
});

const indexHtml = path.join(__dirname, 'public', 'index.html');
// 更新したときに古い JS/CSS が残らないよう、毎回 ETag で新しさを確認させる
app.use(express.static(path.join(__dirname, 'public'), { index: false, setHeaders: (res) => res.set('Cache-Control', 'no-cache') }));
app.get(['/', '/r/:room', '/r/:room/i/:id'], (req, res) => res.set('Cache-Control', 'no-cache').sendFile(indexHtml));

// ---------------------------------------------------------------- 入るときの合言葉
// 合言葉が通った人には、署名した cookie を渡す（SESSION_SECRET があれば起動し直しても有効）。
// 合言葉を変えると、前の cookie は使えなくなる
const ENTRY_COOKIE = 'inalco_entry';
const entryTag = sha256(config.entryWords.join(',')).toString('base64url').slice(0, 12);
const entryOk = (req) => !config.entryWords.length || Boolean(adminOf(req)) || readToken(parseCookies(req)[ENTRY_COOKIE])?.e === entryTag;
const ENTRY_OPEN = new Set(['/api/config', '/api/me', '/api/entry']);
app.use((req, res, next) => {
  if (!config.entryWords.length || req.path === '/api/config' || req.path === '/api/me') return next();
  if (!req.path.startsWith('/api/') && !req.path.startsWith('/f/')) return next();
  // 消したあとは、オーサー以外は何も見られない（合言葉も聞かない）
  if (isClosed() && !adminOf(req)) return res.status(410).set('Cache-Control', 'no-store').json({ error: 'deleted' });
  if (ENTRY_OPEN.has(req.path) || entryOk(req)) return next();
  res.status(401).set('Cache-Control', 'no-store').json({ error: 'entry' });
});
// いちばん遅く消える写真の時刻（入口の「あと何時間で消えます」に使う）
function lastDeleteAt() {
  let last = 0;
  for (const m of images.values()) if (isLive(m)) last = Math.max(last, expOf(m));
  return last || config.deleteAt || null;
}
const ENTRY_MAX_FAILS = 20;
const ENTRY_LOCK_MS = 15 * 60_000;
const entryFails = new Map(); // ip -> { count, reset }
app.post('/api/entry', express.json({ limit: '1kb' }), (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!config.entryWords.length) return res.json({ ok: true });
  const now = Date.now();
  let f = entryFails.get(req.ip);
  if (f && f.reset < now) {
    entryFails.delete(req.ip);
    f = null;
  }
  if (f && f.count >= ENTRY_MAX_FAILS) {
    const wait = Math.ceil((f.reset - now) / 1000);
    return res.status(429).set('Retry-After', String(wait)).json({ error: 'locked', minutes: Math.ceil(wait / 60) });
  }
  const got = normWord(req.body?.word);
  if (!got || !config.entryWords.some((w) => safeEqual(got, w))) {
    if (!f) entryFails.set(req.ip, (f = { count: 0, reset: now + ENTRY_LOCK_MS }));
    f.count++;
    if (f.count >= ENTRY_MAX_FAILS) f.reset = now + ENTRY_LOCK_MS;
    return res.status(401).json({ error: 'word' });
  }
  entryFails.delete(req.ip);
  res.cookie(ENTRY_COOKIE, makeToken({ e: entryTag, exp: now + 7 * 86400_000 }), cookieOpts(req, 7 * 86400_000));
  res.json({ ok: true });
});

app.get('/api/config', (req, res) => {
  // 入口リンク（GitHub Pages）から「ボードが動いているか」を確かめられるように、ここだけ他のサイトからの読み取りを許す
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Cache-Control', 'no-store');
  res.json({
    ttlHours: config.ttlHours,
    maxFileMb: config.maxFileMb,
    rooms: config.rooms,
    uploadPasswordRequired: Boolean(config.uploadPassword),
    githubLogin,
    passwordLogin: Boolean(config.adminPassword),
    realtime: config.realtime,
    reactions: REACTIONS,
    cheerMax: CHEER_MAX,
    entry: config.entryWords.length ? { ok: entryOk(req), deleteAt: lastDeleteAt(), deleted: isClosed() && !adminOf(req) } : null,
  });
});

app.get('/api/me', (req, res) => {
  const a = adminOf(req);
  res.set('Cache-Control', 'no-store').json({ admin: Boolean(a), login: a?.login || null });
});

// ルームの名前と、そこにいる人（当日の割り当て）。rooms.local.json に書く。
// 学生の名前が入るので、このファイルは git に入れない（.gitignore 済み）。書き方は rooms.example.json。
// ファイルを書き直すと、サーバーを起動し直さなくても次の読み込みから反映される
const ROOM_INFO_FILE = path.resolve(process.env.ROOM_INFO_FILE || path.join(__dirname, 'rooms.local.json'));
let roomInfoCache = { mtime: -1, data: {} };
function roomInfo() {
  let st;
  try {
    st = statSync(ROOM_INFO_FILE);
  } catch {
    return {};
  }
  if (st.mtimeMs === roomInfoCache.mtime) return roomInfoCache.data;
  let raw = {};
  try {
    raw = JSON.parse(readFileSync(ROOM_INFO_FILE, 'utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    console.warn(`${path.basename(ROOM_INFO_FILE)} を読めません: ${e.message}`);
  }
  const s = (v) => oneLine(v, 80);
  const data = {};
  for (const id of config.rooms) {
    const r = raw?.[id];
    if (!r || typeof r !== 'object') continue;
    const groups = (Array.isArray(r.groups) ? r.groups : []).slice(0, 6).map((g) => ({
      ja: s(g?.ja),
      fr: s(g?.fr),
      names: (Array.isArray(g?.names) ? g.names : []).slice(0, 20).map(s).filter(Boolean),
      // 名前の代わりに「どんな人か」を書くこともできる（例: ル・ボン・マルシェを発表した人）
      whoJa: oneLine(g?.whoJa, 120),
      whoFr: oneLine(g?.whoFr, 120),
    }));
    data[id] = { ja: s(r.ja), fr: s(r.fr), groups: groups.filter((g) => g.names.length || g.whoJa || g.whoFr) };
  }
  roomInfoCache = { mtime: st.mtimeMs, data };
  return data;
}

app.get('/api/rooms', (req, res) => {
  const counts = Object.fromEntries(config.rooms.map((r) => [r, 0]));
  for (const m of images.values()) if (isLive(m) && m.room in counts) counts[m.room]++;
  const info = roomInfo();
  res.set('Cache-Control', 'no-store').json({ rooms: config.rooms.map((id) => ({ id, count: counts[id], info: info[id] || null })) });
});

// オーサーからのお知らせ。送り先（'all' か ルーム ID）ごとに最新の 1 件だけ持つ（メモリだけ。起動し直すと消える）
const notices = new Map();
const NOTICE_MAX = 300;
function noticesFor(room) {
  return [...notices.values()]
    .filter((n) => n.target === 'all' || n.target === room)
    .sort((a, b) => b.at - a.at)
    .map((n) => ({ id: n.id, ja: n.ja, fr: n.fr, at: n.at, room: n.target === 'all' ? null : n.target }));
}

app.get('/api/rooms/:room/images', roomParam, (req, res) => {
  const voter = voterOf(req);
  markSeen(req.params.room, voter, nameOf(req));
  const list = [...images.values()]
    .filter((m) => m.room === req.params.room && isLive(m))
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((m) => publicMeta(m, voter));
  res.set('Cache-Control', 'no-store').json({ images: list, now: Date.now(), notices: noticesFor(req.params.room) });
});

app.get('/api/rooms/:room/events', roomParam, (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  // hello / ping は「SSE が本当に届いているか」をクライアントが判断するために送る
  res.write('retry: 5000\nevent: hello\ndata: {}\n\n');
  const room = req.params.room;
  if (!listeners.has(room)) listeners.set(room, new Set());
  listeners.get(room).add(res);
  const v = String(req.query.v || '');
  const voter = /^[A-Za-z0-9_-]{16,64}$/.test(v) ? sha256(`voter:${v}`).toString('hex').slice(0, 32) : null;
  const name = nameOf(req);
  markSeen(room, voter, name);
  const ping = setInterval(() => {
    res.write('event: ping\ndata: {}\n\n');
    markSeen(room, voter, '');
  }, 15_000);
  req.on('close', () => {
    clearInterval(ping);
    listeners.get(room).delete(res);
  });
});

const upload = multer({
  dest: TMP_DIR,
  defParamCharset: 'utf8', // 日本語・フランス語のファイル名をそのまま受け取る
  limits: { fileSize: config.maxFileMb * MB, files: 1, fields: 8, fieldSize: 8 * 1024 },
}).single('file');

app.post('/api/rooms/:room/upload', roomParam, checkUploadPassword, (req, res) => {
  if (!rateOk(`upload:${req.ip}`)) return res.status(429).json({ error: 'rate' });
  upload(req, res, async (err) => {
    const f = req.file;
    try {
      if (err) {
        const big = err.code === 'LIMIT_FILE_SIZE';
        const detail = String(err.code || err.message || '').slice(0, 80);
        if (!big) console.error('upload rejected:', detail);
        return res.status(big ? 413 : 400).json({ error: big ? 'too_big' : 'upload', detail });
      }
      if (!f) return res.status(400).json({ error: 'no_file' });
      if (totalBytes() + f.size * 1.5 > config.maxTotalMb * MB) return res.status(507).json({ error: 'full' });
      const info = {
        author: oneLine(req.body?.author, LIMITS.author),
        caption: multiLine(req.body?.caption, LIMITS.caption),
        titleJa: oneLine(req.body?.titleJa, LIMITS.title),
        titleFr: oneLine(req.body?.titleFr, LIMITS.title),
        voter: voterOf(req),
      };
      const result = await processLimit(() => processFile(f, req.params.room, info));
      const m = images.get(result.id);
      if (m) logActivity(req, m, 'upload', { who: info.author });
      res.status(201).json(result);
    } catch (e) {
      if (!e.expose) console.error('upload failed:', e);
      res.status(e.status || 500).json({ error: e.status === 415 ? 'not_image' : 'process' });
    } finally {
      if (f) fs.rm(f.path, { force: true }).catch(() => {});
    }
  });
});

app.get('/api/images/:id', (req, res) => {
  const m = getLive(req.params.id);
  if (!m) return res.status(404).json({ error: 'not_found' });
  res.set('Cache-Control', 'no-store').json({ image: publicMeta(m, voterOf(req)), now: Date.now() });
});

// イイネ（1人1票。{ like: false } で取り消し）
app.post('/api/images/:id/like', express.json({ limit: '1kb' }), async (req, res) => {
  const m = getLive(req.params.id);
  if (!m) return res.status(404).json({ error: 'not_found' });
  const voter = voterOf(req);
  if (!voter) return res.status(400).json({ error: 'voter' });
  if (!rateOk(`like:${req.ip}`, 1200)) return res.status(429).json({ error: 'rate' });
  const want = req.body?.like !== false;
  if (want && m.ownerVoter && m.ownerVoter === voter) return res.status(403).json({ error: 'own' });
  const i = m.voters.indexOf(voter);
  let changed = false;
  if (want && i === -1 && m.voters.length < 20000) {
    m.voters.push(voter);
    changed = true;
  } else if (!want && i !== -1) {
    m.voters.splice(i, 1);
    changed = true;
  }
  if (changed) {
    await saveMeta(m);
    notifyLike(m);
    logActivity(req, m, 'like', { on: want });
  }
  res.json({ likes: m.voters.length, liked: m.voters.includes(voter) });
});

// 絵文字のリアクション（{ emoji, on: false } で取り消し）
app.post('/api/images/:id/react', express.json({ limit: '1kb' }), async (req, res) => {
  const m = getLive(req.params.id);
  if (!m) return res.status(404).json({ error: 'not_found' });
  const voter = voterOf(req);
  if (!voter) return res.status(400).json({ error: 'voter' });
  const emoji = String(req.body?.emoji || '');
  if (!REACTIONS.includes(emoji)) return res.status(400).json({ error: 'emoji' });
  if (!rateOk(`like:${req.ip}`, 1200)) return res.status(429).json({ error: 'rate' });
  const want = req.body?.on !== false;
  const list = (m.reactions[emoji] ||= []);
  const i = list.indexOf(voter);
  let changed = false;
  if (want && i === -1 && list.length < 20000) {
    list.push(voter);
    changed = true;
  } else if (!want && i !== -1) {
    list.splice(i, 1);
    changed = true;
  }
  if (!list.length) delete m.reactions[emoji];
  if (changed) {
    await saveMeta(m);
    notifyReact(m);
    logActivity(req, m, 'react', { emoji, on: want });
  }
  res.json(reactionInfo(m.reactions, voter));
});

// 連打（{ n: 押した回数 }。画面側で少しまとめてから送る）
app.post('/api/images/:id/cheer', express.json({ limit: '1kb' }), async (req, res) => {
  const m = getLive(req.params.id);
  if (!m) return res.status(404).json({ error: 'not_found' });
  const voter = voterOf(req);
  if (!voter) return res.status(400).json({ error: 'voter' });
  if (!rateOk(`cheer:${req.ip}`, 600)) return res.status(429).json({ error: 'rate' });
  const n = Math.max(0, Math.min(CHEER_MAX, Math.floor(Number(req.body?.n) || 0)));
  const mine = m.cheers[voter] || 0;
  const add = Math.min(n, CHEER_MAX - mine);
  if (add > 0 && Object.keys(m.cheers).length < 20000) {
    m.cheers[voter] = mine + add;
    await saveMeta(m);
    notifyCheer(m);
    logActivity(req, m, 'cheer', { n: add });
  }
  res.json({ cheers: cheerTotal(m.cheers), myCheers: m.cheers[voter] || 0 });
});

// ルームの写真をすべて削除（オーサーだけ。リハーサルのあとや、アクティヴィティの終了後に）
app.delete('/api/rooms/:room/images', roomParam, async (req, res) => {
  if (!adminOf(req)) return res.status(403).json({ error: 'forbidden' });
  const ids = [...images.values()].filter((m) => m.room === req.params.room).map((m) => m.id);
  for (const id of ids) {
    images.delete(id);
    await fs.rm(dirOf(id), { recursive: true, force: true });
  }
  notifyRoom(req.params.room);
  logActivity(req, { room: req.params.room, id: null, ideas: [] }, 'clear', { n: ids.length, who: 'オーサー' });
  res.json({ deleted: ids.length });
});

// 削除できるのは、アップロードした本人（削除キーを持つ端末）とオーサーだけ
app.delete('/api/images/:id', async (req, res) => {
  const m = getLive(req.params.id);
  if (!m) return res.status(404).json({ error: 'not_found' });
  if (!isOwner(req, m) && !adminOf(req)) return res.status(403).json({ error: 'forbidden' });
  logActivity(req, m, 'delete', adminOf(req) && !isOwner(req, m) ? { who: 'オーサー' } : {});
  await removeImage(m.id);
  res.status(204).end();
});

// 名前・キャプション・仮タイトルの編集（アップロードした本人とオーサーだけ）
app.patch('/api/images/:id', express.json({ limit: '16kb' }), async (req, res) => {
  const m = getLive(req.params.id);
  if (!m) return res.status(404).json({ error: 'not_found' });
  if (!isOwner(req, m) && !adminOf(req)) return res.status(403).json({ error: 'forbidden' });
  const b = req.body || {};
  const admin = Boolean(adminOf(req));
  const fromRoom = m.room;
  // ルームを移すのはオーサーだけ
  if ('room' in b && admin) {
    const r = String(b.room || '');
    if (!config.rooms.includes(r)) return res.status(400).json({ error: 'room' });
    m.room = r;
  }
  if ('author' in b) m.author = oneLine(b.author, LIMITS.author);
  if ('caption' in b) m.caption = multiLine(b.caption, LIMITS.caption);
  if ('titleJa' in b || 'titleFr' in b) {
    const ja = oneLine(b.titleJa, LIMITS.title);
    const fr = oneLine(b.titleFr, LIMITS.title);
    const i = m.ideas.findIndex((x) => x.initial);
    if (!ja && !fr) {
      if (i !== -1) m.ideas.splice(i, 1);
    } else if (i !== -1) Object.assign(m.ideas[i], { ja, fr, by: m.author });
    else m.ideas.unshift({ id: newIdeaId(), ja, fr, by: m.author, at: m.createdAt, byVoter: m.ownerVoter || null, voters: [], initial: true });
  }
  m.updatedAt = Date.now();
  await saveMeta(m);
  notifyRoom(m.room);
  if (fromRoom !== m.room) notifyRoom(fromRoom);
  logActivity(req, m, 'edit', fromRoom !== m.room ? { from: fromRoom } : {});
  res.json({ image: publicMeta(m, voterOf(req)) });
});

// タイトル案を出す（{ ja, fr, name }。どちらか一方だけでもよい）。同じ案がもうあれば、それに +1
app.post('/api/images/:id/ideas', express.json({ limit: '8kb' }), async (req, res) => {
  const m = getLive(req.params.id);
  if (!m) return res.status(404).json({ error: 'not_found' });
  const voter = voterOf(req);
  if (!voter) return res.status(400).json({ error: 'voter' });
  if (!rateOk(`idea:${req.ip}`, 300)) return res.status(429).json({ error: 'rate' });
  const b = req.body || {};
  const ja = oneLine(b.ja, LIMITS.title);
  const fr = oneLine(b.fr, LIMITS.title);
  if (!ja && !fr) return res.status(400).json({ error: 'empty' });
  const same = m.ideas.find((x) => x.ja === ja && x.fr === fr);
  if (same) {
    if (same.byVoter !== voter && !same.voters.includes(voter)) {
      same.voters.push(voter);
      logActivity(req, m, 'vote', { idea: { ja, fr }, on: true });
    }
  } else {
    if (m.ideas.length >= IDEA_MAX) return res.status(409).json({ error: 'ideas_full' });
    m.ideas.push({ id: newIdeaId(), ja, fr, by: oneLine(b.name, LIMITS.author), at: Date.now(), byVoter: voter, voters: [] });
    logActivity(req, m, 'idea', { idea: { ja, fr } });
  }
  m.updatedAt = Date.now();
  await saveMeta(m);
  notifyRoom(m.room);
  res.status(201).json({ image: publicMeta(m, voter) });
});

// 案に +1（{ on: false } で取り消し）。1 人が何個の案に +1 してもよい
app.post('/api/images/:id/ideas/:idea/vote', express.json({ limit: '1kb' }), async (req, res) => {
  const m = getLive(req.params.id);
  if (!m) return res.status(404).json({ error: 'not_found' });
  const voter = voterOf(req);
  if (!voter) return res.status(400).json({ error: 'voter' });
  if (!rateOk(`like:${req.ip}`, 1200)) return res.status(429).json({ error: 'rate' });
  const x = m.ideas.find((y) => y.id === req.params.idea);
  if (!x) return res.status(404).json({ error: 'idea' });
  const want = req.body?.on !== false;
  if (want && x.byVoter && x.byVoter === voter) return res.status(403).json({ error: 'own_idea' });
  const i = x.voters.indexOf(voter);
  if (want && i === -1 && x.voters.length < 20000) x.voters.push(voter);
  else if (!want && i !== -1) x.voters.splice(i, 1);
  else return res.json({ image: publicMeta(m, voter) });
  logActivity(req, m, 'vote', { idea: { ja: x.ja, fr: x.fr }, on: want });
  m.updatedAt = Date.now();
  await saveMeta(m);
  notifyRoom(m.room);
  res.json({ image: publicMeta(m, voter) });
});

// 案を直す（{ ja, fr }。出した人とオーサー。仮タイトルはアップロードした本人も）。+1 の数はそのまま
app.patch('/api/images/:id/ideas/:idea', express.json({ limit: '8kb' }), async (req, res) => {
  const m = getLive(req.params.id);
  if (!m) return res.status(404).json({ error: 'not_found' });
  const voter = voterOf(req);
  if (!rateOk(`idea:${req.ip}`, 300)) return res.status(429).json({ error: 'rate' });
  const x = m.ideas.find((y) => y.id === req.params.idea);
  if (!x) return res.status(404).json({ error: 'idea' });
  const ok = (voter && x.byVoter === voter) || adminOf(req) || (x.initial && isOwner(req, m));
  if (!ok) return res.status(403).json({ error: 'forbidden' });
  const ja = oneLine(req.body?.ja, LIMITS.title);
  const fr = oneLine(req.body?.fr, LIMITS.title);
  if (!ja && !fr) return res.status(400).json({ error: 'empty' });
  x.ja = ja;
  x.fr = fr;
  // アイデアを出した人の名前を直すのはオーサーだけ
  if (adminOf(req) && 'by' in (req.body || {})) x.by = oneLine(req.body.by, LIMITS.author);
  logActivity(req, m, 'ideaEdit', { idea: { ja, fr } });
  m.updatedAt = Date.now();
  await saveMeta(m);
  notifyRoom(m.room);
  res.json({ image: publicMeta(m, voter) });
});

// 名前を変えたら、その人がアップロードした写真の名前と、出したアイデアの名前も変える（同じ端末＝同じ投票者IDのものだけ）
// ルームのリストを開いている人の「ここにいます」（15 秒ごと）。名前を入れたときにもすぐ送る
app.post('/api/hello', (req, res) => {
  const voter = voterOf(req);
  if (!voter) return res.status(400).json({ error: 'voter' });
  if (!rateOk(`hello:${req.ip}`, 2000)) return res.status(429).json({ error: 'rate' });
  const room = String(req.query.room || '');
  touchOnline(voter, nameOf(req), config.rooms.includes(room) ? room : online.get(voter)?.where ?? null);
  res.set('Cache-Control', 'no-store').json({ ok: true, notices: noticesFor(config.rooms.includes(room) ? room : null) });
});

app.post('/api/me/name', express.json({ limit: '1kb' }), async (req, res) => {
  const voter = voterOf(req);
  if (!voter) return res.status(400).json({ error: 'voter' });
  const name = oneLine(req.body?.name, LIMITS.author);
  if (!name) return res.status(400).json({ error: 'empty' });
  if (!rateOk(`name:${req.ip}`, 60)) return res.status(429).json({ error: 'rate' });
  const rooms = new Set();
  let photos = 0;
  let ideas = 0;
  for (const m of images.values()) {
    if (!isLive(m)) continue;
    let changed = false;
    if (m.ownerVoter === voter && m.author !== name) {
      m.author = name;
      photos++;
      changed = true;
    }
    for (const x of m.ideas || []) {
      if (x.byVoter === voter && x.by !== name) {
        x.by = name;
        ideas++;
        changed = true;
      }
    }
    if (!changed) continue;
    m.updatedAt = Date.now();
    await saveMeta(m);
    rooms.add(m.room);
  }
  for (const r of rooms) notifyRoom(r);
  res.json({ photos, ideas });
});

// 案を取り消す（出した人とオーサー。仮タイトルはアップロードした本人も）
app.delete('/api/images/:id/ideas/:idea', async (req, res) => {
  const m = getLive(req.params.id);
  if (!m) return res.status(404).json({ error: 'not_found' });
  const voter = voterOf(req);
  const i = m.ideas.findIndex((y) => y.id === req.params.idea);
  if (i === -1) return res.status(404).json({ error: 'idea' });
  const x = m.ideas[i];
  const ok = (voter && x.byVoter === voter) || adminOf(req) || (x.initial && isOwner(req, m));
  if (!ok) return res.status(403).json({ error: 'forbidden' });
  m.ideas.splice(i, 1);
  logActivity(req, m, 'ideaDel', { idea: { ja: x.ja, fr: x.fr } });
  m.updatedAt = Date.now();
  await saveMeta(m);
  notifyRoom(m.room);
  res.json({ image: publicMeta(m, voter) });
});

// ---------------------------------------------------------------- 管理画面（オーサーだけ）
// 各ルームの写真・数・いる人と、活動の記録。画面は 2 秒ごとに ?since=前に受け取った番号 で取りに来る
app.get('/admin', (req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(__dirname, 'public', 'admin.html')));
// オーサーがルームにメッセージを送る（{ target: 'all' | ルーム ID, ja, fr }）。文が空なら、その送り先のメッセージを消す
app.post('/api/admin/notice', express.json({ limit: '8kb' }), (req, res) => {
  if (!adminOf(req)) return res.status(403).json({ error: 'forbidden' });
  const target = String(req.body?.target || 'all');
  if (target !== 'all' && !config.rooms.includes(target)) return res.status(400).json({ error: 'room' });
  const ja = multiLine(req.body?.ja, NOTICE_MAX);
  const fr = multiLine(req.body?.fr, NOTICE_MAX);
  if (!ja && !fr) notices.delete(target);
  else notices.set(target, { id: newIdeaId(), target, ja, fr, at: Date.now() });
  for (const r of target === 'all' ? config.rooms : [target]) notifyRoom(r);
  res.json({ notices: [...notices.values()] });
});

app.get('/api/admin/overview', (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!adminOf(req)) return res.status(403).json({ error: 'forbidden' });
  const since = Math.max(0, Number(req.query.since) || 0);
  const rooms = config.rooms.map((id) => ({
    id,
    people: peopleIn(id),
    images: [...images.values()]
      .filter((m) => m.room === id && isLive(m))
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((m) => {
        const p = publicMeta(m);
        return {
          id: p.id, author: p.author, caption: p.caption, createdAt: p.createdAt, hasPreview: p.hasPreview,
          titleJa: p.titleJa, titleFr: p.titleFr, likes: p.likes, cheers: p.cheers, reactions: p.reactions,
          ideas: p.ideas.length, votes: p.ideas.reduce((a, x) => a + x.votes, 0),
        };
      }),
  }));
  const fresh = activity.filter((a) => a.seq > since).slice(-300).map(({ voter, ...a }) => a);
  res.json({ now: Date.now(), seq: activitySeq, rooms, online: onlineList(), activity: fresh, realtime: config.realtime, notices: [...notices.values()] });
});

app.get('/f/:id/:kind', (req, res) => {
  const m = getLive(req.params.id);
  const kind = req.params.kind;
  // 原本は配らない（表示用とサムネイルだけ）
  if (!m || !['display', 'thumb'].includes(kind) || !m.hasPreview) return res.status(404).end();
  const left = Math.max(0, Math.floor((expOf(m) - Date.now()) / 1000));
  const headers = { 'Cache-Control': `private, max-age=${left}, immutable` };
  res.sendFile(path.join(dirOf(m.id), `${kind}.webp`), { headers });
});

// --- GitHub ユーザーを確かめて、オーサーならログイン状態にする
async function loginWithGithubToken(req, res, token) {
  const userRes = await fetch('https://api.github.com/user', {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'inalco-image-board' },
  });
  const user = await userRes.json();
  if (String(user.login || '').toLowerCase() !== config.adminGithubUser) return null;
  res.cookie(COOKIE, makeToken({ login: user.login, exp: Date.now() + 7 * 86400_000 }), cookieOpts(req, 7 * 86400_000));
  return user.login;
}

// --- GitHub ログイン（デバイスフロー）: github.com/login/device でコードを入力してもらう
const deviceLogins = new Map(); // handle -> { deviceCode, interval, nextPollAt, expiresAt }

app.post('/auth/device/start', async (req, res) => {
  if (githubLogin !== 'device') return res.status(404).json({ error: 'disabled' });
  if (!rateOk(`device:${req.ip}`, 30)) return res.status(429).json({ error: 'rate' });
  try {
    const r = await fetch('https://github.com/login/device/code', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: config.githubClientId }),
    });
    const d = await r.json();
    if (!d.device_code) {
      console.error('device code request failed:', d.error || r.status);
      return res.status(502).json({ error: d.error === 'device_flow_disabled' ? 'device_flow_disabled' : 'github' });
    }
    const handle = crypto.randomBytes(18).toString('base64url');
    const interval = Number(d.interval) || 5;
    deviceLogins.set(handle, {
      deviceCode: d.device_code,
      interval,
      nextPollAt: Date.now() + interval * 1000,
      expiresAt: Date.now() + (Number(d.expires_in) || 900) * 1000,
    });
    res.json({ handle, userCode: d.user_code, verificationUri: d.verification_uri, interval, expiresIn: d.expires_in });
  } catch (e) {
    console.error('device code request failed:', e);
    res.status(502).json({ error: 'github' });
  }
});

app.post('/auth/device/poll', express.json({ limit: '1kb' }), async (req, res) => {
  const handle = String(req.body?.handle || '');
  const p = deviceLogins.get(handle);
  if (!p || p.expiresAt < Date.now()) {
    deviceLogins.delete(handle);
    return res.json({ status: 'expired' });
  }
  // GitHub が決めた間隔より早くは問い合わせない
  if (Date.now() < p.nextPollAt) return res.json({ status: 'pending', interval: p.interval });
  p.nextPollAt = Date.now() + p.interval * 1000;
  try {
    const r = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: config.githubClientId,
        device_code: p.deviceCode,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      }),
    });
    const d = await r.json();
    if (d.access_token) {
      deviceLogins.delete(handle);
      const login = await loginWithGithubToken(req, res, d.access_token);
      return res.json(login ? { status: 'ok', login } : { status: 'forbidden' });
    }
    if (d.error === 'authorization_pending') return res.json({ status: 'pending', interval: p.interval });
    if (d.error === 'slow_down') {
      p.interval = Number(d.interval) || p.interval + 5;
      p.nextPollAt = Date.now() + p.interval * 1000;
      return res.json({ status: 'pending', interval: p.interval });
    }
    deviceLogins.delete(handle);
    if (d.error === 'access_denied') return res.json({ status: 'denied' });
    if (d.error === 'expired_token' || d.error === 'token_expired') return res.json({ status: 'expired' });
    console.error('device token request failed:', d.error);
    res.json({ status: 'error' });
  } catch (e) {
    console.error('device token request failed:', e);
    res.json({ status: 'pending', interval: p.interval }); // 一時的な通信エラーは待って再試行
  }
});

// --- GitHub ログイン（通常の Web フロー。固定の公開 URL がある場合）
app.get('/auth/github', (req, res) => {
  if (githubLogin !== 'web') return res.status(404).send('GitHub login is not configured');
  const state = crypto.randomBytes(16).toString('base64url');
  const back = typeof req.query.back === 'string' && /^\/[A-Za-z0-9/_-]*$/.test(req.query.back) ? req.query.back : '/';
  res.cookie('oauth_state', makeToken({ state, back, exp: Date.now() + 10 * 60_000 }), cookieOpts(req, 10 * 60_000));
  const u = new URL('https://github.com/login/oauth/authorize');
  u.searchParams.set('client_id', config.githubClientId);
  u.searchParams.set('redirect_uri', `${baseUrl(req)}/auth/github/callback`);
  u.searchParams.set('state', state);
  u.searchParams.set('allow_signup', 'false');
  res.redirect(u.toString());
});

app.get('/auth/github/callback', async (req, res) => {
  const saved = readToken(parseCookies(req).oauth_state);
  res.clearCookie('oauth_state', { path: '/' });
  if (githubLogin !== 'web' || !saved || saved.state !== req.query.state || !req.query.code) {
    return res.status(400).send('ログインに失敗しました（もう一度お試しください）');
  }
  try {
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: config.githubClientId,
        client_secret: config.githubClientSecret,
        code: String(req.query.code),
        redirect_uri: `${baseUrl(req)}/auth/github/callback`,
      }),
    });
    const { access_token: token } = await tokenRes.json();
    if (!token) throw new Error('no access token');
    if (!(await loginWithGithubToken(req, res, token))) {
      return res.status(403).send('このGitHubアカウントはオーサーではありません');
    }
    res.redirect(saved.back || '/');
  } catch (e) {
    console.error('github login failed:', e);
    res.status(502).send('GitHub との通信に失敗しました');
  }
});

// --- 予備: パスワードでオーサーとしてログイン（ADMIN_PASSWORD を設定したときだけ）
// まちがえた回数を IP ごとに数える。15 分のあいだに 10 回まちがえたら、そこから 15 分は受け付けない（正しいパスワードでも）
const LOGIN_MAX_FAILS = 10;
const LOGIN_LOCK_MS = 15 * 60_000;
const loginFails = new Map(); // ip -> { count, reset }
app.post('/auth/password', express.json({ limit: '2kb' }), (req, res) => {
  if (!config.adminPassword) return res.status(404).json({ error: 'disabled' });
  const now = Date.now();
  let f = loginFails.get(req.ip);
  if (f && f.reset < now) {
    loginFails.delete(req.ip);
    f = null;
  }
  if (f && f.count >= LOGIN_MAX_FAILS) {
    const wait = Math.ceil((f.reset - now) / 1000);
    return res.status(429).set('Retry-After', String(wait)).json({ error: 'locked', minutes: Math.ceil(wait / 60) });
  }
  if (!safeEqual(String(req.body?.password || ''), config.adminPassword)) {
    if (!f) loginFails.set(req.ip, (f = { count: 0, reset: now + LOGIN_LOCK_MS }));
    f.count++;
    if (f.count >= LOGIN_MAX_FAILS) {
      f.reset = now + LOGIN_LOCK_MS;
      console.warn(`login locked for ${LOGIN_LOCK_MS / 60_000} min: ${req.ip}`);
    }
    return res.status(401).json({ error: 'password', left: Math.max(0, LOGIN_MAX_FAILS - f.count) });
  }
  loginFails.delete(req.ip);
  res.cookie(COOKIE, makeToken({ login: 'author', exp: Date.now() + 7 * 86400_000 }), cookieOpts(req, 7 * 86400_000));
  res.json({ ok: true });
});

app.post('/auth/logout', (req, res) => {
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
});

// ---------------------------------------------------------------- 起動
await loadExisting();
await cleanup();
setInterval(() => {
  cleanup().catch((e) => console.error('cleanup failed:', e));
  const now = Date.now();
  for (const [ip, h] of hits) if (h.reset < now) hits.delete(ip);
  for (const [k, p] of deviceLogins) if (p.expiresAt < now) deviceLogins.delete(k);
  for (const [ip, f] of loginFails) if (f.reset < now) loginFails.delete(ip);
  for (const [ip, f] of entryFails) if (f.reset < now) entryFails.delete(ip);
  for (const [v, p] of online) if (now - p.at > 30 * 60_000) online.delete(v);
}, 60_000);

app.listen(config.port, () => {
  console.log(`INALCO image board: http://localhost:${config.port}`);
  console.log(`  rooms: ${config.rooms.join(', ')} / TTL: ${config.ttlHours}h / data: ${config.dataDir}`);
  if (config.entryWords.length) console.log(`  entry passphrase: on (${config.entryWords.length} words)`);
  if (config.deleteAt) console.log(`  photos deleted at: ${new Date(config.deleteAt).toISOString()}`);
  console.log(`  author login: ${githubLogin ? `GitHub ${githubLogin} flow (@${config.adminGithubUser})` : config.adminPassword ? 'password' : 'disabled'} / realtime: ${config.realtime}`);
  const ri = Object.keys(roomInfo()).length;
  console.log(`  room names and members: ${ri ? `${path.basename(ROOM_INFO_FILE)} (${ri} rooms)` : 'none'}`);
});
