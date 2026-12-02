<#
.SYNOPSIS
    CSTP Next · 补丁管理器。

.DESCRIPTION
    交互式启用/回滚各补丁，支持远程同步与自动下载。

    核心能力：
      - 启动时从 GitHub 拉取 CATALOG.md 更新补丁清单（失败则用内置清单）
      - 找不到 cst-pilot 时弹出文件夹选择对话框
      - 本地缺少补丁文件时自动从 GitHub 下载（按分支取对应文件）
      - 冲突补丁自动互斥（仅 WEB_INP ↔ WEB_INP_ADD）

.PARAMETER Target
    cst-pilot 目录。省略时自动探测，探测失败弹选择框。

.PARAMETER Source
    补丁缓存目录。默认 <脚本目录>\_cstpn-cache。

.PARAMETER NoSync
    跳过启动时的远程清单更新。

.PARAMETER NonInteractive
    只显示状态，不进入菜单。

.EXAMPLE
    .\CSTPN-manager.ps1
.EXAMPLE
    .\CSTPN-manager.ps1 -Target 'C:\kits\cst-pilot'
#>
[CmdletBinding()]
param(
    [string]$Target,
    [string]$Source,
    [switch]$NoSync,
    [switch]$NonInteractive
)

$ErrorActionPreference = 'Stop'

$script:Repo = 'luowenjie114514-dotcom/CSTP-Next'
$script:StaticRel = 'agent/home/extensions/web/static'
# v0.7 的前端目录（--static-dir 目标），优先用 kit 内自建目录，其次包内静态目录
$script:V7StaticRel = 'web'
$script:KitVersion = 'v6'
$script:IndexRel = "$($script:StaticRel)/index.html"
$script:ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$script:CacheDir = if ($Source) { $Source } else { Join-Path $script:ScriptDir '_cstpn-cache' }
$script:SyncInfo = '未同步'

# ---------------------------------------------------------------- 内置清单（远程失败时的兜底）
$script:Catalog = @(
    @{ Id='WEB_EXP'; Branch='patch'; Apply='WEB_EXP/CSTPN-apply-export.ps1'; Rollback='WEB_EXP/CSTPN-rollback-export.ps1'; Marker='CSTPN-session-export.js'; Name='导出（PNG/HTML/JSON，浏览器下载）'; Conflicts=@() },
    @{ Id='WEB_ID'; Branch='patch'; Apply='WEB_ID/CSTPN-apply-idimp.ps1'; Rollback='WEB_ID/CSTPN-rollback-idimp.ps1'; Marker='CSTPN-session-id.js'; Name='会话 ID 显示与复制'; Conflicts=@() },
    @{ Id='WEB_INP'; Branch='patch'; Apply='WEB_INP/CSTPN-apply-idimp.ps1'; Rollback='WEB_INP/CSTPN-rollback-idimp.ps1'; Marker='CSTPN-session-import.js'; Name='导入 · 半自动'; Conflicts=@('WEB_INP_ADD') },
    @{ Id='WEB_INP_ADD'; Branch='add'; Apply=''; Rollback=''; Marker=''; Name='导入 · 全自动（需手工合并 api.ts）'; Conflicts=@('WEB_INP') },
    @{ Id='WEB_OTP'; Branch='patch'; Apply='WEB_OTP/CSTPN-apply-otp.ps1'; Rollback='WEB_OTP/CSTPN-rollback-otp.ps1'; Marker='CSTPN-cstoa-open-auth.js'; Name='动态码登录入口'; Conflicts=@() },
    @{ Id='WEB_SRH'; Branch='patch'; Apply='WEB_SRH/CSTPN-apply-srh.ps1'; Rollback='WEB_SRH/CSTPN-rollback-srh.ps1'; Marker='CSTPN-session-search.js'; Name='会话列表搜索'; Conflicts=@() },
    @{ Id='TOOL-SUM'; Branch='test'; Apply=''; Rollback=''; Marker='CSTPN-tool-summary.js'; Name='工具调用摘要面板'; Conflicts=@() },
    @{ Id='TURN-NAV'; Branch='test'; Apply=''; Rollback=''; Marker='CSTPN-turn-nav.js'; Name='轮次导航条'; Conflicts=@() },
    @{ Id='SESSION-PLUS'; Branch='test'; Apply=''; Rollback=''; Marker='CSTPN-session-plus.js'; Name='置顶/行内重命名/会话内搜索'; Conflicts=@() }
)

# v0.7 网页版补丁（装在 <kit>\web，靠 --static-dir 生效）
$script:V7Catalog = @(
    @{ Id='V7_EXP';   Name='导出（右键 + 批量面板）';        File='CSTPN-exp-v7.js' },
    @{ Id='V7_ID';    Name='会话 ID 悬停与复制';             File='CSTPN-id-v7.js' },
    @{ Id='V7_SRH';   Name='列表搜索';                       File='CSTPN-srh-v7.js' },
    @{ Id='V7_TAG';   Name='标签分类与筛选';                 File='CSTPN-tag-v7.js' },
    @{ Id='V7_NAV';   Name='轮次导航条';                     File='CSTPN-nav-v7.js' },
    @{ Id='V7_TOOLS'; Name='工具调用面板';                   File='CSTPN-tools-v7.js' },
    @{ Id='V7_FIND';  Name='会话内搜索';                     File='CSTPN-find-v7.js' },
    @{ Id='V7_OTP';   Name='动态码登录（内嵌表单，Next）';    File='CSTPN-otp-v7.js' }
)

