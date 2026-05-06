@echo off
setlocal
set PROJECT_NAME=k123_tetris
set OUTPUT_DIR=output

echo [1/5] Cleaning old output directory...
if exist %OUTPUT_DIR% rd /s /q %OUTPUT_DIR%
mkdir %OUTPUT_DIR%

echo [2/5] Packaging application to EXE (excluding public folder)...
call npx -y pkg server.js --targets node18-win-x64 --output %OUTPUT_DIR%/%PROJECT_NAME%.exe

echo [3/5] Copying web assets (public) to output directory...
xcopy /s /e /i public %OUTPUT_DIR%\public

echo [4/5] Extracting socket.io client script...
:: Copy the client library to the output public folder to ensure it works in standalone mode
copy /y node_modules\socket.io\client-dist\socket.io.min.js %OUTPUT_DIR%\public\socket.io.js

echo [5/5] Creating data storage directory (data)...
if not exist %OUTPUT_DIR%\data mkdir %OUTPUT_DIR%\data

echo.
echo ========================================
echo Build Completed!
echo Fix applied: socket.io.js is now local.
echo Run %PROJECT_NAME%.exe inside the %OUTPUT_DIR% folder.
echo ========================================
pause
