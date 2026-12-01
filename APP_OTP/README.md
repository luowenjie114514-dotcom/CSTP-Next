# APP_OTP

桌面端（GPUI 原生窗口）新增「六位验证码」登录方式 —— 应用内表单，两端都不弹授权小窗。

## 功能

桌面端登录页底部切换栏加入第 5 种方式「六位验证码」。点开后是内嵌表单：

- 学号 / 用户名
- CSTOA 密码
- Authenticator 6 位动态码
- 按钮「使用动态码登录（Next）」

登录后直接写入 cstoa 凭据并进入账号页，**不打开浏览器授权页、不展示 device_code**。
底部切换栏显示当前未选中的登录方式，自定义网关入口固定显示。

网页版是同一套协议的静态脚本入口，见 `patch` 分支的 `WEB_OTP`。

## 为什么需要改源码 + 后端

桌面端是 GPUI + D3D11 原生渲染，没有 DOM/JS 注入点，必须改 `login_view.rs` 并重新编译。
v0.7 的 Rust 后端删掉了旧版 TOTP 协议，所以还要在 `cst-kit` 恢复两步登录，
并在 `cst-server` 新增 `POST /api/auth/cstoa/totp` 供桌面端与网页端调用。

## 改动文件（8 个，731+/196-）

| 文件 | 改动 |
| --- | --- |
| `crates/cst-kit/src/auth/oa.rs` | `login_by_totp()`：device_authorization → member/login（10018 时带 totp 重试）→ device/decision → 轮询 token；`JsonHttp::with_cookies()` 显式设置 User-Agent |
| `crates/cst-kit/src/auth/mod.rs` | `AuthRuntime::login_totp()` 写凭据 |
| `crates/cst-server/src/routes/auth.rs` | `POST /api/auth/cstoa/totp`，错误映射 `totp_login_failed` |
| `crates/cst-client/src/http.rs` / `runtime.rs` | `AppHttpClient::login_totp()` / `ClientHandle::login_totp()` |
| `crates/cst-desktop/src/auth/login_view.rs` | OTP 表单、提交、错误提示、tab 切换 |
| `Cargo.toml` / `Cargo.lock` | reqwest 改 `native-tls` + `cookies` |

完整改动见 `CSTPN-otp-v2.patch`（48 KB）。旧的 `CSTPN-otp.patch` 是 device_code
展示版（已废弃），保留供对照。

## code 10001 拒绝访问（重要）

CSTOA 网关会拒绝**空 User-Agent** 的请求，返回 `{"code":10001,"reason":"拒绝访问"}`。
reqwest 默认不发 `User-Agent`，所以旧实现必然失败。修复：

```rust
reqwest::Client::builder()
    .user_agent(concat!("cst-pilot/", env!("CARGO_PKG_VERSION")))
```

这与 Cookie、动态码、10018 两步流程无关；`10018` = 需要动态码，
`10019` = 动态码错误，`10020` = 连续输错锁定。

## 应用方法

补丁作用于**上游 v0.7.0-alpha.2 源码**：

```bash
git apply CSTPN-otp-v2.patch
cargo build -p cst-desktop --locked
cargo build -p cst-server --features embed-web --locked
```

**两个 exe 都要替换**：`cst-pilot.exe`（桌面）和 `app/cst-server.exe`
（提供 `/api/auth/cstoa/totp`）。只换桌面 exe 会在提交时报路由不存在。原版建议先备份。

## 构建注意

- release 需要 Windows SDK 的 `fxc.exe`（`vendor/gpui-pre-windows/build.rs` 在
  `#[cfg(not(debug_assertions))]` 下编译 HLSL）；没有 SDK 时用 debug profile（已实测可用）。
- MinGW 下 `aws-lc-sys`（rustls 默认后端）无法编译，故改 `native-tls`（Windows schannel）。

## 实测

2026-12-01 用真实 CSTOA 账号 + Authenticator 动态码端到端通过：
桌面 OTP 表单提交 → `data/config/auth.json` 写入 cstoa 凭据（type=oauth）→ 进入账号页。

## 分支

改 Rust 源码 + 重编译，属**大幅修改**，放 `add` 分支。