# v0.7 桌面端补丁（替换已编译的 exe；大幅修改，来源 add 分支）
# 状态检测靠 exe 大小：补丁版 cst-pilot.exe > 80MB，原版约 42MB。
$script:AppCatalog = @(
    @{ Id='APP_OTP'; Branch='add'; Name='登录页六位验证码入口 + CSTOA 授权页'; Exe='cst-pilot.exe'; MinSize=80MB; Marker='APP_OTP/CSTPN-otp.patch' }
)

function Write-Head([string]$Text) {
    Write-Host ""
    Write-Host "== $Text ==" -ForegroundColor Cyan
}

function Test-Kit([string]$Path) {
    if (-not $Path) { return $false }
    # v0.6.2：agent/home/extensions/oauth/oa.ts
    if (Test-Path -LiteralPath (Join-Path $Path 'agent/home/extensions/oauth/oa.ts') -PathType Leaf) { return $true }
    # v0.7：cst-pilot.exe + app/cst-server.exe
    if ((Test-Path -LiteralPath (Join-Path $Path 'cst-pilot.exe') -PathType Leaf) -and
        (Test-Path -LiteralPath (Join-Path $Path 'app/cst-server.exe') -PathType Leaf)) { return $true }
    return $false
}

# ---------------------------------------------------------------- 远程清单
function Get-KitVersion([string]$Kit) {
    if (-not $Kit) { return 'v6' }
    if ((Test-Path -LiteralPath (Join-Path $Kit 'cst-pilot.exe') -PathType Leaf) -and
        (Test-Path -LiteralPath (Join-Path $Kit 'app/cst-server.exe') -PathType Leaf)) {
        return 'v7'
    }
    return 'v6'
}

# v0.7 静态目录：<kit>\web（若不存在则创建），补丁装在这里
function Get-V7StaticDir([string]$Kit) {
    return (Join-Path $Kit $script:V7StaticRel)
}

# v0.6.2 静态目录
function Get-V6StaticDir([string]$Kit) {
    return (Join-Path $Kit $script:StaticRel)
}

function Get-StaticDir([string]$Kit) {
    if ($script:KitVersion -eq 'v7') { return (Get-V7StaticDir $Kit) }
    return (Get-V6StaticDir $Kit)
}

function Parse-Catalog([string]$md) {
    if (-not $md) { $script:SyncInfo = '远程不可用，用内置'; return }
    try {
        $items = @()
        $conflicts = @{}
        $cBlock = [regex]::Match($md, '(?s)```conflicts\r?\n(.*?)```')
        if ($cBlock.Success) {
            foreach ($line in ($cBlock.Groups[1].Value -split "`r?`n")) {
                if ($line -match '^\s*(\S+)\s*\|\s*(\S+)\s*$') {
                    $a = $Matches[1]; $b = $Matches[2]
                    if (-not $conflicts.ContainsKey($a)) { $conflicts[$a] = @() }
                    if (-not $conflicts.ContainsKey($b)) { $conflicts[$b] = @() }
                    $conflicts[$a] += $b
                    $conflicts[$b] += $a
                }
            }
        }
        $block = [regex]::Match($md, '(?s)```catalog\r?\n(.*?)```')
        if ($block.Success) {
            foreach ($line in ($block.Groups[1].Value -split "`r?`n")) {
                if (-not $line.Trim()) { continue }
                $p = $line -split '\s*\|\s*'
                if ($p.Count -lt 6) { continue }
                $id = $p[0].Trim()
                $applyVal = ''
                if ($p[2].Trim() -ne '-') { $applyVal = $p[2].Trim() }
                $rollbackVal = ''
                if ($p[3].Trim() -ne '-') { $rollbackVal = $p[3].Trim() }
                $markerVal = ''
                if ($p[4].Trim() -ne '-') { $markerVal = $p[4].Trim() }
                $conflictVal = @()
                if ($conflicts.ContainsKey($id)) { $conflictVal = $conflicts[$id] }
                $items += @{
                    Id = $id
                    Branch = $p[1].Trim()
                    Apply = $applyVal
                    Rollback = $rollbackVal
                    Marker = $markerVal
                    Name = $p[5].Trim()
                    Conflicts = $conflictVal
                }
            }
        }
        if ($items.Count -gt 0) {
            $script:Catalog = $items
            $script:SyncInfo = "已同步（$($items.Count) 项）"
        } else {
            $script:SyncInfo = '清单格式异常，用内置'
        }
    } catch {
        $script:SyncInfo = '解析失败，用内置'
    }
}

