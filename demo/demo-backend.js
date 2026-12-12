// 練習用デモの「サーバー」
// 本番の server.js と同じ API（/api/...）を、ブラウザの中で真似します。画面（app.js）は本番とまったく同じものです。
// 写真・タイトル・キャプションは、この端末のブラウザ（IndexedDB）にだけ保存され、ほかの人には見えません。
// tools/demo.mjs が、このファイルを app.js より先に読み込む index.html を作ります。
(() => {
  const ROOMS = ['1', '2', '3'];
  const TTL = 24 * 3600_000;
  const MAX_FILE_MB = 30;
  const LIMITS = { author: 40, caption: 600, title: 120 };
  const ROOT = new URL('./', document.currentScript.src); // demo/ のフォルダ
  const BASE = (document.documentElement.dataset.base || '').replace(/\/+$/, '');
  const SEEDED_KEY = 'inalco.demo.v13'; // 見本の中身を変えたら番号を上げる（前の見本は消して入れ直す）

  // GitHub Pages では /demo/r/1 のような場所を直接開けないので、入口のページが ?path=/r/1 を付けて連れてくる
  const q = new URLSearchParams(location.search);
  if (q.get('path') && /^\/r\/[\w-]+(\/i\/[\w-]{12})?\/?$/.test(q.get('path'))) {
    history.replaceState(null, '', BASE + q.get('path') + location.hash);
  }

  // ---------------------------------------------------------------- 保存（IndexedDB。使えなければメモリだけ）
  const images = new Map(); // id -> { id, meta, display, thumb }（原本は持たない）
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
    // comments・tags・titleBy・titleAt は以前の版の名残
    const { deleteKey, ownerVoter, voters, reactions = {}, cheers = {}, ideas = [], comments, tags, titleBy, titleAt, hasOriginal, original, ...rest } = m;
    const top = topIdea(ideas);
    return {
      ...rest,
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
      cheers: Object.values(cheers).reduce((a, n) => a + n, 0),
      myCheers: (voter && cheers[voter]) || 0,
    };
  }
  const CHEER_MAX = 50; // 連打ボタン（server.js と同じ）
  // タイトル案（server.js と同じ）: 票がいちばん多い案がタイトル。同じ票なら先に出た案
  const IDEA_MAX = 40;
  function topIdea(ideas) {
    let best = null;
    for (const x of ideas) if (!best || x.voters.length > best.voters.length) best = x;
    return best;
  }
  // ハート以外の絵文字のリアクション（server.js と同じ）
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
    if (!bmp) return { status: 422, json: { error: 'process' } }; // 表示できないファイルは置けない（原本は保存しない）
    const rec = { id: randomId(9), display: null, thumb: null };
    rec.display = await resized(bmp, 2560, 0.85);
    rec.thumb = await resized(bmp, 600, 0.78);
    const deleteKey = randomId(18);
    rec.meta = {
      id: rec.id,
      room,
      name,
      ext,
      author: info.author,
      caption: info.caption || '',
      ideas: info.titleJa || info.titleFr
        ? [{ id: randomId(6), ja: info.titleJa || '', fr: info.titleFr || '', by: info.author, at: createdAt, byVoter: info.voter || null, voters: [], initial: true }]
        : [],
      size: file.size,
      width: bmp?.width ?? null,
      height: bmp?.height ?? null,
      animated: false,
      hasPreview: true,
      format: 'browser',
      createdAt,
      updatedAt: createdAt,
      expiresAt: createdAt + TTL,
      deleteKey,
      ownerVoter: info.voter || null,
      voters: [],
      reactions: {},
      cheers: {},
    };
    images.set(rec.id, rec);
    await save(rec);
    return { status: 201, json: { ...publicMeta(rec.meta, null), deleteKey }, rec };
  }

  // ---------------------------------------------------------------- 最初から入っている見本（demo/samples のフリー写真。撮った人は CREDITS.md）
  // 名前・キャプションは練習用の作りもの。キャプションは、書く人が自分の言葉で短く
  // （フランス語だけ・日本語だけ・相手の言葉でちょっとチャレンジ、など）
  // ideas: タイトル案。initial はアップロードした人の仮タイトル。votes は +1 の数（いちばん多い案がタイトル）
  const SEEDS = [
    {
      room: '1', file: 'kyoto.jpg', cheers: 24, reacts: { '🌙': 3, '✨': 1 }, author: 'Sora', ideas: [{ initial: true, ja: '夕方の京都', votes: 1 }, { fr: 'La pagode au crépuscule', by: 'Mio', votes: 3 }, { ja: 'エモい夕焼け', by: 'Hugo', votes: 2 }], likes: 5,
      caption: '京都・東山の夕方。',
    },
    {
      room: '1', file: 'vinyl.jpg', reacts: { '🎧': 2, '☕': 1 }, author: 'Hugo', ideas: [{ ja: 'レコードの時間', by: 'Sora', votes: 1 }], likes: 3,
      caption: 'Mon album du moment 🎶',
    },
    {
      room: '1', file: 'picnic.jpg', cheers: 37, reacts: { '🌿': 2, '✨': 1 }, author: 'Mio', ideas: [{ initial: true, ja: '秋のピクニック', fr: 'Pique-nique d’automne', votes: 2 }, { fr: 'Le goûter au parc', by: 'Hugo', votes: 1 }], likes: 4,
      caption: '授業のあと、みんなで公園へ。',
    },
    {
      room: '2', file: 'tea.jpg', author: 'Léa', ideas: [], likes: 2,
      caption: 'あめの にちようび。',
    },
    {
      room: '2', file: 'rain.jpg', cheers: 8, author: 'Yuki', ideas: [{ initial: true, ja: '雨の東京駅', votes: 0 }, { fr: 'Tokyo sous la pluie', by: 'Léa', votes: 2 }], likes: 4,
      caption: 'Tokyo, il pleut ☔',
    },
    {
      room: '2', file: 'cd.jpg', author: 'Camille', ideas: [], likes: 1,
      caption: 'Mon tout premier CD !',
    },
    {
      room: '3', file: 'cat.jpg', cheers: 15, reacts: { '☕': 3, '🌿': 1 }, author: 'Inès', ideas: [{ initial: true, fr: 'Sieste au soleil', votes: 2 }, { ja: 'ひなたぼっこ', by: 'Kenta', votes: 4 }, { ja: 'ねこ時間', by: 'Chloé', votes: 1 }], likes: 6,
      caption: 'Mon chat, toujours à la même place.',
    },
    { room: '3', file: 'headphones.jpg', author: 'Kenta', ideas: [], likes: 2, caption: '' },
    {
      room: '3', file: 'sunset.jpg', reacts: { '🌊': 3, '🌙': 1 }, author: 'Chloé', ideas: [{ initial: true, ja: '凪', fr: 'Mer sans vent', votes: 3 }], likes: 3,
      caption: 'Vacances d’été 🌊',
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
        const r = await addImage(file, s.room, { author: s.author, caption: s.caption }, { createdAt: created });
        const m = r.rec.meta;
        m.ideas = s.ideas.map((x, i) => ({
          id: randomId(6),
          ja: x.ja || '',
          fr: x.fr || '',
          by: x.initial ? s.author : x.by,
          at: created + i * 60_000,
          byVoter: null,
          voters: Array.from({ length: x.votes }, (_, k) => `seed-idea-voter-${k}`),
          initial: Boolean(x.initial),
        }));
        for (let i = 0; i < s.likes; i++) m.voters.push(`seed-liker-${i}`);
        if (s.cheers) m.cheers = { 'seed-cheerer': s.cheers };
        for (const [e, n] of Object.entries(s.reacts || {})) m.reactions[e] = Array.from({ length: n }, (_, i) => `seed-reactor-${i}`);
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
    for (const k of ['display', 'thumb']) {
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
      return ok({ ttlHours: 24, maxFileMb: MAX_FILE_MB, rooms: ROOMS, uploadPasswordRequired: false, githubLogin: false, passwordLogin: false, realtime: 'poll', reactions: REACTIONS, cheerMax: CHEER_MAX, demo: true });
    }
    if (method === 'GET' && path === '/api/me') return ok({ admin: false, login: null });
    // 名前を変えたら、自分がアップロードした写真と、出したアイデアの名前も変える
    if (method === 'POST' && path === '/api/me/name') {
      const voter = voterOf(h);
      if (!voter) return err(400, 'voter');
      const name = oneLine(body?.name, LIMITS.author);
      if (!name) return err(400, 'empty');
      let photos = 0;
      let ideas = 0;
      for (const rec of images.values()) {
        const m = rec.meta;
        let changed = false;
        if (m.ownerVoter && m.ownerVoter === voter && m.author !== name) {
          m.author = name;
          photos++;
          changed = true;
        }
        for (const x of m.ideas || []) {
          if (x.byVoter && x.byVoter === voter && x.by !== name) {
            x.by = name;
            ideas++;
            changed = true;
          }
        }
        if (changed) await touch(rec);
      }
      return ok({ photos, ideas });
    }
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
        if ('titleJa' in b || 'titleFr' in b) {
          const ja = oneLine(b.titleJa, LIMITS.title);
          const fr = oneLine(b.titleFr, LIMITS.title);
          const i = m.ideas.findIndex((x) => x.initial);
          if (!ja && !fr) {
            if (i !== -1) m.ideas.splice(i, 1);
          } else if (i !== -1) Object.assign(m.ideas[i], { ja, fr, by: m.author });
          else m.ideas.unshift({ id: randomId(6), ja, fr, by: m.author, at: m.createdAt, byVoter: m.ownerVoter || null, voters: [], initial: true });
        }
        return done();
      }
      // タイトル案を出す。同じ案がもうあれば、それに +1
      if (method === 'POST' && sub === '/ideas') {
        if (!voter) return err(400, 'voter');
        const ja = oneLine(body?.ja, LIMITS.title);
        const fr = oneLine(body?.fr, LIMITS.title);
        if (!ja && !fr) return err(400, 'empty');
        const same = m.ideas.find((x) => x.ja === ja && x.fr === fr);
        if (same) {
          if (same.byVoter !== voter && !same.voters.includes(voter)) same.voters.push(voter); // 自分の案には +1 しない
        } else {
          if (m.ideas.length >= IDEA_MAX) return err(409, 'ideas_full');
          m.ideas.push({ id: randomId(6), ja, fr, by: oneLine(body?.name, LIMITS.author), at: Date.now(), byVoter: voter, voters: [] });
        }
        return done(201);
      }
      if ((p = sub.match(/^\/ideas\/([\w-]+)(\/vote)?$/))) {
        const i = m.ideas.findIndex((y) => y.id === p[1]);
        if (i === -1) return err(404, 'idea');
        const x = m.ideas[i];
        if (method === 'POST' && p[2]) {
          if (!voter) return err(400, 'voter');
          if (body?.on !== false && x.byVoter && x.byVoter === voter) return err(403, 'own_idea'); // 自分の案には +1 できない
          const j = x.voters.indexOf(voter);
          if (body?.on !== false && j === -1) x.voters.push(voter);
          else if (body?.on === false && j !== -1) x.voters.splice(j, 1);
          return done();
        }
        const may = (voter && x.byVoter === voter) || (x.initial && isOwner(h, m));
        // 案を直す（+1 の数はそのまま）
        if (method === 'PATCH' && !p[2]) {
          if (!may) return err(403, 'forbidden');
          const ja = oneLine(body?.ja, LIMITS.title);
          const fr = oneLine(body?.fr, LIMITS.title);
          if (!ja && !fr) return err(400, 'empty');
          Object.assign(x, { ja, fr });
          return done();
        }
        if (method === 'DELETE' && !p[2]) {
          if (!may) return err(403, 'forbidden');
          m.ideas.splice(i, 1);
          return done();
        }
      }
      if (method === 'POST' && sub === '/cheer') {
        if (!voter) return err(400, 'voter');
        m.cheers ||= {};
        const n = Math.max(0, Math.min(CHEER_MAX, Math.floor(Number(body?.n) || 0)));
        const mine = m.cheers[voter] || 0;
        const add = Math.min(n, CHEER_MAX - mine);
        if (add > 0) m.cheers[voter] = mine + add;
        await save(rec);
        const pm = publicMeta(m, voter);
        return ok({ cheers: pm.cheers, myCheers: pm.myCheers });
      }
      if (method === 'POST' && sub === '/react') {
        if (!voter) return err(400, 'voter');
        const emoji = String(body?.emoji || '');
        if (!REACTIONS.includes(emoji)) return err(400, 'emoji');
        m.reactions ||= {};
        const list = (m.reactions[emoji] ||= []);
        const i = list.indexOf(voter);
        if (body?.on !== false && i === -1) list.push(voter);
        else if (body?.on === false && i !== -1) list.splice(i, 1);
        if (!list.length) delete m.reactions[emoji];
        await save(rec); // リアクションも updatedAt を変えない（本番と同じ）
        return ok(reactionInfo(m.reactions, voter));
      }
      if (method === 'POST' && sub === '/like') {
        if (!voter) return err(400, 'voter');
        if (body?.like !== false && m.ownerVoter && m.ownerVoter === voter) return err(403, 'own'); // 自分の写真にはイイネできない
        const i = m.voters.indexOf(voter);
        if (body?.like !== false && i === -1) m.voters.push(voter);
        else if (body?.like === false && i !== -1) m.voters.splice(i, 1);
        await save(rec); // イイネは updatedAt を変えない（本番と同じ）
        return ok({ likes: m.voters.length, liked: m.voters.includes(voter) });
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
            voter: voterOf(this._headers),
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
      const blob = kind === 'display' || kind === 'thumb' ? rec?.[kind] : null;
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
      <span><span class="ja" lang="ja"><strong>練習用のデモ</strong>：写真はこのパソコン・スマホの中だけに保存されます</span>
        <span class="fr" lang="fr"><strong>Démo</strong> : les photos restent sur cet appareil</span></span>
      <button type="button">やり直す / Recommencer</button>`;
    band.querySelector('button').addEventListener('click', () => {
      if (confirm('デモを最初にもどしますか？\nRevenir à l’état initial de la démo ?')) window.DEMO.reset();
    });
    document.body.prepend(band);
  });
})();
