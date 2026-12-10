# INALCO 交流会 画像ボード — 当日用の起動スクリプト
# サーバーを起動し、Cloudflare の Quick Tunnel で公開 URL を発行します。
# 止めるときは、このウィンドウで Ctrl+C を押すか、ウィンドウを閉じてください。
# （ふつうは start-event.cmd をダブルクリックして起動します）
# -NoOpen を付けると、URL をクリップボードにコピーせず、ブラウザも開きません。

param([switch]$NoOpen)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$Host.UI.RawUI.WindowTitle = 'INALCO 画像ボード'

function Write-Step([string]$msg) { Write-Host "> $msg" -ForegroundColor Cyan }
function Stop-WithError([string]$msg) {
  Write-Host $msg -ForegroundColor Red
  Read-Host 'Enter キーで終了します'
  exit 1
}

# ---------------------------------------------------------------- 1. 必要なソフトの確認
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { Stop-WithError 'Node.js が見つかりません。https://nodejs.org からインストールしてください。' }

$cf = (Get-Command cloudflared -ErrorAction SilentlyContinue).Source
if (-not $cf) {
  foreach ($p in @("${env:ProgramFiles(x86)}\cloudflared\cloudflared.exe", "$env:ProgramFiles\cloudflared\cloudflared.exe")) {
    if (Test-Path -LiteralPath $p) { $cf = $p; break }
  }
}
if (-not $cf) { Stop-WithError 'cloudflared が見つかりません。PowerShell で次を実行してください: winget install --id Cloudflare.cloudflared' }

if (-not (Test-Path -LiteralPath 'node_modules')) {
  Write-Step '初回の準備: 必要なパッケージをインストールしています…'
  & npm ci --omit=dev
  if ($LASTEXITCODE -ne 0) { Stop-WithError 'パッケージのインストールに失敗しました。' }
}

# ---------------------------------------------------------------- 2. 設定ファイル（.env）
if (-not (Test-Path -LiteralPath '.env')) {
  Write-Step '初回の準備: 設定ファイル .env を作成しています…'
  $bytes = New-Object byte[] 32
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $secret = [Convert]::ToBase64String($bytes) -replace '[+/=]', ''
  $text = [IO.File]::ReadAllText((Join-Path $PSScriptRoot '.env.example'))
  $text = $text -replace '(?m)^SESSION_SECRET=.*$', "SESSION_SECRET=$secret"
  [IO.File]::WriteAllText((Join-Path $PSScriptRoot '.env'), $text, (New-Object Text.UTF8Encoding $false))
}

$settings = @{}
foreach ($line in [IO.File]::ReadAllLines((Join-Path $PSScriptRoot '.env'))) {
  if ($line -match '^\s*([A-Z_]+)\s*=\s*(.*)$') { $settings[$Matches[1]] = $Matches[2].Trim() }
}
$port = if ($settings['PORT']) { $settings['PORT'] } else { '3000' }
$rooms = if ($settings['ROOMS']) { $settings['ROOMS'].Split(',') | ForEach-Object { $_.Trim() } } else { @('1', '2', '3') }
if (-not $settings['GITHUB_CLIENT_ID'] -and -not $settings['ADMIN_PASSWORD']) {
  Write-Host '  ※ .env の GITHUB_CLIENT_ID も ADMIN_PASSWORD も空なので、オーサーのログインは無効です（アップロードした本人の削除はできます）。' -ForegroundColor Yellow
}

# 固定の入口リンク（setup-entrance.cmd で用意したもの）
$entranceRepo = $settings['ENTRANCE_REPO']
$entranceUrl = $null
if ($entranceRepo) {
  . (Join-Path $PSScriptRoot 'entrance\github.ps1')
  $script:GhExe = Find-Gh
  if (-not $script:GhExe) {
    Write-Host '  ※ GitHub CLI（gh）が見つからないので、入口リンクは更新されません。' -ForegroundColor Yellow
  } else {
    $entranceUrl = Get-PagesUrl $entranceRepo
    if (-not $entranceUrl) {
      Write-Host '  ※ 入口リンクがまだ用意されていないか、GitHub にログインしていません。setup-entrance.cmd を実行してください。' -ForegroundColor Yellow
    }
  }
}

# ---------------------------------------------------------------- 3. 起動中は PC をスリープさせない
Add-Type -Namespace InalcoBoard -Name Power -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint esFlags);'
[InalcoBoard.Power]::SetThreadExecutionState([uint32]'0x80000001') | Out-Null  # ES_CONTINUOUS | ES_SYSTEM_REQUIRED