function Sync-Catalog {

    if ($NoSync) { $script:SyncInfo = '已跳过'; return }
    $md = $null

    # 方式 1：API contents（raw.githubusercontent 在部分网络被拦截）
    try {
        $headers = @{ Accept = 'application/vnd.github.raw'; 'User-Agent' = 'cstpn-manager' }
        if ($script:Token) { $headers['Authorization'] = "Bearer $($script:Token)" }
        $resp = Invoke-WebRequest -Uri "https://api.github.com/repos/$($script:Repo)/contents/CATALOG.md?ref=main" -Headers $headers -UseBasicParsing -TimeoutSec 8
        $md = $resp.Content
        if ($md -is [byte[]]) { $md = [System.Text.Encoding]::UTF8.GetString($md) }
    } catch { }

    # 方式 2：raw 兜底
    if (-not $md) {
        try {
            $md = (Invoke-WebRequest -Uri "https://raw.githubusercontent.com/$($script:Repo)/main/CATALOG.md" -UseBasicParsing -TimeoutSec 8).Content
            if ($md -is [byte[]]) { $md = [System.Text.Encoding]::UTF8.GetString($md) }
        } catch { }
    }

    if (-not $md) { $script:SyncInfo = '远程不可用，用内置'; return }

    if ($md) { Parse-Catalog $md; return }
}

# ---------------------------------------------------------------- 目录选择
function Select-KitDirectory {
    Add-Type -AssemblyName System.Windows.Forms | Out-Null
    $dialog = New-Object System.Windows.Forms.FolderBrowserDialog
    $dialog.Description = '请选择 cst-pilot 目录（包含 agent 文件夹的那一层）'
    $dialog.ShowNewFolderButton = $false
    if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
        return $dialog.SelectedPath
    }
    return $null
}

function Resolve-Target {
    if ($Target) { return $Target }
    $sibling = Join-Path $script:ScriptDir 'cst-pilot'
    if (Test-Kit $sibling) { return $sibling }
    if (Test-Kit $script:ScriptDir) { return $script:ScriptDir }
    if (Test-Kit (Get-Location).Path) { return (Get-Location).Path }

    Write-Host "未自动找到 cst-pilot 目录。" -ForegroundColor Yellow
    $picked = Select-KitDirectory
    if (-not $picked) {
        Write-Host "未选择目录，退出。" -ForegroundColor Red
        exit 1
    }
    return $picked
}

# ---------------------------------------------------------------- 远程下载
function Ensure-PatchFiles([string]$relPath, [string]$branch) {
    # 补丁脚本常需要同目录的 .js；启用前把该目录内所有已知文件拉到缓存
    $files = @($relPath)
    $dir = Split-Path $relPath -Parent
    if ($dir) {
        # 列出该目录在仓库里的全部文件，逐个确保存在
        $dirFiles = @()
        try {
            $headers = @{ 'User-Agent' = 'cstpn-manager'; Accept = 'application/vnd.github+json' }
            if ($script:Token) { $headers['Authorization'] = "Bearer $($script:Token)" }
            $api = "https://api.github.com/repos/$($script:Repo)/contents/$dir" + "?ref=$branch"
            $list = Invoke-RestMethod -Uri $api -Headers $headers -TimeoutSec 15
            foreach ($f in $list) {
                if ($f.type -eq 'file') { $dirFiles += "$dir/$($f.name)" }
            }
        } catch { }
        if ($dirFiles.Count -gt 0) { $files = $dirFiles }
    }

    $ok = $true
    foreach ($f in $files) {
        $got = Ensure-RemoteFile $f $branch
        if (-not $got) { $ok = $false }
    }
    return $ok
}

function Test-Online {
    try {
        $null = Invoke-WebRequest -Uri "https://api.github.com" -UseBasicParsing -TimeoutSec 6 -Method Head
        return $true
    } catch { return $false }
}

<#
 * 确保本地缓存里有某个文件；缺则从 GitHub 下载。
 * 返回本地路径，失败返回 $null。
 #>
