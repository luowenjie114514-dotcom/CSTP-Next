# WEB_OTP

登录页「使用六位验证码登录」入口（v0.7 网页版）。

## 位置

两处，按钮文字统一为「使用六位验证码登录」：

| 页面 | 位置 |
| --- | --- |
| 登录方式选择页（`/login`，`data-step="choice"`） | 「APIKEY 登录」按钮**下方** |
| CSTOA 二维码登录页 | 「改用 CSTOA APIKEY」按钮**下方** |

点击弹出六位码，可点击复制，附「打开授权页面」直达链接。

## 为什么需要前端兜底

CSTOA 走 RFC 8628 设备码流程。后端 `/api/oauth/device_authorization` 返回：

```json
{
  "user_code": "399378",
  "verification_uri": "https://www.cstoa.top/#/oauth/device",
  "verification_uri_complete": "https://www.cstoa.top/#/oauth/device?code=399378"
}
```

但 v0.7 的 `crates/cst-kit/src/auth/oa.rs:169` 把传给 GUI 的 user_code 写死为空串：

```rust
user_code: String::new(),
```

于是前端 `oauth-panel` 的「授权码：」后面永远是空的。

本补丁从页面已渲染的授权链接里提取 `code=XXXXXX`（六位），
不发起新请求、不拦截登录流程，取不到时给出提示而非报错。

## 安装

随 `CSTPN-v7-apply.ps1` 安装，或手动拷入静态目录并注入：

```html
<script type="module" src="/CSTPN-otp-v7.js"></script>
```

## 生效条件

`cst-server` 需带 `--static-dir` 指向静态目录。
桌面端可用 `CSTPN-desktop.cmd` 启动。

## 实测

`/login` 真机渲染顺序：

```
使用 CSTOA 扫码登录
APIKEY 登录
使用六位验证码登录
```
