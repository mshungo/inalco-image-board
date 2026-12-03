# INALCO 交流会 画像ボード — 固定の「入口リンク」を用意する（最初に 1 回だけ）
# GitHub Pages に入口のページを置きます。開いた人は、いま動いているボードへ自動で転送されます。
# 転送先は start-event.ps1 が起動のたびに書き換えるので、起動し直して URL が変わっても入口リンクは同じです。
# 入口のページを直したときも、もう一度これを実行すると反映されます。
#
# 使い方: setup-entrance.cmd をダブルクリック（または PowerShell で .\setup-entrance.ps1 -Repo 自分/リポジトリ名）

param([string]$Repo, [switch]$NoPause)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
. (Join-Path $PSScriptRoot 'entrance\github.ps1')

function Stop-WithError([string]$msg) {
  Write-Host $msg -ForegroundColor Red
  if (-not $NoPause) { Read-Host 'Enter キーで終了します' }
  exit 1
}

$script:GhExe = Find-Gh
if (-not $script:GhExe) { Stop-WithError 'GitHub CLI（gh）が見つかりません。PowerShell で winget install --id GitHub.cli を実行し、gh auth login でログインしてください。' }

# ---------------------------------------------------------------- どのリポジトリに置くか
$envPath = Join-Path $PSScriptRoot '.env'
if (-not $Repo -and (Test-Path -LiteralPath $envPath)) {
  foreach ($line in [IO.File]::ReadAllLines($envPath)) {
    if ($line -match '^\s*ENTRANCE_REPO\s*=\s*(\S+)') { $Repo = $Matches[1] }
  }
}
if (-not $Repo) {
  $eap = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  $remote = & git -c safe.directory=* remote get-url origin 2>$null
  $ErrorActionPreference = $eap
  if ($remote -match 'github\.com[:/]([^/]+/[^/]+?)(\.git)?$') { $Repo = $Matches[1] }
}
if (-not $Repo) { Stop-WithError '置き先のリポジトリが分かりません。.\setup-entrance.ps1 -Repo 自分のアカウント/リポジトリ名 のように指定してください。' }
if (-not (Invoke-GhApi GET "repos/$Repo").Ok) { Stop-WithError "リポジトリ $Repo を開けません。gh auth login でログインしているか、名前が正しいか確認してください。" }
Write-Host "> 入口リンクを $Repo の GitHub Pages に用意します" -ForegroundColor Cyan

# ---------------------------------------------------------------- 入口のページ
# 公開先のパス（https://アカウント.github.io/リポジトリ名/ なら /リポジトリ名/）
$owner, $name = $Repo.Split('/')
$root = if ($name -ieq "$owner.github.io") { '/' } else { "/$name/" }
$pagesUrl = Get-PagesUrl $Repo
if ($pagesUrl) { $root = ([Uri]$pagesUrl).AbsolutePath }

function Get-EntranceHtml([string]$Root) {
  $tpl = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'entrance\index.html'), [Text.Encoding]::UTF8)
  return $tpl.Replace('%%ROOT%%', $Root)
}
$html = Get-EntranceHtml $root

$branch = Invoke-GhApi GET "repos/$Repo/branches/$($script:PagesBranch)"
if ($branch.Ok) {
  Write-Host "> $($script:PagesBranch) ブランチの入口ページを更新しています…" -ForegroundColor Cyan
  foreach ($f in @('index.html', '404.html')) {
    if (-not (Set-PagesFile $Repo $f $html '入口ページを更新')) { Stop-WithError "$f を更新できませんでした。" }
  }
} else {
  # ボードのソースとは別の、入口ページだけのブランチを作る
  Write-Host "> $($script:PagesBranch) ブランチを作っています…" -ForegroundColor Cyan
  $files = @(
    @{ path = 'index.html'; mode = '100644'; type = 'blob'; content = $html },
    @{ path = '404.html'; mode = '100644'; type = 'blob'; content = $html },
    @{ path = 'url.json'; mode = '100644'; type = 'blob'; content = '{"url":null}' },
    @{ path = '.nojekyll'; mode = '100644'; type = 'blob'; content = '' }
  )
  $tree = Invoke-GhApi POST "repos/$Repo/git/trees" @{ tree = $files }
  if (-not $tree.Ok) { Stop-WithError 'ファイルを用意できませんでした。' }
  $commit = Invoke-GhApi POST "repos/$Repo/git/commits" @{ message = '入口リンク（GitHub Pages）'; tree = $tree.Data.sha; parents = @() }
  if (-not $commit.Ok) { Stop-WithError 'コミットを作れませんでした。' }
  $ref = Invoke-GhApi POST "repos/$Repo/git/refs" @{ ref = "refs/heads/$($script:PagesBranch)"; sha = $commit.Data.sha }
  if (-not $ref.Ok) { Stop-WithError "$($script:PagesBranch) ブランチを作れませんでした。" }
}