function Ensure-RemoteFile([string]$relPath, [string]$branch) {
    if (-not $relPath) { return $null }
    $local = Join-Path $script:CacheDir ($relPath -replace '/', '\')
    if (Test-Path -LiteralPath $local -PathType Leaf) { return $local }

    $parent = Split-Path $local -Parent
    if (-not (Test-Path $parent)) { New-Item -ItemType Directory -Path $parent -Force | Out-Null }

    $bytes = $null

    # 方式 1：API contents
    try {
        $apiUrl = "https://api.github.com/repos/$($script:Repo)/contents/$relPath" + "?ref=$branch"
        $headers = @{ Accept = 'application/vnd.github.raw'; 'User-Agent' = 'cstpn-manager' }
        if ($script:Token) { $headers['Authorization'] = "Bearer $($script:Token)" }
        $resp = Invoke-WebRequest -Uri $apiUrl -Headers $headers -UseBasicParsing -TimeoutSec 20
        $bytes = $resp.Content
    } catch { }

    # 方式 2：raw 兜底
    if (-not $bytes) {
        try {
            $rawUrl = "https://raw.githubusercontent.com/$($script:Repo)/$branch/$relPath"
            $resp = Invoke-WebRequest -Uri $rawUrl -UseBasicParsing -TimeoutSec 20
            $bytes = $resp.Content
        } catch { }
    }

    if (-not $bytes) {
        Write-Host "    下载失败：$relPath" -ForegroundColor Red
        return $null
    }

    if ($bytes -is [string]) { $bytes = [System.Text.Encoding]::UTF8.GetBytes($bytes) }
    [System.IO.File]::WriteAllBytes($local, [byte[]]$bytes)
    Write-Host "    已下载 $relPath（$($bytes.Length)B）" -ForegroundColor DarkGray
    return $local
}

# ---------------------------------------------------------------- 状态
function Get-State([string]$Kit, $item) {
    # v0.7：检测静态目录下的补丁 JS
    if ($script:KitVersion -eq 'v7') {
        $dir = Get-V7StaticDir $Kit
        $f = $item.V7File
        if (-not $f) { return $false }
        return (Test-Path -LiteralPath (Join-Path $dir $f) -PathType Leaf)
    }
    if ($item.Id -eq 'WEB_INP_ADD') {
        $fe = Test-Path -LiteralPath (Join-Path $Kit "$($script:StaticRel)/CSTPN-session-import.js") -PathType Leaf
        $apiFile = Join-Path $Kit 'agent/home/extensions/web/server/api.ts'
        $be = $false
        if (Test-Path -LiteralPath $apiFile -PathType Leaf) {
            $be = [bool](Select-String -Path $apiFile -Pattern 'cstpn-import' -Quiet -ErrorAction SilentlyContinue)
        }
        return ($fe -and $be)
    }
    if (-not $item.Marker) { return $false }
    return (Test-Path -LiteralPath (Join-Path $Kit "$($script:StaticRel)/$($item.Marker)") -PathType Leaf)
}

# ---------------------------------------------------------------- APP 补丁（exe 替换）
function Get-AppPatchState([string]$Kit, $item) {
    $exe = Join-Path $Kit $item.Exe
    if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) { return $false }
    return ((Get-Item -LiteralPath $exe).Length -ge $item.MinSize)
}

function Get-AppBackupDir([string]$Kit) {
    return (Join-Path $Kit '_CSTPN-original-backup')
}

function Enable-AppPatch([string]$Kit, $item) {
    $exe = Join-Path $Kit $item.Exe
    if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) { throw "缺少 $($item.Exe)" }

    # 补丁源：脚本目录 / 缓存 / 构建目录
    $candidates = @(
        (Join-Path $script:ScriptDir $item.Exe),
        (Join-Path $script:CacheDir $item.Exe),
        ('C:\Users\ANWEN\Documents\deepseek-harness\default-workspace\_build\src\target\x86_64-pc-windows-gnu\debug\' + $item.Exe)
    )
    if ($script:Source) { $candidates += (Join-Path $script:Source $item.Exe) }
    $src = $candidates | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
    if (-not $src) { throw "找不到补丁版 $($item.Exe)（请先构建或放到脚本目录）" }

    # 备份原版（只备份一次）
    $bak = Get-AppBackupDir $Kit
    $bakExe = Join-Path $bak $item.Exe
    if (-not (Test-Path -LiteralPath $bakExe -PathType Leaf)) {
        New-Item -ItemType Directory -Path $bak -Force | Out-Null
        Copy-Item -LiteralPath $exe -Destination $bakExe -Force
        Write-Host "    已备份原版 $($item.Exe)" -ForegroundColor Green
    } else {
        Write-Host "    原版备份已存在，跳过" -ForegroundColor DarkGray
    }

    Copy-Item -LiteralPath $src -Destination $exe -Force
    Write-Host "    已安装补丁版 $($item.Exe)（$([math]::Round((Get-Item $exe).Length/1MB)) MB）" -ForegroundColor Green
    Write-Host "    ⚠️ APP 补丁是编译进 exe 的，需重启桌面端生效" -ForegroundColor Yellow
}

function Disable-AppPatch([string]$Kit, $item) {
    $exe = Join-Path $Kit $item.Exe
    $bak = Join-Path (Get-AppBackupDir $Kit) $item.Exe
    if (-not (Test-Path -LiteralPath $bak -PathType Leaf)) {
        Write-Host "    未找到原版备份：$bak" -ForegroundColor Yellow
        return
    }
    Copy-Item -LiteralPath $bak -Destination $exe -Force
    Write-Host "    已还原原版 $($item.Exe)（$([math]::Round((Get-Item $exe).Length/1MB)) MB）" -ForegroundColor Green
    Write-Host "    需重启桌面端生效" -ForegroundColor DarkGray
}

