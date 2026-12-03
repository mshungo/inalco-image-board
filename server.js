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
import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MB = 1024 * 1024;

// ---------------------------------------------------------------- 設定
const str = (k, d = '') => (process.env[k] ?? d).trim();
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
  keepOriginal: str('KEEP_ORIGINAL', 'true') !== 'false',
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
const isLive = (m) => m.expiresAt > Date.now();

// タイトルの候補: 投稿した人の仮タイトル（id 'u'）と、みんなの案
function titleCandidates(m) {
  const list = [];
  if (m.titleJa || m.titleFr) {
    list.push({ id: 'u', ja: m.titleJa, fr: m.titleFr, name: m.author, uploader: true, createdAt: m.createdAt });
  }
  for (const p of m.proposals || []) list.push({ id: p.id, ja: p.ja, fr: p.fr, name: p.name, uploader: false, createdAt: p.createdAt });
  return list;
}

// いちばん票が多い案が作品のタイトル。同数なら先に出た案（仮タイトルが最優先）
function tallyTitles(m) {
  const counts = {};
  for (const pid of Object.values(m.titleVotes || {})) counts[pid] = (counts[pid] || 0) + 1;
  const candidates = titleCandidates(m).map((c) => ({ ...c, votes: counts[c.id] || 0 }));
  let winner = null;
  for (const c of candidates) if (!winner || c.votes > winner.votes) winner = c;
  return { candidates, winner };
}

// voter: 閲覧者の投票者IDのハッシュ（その人がイイネ・投票済みかを返すため）
function publicMeta(m, voter = null) {
  const { deleteKeyHash, voters = [], comments = [], proposals, titleVotes = {}, ...rest } = m;
  const { candidates, winner } = tallyTitles(m);
  const myVote = voter ? titleVotes[voter] : null;
  return {
    ...rest,
    likes: voters.length,
    liked: Boolean(voter && voters.includes(voter)),
    comments: comments.map(({ keyHash, ...c }) => c),
    proposals: candidates,
    title: winner ? { id: winner.id, ja: winner.ja, fr: winner.fr, votes: winner.votes, uploader: winner.uploader } : null,
    myTitleVote: myVote && candidates.some((c) => c.id === myVote) ? myVote : null,
  };
}

// ---------------------------------------------------------------- 入力の整形（名前・説明・タグ・コメント）
const oneLine = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const multiLine = (s, max) =>
  String(s ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);

// タグ: 配列か文字列。「#」かカンマがあればそれで区切り、なければ空白で区切る。8個まで・1つ24文字まで
function parseTags(v) {
  let parts;
  if (Array.isArray(v)) parts = v;
  else {
    const s = String(v ?? '');
    parts = /[#,、，]/.test(s) ? s.split(/[#,、，\n]+/) : s.split(/\s+/);
  }
  const out = [];
  for (const p of parts) {
    const tag = oneLine(String(p).replace(/^[#＃]+/, ''), 24);
    if (tag && !out.some((o) => o.toLowerCase() === tag.toLowerCase())) out.push(tag);
    if (out.length >= 8) break;
  }
  return out;
}

const LIMITS = { author: 40, caption: 600, comment: 300, comments: 300, title: 60, proposals: 40 };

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
      if (!Array.isArray(meta.comments)) meta.comments = [];
      if (!Array.isArray(meta.tags)) meta.tags = [];
      meta.caption ??= '';
      meta.titleJa ??= '';
      meta.titleFr ??= '';
      if (!Array.isArray(meta.proposals)) meta.proposals = [];
      if (!meta.titleVotes || typeof meta.titleVotes !== 'object') meta.titleVotes = {};
      meta.updatedAt ??= meta.createdAt;
      images.set(meta.id, meta);
    } catch {
      await fs.rm(dirOf(e.name), { recursive: true, force: true });
    }
  }
}

async function cleanup() {
  for (const [id, m] of images) if (!isLive(m)) await removeImage(id);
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

  // 6) それでも無理なら、プレビューなしで原本だけ保管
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

async function processFile(file, room, { author, caption, tags, titleJa, titleFr }) {
  const buf = await fs.readFile(file.path);
  const name = fixName(file.originalname);
  const ext = extOf(name);
  const norm = await normalize(buf, ext, file.mimetype);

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
    const keepOriginal = config.keepOriginal || !norm.input;
    if (keepOriginal) {
      await fs.copyFile(file.path, path.join(dir, 'original'));
      diskBytes += buf.length;
    }

    const now = Date.now();
    const meta = {
      id,
      room,
      name,
      ext,
      author,
      caption,
      tags,
      titleJa, // 投稿した人の仮タイトル
      titleFr,
      size: buf.length,
      width,
      height,
      animated,
      hasPreview: Boolean(norm.input),
      hasOriginal: keepOriginal,
      format: norm.via,
      createdAt: now,
      updatedAt: now,
      expiresAt: now + TTL_MS,
      diskBytes,
      deleteKeyHash: sha256(deleteKey).toString('hex'),
      voters: [],
      comments: [],
      proposals: [], // みんなのタイトル案
      titleVotes: {}, // 投票者 → 案の id（1人1票）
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
  });
});

