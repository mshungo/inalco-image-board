// 練習用デモを組み立てて、GitHub Pages（入口リンクと同じ gh-pages ブランチの demo/）に公開する
//
//   node tools/demo.mjs build [--base /inalco-image-board/demo]   … demo-dist/ に組み立てるだけ
//   node tools/demo.mjs publish                                   … 組み立てて GitHub Pages に公開
//
// 画面は public/ の本番と同じもの。サーバーの代わりに demo/demo-backend.js がブラウザの中で動く。
// 公開には GitHub CLI（gh）と、.env の ENTRANCE_REPO（setup-entrance で設定済み）を使う。
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'demo-dist');
const PAGES_BRANCH = 'gh-pages';

// ---------------------------------------------------------------- 見本の絵（写真ではなく、図形で描いた絵）
const W = 1200;
const SIZES = { 'sample-1.jpg': [W, 800], 'sample-2.jpg': [760, 1100], 'sample-3.jpg': [1600, 700], 'sample-4.jpg': [1000, 1000], 'sample-5.jpg': [900, 1200], 'sample-6.jpg': [W, 900] };
const art = {
  // 夕暮れ: 空のグラデーション、沈む太陽、丘
  'sample-1.jpg': (w = W, h = 800) => `
    <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b1055"/><stop offset=".55" stop-color="#d9480f"/><stop offset="1" stop-color="#ffb347"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#s)"/>
    <circle cx="${w * 0.6}" cy="${h * 0.66}" r="${h * 0.16}" fill="#ffe8a3" opacity=".95"/>
    <path d="M0 ${h * 0.72} Q ${w * 0.25} ${h * 0.6} ${w * 0.5} ${h * 0.74} T ${w} ${h * 0.7} V ${h} H 0 Z" fill="#3b1a2e"/>
    <path d="M0 ${h * 0.84} Q ${w * 0.4} ${h * 0.74} ${w} ${h * 0.86} V ${h} H 0 Z" fill="#1f0e1c"/>`,
  // 真夜中の青: 縦長、月と星
  'sample-2.jpg': (w = 760, h = 1100) => `
    <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050a30"/><stop offset="1" stop-color="#1e4fa3"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#s)"/>
    ${Array.from({ length: 70 }, (_, i) => `<circle cx="${(i * 137.5) % w}" cy="${(i * 263.1) % (h * 0.7)}" r="${1 + (i % 3)}" fill="#fff" opacity="${0.4 + (i % 5) / 10}"/>`).join('')}
    <circle cx="${w * 0.7}" cy="${h * 0.2}" r="70" fill="#f4f1de"/><circle cx="${w * 0.7 + 28}" cy="${h * 0.2 - 14}" r="62" fill="#08124a"/>
    <rect x="${w * 0.15}" y="${h * 0.62}" width="${w * 0.18}" height="${h * 0.38}" fill="#020617"/>
    <rect x="${w * 0.38}" y="${h * 0.5}" width="${w * 0.22}" height="${h * 0.5}" fill="#020617"/>
    <rect x="${w * 0.66}" y="${h * 0.68}" width="${w * 0.2}" height="${h * 0.32}" fill="#020617"/>
    ${Array.from({ length: 14 }, (_, i) => `<rect x="${w * 0.41 + (i % 3) * 36}" y="${h * 0.54 + Math.floor(i / 3) * 70}" width="18" height="26" fill="#fcd34d" opacity="${i % 4 ? 0.85 : 0.2}"/>`).join('')}`,
  // 海辺の朝: 横長、水平線と波
  'sample-3.jpg': (w = 1600, h = 700) => `
    <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fde2e4"/><stop offset=".5" stop-color="#bde0fe"/><stop offset="1" stop-color="#0077b6"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#s)"/>
    <circle cx="${w * 0.3}" cy="${h * 0.42}" r="${h * 0.1}" fill="#fff3b0"/>
    ${Array.from({ length: 6 }, (_, i) => `<path d="M0 ${h * (0.55 + i * 0.08)} Q ${w * 0.12} ${h * (0.52 + i * 0.08)} ${w * 0.25} ${h * (0.55 + i * 0.08)} T ${w * 0.5} ${h * (0.55 + i * 0.08)} T ${w * 0.75} ${h * (0.55 + i * 0.08)} T ${w} ${h * (0.55 + i * 0.08)}" stroke="#fff" stroke-width="${4 - i * 0.4}" fill="none" opacity="${0.75 - i * 0.1}"/>`).join('')}`,
  // 題名なし: 正方形、抽象的な円と四角
  'sample-4.jpg': (w = 1000, h = 1000) => `
    <rect width="${w}" height="${h}" fill="#f1e9da"/>
    <rect x="120" y="140" width="420" height="520" fill="#e63946"/>
    <circle cx="640" cy="560" r="250" fill="#1d3557" opacity=".92"/>
    <rect x="460" y="120" width="380" height="120" fill="#f4a261"/>
    <circle cx="300" cy="790" r="110" fill="#2a9d8f"/>`,
  // 森の小道: 縦長、木と道
  'sample-5.jpg': (w = 900, h = 1200) => `
    <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8f3dc"/><stop offset="1" stop-color="#52b788"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#s)"/>
    <path d="M${w * 0.42} ${h * 0.45} L ${w * 0.58} ${h * 0.45} L ${w * 0.85} ${h} L ${w * 0.15} ${h} Z" fill="#ddb892"/>
    ${Array.from({ length: 8 }, (_, i) => {
      const left = i % 2 === 0;
      const x = left ? w * (0.05 + i * 0.04) : w * (0.95 - i * 0.04);
      const s = 1.4 - i * 0.12;
      return `<rect x="${x - 10 * s}" y="${h * 0.5}" width="${20 * s}" height="${h * 0.5}" fill="#5e3a1d"/><circle cx="${x}" cy="${h * 0.42}" r="${120 * s}" fill="#1b4332" opacity=".9"/>`;
    }).join('')}`,
  // 街の灯り: 夜の街並み
  'sample-6.jpg': (w = W, h = 900) => `
    <rect width="${w}" height="${h}" fill="#14213d"/>
    ${Array.from({ length: 12 }, (_, i) => {
      const bw = w / 12;
      const bh = h * (0.3 + ((i * 37) % 50) / 100);
      return `<rect x="${i * bw + 4}" y="${h - bh}" width="${bw - 8}" height="${bh}" fill="${i % 2 ? '#0b132b' : '#1c2541'}"/>` +
        Array.from({ length: 10 }, (_, j) => `<rect x="${i * bw + 14 + (j % 3) * (bw / 3.6)}" y="${h - bh + 20 + Math.floor(j / 3) * 46}" width="${bw / 6}" height="20" fill="#fca311" opacity="${(i + j) % 3 ? 0.9 : 0.15}"/>`).join('');
    }).join('')}
    ${Array.from({ length: 5 }, (_, i) => `<circle cx="${w * (0.1 + i * 0.2)}" cy="${h * 0.12}" r="3" fill="#fff" opacity=".7"/>`).join('')}`,
};

