# INALCO 交流会 画像ボード

日仏オンライン交流会のための、**24時間で自動的に消える**画像共有ボードです。
見た目は美術館の展示のようなレイアウトです。ルーム（1・2・3）ごとに写真をアップロードし、みんなでタイトルを決めます。

Tableau d’images éphémère (24 h) pour l’échange en ligne franco-japonais avec l’INALCO — une salle par groupe (1, 2, 3).

## できること

- **はじめに名前を聞く**: はじめて開いたとき、下の名前をアルファベットで入れてもらう（例: Hanako, Léa。呼びやすいように）。右上の「👤 名前」を押すと変えられる。アップロードとタイトル案には、この名前が付く
- **ルームごとのボード**: トップページでルーム 1／2／3 を選ぶ → `/r/1` などの専用ボードへ
- **アップロード方法を選ばない**
  - PC: ドラッグ＆ドロップ（ページのどこにでも・フォルダごとでも可）、クリックで選択、`Ctrl+V`／`⌘V` で貼り付け
  - スマホ: 「写真を追加」でカメラ・写真ライブラリから
- **どの画像形式でも OK**
  - JPEG・PNG・GIF（アニメのまま）・WebP・AVIF・TIFF・SVG・BMP・ICO → そのまま変換して表示
  - **HEIC／HEIF（iPhone の写真）** → サーバーで変換して表示
  - カメラの RAW（CR2・NEF・ARW・DNG など）・PSD → 埋め込みプレビューを取り出して表示
  - 表示用に変換できないファイルは受け付けない
- **原本は保存しない**: サーバーに残すのは表示用とサムネイルの WebP だけ（位置情報などは消える）。ボードから画像を保存するボタンもない
- **美術館のようなレイアウト**: 生成りの壁に、写真が額縁（白いマット＋黒い枠）に入って縦横比のまま並び、上からスポットライトが当たる。写真の下には解説プレート（タイトル・キャプション・写真を出した人）。案内の文字は明朝体で控えめに
- **タイトルは「タイトル案」と「+1」で、キャプションは投稿した人が**
  - **仮タイトル**: アップロードするとき、確認の画面で日本語・フランス語の仮タイトルを入れる（あとで「編集」で直せる）
  - **タイトル案**: 写真を開くと「タイトル案」の一覧と入力欄がある。**誰でも** 日本語・フランス語で案を書いて **「案を出す」**。案には出た順に **番号**（1. 2. 3. …）が付く。いいと思う案に **「+1」**（何個の案に押してもよい。もう一度押すと取り消し。**自分の案には押せない**）
  - **日本語・フランス語の両方**で付けるのが基本。片方だけで出そうとすると「このままでいいですか？」と確かめる（仮タイトル・案・直すとき）。タイトルは 1 つの言語につき 120 文字まで
  - **案を直す**: 自分が出した案は ✎ で直せる（+1 の数はそのまま。あとからもう片方の言語を足すときなどに）。仮タイトルはアップロードした人も、オーサーはどの案も
  - **票がいちばん多い案が、その写真のタイトル**になる（同じ票なら先に出た案。仮タイトルがいちばん先）。プレートと一覧の「いまのタイトル」がすぐ切り替わる。案がなければ「無題 / Sans titre」
  - 案を取り消せるのは、出した人（その端末）とオーサー。仮タイトルはアップロードした人も。1 枚あたり案は 40 個まで
  - **キャプション**（画像の説明）: **アップロードした人**が、自分の言葉で書く（日本語だけ・フランス語だけでもよい）
- **アップロード前の確認**: 選んだ画像のプレビュー（✕ で外せる）と一緒に、次を入力できる（どれも任意）
  - 1枚ずつの **仮タイトル**（日本語・フランス語）と **キャプション**（名前は、はじめに聞いたものが付く）
