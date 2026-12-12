// 練習用デモを組み立てて、GitHub Pages（入口リンクと同じ gh-pages ブランチの demo/）に公開する
//
//   node tools/demo.mjs build [--base /inalco-image-board/demo]   … demo-dist/ に組み立てるだけ
//   node tools/demo.mjs publish                                   … 組み立てて GitHub Pages に公開
//
// 画面は public/ の本番と同じもの。サーバーの代わりに demo/demo-backend.js がブラウザの中で動く。
// 公開には GitHub CLI（gh）と、.env の ENTRANCE_REPO（setup-entrance で設定済み）を使う。
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'demo-dist');
const PAGES_BRANCH = 'gh-pages';

// ---------------------------------------------------------------- 見本の写真
// demo/samples/ のフリー写真（Unsplash ライセンス。撮った人は demo/samples/CREDITS.md）をそのまま使う
function copySamples(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const src = path.join(ROOT, 'demo', 'samples');
  for (const f of fs.readdirSync(src)) if (/.jpe?g$/i.test(f)) fs.copyFileSync(path.join(src, f), path.join(dir, f));
}

// ---------------------------------------------------------------- 組み立て
export async function build(base) {
  base = base.replace(/\/+$/, '');
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of ['app.js', 'style.css', 'favicon.svg']) fs.copyFileSync(path.join(ROOT, 'public', f), path.join(OUT, f));
  fs.copyFileSync(path.join(ROOT, 'demo', 'demo-backend.js'), path.join(OUT, 'demo-backend.js'));

  let html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  // GitHub Pages は JS/CSS を10分ほどキャッシュする。新しいページと古い JS が混ざらないよう、中身ごとに URL を変える
  const v = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(OUT, f))).digest('hex').slice(0, 10);
  const swaps = [
    [/<html lang="ja">/, `<html lang="ja" data-base="${base}">`],
    [/<link rel="icon" href="\/favicon\.svg"/, `<meta name="robots" content="noindex">\n  <link rel="icon" href="${base}/favicon.svg"`],
    [/href="\/style\.css"/, `href="${base}/style.css?v=${v('style.css')}"`],
    [/<a class="brand" href="\/">/, `<a class="brand" href="${base}/">`],
    [/<a class="back" href="\/">/, `<a class="back" href="${base}/">`],
    [/<script src="\/app\.js" type="module"><\/script>/, `<script src="${base}/demo-backend.js?v=${v('demo-backend.js')}"></script>\n  <script src="${base}/app.js?v=${v('app.js')}" type="module"></script>`],
  ];
  for (const [re, to] of swaps) {
    if (!re.test(html)) throw new Error(`public/index.html に ${re} が見つかりません（デモの組み立て方を直してください）`);
    html = html.replace(re, to);
  }
  fs.writeFileSync(path.join(OUT, 'index.html'), html);
  copySamples(path.join(OUT, 'samples'));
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
