// 練習用デモの「サーバー」
// 本番の server.js と同じ API（/api/...）を、ブラウザの中で真似します。画面（app.js）は本番とまったく同じものです。
// 写真・タイトル・キャプション・コメントは、この端末のブラウザ（IndexedDB）にだけ保存され、ほかの人には見えません。
// tools/demo.mjs が、このファイルを app.js より先に読み込む index.html を作ります。
(() => {
  const ROOMS = ['1', '2', '3'];
  const TTL = 24 * 3600_000;
  const MAX_FILE_MB = 30;
  const LIMITS = { author: 40, caption: 600, comment: 300, comments: 300, title: 60 };
  const ROOT = new URL('./', document.currentScript.src); // demo/ のフォルダ
  const BASE = (document.documentElement.dataset.base || '').replace(/\/+$/, '');
  const SEEDED_KEY = 'inalco.demo.v6'; // 見本の中身を変えたら番号を上げる（前の見本は消して入れ直す）

  // GitHub Pages では /demo/r/1 のような場所を直接開けないので、入口のページが ?path=/r/1 を付けて連れてくる
  const q = new URLSearchParams(location.search);
  if (q.get('path') && /^\/r\/[\w-]+(\/i\/[\w-]{12})?\/?$/.test(q.get('path'))) {
    history.replaceState(null, '', BASE + q.get('path') + location.hash);
  }

  // ---------------------------------------------------------------- 保存（IndexedDB。使えなければメモリだけ）
  const images = new Map(); // id -> { id, meta, display, thumb, original }
  const dbp = new Promise((resolve) => {
    try {
      const r = indexedDB.open('inalco-demo', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('images', { keyPath: 'id' });
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  async function tx(mode, fn) {
    const db = await dbp;
    if (!db) return null;
    return new Promise((resolve) => {
      const t = db.transaction('images', mode);
      const req = fn(t.objectStore('images'));
      t.oncomplete = () => resolve(req?.result ?? null);
      t.onerror = t.onabort = () => resolve(null);
    });
  }
  const save = (rec) => tx('readwrite', (s) => s.put(rec));
  const drop = (id) => tx('readwrite', (s) => s.delete(id));

  // ---------------------------------------------------------------- 小さな道具
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const randomId = (bytes) =>
    btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const oneLine = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  const multiLine = (s, max) =>
    String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
  // ---------------------------------------------------------------- 公開用の情報（server.js の publicMeta と同じ形）
  function publicMeta(m, voter) {
    const { deleteKey, voters, comments, tags, ...rest } = m;
    return {
      ...rest,
      likes: voters.length,
      liked: Boolean(voter && voters.includes(voter)),
      comments: comments.map(({ key, ...c }) => c),
    };
  }
  // ---------------------------------------------------------------- 画像の変換（ブラウザの canvas で WebP に）
  async function decode(file) {
    try {
      return await createImageBitmap(file); // 写真の向き（EXIF）はブラウザが直す
    } catch {}
    // SVG などは <img> で読んでから
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return await createImageBitmap(img);
    } catch {
      return null; // HEIC（Safari 以外）など、このブラウザで読めない形式
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function resized(bmp, max, quality) {
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * s));
    c.height = Math.max(1, Math.round(bmp.height * s));
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise((r) => c.toBlob(r, 'image/webp', quality));
  }

  async function addImage(file, room, info, { createdAt = Date.now() } = {}) {
    const name = oneLine(file.name || 'image', 200) || 'image';
    const ext = (/\.([A-Za-z0-9]{1,10})$/.exec(name)?.[1] || '').toLowerCase();
    const bmp = await decode(file);
    if (!bmp && !/^image\//.test(file.type) && !/^(heic|heif|hif|avif|jxl|tiff?|psd|dng|cr2|cr3|nef|arw|orf|rw2|raf)$/.test(ext)) {
      return { status: 415, json: { error: 'not_image' } };
    }
    const rec = { id: randomId(9), display: null, thumb: null, original: file.size <= 15 * 1024 * 1024 ? file : null };
    if (bmp) {
      rec.display = await resized(bmp, 2560, 0.85);
      rec.thumb = await resized(bmp, 600, 0.78);
    }
    const deleteKey = randomId(18);
    rec.meta = {
      id: rec.id,
      room,
      name,
      ext,
      author: info.author,
      caption: info.caption || '',
      titleJa: info.titleJa || '',
      titleFr: info.titleFr || '',
      titleBy: '',
      size: file.size,
      width: bmp?.width ?? null,
      height: bmp?.height ?? null,
      animated: false,
      hasPreview: Boolean(bmp),
      hasOriginal: Boolean(rec.original),
      format: bmp ? 'browser' : 'none',
      createdAt,
      updatedAt: createdAt,
      expiresAt: createdAt + TTL,
      deleteKey,
      voters: [],
      comments: [],
    };
    images.set(rec.id, rec);
    await save(rec);
    return { status: 201, json: { ...publicMeta(rec.meta, null), deleteKey }, rec };
  }

  // ---------------------------------------------------------------- 最初から入っている見本（demo/samples のフリー写真。撮った人は CREDITS.md）
  // 名前・キャプション・コメントは練習用の作りもの
  const SEEDS = [
    {
      room: '1', file: 'kyoto.jpg', author: 'Sora', titleJa: '夕暮れの塔', titleFr: 'La pagode au crépuscule', likes: 5,
      caption: '京都・東山。夕方、坂の上から。\nKyoto, Higashiyama, du haut de la pente en fin de journée.',
      comments: [
        { name: 'Camille', text: 'On dirait une estampe !' },
        { name: 'Sora', text: '「夕暮れの塔」でどう？ « La pagode au crépuscule » ?' },
        { name: 'Léa', text: 'Parfait 👍' },
      ],
    },
    {
      room: '1', file: 'vinyl.jpg', author: 'Hugo', titleJa: '', titleFr: '', likes: 3,
      caption: 'L’album que j’écoute en boucle en ce moment. Le soir, ça me calme.\n最近ずっと聴いているアルバム。夜これをかけると落ち着く。',
      comments: [
        { name: 'Yuki', text: 'なんのアルバム？' },
        { name: 'Hugo', text: 'Du jazz japonais des années 80 !' },
        { name: 'Mio', text: '「琥珀の時間」は？ « L’heure ambrée » ?' },
      ],
    },
    {
      room: '1', file: 'picnic.jpg', author: 'Mio', titleJa: '秋のピクニック', titleFr: 'Pique-nique d’automne', likes: 4,
      caption: '授業のあと、公園でピクニック。ギターに合わせてみんなで歌いました。\nAprès les cours, pique-nique au parc : on a chanté ensemble avec la guitare.',
      comments: [{ name: 'Inès', text: 'Ça donne envie de faire pareil ☀️' }],
    },
    {
      room: '2', file: 'tea.jpg', author: 'Léa', titleJa: '', titleFr: '', likes: 2,
      caption: 'Dimanche pluvieux : un livre commencé et un thé.\n雨の日曜日。読みかけの本と紅茶。',
      comments: [{ name: 'Hana', text: '「日曜日の窓辺」は？' }, { name: 'Léa', text: '« Fenêtre du dimanche »… j’aime bien.' }],
    },
    {
      room: '2', file: 'rain.jpg', author: 'Yuki', titleJa: '雨の東京駅', titleFr: 'La gare de Tokyo sous la pluie', likes: 4,
      caption: '帰り道、東京駅の前で。傘がひとつだけ白かった。\nEn rentrant, devant la gare de Tokyo. Un seul parapluie blanc.',
      comments: [{ name: 'Chloé', text: 'J’adore cette ambiance.' }],
    },
    {
      room: '2', file: 'cd.jpg', author: 'Camille', titleJa: '', titleFr: '', likes: 1,
      caption: 'Mon tout premier CD, retrouvé chez mes parents.\n実家で見つけた、はじめて買った CD。',
      comments: [],
    },
    {
      room: '3', file: 'cat.jpg', author: 'Inès', titleJa: 'ひなたぼっこ', titleFr: 'Sieste au soleil', likes: 6,
      caption: 'Mon chat, chaque après-midi à la même place.\nうちの猫。毎日午後、同じ場所で寝ています。',
      comments: [{ name: 'Sora', text: 'かわいい！ Trop mignon !' }],
    },
    { room: '3', file: 'headphones.jpg', author: 'Kenta', titleJa: '', titleFr: '', likes: 2, caption: '', comments: [] },
    {
      room: '3', file: 'sunset.jpg', author: 'Chloé', titleJa: '凪', titleFr: 'Mer sans vent', likes: 3,
      caption: 'Vacances d’été, au bord de la mer.\n夏休み、海辺で。',
      comments: [
        { name: 'Yuki', text: '「凪」って知ってる？ C’est quand la mer est sans vent.' },
        { name: 'Chloé', text: 'J’adore ce mot !' },
      ],
    },
  ];

  async function seed() {
    let n = 0;
    let added = 0;
    for (const s of SEEDS) {
      try {
        const res = await fetch(new URL(`samples/${s.file}`, ROOT));
        if (!res.ok) continue;
        const file = new File([await res.blob()], s.file, { type: 'image/jpeg' });
        const created = Date.now() - (SEEDS.length - n++) * 7 * 60_000; // 少しずつ前に投稿されたことにする
        const r = await addImage(file, s.room, { author: s.author, caption: s.caption, titleJa: s.titleJa, titleFr: s.titleFr }, { createdAt: created });
        const m = r.rec.meta;
        for (let i = 0; i < s.likes; i++) m.voters.push(`seed-liker-${i}`);
        s.comments.forEach((c, i) => m.comments.push({ id: randomId(6), name: c.name, text: c.text, createdAt: created + (i + 1) * 60_000, key: null }));
        m.deleteKey = null; // 見本は誰のものでもない（消せない）
        r.rec.sampleAge = Date.now() - created; // 見本は開くたびに「少し前の投稿」に見せる（24 時間で消えない）
        await save(r.rec);
        added++;
      } catch {}
    }
    return added;
  }

  const ready = (async () => {
    // 初めて開いたとき・見本が新しくなったとき・保存できないブラウザ（一部のプライベートモード）では、見本から始める
    if (!(await dbp) || !localStorage.getItem(SEEDED_KEY)) {
      await tx('readwrite', (s) => s.clear());
      if ((await seed()) === SEEDS.length) {
        try {
          localStorage.setItem(SEEDED_KEY, '1');
        } catch {}
      }
      return;
    }
    const all = (await tx('readonly', (s) => s.getAll())) || [];
    for (const rec of all) {
      if (rec.sampleAge != null) {
        rec.meta.createdAt = Date.now() - rec.sampleAge;
        rec.meta.expiresAt = rec.meta.createdAt + TTL;
      }
      if (rec.meta.expiresAt > Date.now()) images.set(rec.id, rec);
      else await drop(rec.id);
    }
  })();
  // ---------------------------------------------------------------- API（server.js と同じ形で答える）
  const live = (id) => {
    const rec = images.get(id);
    if (!rec) return null;
    if (rec.meta.expiresAt <= Date.now()) {
      removeImage(id);
      return null;
    }
    return rec;
  };
  function removeImage(id) {
    images.delete(id);
    for (const k of ['display', 'thumb', 'original']) {
      const u = urls.get(`${id}/${k}`);
      if (u) URL.revokeObjectURL(u);
      urls.delete(`${id}/${k}`);
    }
    drop(id);
  }
  const ok = (json, status = 200) => ({ status, json });
  const err = (status, error) => ({ status, json: { error } });
  const isOwner = (h, m) => Boolean(m.deleteKey) && h.get('x-delete-key') === m.deleteKey;
  const voterOf = (h) => {
    const v = h.get('x-voter') || '';
    return /^[A-Za-z0-9_-]{16,64}$/.test(v) ? v : null;
  };
  async function touch(rec) {
    rec.meta.updatedAt = Date.now();
    await save(rec);
  }

  async function handle(method, path, h, body) {
    let p;
    if (method === 'GET' && path === '/api/config') {
      return ok({ ttlHours: 24, maxFileMb: MAX_FILE_MB, rooms: ROOMS, uploadPasswordRequired: false, githubLogin: false, passwordLogin: false, realtime: 'poll', demo: true });
    }
    if (method === 'GET' && path === '/api/me') return ok({ admin: false, login: null });
    if (method === 'GET' && path === '/api/rooms') {
      return ok({ rooms: ROOMS.map((id) => ({ id, count: [...images.values()].filter((r) => r.meta.room === id && r.meta.expiresAt > Date.now()).length })) });
    }
    if (method === 'GET' && (p = path.match(/^\/api\/rooms\/([^/]+)\/images$/))) {
      const room = decodeURIComponent(p[1]);
      if (!ROOMS.includes(room)) return err(404, 'room');
      const voter = voterOf(h);
      const list = [...images.values()]
        .filter((r) => r.meta.room === room && r.meta.expiresAt > Date.now())
        .sort((a, b) => b.meta.createdAt - a.meta.createdAt)
        .map((r) => publicMeta(r.meta, voter));
      return ok({ images: list, now: Date.now() });
    }
    if ((p = path.match(/^\/api\/images\/([\w-]{12})(\/.*)?$/))) {
      const rec = live(p[1]);
      if (!rec) return err(404, 'not_found');
      const m = rec.meta;
      const sub = p[2] || '';
      const voter = voterOf(h);
      const done = async (status = 200) => {
        await touch(rec);
        return ok({ image: publicMeta(m, voter) }, status);
      };

      if (method === 'GET' && !sub) return ok({ image: publicMeta(m, voter), now: Date.now() });
      if (method === 'DELETE' && !sub) {
        if (!isOwner(h, m)) return err(403, 'forbidden');
        removeImage(m.id);
        return { status: 204, json: null };
      }
      if (method === 'PATCH' && !sub) {
        if (!isOwner(h, m)) return err(403, 'forbidden');
        const b = body || {};
        if ('author' in b) m.author = oneLine(b.author, LIMITS.author);
        if ('caption' in b) m.caption = multiLine(b.caption, LIMITS.caption);
        if ('titleJa' in b) m.titleJa = oneLine(b.titleJa, LIMITS.title);
        if ('titleFr' in b) m.titleFr = oneLine(b.titleFr, LIMITS.title);
        return done();
      }
      // タイトル: みんなで話して決めるので、誰でも入れ直せる
      if (method === 'PUT' && sub === '/title') {
        const b = body || {};
        m.titleJa = oneLine(b.ja, LIMITS.title);
        m.titleFr = oneLine(b.fr, LIMITS.title);
        m.titleBy = m.titleJa || m.titleFr ? oneLine(b.name, LIMITS.author) : '';
        m.titleAt = Date.now();
        return done();
      }
      if (method === 'POST' && sub === '/like') {
        if (!voter) return err(400, 'voter');
        const i = m.voters.indexOf(voter);
        if (body?.like !== false && i === -1) m.voters.push(voter);
        else if (body?.like === false && i !== -1) m.voters.splice(i, 1);
        await save(rec); // イイネは updatedAt を変えない（本番と同じ）
        return ok({ likes: m.voters.length, liked: m.voters.includes(voter) });
      }
      if (method === 'POST' && sub === '/comments') {
        const text = multiLine(body?.text, LIMITS.comment);
        if (!text) return err(400, 'empty');
        if (m.comments.length >= LIMITS.comments) return err(409, 'too_many');
        const key = randomId(18);
        const c = { id: randomId(6), name: oneLine(body?.name, LIMITS.author), text, createdAt: Date.now(), key };
        m.comments.push(c);
        await touch(rec);
        return ok({ commentId: c.id, commentKey: key, image: publicMeta(m, voter) }, 201);
      }
      if ((p = sub.match(/^\/comments\/([\w-]+)$/)) && method === 'DELETE') {
        const i = m.comments.findIndex((x) => x.id === p[1]);
        if (i === -1) return err(404, 'not_found');
        if (!m.comments[i].key || h.get('x-comment-key') !== m.comments[i].key) return err(403, 'forbidden');
        m.comments.splice(i, 1);
        await touch(rec);
        return { status: 204, json: null };
      }
    }
    return err(404, 'not_found');
  }

  // ---------------------------------------------------------------- app.js の通信をここで受け止める
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    const m = url.pathname.match(/\/(api|auth)\/.*$/);
    if (url.origin !== location.origin || !m) return realFetch(input, init);
    await ready;
    let body = init.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {}
    }
    const r = await handle((init.method || 'GET').toUpperCase(), m[0], new Headers(init.headers || {}), body);
    return new Response(r.json == null ? null : JSON.stringify(r.json), { status: r.status, headers: { 'Content-Type': 'application/json' } });
  };

  // アップロード（app.js は進み具合を出すために XMLHttpRequest を使う）
  class DemoXHR {
    constructor() {
      this.upload = {};
      this.status = 0;
      this.responseText = '';
      this.readyState = 0;
      this._headers = new Headers();
      this._on = {};
    }
    open(method, url) {
      this._url = new URL(url, location.href);
    }
    setRequestHeader(k, v) {
      this._headers.set(k, v);
    }
    addEventListener(type, fn) {
      (this._on[type] ||= []).push(fn);
    }
    _emit(type) {
      this[`on${type}`]?.({});
      for (const fn of this._on[type] || []) fn({});
    }
    async send(fd) {
      const file = fd?.get?.('file');
      const total = file?.size || 1;
      for (const part of [0.35, 0.75, 1]) {
        await sleep(150);
        this.upload.onprogress?.({ lengthComputable: true, loaded: total * part, total });
      }
      this.upload.onload?.();
      await ready;
      let r;
      try {
        const room = decodeURIComponent(this._url.pathname.match(/\/api\/rooms\/([^/]+)\/upload$/)?.[1] || '');
        if (!ROOMS.includes(room)) r = err(404, 'room');
        else if (!file || !file.size) r = err(400, 'no_file');
        else if (file.size > MAX_FILE_MB * 1024 * 1024) r = err(413, 'too_big');
        else {
          r = await addImage(file, room, {
            author: oneLine(fd.get('author'), LIMITS.author),
            caption: multiLine(fd.get('caption'), LIMITS.caption),
            titleJa: oneLine(fd.get('titleJa'), LIMITS.title),
            titleFr: oneLine(fd.get('titleFr'), LIMITS.title),
          });
        }
      } catch (e) {
        console.error(e);
        r = err(500, 'process');
      }
      this.status = r.status;
      this.responseText = JSON.stringify(r.json);
      this.readyState = 4;
      this._emit('load');
      this._emit('loadend');
    }
  }
  window.XMLHttpRequest = DemoXHR;

  // 画像の URL（ブラウザの中の画像を指す blob: URL）
  const urls = new Map();
  window.DEMO = {
    fileUrl(id, kind) {
      const rec = images.get(id);
      const blob = rec?.[kind] || (kind === 'original' ? rec?.display : null);
      if (!blob) return '';
      const k = `${id}/${kind}`;
      if (!urls.has(k)) urls.set(k, URL.createObjectURL(blob));
      return urls.get(k);
    },
    async reset() {
      await tx('readwrite', (s) => s.clear());
      localStorage.removeItem(SEEDED_KEY);
      location.href = `${BASE}/`;
    },
  };

  // ---------------------------------------------------------------- 「練習用デモ」の帯
  const style = document.createElement('style');
  style.textContent = `
    .demo-band { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px 14px; padding: 8px 14px;
      background: var(--ink, #26221e); color: var(--on-ink, #f6f2ea); font-size: 13px; line-height: 1.5; letter-spacing: .02em; text-align: center; }
    .demo-band .ja, .demo-band .fr { display: block; }
    .demo-band button { border: 1px solid currentColor; background: transparent; color: inherit; border-radius: 3px; padding: 3px 12px; font-size: 12.5px; cursor: pointer; }
    .demo-band button:hover { background: color-mix(in srgb, currentColor 14%, transparent); }
  `;
  document.head.append(style);
  document.addEventListener('DOMContentLoaded', () => {
    const band = document.createElement('div');
    band.className = 'demo-band';
    band.innerHTML = `
      <span><span class="ja" lang="ja"><strong>練習用デモ</strong>：写真はこの端末にだけ保存されます</span>
        <span class="fr" lang="fr"><strong>Démo</strong> : les photos restent sur cet appareil</span></span>
      <button type="button">やり直す / Recommencer</button>`;
    band.querySelector('button').addEventListener('click', () => {
      if (confirm('デモを最初の状態に戻しますか？\nRevenir à l’état initial de la démo ?')) window.DEMO.reset();
    });
    document.body.prepend(band);
  });
})();
