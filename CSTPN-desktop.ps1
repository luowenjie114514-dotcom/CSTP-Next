<#
.SYNOPSIS
    CSTP Next · v0.7 桌面端补丁启动器

.DESCRIPTION
    v0.7 的 Web 前端内嵌在 cst-server.exe 里。桌面端 cst-pilot.exe 自行拉起
    server 时不带 --static-dir，因此补丁不会生效。

    本启动器做两件事：
      1. 以管理员身份启动 cst-server.exe --static-dir <kit>\web
      2. 待 server 就绪后启动 cst-pilot.exe —— 桌面端会探测到已运行的
         提权 server 并复用它，从而加载带补丁的前端。

.PARAMETER Kit
    cst-pilot 目录。省略时取本脚本所在目录。

.PARAMETER StaticDir
    前端静态目录（含补丁）。默认 <Kit>\web。

.PARAMETER Restart
    先结束已在运行的 cst-server / cst-pilot。

.PARAMETER DryRun
    只检查环境，不启动任何进程。

.EXAMPLE
    .\CSTPN-desktop.cmd
.EXAMPLE
    .\CSTPN-desktop.ps1 -Kit 'D:\kits\cst-pilot' -Restart
#>
[CmdletBinding()]
param(
    [string]$Kit,
    [string]$StaticDir,
    [switch]$Restart,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'

function Say([string]$Text, [string]$Color = 'Gray') {
    Write-Host "  $Text" -ForegroundColor $Color
}

# ---------------------------------------------------------------- 定位
if (-not $Kit) { $Kit = $PSScriptRoot }
if (-not (Test-Path -LiteralPath $Kit -PathType Container)) {
    Write-Host "找不到工具包目录：$Kit" -ForegroundColor Red
    exit 1
}
$Kit = (Resolve-Path -LiteralPath $Kit).Path

$serverExe  = Join-Path $Kit 'app\cst-server.exe'
$desktopExe = Join-Path $Kit 'cst-pilot.exe'
if (-not $StaticDir) { $StaticDir = Join-Path $Kit 'web' }

Write-Host ""
Write-Host "== CSTP Next 桌面端补丁启动器 ==" -ForegroundColor Cyan
Say "工具包    $Kit"
Say "服务端    $serverExe"
Say "桌面端    $desktopExe"
Say "静态目录  $StaticDir"
Write-Host ""

# ---------------------------------------------------------------- 校验
$ok = $true
if (-not (Test-Path -LiteralPath $serverExe -PathType Leaf))  { Say "缺少 app\cst-server.exe" 'Red'; $ok = $false }
if (-not (Test-Path -LiteralPath $desktopExe -PathType Leaf)) { Say "缺少 cst-pilot.exe" 'Red'; $ok = $false }
if (-not (Test-Path -LiteralPath (Join-Path $StaticDir 'index.html') -PathType Leaf)) {
    Say "静态目录缺少 index.html：$StaticDir" 'Red'
    Say "请先放入前端并安装补丁（见 CSTPN-manager.ps1）" 'Yellow'
    $ok = $false
}
if (-not $ok) { exit 1 }

# 统计已装补丁
$patchCount = (Get-ChildItem $StaticDir -Filter 'CSTPN-*-v7.js' -ErrorAction SilentlyContinue).Count
Say "已装补丁  $patchCount 个"
if ($patchCount -eq 0) {
    Say "提示：静态目录里没有补丁，启动后与原生界面一致" 'Yellow'
}
Write-Host ""

if ($DryRun) {
    Say "DryRun：环境检查完毕，未启动任何进程" 'Green'
    exit 0
}

# ---------------------------------------------------------------- 结束旧进程
if ($Restart) {
    Write-Host "== 结束旧进程 ==" -ForegroundColor Cyan
    foreach ($n in @('cst-pilot', 'cst-server')) {
        $p = Get-Process -Name $n -ErrorAction SilentlyContinue
        if ($p) {
            try { $p | Stop-Process -Force; Say "已结束 $n（$($p.Count) 个）" } catch { Say "结束 $n 失败：$($_.Exception.Message)" 'Yellow' }
        } else {
            Say "$n 未在运行" 'DarkGray'
        }
    }
    Start-Sleep -Milliseconds 1500
}

# ---------------------------------------------------------------- 启动服务端（提权）
Write-Host "== 启动服务端 ==" -ForegroundColor Cyan

$already = $false
try {
    $sj = Join-Path $Kit '.state\server.json'
    if (Test-Path -LiteralPath $sj -PathType Leaf) {
        $rec = Get-Content -LiteralPath $sj -Raw | ConvertFrom-Json
        $proc = Get-Process -Id $rec.pid -ErrorAction SilentlyContinue
        if ($proc -and $proc.ProcessName -eq 'cst-server') {
            $already = $true
            Say "检测到已运行的服务端（PID $($rec.pid)，端口 $($rec.port)）" 'Yellow'
            Say "它可能没有 --static-dir，建议加 -Restart 重新启动" 'Yellow'
        }
    }
} catch { }

if (-not $already) {
    $argList = @('--static-dir', $StaticDir)
    try {
        Start-Process -FilePath $serverExe -ArgumentList $argList -WorkingDirectory $Kit -Verb RunAs -WindowStyle Hidden
        Say "已请求管理员权限启动服务端" 'Green'
    } catch {
        $cause = $_.Exception
        if ($cause -is [ComponentModel.Win32Exception] -and $cause.NativeErrorCode -eq 1223) {
            Say "管理员授权被取消，未启动" 'Red'
            exit 1223
        }
        Say "启动服务端失败：$($cause.Message)" 'Red'
        exit 1
    }

    # 等服务端写状态文件
    Say "等待服务端就绪…" 'DarkGray'
    $sj = Join-Path $Kit '.state\server.json'
    $deadline = (Get-Date).AddSeconds(30)
    $port = $null
    while ((Get-Date) -lt $deadline) {
        Start-Sleep -Milliseconds 500
        try {
            $rec = Get-Content -LiteralPath $sj -Raw | ConvertFrom-Json
            if ($rec.port) { $port = $rec.port; break }
        } catch { }
    }
    if (-not $port) {
        Say "服务端 30 秒内未就绪，请手动检查" 'Red'
        exit 1
    }
    Say "服务端已就绪：http://127.0.0.1:$port" 'Green'
}

# ---------------------------------------------------------------- 启动桌面端
Write-Host ""
Write-Host "== 启动桌面端 ==" -ForegroundColor Cyan
try {
    Start-Process -FilePath $desktopExe -WorkingDirectory $Kit
    Say "桌面端已启动（将复用上面的服务端）" 'Green'
} catch {
    Say "启动桌面端失败：$($_.Exception.Message)" 'Red'
    exit 1
}

Write-Host ""
Write-Host "== 完成 ==" -ForegroundColor Green
Say "桌面端现在加载的是带补丁的前端（$patchCount 个补丁）" 'Gray'
Say "如需回到原生界面：结束所有进程后直接双击 cst-pilot.exe" 'DarkGray'