- **あとから編集**: 仮タイトル・キャプションは、**アップロードした本人だけ**が「編集」で直せる（オーサーも可）
- **拡大表示**: 画像を押すと、画面に収まる大きさで表示。PC・タブレット横・スマホ横は左に画像・右に情報、スマホ縦・タブレット縦は上に画像・下に情報
- **イイネ（投票）**: ハートを押すと、ハートがひらひら舞い上がる。1人1票で、もう一度押すと取り消し。**自分の写真にはイイネできない**（アップロードした端末では、ハートが薄く表示される）
  - ビューアでは画像をダブルクリック／ダブルタップでもイイネ（大きなハートがポンと出る）
  - **絵文字のリアクション**: ハートの横の「きらり＋」ボタンから 🌿 ☕ 🎧 🌙 🌊 ✨ を選べる。絵文字ごとに 1 人 1 回で、もう一度押すと取り消し。数が 1 以上の絵文字だけがハートの横に並ぶ（絵文字の種類は `server.js` と `demo/demo-backend.js` の `REACTIONS`）
  - **連打ボタン（🎉）**: 押すたびに紙吹雪が舞い、速く連打するほど量が増えて「×12」のようにコンボが出る（10 回ごとに大きな輪）。数に入るのは 1 人 1 枚につき 50 回まで（`server.js` の `CHEER_MAX`）。それ以上はアニメーションだけ
  - 他の人のイイネ・絵文字・連打もリアルタイムで数が増える
  - 「新着順／イイネ順」で並べ替え（イイネ順はハートの数。「いちばんチルで賞」を決めるとき用）
  - 1人1票の判定は端末ごとのランダムな ID で行います（ログイン不要。ブラウザのデータを消すともう一度投票できる、ゆるい仕組みです）
- **投稿からの経過時間**: プレートのいちばん上に「12分前 / il y a 12 min」（投稿した時刻はツールチップに）
- **24時間で自動削除**（時間は `TTL_HOURS` で変更可）
- **ルームの写真をまとめて削除**: オーサーとしてログインすると、ルームの画面に「ルーム N の写真をすべて削除」ボタンが出る（リハーサルのあとや、アクティヴィティの終了後に。元に戻せない）
- **リアルタイム更新**: 誰かがアップロードすると、同じルームを開いている全員の画面にすぐ出る
- **削除・編集できるのは2種類の人だけ**
  - アップロードした本人（その端末のブラウザに削除キーが保存される）
  - **オーサー**（GitHub でログインした管理者 = `ADMIN_GITHUB_USER` に指定したアカウントだけ。`.env` に `ADMIN_PASSWORD` を入れると、パスワードでもログインできる）
- **日本語とフランス語を常に併記**（例: 「イイネ / J’aime」）、ダークモード、スマホ・タブレット・PC 対応
- 表示用の画像からは位置情報（EXIF の GPS）を自動で削除

## ローカルで動かす

Node.js 20 以上が必要です。

```powershell
npm install
npm start
```

ブラウザで http://localhost:3000 を開きます。

ローカルでオーサー機能を試すときは、GitHub の代わりにパスワードでログインできます。

```powershell
$env:ADMIN_PASSWORD = "好きなパスワード"; npm start
```

## 設定（環境変数）

| 変数 | 既定値 | 内容 |
|---|---|---|
| `PORT` | `3000` | 待ち受けポート |
| `ROOMS` | `1,2,3` | ルームの一覧（カンマ区切り。英数字・`-`・`_`） |
| `TTL_HOURS` | `24` | 画像を保存しておく時間 |
| `MAX_FILE_MB` | `50` | 1ファイルの上限 |
| `MAX_TOTAL_MB` | `5000` | サーバー全体の保存容量の上限 |
| `MAX_FILES_PER_HOUR` | `300` | 1つの IP からの1時間あたりのアップロード上限 |
| `DISPLAY_MAX_PX` | `2560` | 表示用画像の長辺の最大ピクセル |
| `UPLOAD_PASSWORD` | なし | 設定するとアップロードに合言葉が必要になる |
| `GITHUB_CLIENT_ID` | なし | オーサー用 GitHub ログイン（下記）。これだけならデバイスフロー |
| `GITHUB_CLIENT_SECRET` | なし | 設定すると、戻り先 URL を使う通常のログイン（Web フロー）になる |
| `REALTIME` | `sse` | `poll` にすると即時通知をやめて4秒ごとに更新を取りに行く（Cloudflare Quick Tunnel 用） |
| `ADMIN_GITHUB_USER` | なし | オーサーとして認める GitHub ユーザー名（1人） |
| `ADMIN_PASSWORD` | なし | GitHub を使わずにオーサーとしてログインするための予備パスワード |
| `SESSION_SECRET` | 起動ごとにランダム | ログイン状態の署名鍵。本番では固定の長い文字列を設定 |
| `PUBLIC_URL` | 自動 | 公開 URL（例 `https://inalco-board.onrender.com`）。GitHub ログインの戻り先に使う |
| `TRUST_PROXY` | なし | Render などのリバースプロキシの後ろで動かすときは `1` |
| `DATA_DIR` | `./data` | 画像の保存先 |

