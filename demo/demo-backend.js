// 練習用デモの「サーバー」
// 本番の server.js と同じ API（/api/...）を、ブラウザの中で真似します。画面（app.js）は本番とまったく同じものです。
// 写真・タイトル案・投票・コメントは、この端末のブラウザ（IndexedDB）にだけ保存され、ほかの人には見えません。
// tools/build-demo.mjs が、このファイルを app.js より先に読み込む index.html を作ります。
(() => {
  const ROOMS = ['1', '2', '3'];
  const TTL = 24 * 3600_000;
  const MAX_FILE_MB = 30;
  const LIMITS = { author: 40, comment: 300, comments: 300, title: 60, proposals: 40 };
  const ROOT = new URL('./', document.currentScript.src); // demo/ のフォルダ
  const BASE = (document.documentElement.dataset.base || '').replace(/\/+$/, '');
  const SEEDED_KEY = 'inalco.demo.seeded';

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
  const sameText = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

  // ---------------------------------------------------------------- タイトル（server.js と同じ決め方）
  function titleCandidates(m) {
    const list = [];
    if (m.titleJa || m.titleFr) list.push({ id: 'u', ja: m.titleJa, fr: m.titleFr, name: m.author, uploader: true, createdAt: m.createdAt });
    for (const p of m.proposals) list.push({ id: p.id, ja: p.ja, fr: p.fr, name: p.name, uploader: false, createdAt: p.createdAt });
    return list;
  }
  function publicMeta(m, voter) {
    const counts = {};
    for (const pid of Object.values(m.titleVotes)) counts[pid] = (counts[pid] || 0) + 1;
    const candidates = titleCandidates(m).map((c) => ({ ...c, votes: counts[c.id] || 0 }));
    let winner = null;
    for (const c of candidates) if (!winner || c.votes > winner.votes) winner = c;
    const { deleteKey, voters, comments, proposals, titleVotes, ...rest } = m;
    const myVote = voter ? titleVotes[voter] : null;
    return {
      ...rest,
      likes: voters.length,
      liked: Boolean(voter && voters.includes(voter)),
      comments: comments.map(({ key, ...c }) => c),
      proposals: candidates,
      title: winner ? { id: winner.id, ja: winner.ja, fr: winner.fr, votes: winner.votes, uploader: winner.uploader } : null,
      myTitleVote: myVote && candidates.some((c) => c.id === myVote) ? myVote : null,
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
      caption: '',
      tags: info.tags,
      titleJa: info.titleJa,
      titleFr: info.titleFr,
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
      proposals: [],
      titleVotes: {},
    };
    images.set(rec.id, rec);
    await save(rec);
    return { status: 201, json: { ...publicMeta(rec.meta, null), deleteKey }, rec };
  }

  // ---------------------------------------------------------------- 最初から入っている見本（tools/build-demo.mjs が作る絵）
  const SEEDS = [
    {
      room: '1', file: 'sample-1.jpg', author: 'Yuki', titleJa: '夕暮れの約束', titleFr: 'La promesse du crépuscule', tags: ['夕日'],
      proposals: [{ ja: '燃える空', fr: 'Ciel en feu', name: 'Camille', votes: 2 }, { ja: '', fr: 'Fin de journée', name: 'Paul', votes: 1 }],
      uploaderVotes: 1, likes: 4, comments: [{ name: 'Léa', text: 'Magnifique ! 🌅' }],
    },
    {
      room: '1', file: 'sample-2.jpg', author: 'Camille', titleJa: '', titleFr: 'Bleu de minuit',
      proposals: [{ ja: '真夜中の青', fr: '', name: 'Hana', votes: 1 }], uploaderVotes: 0, likes: 2, comments: [],
    },
    {
      room: '2', file: 'sample-3.jpg', author: 'Sora', titleJa: '海辺の朝', titleFr: 'Matin au bord de la mer', tags: ['海'],
      proposals: [{ ja: '波のあいさつ', fr: 'Le bonjour des vagues', name: 'Inès', votes: 2 }], uploaderVotes: 2, likes: 3,
      comments: [{ name: 'Kenta', text: '朝の光がきれい' }],
    },
    {
      room: '2', file: 'sample-4.jpg', author: 'Léa', titleJa: '', titleFr: '', proposals: [], uploaderVotes: 0, likes: 1, comments: [],
    },
    {
      room: '3', file: 'sample-5.jpg', author: 'Hugo', titleJa: '森の小道', titleFr: 'Le sentier de la forêt', tags: ['森'],
      proposals: [{ ja: '緑のトンネル', fr: 'Tunnel vert', name: 'Mio', votes: 1 }], uploaderVotes: 1, likes: 2, comments: [],
    },
    {
      room: '3', file: 'sample-6.jpg', author: 'Mio', titleJa: '街の灯り', titleFr: '', proposals: [], uploaderVotes: 0, likes: 5,
      comments: [{ name: 'Chloé', text: 'J’adore cette ambiance.' }],
    },
  ];

  async function seed() {
    let n = 0;
    for (const s of SEEDS) {
      try {
        const res = await fetch(new URL(`samples/${s.file}`, ROOT));
        if (!res.ok) continue;
        const file = new File([await res.blob()], s.file, { type: 'image/jpeg' });
        const created = Date.now() - (SEEDS.length - n++) * 7 * 60_000; // 少しずつ前に投稿されたことにする
        const r = await addImage(file, s.room, { author: s.author, tags: s.tags || [], titleJa: s.titleJa, titleFr: s.titleFr }, { createdAt: created });
        const m = r.rec.meta;
        let v = 0;
        for (let i = 0; i < s.uploaderVotes; i++) m.titleVotes[`seed-voter-${v++}`] = 'u';
        for (const p of s.proposals) {
          const id = randomId(6);
          m.proposals.push({ id, ja: p.ja, fr: p.fr, name: p.name, createdAt: created + 60_000, key: null });
          for (let i = 0; i < p.votes; i++) m.titleVotes[`seed-voter-${v++}`] = id;
        }
        for (let i = 0; i < s.likes; i++) m.voters.push(`seed-liker-${i}`);
        for (const c of s.comments) m.comments.push({ id: randomId(6), name: c.name, text: c.text, createdAt: created + 120_000, key: null });
        r.rec.meta.deleteKey = null; // 見本は誰のものでもない（消せない）
        r.rec.sampleAge = Date.now() - created; // 見本は開くたびに「少し前の投稿」に見せる（24 時間で消えない）
        await save(r.rec);
      } catch {}
    }
  }

  const ready = (async () => {
    const all = (await tx('readonly', (s) => s.getAll())) || [];
    for (const rec of all) {
      if (rec.sampleAge != null) {
        rec.meta.createdAt = Date.now() - rec.sampleAge;
        rec.meta.expiresAt = rec.meta.createdAt + TTL;
      }
      if (rec.meta.expiresAt > Date.now()) images.set(rec.id, rec);
      else await drop(rec.id);
    }
    // 保存できないブラウザ（一部のプライベートモード）では、開くたびに見本を入れ直す
    if (!(await dbp) || !localStorage.getItem(SEEDED_KEY)) {
      localStorage.setItem(SEEDED_KEY, '1');
      await seed();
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
        if ('tags' in b) m.tags = parseTags(b.tags);
        if ('titleJa' in b) m.titleJa = oneLine(b.titleJa, LIMITS.title);
        if ('titleFr' in b) m.titleFr = oneLine(b.titleFr, LIMITS.title);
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
      if (method === 'POST' && sub === '/titles') {
        const ja = oneLine(body?.ja, LIMITS.title);
        const fr = oneLine(body?.fr, LIMITS.title);
        if (!ja && !fr) return err(400, 'empty');
        if (titleCandidates(m).some((c) => sameText(c.ja || '', ja) && sameText(c.fr || '', fr))) return err(409, 'duplicate');
        if (m.proposals.length >= LIMITS.proposals) return err(409, 'too_many');
        const key = randomId(18);
        const pr = { id: randomId(6), ja, fr, name: oneLine(body?.name, LIMITS.author), createdAt: Date.now(), key };
        m.proposals.push(pr);
        await touch(rec);
        return ok({ proposalId: pr.id, titleKey: key, image: publicMeta(m, voter) }, 201);
      }
      if ((p = sub.match(/^\/titles\/([\w-]+)\/vote$/)) && method === 'POST') {
        if (!voter) return err(400, 'voter');
        if (!titleCandidates(m).some((c) => c.id === p[1])) return err(404, 'not_found');
        if (body?.vote !== false) m.titleVotes[voter] = p[1];
        else if (m.titleVotes[voter] === p[1]) delete m.titleVotes[voter];
        return done();
      }
      if ((p = sub.match(/^\/titles\/([\w-]+)$/)) && method === 'DELETE') {
        const i = m.proposals.findIndex((x) => x.id === p[1]);
        if (i === -1) return err(404, 'not_found');
        if (!m.proposals[i].key || h.get('x-title-key') !== m.proposals[i].key) return err(403, 'forbidden');
        const [gone] = m.proposals.splice(i, 1);
        for (const [v, pid] of Object.entries(m.titleVotes)) if (pid === gone.id) delete m.titleVotes[v];
        return done();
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
          let tags = fd.get('tags');
          try {
            tags = JSON.parse(tags);
          } catch {}
          r = await addImage(file, room, {
            author: oneLine(fd.get('author'), LIMITS.author),
            tags: parseTags(tags),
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
      background: #fff4d6; color: #5b4300; font-size: 13px; line-height: 1.5; border-bottom: 1px solid #ecd28c; text-align: center; }
    .demo-band .ja, .demo-band .fr { display: block; }
    .demo-band button { border: 1px solid #c9a443; background: #fffaf0; color: inherit; border-radius: 999px; padding: 3px 12px; font-size: 12.5px; cursor: pointer; }
    @media (prefers-color-scheme: dark) { .demo-band { background: #3a2f12; color: #f5dc96; border-color: #5e4c1d; } .demo-band button { background: #2a220d; border-color: #8a7130; } }
  `;
  document.head.append(style);
  document.addEventListener('DOMContentLoaded', () => {
    const band = document.createElement('div');
    band.className = 'demo-band';
    band.innerHTML = `
      <span><span class="ja" lang="ja"><strong>練習用デモ</strong>　ここに貼った写真は、この端末のブラウザの中だけに保存され、ほかの人には見えません。</span>
        <span class="fr" lang="fr"><strong>Démo d’entraînement</strong> — les photos restent dans ce navigateur, personne d’autre ne les voit.</span></span>
      <button type="button">最初の状態に戻す / Réinitialiser</button>`;
    band.querySelector('button').addEventListener('click', () => {
      if (confirm('デモの写真・タイトル案・コメントをすべて消して、最初の状態に戻しますか？\nEffacer la démo et revenir à l’état initial ?')) window.DEMO.reset();
    });
    document.body.prepend(band);
  });
})();
