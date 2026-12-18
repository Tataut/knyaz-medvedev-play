param(
  [int]$Port = 8788,
  [string]$Root = $PSScriptRoot,
  [switch]$OpenBrowser
)

$ErrorActionPreference = 'Continue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$prefix = "http://127.0.0.1:$Port/"
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($prefix)
$listener.Start()

Write-Host "Князь Медведев: Слово Рода (Глава 4 — Дорога героя) запущена на $prefix"
Write-Host "Папка игры: $Root"

if ($OpenBrowser) {
  Start-Process $prefix
}

$mimeMap = @{
  '.html'  = 'text/html; charset=utf-8'
  '.js'    = 'application/javascript; charset=utf-8'
  '.mjs'   = 'application/javascript; charset=utf-8'
  '.css'   = 'text/css; charset=utf-8'
  '.json'  = 'application/json; charset=utf-8'
  '.png'   = 'image/png'
  '.jpg'   = 'image/jpeg'
  '.jpeg'  = 'image/jpeg'
  '.webp'  = 'image/webp'
  '.svg'   = 'image/svg+xml'
  '.ico'   = 'image/x-icon'
  '.woff2' = 'font/woff2'
  '.woff'  = 'font/woff'
  '.mp3'   = 'audio/mpeg'
  '.ogg'   = 'audio/ogg'
  '.wav'   = 'audio/wav'
}

$webClient = New-Object System.Net.WebClient
$remoteBase = 'https://tataut.github.io/knyaz-medvedev-play/game/'

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $req = $ctx.Request
    $res = $ctx.Response

    try {
      $rel = [Uri]::UnescapeDataString($req.Url.AbsolutePath).TrimStart('/')
      if ([string]::IsNullOrWhiteSpace($rel)) { $rel = 'index.html' }
      $relNorm = $rel.Replace('/', '\')
      if ($relNorm.Contains('..')) {
        $res.StatusCode = 403
        $res.Close()
        continue
      }

      $localPath = Join-Path $Root $relNorm

      # Если редкий ленивый ассет 0.44.31 ещё не в кэше — прозрачно скачиваем и сохраняем локально
      if (-not (Test-Path -LiteralPath $localPath -PathType Leaf)) {
        if ($rel -notmatch '^favicon\.ico$' -and $rel -notmatch '^assets/ch4/') {
          try {
            $dir = Split-Path -Parent $localPath
            if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
            $remoteUrl = $remoteBase + $rel
            $webClient.DownloadFile($remoteUrl, $localPath)
            Write-Host "[КЭШ] Докачан файл: $rel"
          } catch {
            # Файла нет на удалённом сервере
          }
        }
      }

      if (Test-Path -LiteralPath $localPath -PathType Leaf) {
        $ext = [System.IO.Path]::GetExtension($localPath).ToLowerInvariant()
        $res.ContentType = if ($mimeMap.ContainsKey($ext)) { $mimeMap[$ext] } else { 'application/octet-stream' }
        $res.Headers['Cache-Control'] = 'no-cache'
        $res.Headers['Access-Control-Allow-Origin'] = '*'
        $bytes = [System.IO.File]::ReadAllBytes($localPath)
        $res.ContentLength64 = $bytes.Length
        $res.StatusCode = 200
        if ($req.HttpMethod -ne 'HEAD') {
          $res.OutputStream.Write($bytes, 0, $bytes.Length)
        }
      } else {
        $res.StatusCode = 404
      }
    } catch {
      try { $res.StatusCode = 500 } catch {}
    } finally {
      try { $res.OutputStream.Close() } catch {}
      try { $res.Close() } catch {}
    }
  }
} finally {
  $listener.Stop()
  $listener.Close()
}