function Show-V7Status([string]$Kit) {
    Write-Head "v0.7 网页版补丁（清单：$($script:SyncInfo)）"
    $dir = Get-V7StaticDir $Kit
    if (-not (Test-Path -LiteralPath (Join-Path $dir 'index.html') -PathType Leaf)) {
        Write-Host "  静态目录尚未就绪：$dir" -ForegroundColor Yellow
        Write-Host "  需先放入前端（index.html + assets/），补丁才有意义。" -ForegroundColor DarkGray
        Write-Host ""
    }
    foreach ($item in $script:V7Catalog) {
        $installed = Test-Path -LiteralPath (Join-Path $dir $item.File) -PathType Leaf
        $mark = if ($installed) { '[已启用]' } else { '[  无  ]' }
        $color = if ($installed) { 'Green' } else { 'DarkGray' }
        Write-Host "  $mark [web] $($item.Id.PadRight(9)) $($item.Name)" -ForegroundColor $color
    }
    $n = 0
    if (Test-Path -LiteralPath $dir) { $n = (Get-ChildItem $dir -Filter 'CSTPN-*-v7.js' -ErrorAction SilentlyContinue).Count }
    Write-Host ""
    Write-Host "  （$dir 下 CSTPN-*-v7.js 共 $n 个）" -ForegroundColor DarkGray
    Write-Host ""

    # APP 端（exe 替换）
    Write-Head "v0.7 桌面端补丁（app）"
    foreach ($item in $script:AppCatalog) {
        $installed = Get-AppPatchState $Kit $item
        $mark = if ($installed) { '[已启用]' } else { '[  无  ]' }
        $color = if ($installed) { 'Green' } else { 'DarkGray' }
        $tag = "[$($item.Branch)]".PadRight(7)
        Write-Host "  $mark $tag $($item.Id.PadRight(9)) $($item.Name)" -ForegroundColor $color
    }
    Write-Host "  （APP 补丁替换 exe，重启桌面端生效；卸载会还原原版备份）" -ForegroundColor DarkGray
    Write-Host ""
}

function Show-Status([string]$Kit) {
    if ($script:KitVersion -eq 'v7') { Show-V7Status $Kit; return }
    Write-Head "当前状态（清单：$($script:SyncInfo)）"
    foreach ($item in $script:Catalog) {
        $installed = Get-State $Kit $item
        $mark = if ($installed) { '[已启用]' } else { '[  无  ]' }
        $color = if ($installed) { 'Green' } else { 'DarkGray' }
        $conf = if ($item.Conflicts.Count) { " (互斥: $($item.Conflicts -join '/'))" } else { '' }
        $tag = "[$($item.Branch)]".PadRight(8)
        Write-Host "  $mark $tag $($item.Id.PadRight(13)) $($item.Name)$conf" -ForegroundColor $color
    }
    $static = Join-Path $Kit $script:StaticRel
    $n = (Get-ChildItem $static -Filter 'CSTPN-*.js' -ErrorAction SilentlyContinue).Count
    Write-Host ""
    Write-Host "  （static 下 CSTPN-*.js 共 $n 个）" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------- 执行
function Invoke-Script([string]$ScriptPath, [string]$Kit, [string]$SourceDir) {
    $argv = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $ScriptPath, '-Target', $Kit)
    if ((Split-Path $ScriptPath -Leaf) -notlike 'CSTPN-rollback-*') { $argv += @('-Source', $SourceDir) }
    $out = & powershell @argv 2>&1
    $code = $LASTEXITCODE
    $out | ForEach-Object { Write-Host "    $_" }
    if ($code -ne 0) { throw "脚本失败（$([System.IO.Path]::GetFileName($ScriptPath))，退出码 $code）" }
}

<# 测试补丁：直接拷 js + 改 index.html。 #>
function Set-TestPatch([string]$Kit, [string]$Name, [switch]$Remove) {
    $static = Join-Path $Kit $script:StaticRel
    $index = Join-Path $static 'index.html'
    $tag = "<script type=`"module`" src=`"/$Name`"></script>"
    $enc = New-Object System.Text.UTF8Encoding($false)

    if ($Remove) {
        $dst = Join-Path $static $Name
        if (Test-Path -LiteralPath $dst) { Remove-Item -LiteralPath $dst -Force }
        $raw = [System.IO.File]::ReadAllBytes($index)
        $bom = ($raw.Length -ge 3 -and $raw[0] -eq 0xEF)
        $text = [System.IO.File]::ReadAllText($index, $enc).Replace($tag, '')
        $out = $enc.GetBytes($text)
        if ($bom) { $out = [byte[]](0xEF,0xBB,0xBF) + $out }
        [System.IO.File]::WriteAllBytes($index, $out)
        Write-Host "    已移除 $Name" -ForegroundColor Green
        return
    }

    # 本地缓存找，没有则远程下载
    $candidates = @(
        (Join-Path $script:CacheDir $Name),
        (Join-Path $script:ScriptDir $Name),
        (Join-Path $script:ScriptDir "test-scripts\$Name")
    )
    $src = $candidates | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
    if (-not $src) {
        # 尝试从 test 分支的对应目录下载
        $dirMap = @{ 'CSTPN-tool-summary.js'='TOOL-SUM'; 'CSTPN-turn-nav.js'='TURN-NAV'; 'CSTPN-session-plus.js'='SESSION-PLUS' }
        $dir = $dirMap[$Name]
        if ($dir) { $src = Ensure-RemoteFile "$dir/$Name" 'test' }
    }
    if (-not $src) { throw "找不到 $Name（也不在本地缓存）" }

    Copy-Item -LiteralPath $src -Destination (Join-Path $static $Name) -Force

    $raw = [System.IO.File]::ReadAllBytes($index)
    $bom = ($raw.Length -ge 3 -and $raw[0] -eq 0xEF)
    $text = [System.IO.File]::ReadAllText($index, $enc)
    if (-not $text.Contains($tag)) {
        $pos = $text.IndexOf('</head>')
        $text = $text.Substring(0, $pos) + $tag + $text.Substring($pos)
    }
    $out = $enc.GetBytes($text)
    if ($bom) { $out = [byte[]](0xEF,0xBB,0xBF) + $out }
    [System.IO.File]::WriteAllBytes($index, $out)
    Write-Host "    已安装 $Name" -ForegroundColor Green
}