## オーサー（管理者）の GitHub ログインを設定する

オーサーとして認めるのは `ADMIN_GITHUB_USER` に書いた GitHub アカウント1人だけです。ほかのアカウントでログインしても拒否されます。
ログインすると、すべての画像に削除ボタンと、ルームの写真をまとめて消すボタンが出ます。

### デバイスフロー（おすすめ・自分の PC で動かすとき）

公開 URL が毎回変わっても使えます。必要なのは Client ID だけです（シークレット不要）。

1. https://github.com/settings/applications/new を開く（Settings → Developer settings → OAuth Apps → New OAuth App）
2. 次のように入力して **Register application**
   - Application name: `INALCO 画像ボード`（自由）
   - Homepage URL: `https://github.com/mshungo/inalco-image-board`
   - Authorization callback URL: `http://localhost:3000/auth/github/callback`（デバイスフローでは使いませんが入力が必須）
   - **Enable Device Flow** にチェック
3. 表示された **Client ID** を `.env` の `GITHUB_CLIENT_ID=` に書く

ページ下の「オーサーとしてログイン」を押すと8文字のコードが出るので、「GitHub を開く」で開いたページに入力して承認します。

### Web フロー（Render など、公開 URL が固定のとき）

上の手順の Authorization callback URL を `https://（公開URL）/auth/github/callback` にし、**Client secret** も生成して `GITHUB_CLIENT_SECRET` と `PUBLIC_URL` を設定します。

## 公開する（デプロイ）

このアプリは画像を受け取って保存するサーバーが必要なので、**GitHub Pages では動きません**。GitHub にはソースコードを置き、実行は次のどれかで行います。

### A. Render（GitHub と連携して自動デプロイ）

