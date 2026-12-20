@echo off
powershell -NoProfile -Command "[IO.File]::Delete([Environment]::GetFolderPath('Startup')+'\Panel de APIs.lnk')"
