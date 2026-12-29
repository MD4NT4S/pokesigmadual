go@echo off
cd /d "%~dp0"

set "REL=%~dp0rust-app\target\release"
set "EXE=%REL%\poke-sigma-dual.exe"
if not exist "%EXE%" (
  echo Executavel Rust nao encontrado em:
  echo   %EXE%
  echo Compile primeiro com: npm run build:rust
  pause
  exit /b 1
)

if not exist "%REL%\WebView2Loader.dll" (
  for /d %%D in ("%REL%\build\webview2-com-sys\*") do (
    if exist "%%D\out\x64\WebView2Loader.dll" (
      copy /Y "%%D\out\x64\WebView2Loader.dll" "%REL%\WebView2Loader.dll" >nul
    )
  )
)

start "" "%EXE%"