app.get('/api/me', (req, res) => {
  const a = adminOf(req);
  res.set('Cache-Control', 'no-store').json({ admin: Boolean(a), login: a?.login || null });
});

app.get('/api/rooms', (req, res) => {
  const counts = Object.fromEntries(config.rooms.map((r) => [r, 0]));
  for (const m of images.values()) if (isLive(m) && m.room in counts) counts[m.room]++;
  res.set('Cache-Control', 'no-store').json({ rooms: config.rooms.map((id) => ({ id, count: counts[id] })) });
});

app.get('/api/rooms/:room/images', roomParam, (req, res) => {
  const voter = voterOf(req);
  const list = [...images.values()]
    .filter((m) => m.room === req.params.room && isLive(m))
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((m) => publicMeta(m, voter));
  res.set('Cache-Control', 'no-store').json({ images: list, now: Date.now() });
});

app.get('/api/rooms/:room/events', roomParam, (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  // hello / ping は「SSE が本当に届いているか」をクライアントが判断するために送る
  res.write('retry: 5000\nevent: hello\ndata: {}\n\n');
  const room = req.params.room;
  if (!listeners.has(room)) listeners.set(room, new Set());
  listeners.get(room).add(res);
  const ping = setInterval(() => res.write('event: ping\ndata: {}\n\n'), 15_000);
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
      let tags = req.body?.tags;
      try {
        tags = JSON.parse(tags);
      } catch {} // JSON でなければ文字列のまま区切る
      const info = {
        author: oneLine(req.body?.author, LIMITS.author),
        caption: multiLine(req.body?.caption, LIMITS.caption),
        tags: parseTags(tags),
        titleJa: oneLine(req.body?.titleJa, LIMITS.title),
        titleFr: oneLine(req.body?.titleFr, LIMITS.title),
      };
      const result = await processLimit(() => processFile(f, req.params.room, info));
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
  }
  res.json({ likes: m.voters.length, liked: m.voters.includes(voter) });
});

// 削除できるのは、アップロードした本人（削除キーを持つ端末）とオーサーだけ
app.delete('/api/images/:id', async (req, res) => {
  const m = getLive(req.params.id);
  if (!m) return res.status(404).json({ error: 'not_found' });
  if (!isOwner(req, m) && !adminOf(req)) return res.status(403).json({ error: 'forbidden' });
  await removeImage(m.id);
  res.status(204).end();
});

