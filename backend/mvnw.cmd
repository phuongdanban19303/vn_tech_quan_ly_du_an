@REM Maven Wrapper script for Windows (Java 21 + Apache Maven 3.9.9)
@echo off
setlocal enabledelayedexpansion

set "MAVEN_VERSION=3.9.9"
set "DIST_URL=https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/%MAVEN_VERSION%/apache-maven-%MAVEN_VERSION%-bin.zip"
set "WRAPPER_DISTS=%USERPROFILE%\.m2\wrapper\dists\apache-maven-%MAVEN_VERSION%-bin"
set "MVN_CMD="

if exist "%WRAPPER_DISTS%" (
    for /f "delims=" %%F in ('dir /s /b "%WRAPPER_DISTS%\mvn.cmd" 2^>nul') do (
        set "MVN_CMD=%%F"
        goto :run_mvn
    )
)

where mvn >nul 2>&1
if %ERRORLEVEL%==0 (
    set "MVN_CMD=mvn"
    goto :run_mvn
)

echo Downloading Apache Maven %MAVEN_VERSION%...
set "TARGET_DIR=%WRAPPER_DISTS%\dist"
if not exist "%TARGET_DIR%" mkdir "%TARGET_DIR%"
powershell -NoProfile -Command "$ErrorActionPreference='Stop'; $zip='%TARGET_DIR%\maven.zip'; Invoke-WebRequest -Uri '%DIST_URL%' -OutFile $zip; Expand-Archive -Path $zip -DestinationPath '%TARGET_DIR%' -Force; Remove-Item $zip -Force"
if errorlevel 1 (
    echo Failed to download Apache Maven %MAVEN_VERSION%.
    exit /b 1
)
set "MVN_CMD=%TARGET_DIR%\apache-maven-%MAVEN_VERSION%\bin\mvn.cmd"

:run_mvn
call "%MVN_CMD%" %*
exit /b %ERRORLEVEL%
