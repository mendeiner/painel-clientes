@echo off
rem Duplo clique para abrir o launcher do Painel de Clientes
cd /d "%~dp0"
set "PYW=%~dp0private\worker-python\Scripts\pythonw.exe"
if not exist "%PYW%" set "PYW=pythonw"
start "" "%PYW%" launcher.py
if errorlevel 1 (
  echo Nao consegui abrir: Python nao encontrado neste PC.
  pause
)