# ---------------------------------------------------------------- GitHub Pages を有効にする
if (-not $pagesUrl) {
  Write-Host '> GitHub Pages を有効にしています…' -ForegroundColor Cyan
  # gh-pages ブランチを作ると GitHub が自動で有効にすることがある（そのときは「もう有効」と返る）
  Invoke-GhApi POST "repos/$Repo/pages" @{ source = @{ branch = $script:PagesBranch; path = '/' } } | Out-Null
  for ($i = 0; $i -lt 5 -and -not $pagesUrl; $i++) {
    $pagesUrl = Get-PagesUrl $Repo
    if (-not $pagesUrl) { Start-Sleep -Seconds 2 }
  }
  if (-not $pagesUrl) { Stop-WithError 'GitHub Pages を有効にできませんでした。リポジトリの Settings → Pages で、Branch を gh-pages にして保存してください。' }
  # 独自ドメインなどでパスが違ったときは、入口ページを作り直す
  $actualRoot = ([Uri]$pagesUrl).AbsolutePath
  if ($actualRoot -ne $root) {
    $html = Get-EntranceHtml $actualRoot
    foreach ($f in @('index.html', '404.html')) { Set-PagesFile $Repo $f $html '入口ページのパスを修正' | Out-Null }
  }
}

# ---------------------------------------------------------------- .env に覚えておく（start-event.ps1 が使う）
if (-not (Test-Path -LiteralPath $envPath)) {
  $bytes = New-Object byte[] 32
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $secret = [Convert]::ToBase64String($bytes) -replace '[+/=]', ''
  $text = [IO.File]::ReadAllText((Join-Path $PSScriptRoot '.env.example'))
  $text = $text -replace '(?m)^SESSION_SECRET=.*$', "SESSION_SECRET=$secret"
  [IO.File]::WriteAllText($envPath, $text, (New-Object Text.UTF8Encoding $false))
}
& {
  $text = [IO.File]::ReadAllText($envPath)
  if ($text -match '(?m)^\s*ENTRANCE_REPO\s*=.*$') {
    $text = [regex]::Replace($text, '(?m)^\s*ENTRANCE_REPO\s*=.*$', "ENTRANCE_REPO=$Repo")
  } else {
    if (-not $text.EndsWith("`n")) { $text += "`n" }
    $text += "ENTRANCE_REPO=$Repo`n"
  }
  # 隠しファイルになっていても上書きできるよう、中身だけを書き換える
  $bytes = (New-Object Text.UTF8Encoding $false).GetBytes($text)
  $fs = [IO.File]::Open($envPath, [IO.FileMode]::Truncate, [IO.FileAccess]::Write)
  try { $fs.Write($bytes, 0, $bytes.Length) } finally { $fs.Dispose() }
}

Write-Host ''
Write-Host '  ==================================================================' -ForegroundColor Green
Write-Host '   入口リンクを用意しました（公開まで 1〜2 分かかります）' -ForegroundColor Green
Write-Host ''
Write-Host "     $pagesUrl" -ForegroundColor White
Write-Host "     ルーム 1 : ${pagesUrl}r/1  （2・3 も同じ形）"
Write-Host '  ==================================================================' -ForegroundColor Green
Write-Host '   ・このリンクを参加者に先に配っておけます'
Write-Host '   ・start-event.cmd で起動するたびに、転送先が自動で新しい URL に変わります'
Write-Host '   ・ボードを起動していないあいだは「今は開いていません」と表示されます'
Write-Host ''
if (-not $NoPause) { Read-Host 'Enter キーで終了します' }