# ---------------------------------------------------------------- v0.7 补丁操作
function Get-V7IndexPath([string]$Kit) {
    return (Join-Path (Get-V7StaticDir $Kit) 'index.html')
}

function Set-V7IndexTag([string]$Kit, [string]$file, [switch]$Remove) {
    $index = Get-V7IndexPath $Kit
    if (-not (Test-Path -LiteralPath $index -PathType Leaf)) { return $false }

    $enc = New-Object System.Text.UTF8Encoding($false)
    $bytes = [System.IO.File]::ReadAllBytes($index)
    $hasBom = ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF)
    $html = [System.IO.File]::ReadAllText($index, $enc)

    $tag = "<script type=`"module`" src=`"/$file`"></script>"
    if ($Remove) {
        if (-not $html.Contains($tag)) { return $false }
        $html = $html.Replace($tag, '')
    } else {
        if ($html.Contains($tag)) { return $false }
        $pos = $html.IndexOf('</head>')
        if ($pos -lt 0) { return $false }
        $html = $html.Substring(0, $pos) + $tag + $html.Substring($pos)
    }

    $out = $enc.GetBytes($html)
    if ($hasBom) { $out = [byte[]](0xEF, 0xBB, 0xBF) + $out }
    [System.IO.File]::WriteAllBytes($index, $out)
    return $true
}

function Enable-V7Patch([string]$Kit, $item) {
    $dir = Get-V7StaticDir $Kit
    if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }

    $candidates = @(
        (Join-Path $script:CacheDir $item.File),
        (Join-Path $script:ScriptDir $item.File),
        (Join-Path $script:ScriptDir (Join-Path '_v07' $item.File))
    )
    $src = $candidates | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1

    if (-not $src) {
        $sub = @{
            'CSTPN-exp-v7.js'   = 'WEB_EXP'
            'CSTPN-id-v7.js'    = 'WEB_ID'
            'CSTPN-srh-v7.js'   = 'WEB_SRH'
            'CSTPN-tag-v7.js'   = 'WEB_TAG'
            'CSTPN-nav-v7.js'   = 'WEB_NAV'
            'CSTPN-tools-v7.js' = 'WEB_TOOLS'
            'CSTPN-find-v7.js'  = 'WEB_FIND'
            'CSTPN-otp-v7.js'   = 'WEB_OTP'
        }[$item.File]
        if ($sub) { $src = Ensure-RemoteFile "$sub/$($item.File)" 'v7' }
    }

    if (-not $src) { throw "找不到 $($item.File)（本地缓存与远程均不可用）" }

    Copy-Item -LiteralPath $src -Destination (Join-Path $dir $item.File) -Force
    Write-Host "    已安装 $($item.File)" -ForegroundColor Green

    if (Set-V7IndexTag $Kit $item.File) {
        Write-Host "    已注入 script 引用" -ForegroundColor Green
    } else {
        Write-Host "    index.html 缺失或引用已存在，跳过注入" -ForegroundColor Yellow
    }
}

function Disable-V7Patch([string]$Kit, $item) {
    $dir = Get-V7StaticDir $Kit
    $dst = Join-Path $dir $item.File
    if (Test-Path -LiteralPath $dst) {
        Remove-Item -LiteralPath $dst -Force
        Write-Host "    已删除 $($item.File)" -ForegroundColor Green
    }
    if (Set-V7IndexTag $Kit $item.File -Remove) {
        Write-Host "    已移除 script 引用" -ForegroundColor Green
    }
}

