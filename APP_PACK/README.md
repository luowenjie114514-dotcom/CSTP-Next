# CSTP Next · APP 插件包（桌面端 v0.7）

> 对应网页端 `patch` 分支的 9 个 WEB 插件，把同功能复刻到 **桌面 APP 端**（GPUI 原生 UI）。
> 分支：`add`。本目录是**源码补丁**，需要自行编译 `cst-desktop`；不提供二进制。

## 与 WEB 补丁的区别

- WEB 插件是注入 `index.html` 的 JS，靠 `--static-dir` 覆盖静态目录即可生效。
- APP 插件改动的是 Rust 源码（`crates/cst-desktop` 等），**必须重新编译 `cst-pilot.exe`**。
- 编译用 debug profile（release 需要 `fxc.exe`，MinGW 环境没有）：
  ```bash
  cargo build -p cst-desktop --locked
  ```
  产物 `target/debug/cst-pilot.exe` 覆盖 `<kit>/cst-pilot.exe`。
- 如果同时要用网页端 TOTP 登录，还需重建 server：`cargo build -p cst-server --features embed-web --locked`。

## 安装

1. 取上游 v0.7.0-alpha.2 源码（`c939609`）。
2. 应用 `CSTP-Next-apps-v1.patch`（含全部 8 个 APP 插件 + TOTP/UA 修复，20 个文件）。
3. 按上面命令编译桌面 exe（和可选 server）并覆盖安装。
4. 启动。若 UAC 弹窗卡住，可设环境变量 `CST_ALLOW_UNELEVATED=1`。

## 插件清单（8 个）

| APP 插件 | 对应 WEB | 功能 | 入口 |
|---|---|---|---|
| APP_ID | WEB_ID | 会话行 hover 显示 sessionID；右键「复制会话 ID（Next）」 | 侧栏会话右键 |
| APP_SRH | WEB_SRH | 侧栏搜索支持按 sessionID 前缀过滤 | 侧栏搜索框 |
| APP_NAV | WEB_NAV | 聊天区右侧轮次导航刻度（20/30/44px 三档，hover 提示，点击跳转） | 聊天区右侧（≥2 轮出现） |
| APP_FIND | WEB_FIND | 会话内查找栏 + 命中高亮 + 上一条/下一条 + n/N | 「在当前会话中查找（Next）」悬浮按钮 |
| APP_EXP | WEB_EXP | 右键导出此会话；批量条导出按钮；导出按钮改「生成并保存（Next）」 | 侧栏右键 / 批量条 |
| APP_TOOLS | WEB_TOOLS | 会话头「工具调用（Next）」面板，列出当前会话工具调用 | 会话标题栏「…」左边紧挨着 |
| APP_INP | WEB_INP | 设置→常规：会话 JSON/JSONL 直接导入 `<kit>/data/sessions/` | 设置→常规→从剪贴板导入（Next） |
| APP_TAG | WEB_TAG | 会话标签（持久化到 `<kit>/data/cstpn-tags.json`），侧栏按标签分组折叠 + 筛选栏 | 侧栏右键「设置标签（Next）」 |

## 与 WEB 版的增强差异

- APP_INP：WEB 版只生成文件让用户手动拖进会话目录；桌面端直接写盘到 `<kit>/data/sessions/`，导入后立即生效。
- APP_TAG：WEB 版存 localStorage；桌面端存 `<kit>/data/cstpn-tags.json`，跨设备/浏览器更稳。同标签会话在侧栏归入可折叠分组（点击组头收起/展开），不再用行内徽章撑高会话行。
- APP_SRH：桌面端对纯 ID 查询跳过后端 reconciliation，避免本地命中被后端空结果覆盖。
- APP_FIND：上一条/下一条用 `rem_euclid` 取模，修复了原写法索引越界导致 UI 线程 panic（表现为窗口卡死）的问题。
- APP_EXP：新增 JSON 格式导出（直接复制源会话 jsonl 到 `<kit>/data/exports/`，后端原生仅支持 png/html）。

## 命名与文案规范

- 所有按钮/菜单文案带「（Next）」。
- 会话右键菜单中，分隔线**只隔开「删除」**这一危险操作，其余插件项都在分隔线之上。

## 未做 / 已知限制

- APP_EXP 批量导出：原生 ExportView 只支持单会话，当前实现为「提示 + 打开第一个选中会话的导出页」，未做真正多会话合并导出。
- APP_NAV：轮次数 < 2 时不显示导航条；点击刻度后当前刻度高亮（44px/3px），未点击时跟随最新轮次。
- 桌面端 GPUI 原生渲染，无 DOM/JS/CSS，网页端那套注入脚本不能直接用。
