@echo off
rem Promo videos of a site in Remotion's Studio (D-067). Double-click: the newest studio-site*.zip in your
rem Downloads folder. Or drop a site's ZIP, or its folder, on this file. Everything runs on this computer.
cd /d "%~dp0"
if not exist "node_modules\remotion\package.json" (
  echo The video tool is not installed yet: see "Install (once)" in README.md, in this folder.
  pause
  exit /b 1
)
node make.mjs --studio %*
if errorlevel 1 pause