1. このリポジトリを GitHub に push
2. [Render](https://render.com) で **New → Blueprint** を選び、このリポジトリを指定（`render.yaml` を読み込みます）
3. `GITHUB_CLIENT_ID`・`GITHUB_CLIENT_SECRET`・`PUBLIC_URL` を入力（オーサー `ADMIN_GITHUB_USER` は `render.yaml` で `mshungo` に設定済み）

> 無料プランはディスクが一時的なもので、15分アクセスがないとスリープし、**再起動すると画像が消えます**。
> 24時間確実に残したい場合は、有料プラン（Starter）に Persistent Disk を付けて `DATA_DIR` をそのディスクにしてください。

### B. 交流会のあいだ、自分の PC で動かして公開する（無料・確実）

**`start-event.cmd` をダブルクリック**するだけです。

1. 初回は必要なパッケージと設定ファイル `.env`（`.env.example` のコピー）を自動で用意します
2. サーバーを起動し、[Cloudflare Quick Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/) で `https://xxxx.trycloudflare.com` のような公開 URL を発行します
3. URL とルーム別の URL を表示し、URL をクリップボードにコピーしてブラウザで開きます
4. 起動中は PC がスリープしないようにします。ウィンドウを閉じる（または Ctrl+C）と公開が止まります

必要なもの: [Node.js](https://nodejs.org)（20 以上）と cloudflared（`winget install --id Cloudflare.cloudflared`）。Cloudflare のアカウントは不要です。

注意:

- **起動し直すと URL が変わります**（画像は PC の `data` フォルダに残ります）。下の「固定の入口リンク」を使うと、参加者に配るリンクは変わりません
- Quick Tunnel は即時通知（SSE）に対応していないため、`.env` の `REALTIME=poll` で4秒ごとに更新を取りに行きます
- Quick Tunnel は同時に処理中のリクエストが200件までです。数十人規模の交流会なら問題ありません
- ノート PC はふたを閉じたり電源を抜いたりしないでください
- 前日から動かしておくときは、Windows Update を一時停止しておくと夜中の自動再起動を防げます

#### 固定の入口リンク（GitHub Pages）

Quick Tunnel の URL は起動のたびに変わるので、**変わらない入口リンク**を GitHub Pages に置けます。
開いた人は、いま動いているボードへ自動で転送されます（`…/r/1` のようにルームの指定もそのまま引き継ぎます）。

1. [GitHub CLI](https://cli.github.com)（`winget install --id GitHub.cli`）を入れて `gh auth login` でログイン
2. **`setup-entrance.cmd` をダブルクリック**（最初に 1 回だけ）
   - このリポジトリに `gh-pages` ブランチ（入口ページだけ）を作り、GitHub Pages を有効にします
   - `.env` に `ENTRANCE_REPO=アカウント/リポジトリ名` を書き込みます
   - 入口リンクは `https://アカウント.github.io/リポジトリ名/` になります
3. あとは `start-event.cmd` で起動するたびに、転送先（`gh-pages` の `url.json`）が自動で新しい URL に書き換わり、反映（1 分ほど）を待ってから入口リンクを表示します

ボードを止めているあいだに入口リンクを開くと「今は開いていません / pas accessible」と表示されます。
入口ページの見た目は `entrance/index.html` で、直したら `setup-entrance.cmd` をもう一度実行すると反映されます。

> 起動し直した場合、それまでにアップロードした画像を本人が編集・削除する鍵は、前の URL のブラウザに残ったままになります（オーサーは引き続き削除できます）。交流会の前に一度起動して、終わるまで止めないのがいちばん確実です。

#### 練習用デモ（PC のサーバーなしで動く）

**https://mshungo.github.io/inalco-image-board/demo/** で、本番と同じ画面を使って練習できます（入口リンクの `demo/`）。

- 画面は `public/` の本番そのもの。サーバーの代わりに `demo/demo-backend.js` がブラウザの中で同じ API を真似します
- 貼った写真・タイトル・キャプションは**その端末のブラウザ（IndexedDB）にだけ**保存され、ほかの人には見えません。だれでも気軽に試せます
- 最初から各ルームに見本の写真（Unsplash のフリー写真。撮った人は `demo/samples/CREDITS.md`）が 3 枚ずつ入っています。風景・レコードや CD・猫・人など。上の帯の「やり直す」で最初の状態に戻せます
- 本番のボードが止まっているときの入口ページにも、デモへのリンクが出ます

画面や `demo/demo-backend.js` を直したら、**`publish-demo.cmd` をダブルクリック**すると組み立て直して公開します（`gh` と `.env` の `ENTRANCE_REPO` を使います）。
手元で組み立てるだけなら `npm run demo:build`（`demo-dist/` にできます）。

### C. Docker

```powershell
docker build -t inalco-board .
docker run -p 3000:3000 -v inalco-data:/app/data -e TRUST_PROXY=1 inalco-board
```

## 改造のヒント

| 変えたいこと | 場所 |
|---|---|
| ルームの数や名前 | 環境変数 `ROOMS`、表示名は `public/app.js` の `room:` |
| 文言（日本語・フランス語） | `public/app.js` の `I18N`（`[日本語, フランス語]` の組） |
| 名前・タイトル・キャプションの文字数 | `server.js` の `LIMITS` |
| 美術館の色（壁・額縁・プレート） | `public/style.css` の「美術館の壁」の `:root` |
| 色・レイアウト | `public/style.css` の先頭の `:root` |
| 対応する画像形式・変換方法 | `server.js` の `normalize()` |
| 保存期間 | 環境変数 `TTL_HOURS` |
| 入口リンクのページ | `entrance/index.html`（反映は `setup-entrance.cmd`） |
| 練習用デモ（見本の写真・帯の文言・ブラウザ内の API） | `demo/samples/`（見本の写真）、`tools/demo.mjs`、`demo/demo-backend.js`（反映は `publish-demo.cmd`） |

## しくみ

- `server.js` — Express のサーバー。画像は [sharp](https://sharp.pixelplumbing.com/) で WebP に変換し、HEIC は [heic-decode](https://github.com/catdad-experiments/heic-decode) で読み込みます。メタデータは `data/<id>/meta.json` に保存し、1分ごとに期限切れを削除します。
- `public/` — 画面（HTML・CSS・JavaScript。ビルド不要）
- `demo/`・`tools/demo.mjs` — 練習用デモ（ブラウザの中で動く代わりのサーバーと、組み立て・公開）
- `entrance/` — 固定の入口リンク（GitHub Pages）

## ライセンス

MIT
