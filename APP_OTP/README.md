# APP_OTP

桌面端（GPUI 原生窗口）新增「六位验证码」登录方式。

## 功能

桌面端登录页原本有 4 种方式：扫码登录、APIKEY 登录、OAuth 登录、自定义网关。
本补丁在底部切换栏加入第 5 种「六位验证码」，并调整切换逻辑：

- 底部切换栏显示**当前未选中的登录方式**，点一个即切换过去
- 自定义网关入口固定显示
- 「六位验证码」面板与扫码共用同一条 CSTOA device flow
- 面板展示从 `verification_uri_complete` 的 `code=` 参数提取的六位码，并给出「打开授权页面」按钮

## 为什么需要改源码

桌面端是 GPUI + D3D11 原生渲染，没有 DOM/JS 注入点。网页端的 `WEB_OTP`
对桌面端无效，必须改 `login_view.rs` 并重新编译。

## 改动文件

`crates/cst-desktop/src/auth/login_view.rs`：

| 位置 | 改动 |
| --- | --- |
| `LoginMethodTab` | 新增 `Otp` 变体 |
| `LoginView` | 新增字段 `otp_code`、`otp_auth_url` |
| `set_tab_inner` | `tab_order` 加入 `Otp`；重置时清空 OTP 字段 |
| `set_active` / `start_cstoa_qr_flow` | OTP 也启动 device flow |
| device flow 成功回调 | 提取 `code=XXXXXX` 存入 `otp_code` |
| `render_cstoa_otp_pane` | 新增六位码面板 |
| `tab_content` / 标题 / 副标题 match | 加入 `Otp` 分支 |
| `mode_footer` | 改为「未选中的登录方式」列表 |
| `extract_otp_code` | 从授权链接提取六位码的工具函数 |

完整改动见 `CSTPN-otp.patch`（17.7 KB）。

## 编译验证

把 `CSTPN-otp.patch` 应用到上游 v0.7.0-alpha.2 源码，然后：

```powershell
cargo check -p cst-desktop --target x86_64-pc-windows-gnu
```

结果：`Finished dev profile`，无错误。

release 构建需要 Windows SDK 的 `fxc.exe`（HLSL 着色器编译器），
本机构建环境未安装 SDK；debug 构建与 `cargo check` 不受影响。

## TLS 后端说明

本机 MinGW 环境下 `aws-lc-sys`（rustls 默认后端）无法编译，
构建时把根 `Cargo.toml` 的 `reqwest` 特性从 `rustls` 换成 `native-tls`
（Windows schannel）。这只影响本地验证产物，不改变补丁逻辑。

## 分支

按项目规范，本补丁属于**大幅修改**（改 Rust 源码 + 重编译），放 `add` 分支。
