<#
.SYNOPSIS
    CSTP Next · v0.7 通用补丁 INT_PROMPT 安装/回滚

.DESCRIPTION
    桌面端的 skills 与 prompts 从 <kit>/app/ 磁盘读取（kit.rs 的 resource()），
    且每个会话创建时重新读取，运行时不校验哈希。因此可直接改文件生效。

    本补丁往 app/prompts/APPEND_SYSTEM.md 末尾追加一段现场纪律，
    用开始/结束标记包裹，回滚时按标记精确删除，原文逐字符还原。

.PARAMETER Kit
    cst-pilot 目录。省略时取本脚本所在目录。

.PARAMETER Source
    补丁内容目录（含 CSTPN-prompt-v7.md）。默认脚本所在目录。

.PARAMETER Rollback
    移除追加内容。

.PARAMETER DryRun
    只显示计划。

.EXAMPLE
    .\CSTPN-apply-prompt.ps1 -Kit 'D:\kits\cst-pilot' -DryRun
.EXAMPLE
    .\CSTPN-apply-prompt.ps1 -Kit 'D:\kits\cst-pilot'
.EXAMPLE
    .\CSTPN-apply-prompt.ps1 -Kit 'D:\kits\cst-pilot' -Rollback
#>
[CmdletBinding()]
param(
    [string]$Kit,
    [string]$Source,
    [switch]$Rollback,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'

$script:Begin = '<!-- CSTPN-NEXT-APPEND-BEGIN -->'
$script:End   = '<!-- CSTPN-NEXT-APPEND-END -->'

if (-not $Source) { $Source = $PSScriptRoot }
if (-not $Kit) { $Kit = $PSScriptRoot }
if (-not (Test-Path -LiteralPath $Kit -PathType Container)) {
    Write-Host "找不到工具包目录：$Kit" -ForegroundColor Red; exit 1
}
$Kit = (Resolve-Path -LiteralPath $Kit).Path

$promptDir = Join-Path $Kit 'app\prompts'
$promptFile = Join-Path $promptDir 'APPEND_SYSTEM.md'
# 补丁内容可能在 Source 根、INT_PROMPT 子目录或脚本同级
$blockCandidates = @(
    (Join-Path $PSScriptRoot 'CSTPN-prompt-v7.md'),
    (Join-Path $Source 'CSTPN-prompt-v7.md'),
    (Join-Path $Source 'INT_PROMPT\CSTPN-prompt-v7.md')
)
$blockFile = $blockCandidates | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1

Write-Host ""
Write-Host "== CSTP Next INT_PROMPT $($(if ($Rollback) { '回滚' } else { '安装' })) ==" -ForegroundColor Cyan
Write-Host "  工具包    $Kit"
Write-Host "  提示文件  $promptFile"
Write-Host ""

if (-not (Test-Path -LiteralPath $promptFile -PathType Leaf)) {
    Write-Host "缺少 $promptFile（不是 v0.7 工具包？）" -ForegroundColor Red
    exit 1
}

# 读取（保留 BOM）
$enc = New-Object System.Text.UTF8Encoding($false)
$bytes = [System.IO.File]::ReadAllBytes($promptFile)
$hasBom = ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF)
$text = [System.IO.File]::ReadAllText($promptFile, $enc)

function Save-Prompt([string]$Content) {
    if ($DryRun) { return }
    $out = $enc.GetBytes($Content)
    if ($hasBom) { $out = [byte[]](0xEF, 0xBB, 0xBF) + $out }
    [System.IO.File]::WriteAllBytes($promptFile, $out)
}

# ------------- 回滚 -------------
if ($Rollback) {
    $i = $text.IndexOf($script:Begin)
    $j = $text.IndexOf($script:End)
    if ($i -lt 0 -or $j -lt 0 -or $j -lt $i) {
        Write-Host "  未发现追加内容（可能未安装）" -ForegroundColor Yellow
        exit 0
    }
    $clean = $text.Substring(0, $i).TrimEnd() + "`n"
    Save-Prompt $clean
    Write-Host "  已移除追加段落（$($j - $i) 字符）" -ForegroundColor Green
    Write-Host ""
    Write-Host "== 完成 ==" -ForegroundColor Green
    Write-Host "  新建会话时生效。原文已逐字符还原。" -ForegroundColor Gray
    exit 0
}

# ------------- 安装 -------------
if ($text.Contains($script:Begin)) {
    Write-Host "  已安装过，跳过（如需更新请先 -Rollback）" -ForegroundColor Yellow
    exit 0
}

if (-not (Test-Path -LiteralPath $blockFile -PathType Leaf)) {
    Write-Host "  缺少补丁内容：$blockFile" -ForegroundColor Red
    exit 1
}
$block = [System.IO.File]::ReadAllText($blockFile, $enc)

$merged = $text.TrimEnd() + "`n`n" + $script:Begin + "`n" + $block.TrimEnd() + "`n" + $script:End + "`n"
Save-Prompt $merged

$added = $merged.Length - $text.Length
Write-Host "  已追加 $added 字符（原文未改动）" -ForegroundColor Green
Write-Host ""
Write-Host "== 完成 ==" -ForegroundColor Green
Write-Host "  新建会话时生效（桌面端与网页端都会重新读取该文件）。" -ForegroundColor Gray
Write-Host "  回滚：.\CSTPN-apply-prompt.ps1 -Rollback" -ForegroundColor DarkGray
