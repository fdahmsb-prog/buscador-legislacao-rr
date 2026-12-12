@echo off
setlocal
cd /d "%~dp0"
set "PY=py -3"
where py >nul 2>nul
if errorlevel 1 set "PY=python"
set "VENV=%LOCALAPPDATA%\BuscadorRR\leitor"
if not exist "%VENV%\Scripts\python.exe" (
  %PY% -m venv "%VENV%"
  if errorlevel 1 goto falha
)
set "PYEXE=%VENV%\Scripts\python.exe"
"%PYEXE%" -c "import pypdf" >nul 2>nul
if errorlevel 1 (
  "%PYEXE%" -m pip install "pypdf==6.21.4"
  if errorlevel 1 goto falha
)
echo Buscando pastas oficiais e processando ate 120 PDFs. Pode levar varios minutos.
"%PYEXE%" -I -u tools\sefaz_rr.py --limite 120 --espaco 0
if errorlevel 1 goto falha
echo Fim da rodada. Se houver pendentes, repita a operacao. Recarregue o APP com Ctrl+F5.
pause
exit /b 0
:falha
echo Falha na coleta. Confira as mensagens acima, a conexao e a instalacao do Python 3.12.
pause
exit /b 1
