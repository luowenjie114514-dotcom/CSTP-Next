# CSTP Next · APP_PROMPT

给桌面端追加一段系统提示纪律（`app/prompts/APPEND_SYSTEM.md`）。

## 为什么能改

桌面端的 skills 与 prompts **从磁盘读取**，不是编译进 exe：

```rust
// crates/cst-kit/src/kit.rs:469
fn resource(&self, relative: &str) -> Result<PathBuf, String> {
    let app = self.app_dir().canonicalize()?;
    let path = app.join(relative).canonicalize()?;
    ...
    Ok(path)      // ← 读磁盘文件
}
```

且每个会话创建时都会重新读取（`kit.rs:326` 循环 `SKILL_NAMES` 拿路径）。
`verify_clean_dist_tree` 只在 `xtask` 构建/发布期调用，**运行时与更新器都不校验本地哈希**。

实测：`cst-server.exe` 与 `cst-pilot.exe` 里搜不到 `APPEND_SYSTEM.md` 的正文（0 次命中）。

## 边界

| 能做 | 不能做 |
| --- | --- |
| 修改 `app/prompts/APPEND_SYSTEM.md` | 新增 skill（`SKILL_NAMES` 在 `cst-os/src/layout.rs` 硬编码 10 个） |
| 修改 `app/skills/<name>/SKILL.md` 内容 | 改动 GPUI 界面本身 |
| 修改 `data/config/*.json` | 改动 exe 内逻辑 |

已存在的 10 个 skill：`disk` `ls` `files` `sys` `startup` `eventlog` `driver` `runbook` `bitlocker` `web-search`

## 用法

```powershell
.\CSTPN-app.ps1 -Kit 'C:\path\to\cst-pilot'          # 安装
.\CSTPN-app.ps1 -Kit '...' -DryRun                   # 预演
.\CSTPN-app.ps1 -Kit '...' -Rollback                 # 回滚
```

安装后**重启桌面端**即生效（会话创建时重新读取）。

## 说明

追加内容只增不改：在 `APPEND_SYSTEM.md` 末尾追加独立段落，
回滚时按标记精确删除，原文逐字符还原（安装前自动备份）。