$server = $null
try {
  # -------------------------------------------------------------- 4. サーバー起動
  Write-Step "画像ボードのサーバーを起動しています（ポート $port）…"
  $server = Start-Process -FilePath $node -ArgumentList '--env-file=.env', 'server.js' -NoNewWindow -PassThru
  $ready = $false
  for ($i = 0; $i -lt 40 -and -not $server.HasExited; $i++) {
    try {
      Invoke-WebRequest "http://localhost:$port/api/config" -UseBasicParsing -TimeoutSec 2 | Out-Null
      $ready = $true
      break
    } catch {
      Start-Sleep -Milliseconds 500
    }
  }
  if (-not $ready) { Stop-WithError "サーバーを起動できませんでした（ポート $port が他のアプリで使われていないか確認してください）。" }

  # -------------------------------------------------------------- 5. 公開トンネル
  # 発行直後の URL はまだ DNS に載っていない。すぐに開くと「存在しない」という答えが
  # ルーターやプロバイダの DNS に記憶されて、しばらく開けなくなる。
  # そこで Cloudflare の DNS（1.1.1.1）で引けるのを待ってから、この PC から実際に開けるか確かめる。
  function Wait-TunnelReady([string]$url) {
    $hostName = ([Uri]$url).Host
    for ($i = 0; $i -lt 90; $i++) {
      try {
        Resolve-DnsName $hostName -Server 1.1.1.1 -DnsOnly -QuickTimeout -ErrorAction Stop | Out-Null
        break
      } catch {
        Start-Sleep -Seconds 1
      }
    }
    Start-Sleep -Seconds 2
    for ($i = 0; $i -lt 30; $i++) {
      try {
        Invoke-WebRequest "$url/api/config" -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop | Out-Null
        return $true
      } catch {
        Start-Sleep -Seconds 2
      }
    }
    return $false
  }

  Write-Step 'Cloudflare の公開 URL を発行しています…（開けるようになるまで1分ほどかかります）'
  $ErrorActionPreference = 'Continue'  # cloudflared はログを標準エラーに出すため
  $shown = $false
  # URL がもらえずに cloudflared が終わったときは（混雑・一時的な回線の切れ目など）、少し待って 3 回までやり直す
  for ($attempt = 1; $attempt -le 3 -and -not $shown; $attempt++) {
    if ($attempt -gt 1) {
      Write-Host "  URL をもらえませんでした。10 秒後にもう一度試します（$attempt / 3 回目）…" -ForegroundColor Yellow
      Start-Sleep -Seconds 10
    }
    $tail = New-Object System.Collections.Generic.List[string]
    & $cf tunnel --url "http://localhost:$port" --no-autoupdate 2>&1 | ForEach-Object {
      $line = "$_"
      if (-not $shown) { $tail.Add($line); if ($tail.Count -gt 6) { $tail.RemoveAt(0) } }
      if (-not $shown -and $line -match 'https://[-a-z0-9]+\.trycloudflare\.com') {
        $url = $Matches[0]
        $shown = $true
        Write-Step 'URL を発行しました。インターネットから開けるようになるまで待っています…'
        $reachable = Wait-TunnelReady $url

        # 入口リンクの転送先を、今回の URL に書き換える
        $entranceSet = $false
        if ($entranceUrl) {
          Write-Step '入口リンクの転送先を、今回の URL に書き換えています…（1分ほど）'
          if (Set-EntranceTarget $entranceRepo $url) {
            $entranceSet = $true
            if (-not (Wait-EntranceTarget $entranceUrl $url)) {
              Write-Host '  ※ 入口リンクへの反映が遅れています。数分以内に切り替わります。' -ForegroundColor Yellow
            }
          } else {
            Write-Host '  ※ 入口リンクを書き換えられませんでした（gh auth status で GitHub へのログインを確認してください）。今回は下の URL を直接共有してください。' -ForegroundColor Yellow
          }
        }
        $share = if ($entranceSet) { $entranceUrl.TrimEnd('/') } else { $url }

        if (-not $NoOpen) { Set-Clipboard -Value $share }
        Write-Host ''
        Write-Host '  ==================================================================' -ForegroundColor Green
        $copied = if ($NoOpen) { '' } else { '（クリップボードにコピー済み）' }
        if ($entranceSet) {
          Write-Host "   公開しました！ 参加者に共有する入口リンク（毎回同じ）$copied" -ForegroundColor Green
        } else {
          Write-Host "   公開しました！ 参加者に共有する URL$copied" -ForegroundColor Green
        }
        Write-Host ''
        Write-Host "     $share" -ForegroundColor White
        Write-Host ''
        foreach ($r in $rooms) { Write-Host "     ルーム $r : $share/r/$r" }
        if ($entranceSet) {
          Write-Host ''
          Write-Host "     （今回のボードの URL: $url ）" -ForegroundColor Gray
        }
        Write-Host '  ==================================================================' -ForegroundColor Green
        Write-Host '   ・このウィンドウを閉じると公開が止まります（画像は PC に残ります）' -ForegroundColor Gray
        if ($entranceSet) {
          Write-Host '   ・起動し直しても入口リンクは同じです（転送先が自動で切り替わります）' -ForegroundColor Gray
        } else {
          Write-Host '   ・起動し直すと URL は変わります。そのときは新しい URL を共有してください' -ForegroundColor Gray
        }
        Write-Host '   ・ノート PC はふたを閉じたり電源を抜いたりしないでください' -ForegroundColor Gray
        Write-Host ''
        if ($reachable) {
          if (-not $NoOpen) { Start-Process $url }
        } else {
          Write-Host '   ※ この PC からはまだ開けません。1〜2分待ってからブラウザで開いてください。' -ForegroundColor Yellow
          Write-Host '     それでも「サーバーの IP アドレスが見つかりません」と出るときは、PowerShell で ipconfig /flushdns を実行してください。' -ForegroundColor Yellow
          Write-Host ''
        }
      } elseif ($line -match '\bERR\b') {
        Write-Host "  [cloudflared] $line" -ForegroundColor DarkYellow
      }
    }
    if (-not $shown) {
      # なぜ終わったのかが分かるように、cloudflared の最後の出力を見せる
      foreach ($l in $tail) { Write-Host "  [cloudflared] $l" -ForegroundColor DarkGray }
    }
  }
  if (-not $shown) { Stop-WithError '公開 URL を発行できませんでした。インターネット接続を確認して、少し待ってからもう一度実行してください。（上の [cloudflared] の行に理由が出ています）' }
} finally {
  if ($server -and -not $server.HasExited) { Stop-Process -Id $server.Id -Force }
  [InalcoBoard.Power]::SetThreadExecutionState([uint32]'0x80000000') | Out-Null  # スリープ防止を解除
  Write-Host '画像ボードを停止しました。' -ForegroundColor Cyan
}