// 名前・仮タイトル・タグの編集（アップロードした本人とオーサーだけ）
app.patch('/api/images/:id', express.json({ limit: '16kb' }), async (req, res) => {
  const m = getLive(req.params.id);
  if (!m) return res.status(404).json({ error: 'not_found' });
  if (!isOwner(req, m) && !adminOf(req)) return res.status(403).json({ error: 'forbidden' });
  const b = req.body || {};
  if ('author' in b) m.author = oneLine(b.author, LIMITS.author);
  if ('caption' in b) m.caption = multiLine(b.caption, LIMITS.caption);
  if ('tags' in b) m.tags = parseTags(b.tags);
  if ('titleJa' in b) m.titleJa = oneLine(b.titleJa, LIMITS.title);
  if ('titleFr' in b) m.titleFr = oneLine(b.titleFr, LIMITS.title);
  m.updatedAt = Date.now();
  await saveMeta(m);
  notifyRoom(m.room);
  res.json({ image: publicMeta(m, voterOf(req)) });
});

// ---- タイトル案（誰でも出せる。日本語・フランス語のどちらか片方でもよい）
const sameText = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

app.post('/api/images/:id/titles', express.json({ limit: '4kb' }), async (req, res) => {
  const m = getLive(req.params.id);
  if (!m) return res.status(404).json({ error: 'not_found' });
  if (!rateOk(`title:${req.ip}`, 300)) return res.status(429).json({ error: 'rate' });
  const ja = oneLine(req.body?.ja, LIMITS.title);
  const fr = oneLine(req.body?.fr, LIMITS.title);
  if (!ja && !fr) return res.status(400).json({ error: 'empty' });
  if (titleCandidates(m).some((c) => sameText(c.ja || '', ja) && sameText(c.fr || '', fr))) {
    return res.status(409).json({ error: 'duplicate' });
  }
  if (m.proposals.length >= LIMITS.proposals) return res.status(409).json({ error: 'too_many' });
  const titleKey = crypto.randomBytes(18).toString('base64url');
  const p = {
    id: crypto.randomBytes(6).toString('base64url'),
    ja,
    fr,
    name: oneLine(req.body?.name, LIMITS.author),
    createdAt: Date.now(),
    keyHash: sha256(titleKey).toString('hex'),
  };
  m.proposals.push(p);
  m.updatedAt = Date.now();
  await saveMeta(m);
  notifyRoom(m.room);
  res.status(201).json({ proposalId: p.id, titleKey, image: publicMeta(m, voterOf(req)) });
});

// 案を消せるのは出した本人とオーサーだけ（仮タイトルは編集で直す）
app.delete('/api/images/:id/titles/:pid', async (req, res) => {
  const m = getLive(req.params.id);
  const i = m ? m.proposals.findIndex((p) => p.id === req.params.pid) : -1;
  if (i === -1) return res.status(404).json({ error: 'not_found' });
  const key = String(req.get('x-title-key') || '');
  const mine = key && safeEqual(sha256(key).toString('hex'), m.proposals[i].keyHash);
  if (!mine && !adminOf(req)) return res.status(403).json({ error: 'forbidden' });
  const [p] = m.proposals.splice(i, 1);
  for (const [v, pid] of Object.entries(m.titleVotes)) if (pid === p.id) delete m.titleVotes[v];
  m.updatedAt = Date.now();
  await saveMeta(m);
  notifyRoom(m.room);
  res.json({ image: publicMeta(m, voterOf(req)) });
});

// 投票（1枚につき1人1票。別の案に入れると票が移る。{ vote: false } で取り消し）
app.post('/api/images/:id/titles/:pid/vote', express.json({ limit: '1kb' }), async (req, res) => {
  const m = getLive(req.params.id);
  if (!m) return res.status(404).json({ error: 'not_found' });
  const voter = voterOf(req);
  if (!voter) return res.status(400).json({ error: 'voter' });
  if (!rateOk(`vote:${req.ip}`, 1200)) return res.status(429).json({ error: 'rate' });
  const pid = req.params.pid;
  if (!titleCandidates(m).some((c) => c.id === pid)) return res.status(404).json({ error: 'not_found' });
  const want = req.body?.vote !== false;
  const before = m.titleVotes[voter];
  if (want) m.titleVotes[voter] = pid;
  else if (before === pid) delete m.titleVotes[voter];
  if (m.titleVotes[voter] !== before) {
    m.updatedAt = Date.now();
    await saveMeta(m);
    notifyRoom(m.room);
  }
  res.json({ image: publicMeta(m, voter) });
});

