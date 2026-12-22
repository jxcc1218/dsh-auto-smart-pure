<#
  一键安装 dsh-plc-smart 到指定 DSH profile。

  用法：
    .\install.ps1                          # 装到默认 profile（自动探测）
    .\install.ps1 -Profile web             # 指定 profile
    .\install.ps1 -InstallDir 'D:\smart200'  # 指定 MWSmart 安装目录

  这个脚本只做三件事：复制文件、备份、往 patch 里加一条 insert。
  不联网、不 npm install、不改系统任何设置。
#>
param(
  [string]$Profile = '',
  [string]$InstallDir = 'D:\smart200'
)

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path

# ---- 1. 找 profile ----
$dshHome = if ($env:DSH_HOME) { $env:DSH_HOME } else { Join-Path $env:USERPROFILE '.dsh' }
if ([string]::IsNullOrWhiteSpace($Profile)) {
  $cands = Get-ChildItem (Join-Path $dshHome 'profiles') -Directory -ErrorAction SilentlyContinue |
           Where-Object { (Get-ChildItem $_.FullName -Filter 'package.json' -ErrorAction SilentlyContinue) } |
           Where-Object { (Get-Content (Join-Path $_.FullName 'package.json') -Raw -ErrorAction SilentlyContinue) -match '"dsh"' }
  if ($cands.Count -eq 0) { throw "在 $dshHome\profiles 下没找到 dsh profile。" }
  $Profile = ($cands | Sort-Object Name | Select-Object -First 1).Name
}
$profileDir = Join-Path $dshHome "profiles\$Profile"
if (!(Test-Path $profileDir)) { throw "profile 不存在：$profileDir" }
Write-Host "目标 profile：$profileDir"

# ---- 2. 前置检查 ----
$dll = Join-Path $InstallDir 'executive.dll'
$tpl = Join-Path $InstallDir 'template.smart'
if (!(Test-Path $dll)) { Write-Warning "找不到 $dll —— 本插件需要 STEP 7-Micro/WIN SMART。装好后可在插件配置里改 installDir。" }
if (!(Test-Path $tpl)) { Write-Warning "找不到 $tpl —— MWSmart 安装可能不完整。" }

# ---- 3. 复制文件 ----
$dst = Join-Path $profileDir 'node_modules\dsh-plc-smart'
if (Test-Path $dst) { Write-Host "已存在，覆盖：$dst"; Remove-Item $dst -Recurse -Force }
New-Item -ItemType Directory -Force -Path $dst | Out-Null
Copy-Item "$here\*" $dst -Recurse -Force
Write-Host "已复制到：$dst"

# ---- 4. 注册到 patch（幂等） ----
$patch = Join-Path $profileDir 'cordis.patch.yml'
if (Test-Path $patch) {
  Copy-Item $patch "$patch.bak-$(Get-Date -Format yyyyMMddHHmmss)" -Force
  $content = Get-Content $patch -Raw
  if ($content -match 'dsh-plc-smart') {
    Write-Host 'patch 里已有 dsh-plc-smart，跳过注册。'
  } else {
    $content = $content.TrimEnd()
    if ($content -eq '[]' -or $content -eq '') { $content = '' }
    $block = @"

# dsh-plc-smart：让 AI 生成 S7-200 SMART 工程文件（.smart）
- insert:
    - id: plc-smart
      name: 'dsh-plc-smart'
      config:
        installDir: '$($InstallDir -replace '\\','\\\\')'
"@
    Set-Content -Path $patch -Value ($content + $block) -Encoding utf8
    Write-Host "已注册到：$patch"
  }
}

# ---- 5. 自检 ----
$engine = Join-Path $dst 'engine\smart-engine.exe'
Write-Host ''
Write-Host '自检：'
Write-Host ("  引擎     " + $(if (Test-Path $engine) { 'OK' } else { '缺失' }))
Write-Host ("  校验器   " + $(if (Test-Path (Join-Path $dst 'lib\smartcheck.py')) { 'OK' } else { '缺失' }))
Write-Host ("  MWSmart  " + $(if (Test-Path $dll) { 'OK' } else { '未找到' }))
Write-Host ''
Write-Host '完成。重启 DSH（或在设置里重载插件）后，模型就会多出 plc_build / plc_check / plc_export 三个工具。'