function Enable-Patch([string]$Kit, $item) {
    foreach ($cid in $item.Conflicts) {
        $other = $script:Catalog | Where-Object { $_.Id -eq $cid } | Select-Object -First 1
        if ($other -and (Get-State $Kit $other)) {
            Write-Host "  ↳ 检测到互斥补丁 $($other.Id)，自动卸载后再安装…" -ForegroundColor Yellow
            Disable-Patch $Kit $other
        }
    }

    if ($item.Id -eq 'WEB_INP_ADD') {
        Write-Host "  WEB_INP_ADD 复用 WEB_INP 的前端，先安装 WEB_INP…" -ForegroundColor Yellow
        $fe = $script:Catalog | Where-Object { $_.Id -eq 'WEB_INP' } | Select-Object -First 1
        Enable-Patch $Kit $fe
        Write-Host ""
        Write-Host "  ⚠️ 后端需手工合并 WEB_INP/CSTPN-backend-import.ts 到 api.ts" -ForegroundColor Yellow
        return
    }

    if ($item.Apply) {
        # 连同目录内其他文件一起准备（补丁脚本通常依赖同目录 .js）
        $null = Ensure-PatchFiles $item.Apply $item.Branch
        $local = Join-Path $script:CacheDir ($item.Apply -replace '/', '\')
        if (-not (Test-Path -LiteralPath $local)) { throw "无法获取 $($item.Apply)" }
        Invoke-Script $local $Kit (Split-Path $local -Parent)
        return
    }

    if ($item.Marker) { Set-TestPatch $Kit $item.Marker }
}

function Disable-Patch([string]$Kit, $item) {
    if ($item.Id -eq 'WEB_INP_ADD') {
        $fe = $script:Catalog | Where-Object { $_.Id -eq 'WEB_INP' } | Select-Object -First 1
        Disable-Patch $Kit $fe
        return
    }
    if ($item.Rollback) {
        $null = Ensure-PatchFiles $item.Rollback $item.Branch
        $local = Join-Path $script:CacheDir ($item.Rollback -replace '/', '\')
        if (-not (Test-Path -LiteralPath $local)) { throw "无法获取 $($item.Rollback)" }
        Invoke-Script $local $Kit (Split-Path $local -Parent)
        return
    }
    if ($item.Marker) { Set-TestPatch $Kit $item.Marker -Remove }
}

# ---------------------------------------------------------------- 菜单
function Show-V7Menu([string]$Kit) {
    while ($true) {
        Show-Status $Kit
        Write-Host ""
        Write-Host "  ── 操作说明 ──────────────────────────────────" -ForegroundColor DarkGray
        Write-Host "  安装补丁    输入补丁 ID（如 V7_TAG / APP_OTP）" -ForegroundColor Gray
        Write-Host "  卸载补丁    ID 前加减号（如 -V7_TAG / -APP_OTP）" -ForegroundColor Gray
        Write-Host "  r 重新同步清单 / q 退出" -ForegroundColor Gray
        Write-Host ""
        Write-Host "  提示：补丁目录为 $(Get-V7StaticDir $Kit)" -ForegroundColor DarkGray
        Write-Host "        cst-server 需带 --static-dir 指向它才生效" -ForegroundColor DarkGray
        Write-Host ""
        $choice = (Read-Host "  输入 > ").Trim()
        if (-not $choice) { continue }
        if ($choice -eq 'q') { break }
        if ($choice -eq 'r') { $script:NoSync = $false; Sync-Catalog; continue }

        $isRollback = $choice.StartsWith('-')
        $id = if ($isRollback) { $choice.Substring(1) } else { $choice }
        $item = $script:V7Catalog | Where-Object { $_.Id -ieq $id } | Select-Object -First 1
        $isApp = $false
        if (-not $item) {
            $item = $script:AppCatalog | Where-Object { $_.Id -ieq $id } | Select-Object -First 1
            $isApp = [bool]$item
        }
        if (-not $item) {
            $item = $script:V7Catalog | Where-Object { $_.Id -like "*$id*" } | Select-Object -First 1
        }
        if (-not $item) {
            $item = $script:AppCatalog | Where-Object { $_.Id -like "*$id*" } | Select-Object -First 1
            $isApp = [bool]$item
        }
        if (-not $item) { Write-Host "  未知补丁：$id" -ForegroundColor Red; continue }

        $action = if ($isRollback) { '卸载' } else { '安装' }
        Write-Head "$action $($item.Id)  $($item.Name)"
        try {
            if ($isApp) {
                if ($isRollback) { Disable-AppPatch $Kit $item } else { Enable-AppPatch $Kit $item }
            } else {
                if ($isRollback) { Disable-V7Patch $Kit $item } else { Enable-V7Patch $Kit $item }
            }
        } catch {
            Write-Host "  操作失败：$($_.Exception.Message)" -ForegroundColor Red
        }
    }
}

function Show-Menu([string]$Kit) {
    if ($script:KitVersion -eq 'v7') { Show-V7Menu $Kit; return }
    while ($true) {
        Show-Status $Kit
        Write-Host ""
        Write-Host "  ── 操作说明 ──────────────────────────────────" -ForegroundColor DarkGray
        Write-Host "  安装补丁    直接输入补丁 ID" -ForegroundColor Gray
        Write-Host "              例：WEB_SRH" -ForegroundColor DarkGray
        Write-Host "  卸载补丁    ID 前加减号" -ForegroundColor Gray
        Write-Host "              例：-WEB_SRH" -ForegroundColor DarkGray
        Write-Host "  重新同步清单  r" -ForegroundColor Gray
        Write-Host "  退出          q" -ForegroundColor Gray
        Write-Host ""
        Write-Host "  冲突自动换装：安装 WEB_INP_ADD 时若已装 WEB_INP，" -ForegroundColor Yellow
        Write-Host "              会先自动卸载 WEB_INP（两者只能二选一）" -ForegroundColor Yellow
        Write-Host "" 
        $choice = (Read-Host "  输入 > ").Trim()
        if (-not $choice) { continue }
        if ($choice -eq 'q') { break }
        if ($choice -eq 'r') { $script:NoSync = $false; Sync-Catalog; continue }

        $isRollback = $choice.StartsWith('-')
        $id = if ($isRollback) { $choice.Substring(1) } else { $choice }
        $item = $script:Catalog | Where-Object { $_.Id -ieq $id } | Select-Object -First 1
        if (-not $item) { Write-Host "  未知补丁：$id" -ForegroundColor Red; continue }

        $action = if ($isRollback) { '回滚' } else { '启用' }
        Write-Head "$action $($item.Branch)/$($item.Id)"
        try {
            if ($isRollback) { Disable-Patch $Kit $item } else { Enable-Patch $Kit $item }
        } catch {
            Write-Host "  操作失败：$($_.Exception.Message)" -ForegroundColor Red
        }
    }
}

# ---------------------------------------------------------------- 入口
# 解析目标目录并判定版本
$Target = Resolve-Target
if (-not (Test-Kit $Target)) {
    Write-Host "所选目录不像 cst-pilot：$Target" -ForegroundColor Red
    Write-Host "  v0.6.2 需含 agent/home/extensions/oauth/oa.ts" -ForegroundColor Red
    Write-Host "  v0.7   需含 cst-pilot.exe 与 app/cst-server.exe" -ForegroundColor Red
    exit 1
}
$Target = (Resolve-Path -LiteralPath $Target).Path
$script:KitVersion = Get-KitVersion $Target

# ---------------------------------------------------------------- 联网更新清单（优先）
# 启动即请求 GitHub，不留本地 CATALOG 副本，避免读到旧数据。
# 用 HttpWebRequest 异步发起，动画播放期间完成，不阻塞也不易超时。
$script:SyncReq = $null
$script:SyncAsync = $null

if (-not $NoSync) {
    $repo = $script:Repo
    $token = $script:Token
    try {
        $req = [System.Net.HttpWebRequest]::Create("https://api.github.com/repos/$repo/contents/CATALOG.md?ref=main")
        $req.Timeout = 15000
        $req.ReadWriteTimeout = 15000
        $req.UserAgent = 'cstpn-manager'
        $req.Accept = 'application/vnd.github.raw'
        if ($token) { $req.Headers['Authorization'] = "Bearer $token" }
        $script:SyncReq = $req
        $script:SyncAsync = $req.BeginGetResponse($null, $null)
    } catch {
        $script:SyncReq = $null
        $script:SyncAsync = $null
    }
}

# ---------------------------------------------------------------- 启动标识
$animFile = Join-Path $script:ScriptDir 'CSTPN-boot-anim.ps1'
$script:AnimLoaded = $false
if (Test-Path -LiteralPath $animFile) {
    try {
        . $animFile
        if (Get-Command Show-CstpnBootLogo -ErrorAction SilentlyContinue) {
            $script:AnimLoaded = $true
            Show-CstpnBootLogo -Speed 1.0
        }
    } catch { }
}

# 动画结束后停顿，避免后续输出立刻把终态推走
Start-Sleep -Milliseconds 700

Write-Host ""
Write-Host "CSTPN 补丁管理器" -ForegroundColor Cyan
Write-Host "目标   $Target"
$verText = if ($script:KitVersion -eq 'v7') { 'v0.7（原生桌面端 + Web）' } else { 'v0.6.2（Web 端）' }
Write-Host "版本   $verText" -ForegroundColor Gray
if ($script:KitVersion -eq 'v7') {
    Write-Host "静态   $(Get-V7StaticDir $Target)" -ForegroundColor Gray
    Write-Host "       补丁需 cst-server --static-dir 指向该目录才生效" -ForegroundColor DarkGray
} else {
    Write-Host "静态   $(Get-V6StaticDir $Target)" -ForegroundColor Gray
}
if (-not (Test-Path $script:CacheDir)) { New-Item -ItemType Directory -Path $script:CacheDir -Force | Out-Null }

# ---------------------------------------------------------------- 接收联网清单
Write-Host -NoNewline "同步清单… "
$script:SyncInfo = '远程不可用，用内置'
$md = $null

if ($script:SyncAsync -and $script:SyncReq) {
    try {
        $resp = $null
        if ($script:SyncAsync.AsyncWaitHandle.WaitOne(12000)) {
            $resp = $script:SyncReq.EndGetResponse($script:SyncAsync)
        }
        if ($resp) {
            $stream = $resp.GetResponseStream()
            $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::UTF8)
            $md = $reader.ReadToEnd()
            $reader.Close()
            $stream.Close()
            $resp.Close()
        }
    } catch {
        $md = $null
    }
}

# 兜底：raw.githubusercontent
if (-not $md) {
    try {
        $md = (Invoke-WebRequest -Uri "https://raw.githubusercontent.com/$($script:Repo)/main/CATALOG.md" -UseBasicParsing -TimeoutSec 10).Content
        if ($md -is [byte[]]) { $md = [System.Text.Encoding]::UTF8.GetString($md) }
    } catch { }
}

if ($md) {
    $script:PendingCatalogMd = $md
    $script:SyncInfo = '已获取'
}
Write-Host $script:SyncInfo -ForegroundColor Gray

if ($script:PendingCatalogMd) {
    Parse-Catalog $script:PendingCatalogMd
    $script:PendingCatalogMd = $null
} elseif (-not $NoSync) {
    Sync-Catalog
}

if ($NonInteractive) { Show-Status $Target } else { Show-Menu $Target }