async function drawSamples(dir) {
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, fn] of Object.entries(art)) {
    const [w, h] = SIZES[name];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${fn(w, h)}</svg>`;
    await sharp(Buffer.from(svg)).jpeg({ quality: 84 }).toFile(path.join(dir, name));
  }
}

// ---------------------------------------------------------------- 組み立て
export async function build(base) {
  base = base.replace(/\/+$/, '');
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of ['app.js', 'style.css', 'favicon.svg']) fs.copyFileSync(path.join(ROOT, 'public', f), path.join(OUT, f));
  fs.copyFileSync(path.join(ROOT, 'demo', 'demo-backend.js'), path.join(OUT, 'demo-backend.js'));

  let html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const swaps = [
    [/<html lang="ja">/, `<html lang="ja" data-base="${base}">`],
    [/<link rel="icon" href="\/favicon\.svg"/, `<meta name="robots" content="noindex">\n  <link rel="icon" href="${base}/favicon.svg"`],
    [/href="\/style\.css"/, `href="${base}/style.css"`],
    [/<a class="brand" href="\/">/, `<a class="brand" href="${base}/">`],
    [/<a class="back" href="\/">/, `<a class="back" href="${base}/">`],
    [/<script src="\/app\.js" type="module"><\/script>/, `<script src="${base}/demo-backend.js"></script>\n  <script src="${base}/app.js" type="module"></script>`],
  ];
  for (const [re, to] of swaps) {
    if (!re.test(html)) throw new Error(`public/index.html に ${re} が見つかりません（デモの組み立て方を直してください）`);
    html = html.replace(re, to);
  }
  fs.writeFileSync(path.join(OUT, 'index.html'), html);
  await drawSamples(path.join(OUT, 'samples'));
  return OUT;
}

// ---------------------------------------------------------------- 公開（gh-pages ブランチの demo/ を丸ごと置き換える）
function findGh() {
  for (const p of ['gh', path.join(process.env.ProgramFiles || 'C:\\Program Files', 'GitHub CLI', 'gh.exe'), path.join(process.env.LOCALAPPDATA || '', 'Programs', 'GitHub CLI', 'gh.exe')]) {
    try {
      execFileSync(p, ['--version'], { stdio: 'ignore' });
      return p;
    } catch {}
  }
  throw new Error('GitHub CLI（gh）が見つかりません。winget install --id GitHub.cli のあと gh auth login でログインしてください。');
}

function makeGh(exe) {
  return (method, apiPath, body) => {
    const args = ['api', '-X', method, apiPath, '-H', 'Accept: application/vnd.github+json'];
    let tmp;
    if (body) {
      tmp = path.join(os.tmpdir(), `inalco-demo-${process.pid}-${Date.now()}.json`);
      fs.writeFileSync(tmp, JSON.stringify(body));
      args.push('--input', tmp);
    }
    try {
      const out = execFileSync(exe, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
      return out ? JSON.parse(out) : null;
    } catch (e) {
      throw new Error(`gh api ${method} ${apiPath} に失敗しました: ${String(e.stderr || e.message).trim().slice(0, 300)}`);
    } finally {
      if (tmp) fs.rmSync(tmp, { force: true });
    }
  };
}

function entranceRepo() {
  const env = path.join(ROOT, '.env');
  const m = fs.existsSync(env) && fs.readFileSync(env, 'utf8').match(/^\s*ENTRANCE_REPO\s*=\s*(\S+)/m);
  if (!m) throw new Error('.env に ENTRANCE_REPO がありません。先に setup-entrance.cmd で入口リンクを用意してください。');
  return m[1];
}

async function publish() {
  const gh = makeGh(findGh());
  const repo = entranceRepo();
  const pages = gh('GET', `repos/${repo}/pages`);
  const pagesUrl = String(pages.html_url).replace(/\/?$/, '/');
  const base = new URL('demo', pagesUrl).pathname;
  console.log(`> 組み立て中（公開先 ${pagesUrl}demo/）`);
  await build(base);

  const files = [];
  (function walk(dir, rel) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full, `${rel}${e.name}/`);
      else files.push({ rel: `${rel}${e.name}`, full });
    }
  })(OUT, '');

  console.log(`> ${repo} の ${PAGES_BRANCH} に ${files.length} 個のファイルを送っています…`);
  const head = gh('GET', `repos/${repo}/git/ref/heads/${PAGES_BRANCH}`).object.sha;
  const baseTree = gh('GET', `repos/${repo}/git/commits/${head}`).tree.sha;
  const oldTree = gh('GET', `repos/${repo}/git/trees/${baseTree}?recursive=1`).tree;
  const tree = files.map((f) => ({
    path: `demo/${f.rel}`,
    mode: '100644',
    type: 'blob',
    sha: gh('POST', `repos/${repo}/git/blobs`, { content: fs.readFileSync(f.full).toString('base64'), encoding: 'base64' }).sha,
  }));
  // 前回の公開にあって今回はないファイルは消す
  const now = new Set(tree.map((t) => t.path));
  for (const t of oldTree) if (t.type === 'blob' && t.path.startsWith('demo/') && !now.has(t.path)) tree.push({ path: t.path, mode: '100644', type: 'blob', sha: null });

  const newTree = gh('POST', `repos/${repo}/git/trees`, { base_tree: baseTree, tree }).sha;
  if (newTree === baseTree) {
    console.log('> 変更はありませんでした。');
    return;
  }
  const commit = gh('POST', `repos/${repo}/git/commits`, { message: '練習用デモを更新', tree: newTree, parents: [head] }).sha;
  gh('PATCH', `repos/${repo}/git/refs/heads/${PAGES_BRANCH}`, { sha: commit });
  console.log(`\n  練習用デモを公開しました（反映まで 1〜2 分）\n\n    ${pagesUrl}demo/\n`);
}

// ---------------------------------------------------------------- 実行
const [cmd, ...rest] = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = rest.indexOf(name);
  return i === -1 ? dflt : rest[i + 1];
};
try {
  if (cmd === 'build') console.log(`> ${await build(opt('--base', '/inalco-image-board/demo'))} に組み立てました`);
  else if (cmd === 'publish') await publish();
  else console.log('使い方: node tools/demo.mjs build [--base /パス] | publish');
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
