# 入口リンク（GitHub Pages）を扱う関数。setup-entrance.ps1 と start-event.ps1 から読み込みます。
# GitHub とのやりとりには GitHub CLI（gh）を使います。事前に gh auth login でログインしておいてください。

$script:PagesBranch = 'gh-pages'

function Find-Gh {
  $cmd = (Get-Command gh -ErrorAction SilentlyContinue).Source
  if ($cmd) { return $cmd }
  foreach ($p in @("$env:ProgramFiles\GitHub CLI\gh.exe", "$env:LOCALAPPDATA\Programs\GitHub CLI\gh.exe", "${env:ProgramFiles(x86)}\GitHub CLI\gh.exe")) {
    if (Test-Path -LiteralPath $p) { return $p }
  }
  return $null
}

# gh api を呼ぶ。$Body を渡すと JSON にして送る（日本語が化けないよう UTF-8 のファイル経由）。
function Invoke-GhApi([string]$Method, [string]$Path, $Body = $null) {
  $eap = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $tmp = $null
  try {
    $argList = @('api', '-X', $Method, $Path, '-H', 'Accept: application/vnd.github+json')
    if ($null -ne $Body) {
      $tmp = [IO.Path]::GetTempFileName()
      [IO.File]::WriteAllText($tmp, ($Body | ConvertTo-Json -Depth 8 -Compress), (New-Object Text.UTF8Encoding $false))
      $argList += @('--input', $tmp)
    }
    $out = & $script:GhExe @argList 2>$null
    $ok = $LASTEXITCODE -eq 0
    $data = $null
    if ($ok -and $out) { try { $data = ($out -join "`n") | ConvertFrom-Json } catch {} }
    return [pscustomobject]@{ Ok = $ok; Data = $data }
  } finally {
    if ($tmp) { Remove-Item -LiteralPath $tmp -ErrorAction SilentlyContinue }
    $ErrorActionPreference = $eap
  }
}

# gh-pages ブランチのファイルを 1 つ書き換える（なければ作る）
function Set-PagesFile([string]$Repo, [string]$FilePath, [string]$Text, [string]$Message) {
  $body = @{
    message = $Message
    content = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($Text))
    branch  = $script:PagesBranch
  }
  $cur = Invoke-GhApi GET "repos/$Repo/contents/${FilePath}?ref=$($script:PagesBranch)"
  if ($cur.Ok -and $cur.Data.sha) { $body.sha = $cur.Data.sha }
  return (Invoke-GhApi PUT "repos/$Repo/contents/$FilePath" $body).Ok
}

# 公開先の URL（例: https://mshungo.github.io/inalco-image-board/）。未設定なら $null
function Get-PagesUrl([string]$Repo) {
  $r = Invoke-GhApi GET "repos/$Repo/pages"
  if ($r.Ok -and $r.Data.html_url) {
    $u = [string]$r.Data.html_url
    if (-not $u.EndsWith('/')) { $u += '/' }
    return $u
  }
  return $null
}

# 入口リンクの転送先を、いまのボードの URL に書き換える
function Set-EntranceTarget([string]$Repo, [string]$BoardUrl) {
  $json = @{ url = $BoardUrl; updatedAt = (Get-Date).ToUniversalTime().ToString('o') } | ConvertTo-Json -Compress
  return Set-PagesFile $Repo 'url.json' $json '入口リンクの転送先を更新'
}

# GitHub Pages に反映されるまで待つ（ふつう 30 秒〜1 分）
function Wait-EntranceTarget([string]$PagesUrl, [string]$BoardUrl, [int]$TimeoutSec = 240) {
  $deadline = (Get-Date).AddSeconds($TimeoutSec)
  while ((Get-Date) -lt $deadline) {
    try {
      $j = Invoke-RestMethod "${PagesUrl}url.json?t=$([DateTime]::UtcNow.Ticks)" -TimeoutSec 10 -Headers @{ 'Cache-Control' = 'no-cache' }
      if ($j.url -eq $BoardUrl) { return $true }
    } catch {}
    Start-Sleep -Seconds 5
  }
  return $false
}
