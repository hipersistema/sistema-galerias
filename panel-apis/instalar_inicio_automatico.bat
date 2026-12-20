@echo off
setlocal
set "PANEL=%~dp0PanelAPIs\PanelAPIs.exe"
if not exist "%PANEL%" exit /b 1
powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Startup')+'\Panel de APIs.lnk'); $s.TargetPath=$env:PANEL; $s.Arguments='--minimizado'; $s.WorkingDirectory=[IO.Path]::GetDirectoryName($env:PANEL); $s.Save()"
