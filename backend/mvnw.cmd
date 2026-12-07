@echo off
setlocal enabledelayedexpansion

set "BASE_DIR=%~dp0"
set "WRAPPER_PROPS=%BASE_DIR%.mvn\wrapper\maven-wrapper.properties"

for /f "usebackq tokens=1,* delims==" %%A in ("%WRAPPER_PROPS%") do (
    if "%%A"=="distributionUrl" set "DIST_URL=%%B"
)

set "MVN_VERSION=3.9.9"
set "WRAPPER_DIR=%USERPROFILE%\.m2\wrapper\dists"
set "MVN_HOME=%WRAPPER_DIR%\apache-maven-%MVN_VERSION%"
set "MVN_BIN=%MVN_HOME%\bin\mvn.cmd"

if not exist "%MVN_BIN%" (
    if exist "%USERPROFILE%\tools\apache-maven-3.10.2\bin\mvn.cmd" (
        call "%USERPROFILE%\tools\apache-maven-3.10.2\bin\mvn.cmd" %*
        exit /b %ERRORLEVEL%
    )
    if exist "C:\Program Files\Apache\Maven\bin\mvn.cmd" (
        call "C:\Program Files\Apache\Maven\bin\mvn.cmd" %*
        exit /b %ERRORLEVEL%
    )
    where mvn >nul 2>&1
    if !ERRORLEVEL! equ 0 (
        call mvn %*
        exit /b %ERRORLEVEL%
    )
    if not exist "%WRAPPER_DIR%" mkdir "%WRAPPER_DIR%"
    set "TMP_ZIP=%WRAPPER_DIR%\apache-maven-%MVN_VERSION%-bin.zip"
    echo Downloading Apache Maven %MVN_VERSION%...
    powershell -NoProfile -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri '%DIST_URL%' -OutFile '!TMP_ZIP!'; Expand-Archive -Path '!TMP_ZIP!' -DestinationPath '%WRAPPER_DIR%' -Force; Remove-Item '!TMP_ZIP!'"
)

call "%MVN_BIN%" %*
exit /b %ERRORLEVEL%