// コメント（誰でも書ける。消せるのは書いた本人とオーサー）
app.post('/api/images/:id/comments', express.json({ limit: '8kb' }), async (req, res) => {
  const m = getLive(req.params.id);
  if (!m) return res.status(404).json({ error: 'not_found' });
  if (!rateOk(`comment:${req.ip}`, 300)) return res.status(429).json({ error: 'rate' });
  const text = multiLine(req.body?.text, LIMITS.comment);
  if (!text) return res.status(400).json({ error: 'empty' });
  if (m.comments.length >= LIMITS.comments) return res.status(409).json({ error: 'too_many' });
  const commentKey = crypto.randomBytes(18).toString('base64url');
  const c = {
    id: crypto.randomBytes(6).toString('base64url'),
    name: oneLine(req.body?.name, LIMITS.author),
    text,
    createdAt: Date.now(),
    keyHash: sha256(commentKey).toString('hex'),
  };
  m.comments.push(c);
  m.updatedAt = Date.now();
  await saveMeta(m);
  notifyRoom(m.room);
  res.status(201).json({ commentId: c.id, commentKey, image: publicMeta(m, voterOf(req)) });
});

app.delete('/api/images/:id/comments/:cid', async (req, res) => {
  const m = getLive(req.params.id);
  const i = m ? m.comments.findIndex((c) => c.id === req.params.cid) : -1;
  if (i === -1) return res.status(404).json({ error: 'not_found' });
  const key = String(req.get('x-comment-key') || '');
  const mine = key && safeEqual(sha256(key).toString('hex'), m.comments[i].keyHash);
  if (!mine && !adminOf(req)) return res.status(403).json({ error: 'forbidden' });
  m.comments.splice(i, 1);
  m.updatedAt = Date.now();
  await saveMeta(m);
  notifyRoom(m.room);
  res.status(204).end();
});

app.get('/f/:id/:kind', (req, res) => {
  const m = getLive(req.params.id);
  const kind = req.params.kind;
  if (!m || !['display', 'thumb', 'original'].includes(kind)) return res.status(404).end();
  const left = Math.max(0, Math.floor((m.expiresAt - Date.now()) / 1000));
  const headers = { 'Cache-Control': `private, max-age=${left}, immutable` };
  if (kind === 'original') {
    if (!m.hasOriginal) return res.status(404).end();
    // 原本はどんな中身でもブラウザで実行させず、必ずダウンロードとして渡す
    return res.download(path.join(dirOf(m.id), 'original'), m.name, { headers: { ...headers, 'Content-Type': 'application/octet-stream' } });
  }
  if (!m.hasPreview) return res.status(404).end();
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
app.post('/auth/password', express.json({ limit: '2kb' }), (req, res) => {
  if (!config.adminPassword) return res.status(404).json({ error: 'disabled' });
  if (!safeEqual(String(req.body?.password || ''), config.adminPassword)) return res.status(401).json({ error: 'password' });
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
}, 60_000);

app.listen(config.port, () => {
  console.log(`INALCO image board: http://localhost:${config.port}`);
  console.log(`  rooms: ${config.rooms.join(', ')} / TTL: ${config.ttlHours}h / data: ${config.dataDir}`);
  console.log(`  author login: ${githubLogin ? `GitHub ${githubLogin} flow (@${config.adminGithubUser})` : config.adminPassword ? 'password' : 'disabled'} / realtime: ${config.realtime}`);
});
