$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $scriptDir
$profilesDir = Join-Path $rootDir 'profiles'
$profile1 = Join-Path $profilesDir 'conta-1'
$profile2 = Join-Path $profilesDir 'conta-2'
$extensionDir = Join-Path $rootDir 'extension'
$gameUrl = 'https://poke.sigmaproject.online/play'

$chromeCandidates = @(
  (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
  (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe'),
  (Join-Path $env:LocalAppData 'Google\Chrome\Application\chrome.exe')
)

$chromePath = $chromeCandidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $chromePath) {
  Write-Host 'Google Chrome nao encontrado no computador.' -ForegroundColor Red
  exit 1
}

New-Item -ItemType Directory -Force -Path $profile1, $profile2 | Out-Null

Add-Type -AssemblyName System.Windows.Forms
$wa = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$halfW = [int][Math]::Floor($wa.Width / 2)
$rightW = $wa.Width - $halfW

$leftBounds = @{ X = $wa.X; Y = $wa.Y; W = $halfW; H = $wa.Height }
$rightBounds = @{ X = $wa.X + $halfW; Y = $wa.Y; W = $rightW; H = $wa.Height }

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public static class Win32Window {
    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int nWidth, int nHeight, bool bRepaint);

    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
}
"@

function Start-ChromeProfile {
  param(
    [string]$ProfileDir,
    [hashtable]$Bounds,
    [string]$Url
  )

  $args = @(
    "--user-data-dir=`"$ProfileDir`"",
    '--no-first-run',
    '--no-default-browser-check',
    '--new-window',
    "--window-position=$($Bounds.X),$($Bounds.Y)",
    "--window-size=$($Bounds.W),$($Bounds.H)",
    "`"$Url`""
  )

  return Start-Process -FilePath $chromePath -ArgumentList $args -PassThru
}

function Snap-Window {
  param(
    [System.Diagnostics.Process]$Proc,
    [hashtable]$Bounds,
    [int]$TimeoutSeconds = 8
  )

  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    if ($Proc.HasExited) { return $false }
    $Proc.Refresh()
    $hwnd = $Proc.MainWindowHandle
    if ($hwnd -ne [IntPtr]::Zero) {
      [void][Win32Window]::ShowWindow($hwnd, 9) # SW_RESTORE
      [void][Win32Window]::MoveWindow($hwnd, $Bounds.X, $Bounds.Y, $Bounds.W, $Bounds.H, $true)
      return $true
    }
    Start-Sleep -Milliseconds 150
  }
  return $false
}

Write-Host '==========================================================' -ForegroundColor Cyan
Write-Host ' Poke Sigma — Abrindo Conta 1 (Esq) e Conta 2 (Dir)' -ForegroundColor Cyan
Write-Host '==========================================================' -ForegroundColor Cyan
Write-Host "Tela util detectada: $($wa.Width)x$($wa.Height)"
Write-Host "Extensao para carregar (1x em cada janela):"
Write-Host "  $extensionDir" -ForegroundColor Yellow
Write-Host ''
Write-Host 'Como carregar na primeira vez (em cada janela):'
Write-Host '  1. Abra chrome://extensions'
Write-Host '  2. Ative "Modo do desenvolvedor" (canto superior direito)'
Write-Host '  3. Clique em "Carregar sem compactacao" e escolha a pasta acima'
Write-Host ''

$p1 = Start-ChromeProfile -ProfileDir $profile1 -Bounds $leftBounds -Url $gameUrl
Start-Sleep -Milliseconds 300
$p2 = Start-ChromeProfile -ProfileDir $profile2 -Bounds $rightBounds -Url $gameUrl

$null = Snap-Window -Proc $p1 -Bounds $leftBounds
$null = Snap-Window -Proc $p2 -Bounds $rightBounds

Write-Host 'Pronto! As 2 janelas foram abertas lado a lado.' -ForegroundColor Green
