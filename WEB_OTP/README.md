# WEB_OTP

网页端登录页 CSTOA 扫码卡片下方新增「使用动态码登录（Next）」入口（v0.7 网页版）。
点击后在卡片**内嵌展开**表单，不弹小窗：

- 学号 / 用户名
- CSTOA 密码
- Authenticator 6 位动态码
- 按钮「使用动态码登录（Next）」

提交到 `POST /api/auth/cstoa/totp`。该路由由 `add` 分支的 `CSTPN-otp-v2.patch`
加到 `cst-server`；**只装本网页补丁而服务端未打补丁时，提交会报路由不存在**。
成功后跳转 `/`，凭据由服务端写入配置，页面不持久化密码或动态码。

## 生效条件

`cst-server` 需带 `--static-dir` 指向静态目录（默认内嵌前端无法被磁盘覆盖）；
桌面端可用 `CSTPN-desktop.cmd` 启动。前端脚本注入方式：

```html
<script type="module" src="/CSTPN-otp-v7.js"></script>
```

## 安装 / 回滚

v0.7 的静态目录是 `<kit>/web`（不再是 v0.6.2 的
`agent/home/extensions/web/static`）。旧的 `CSTPN-apply-otp.ps1` /
`CSTPN-rollback-otp.ps1` 是 v0.6.2 的打开授权页版，已不适用。

手动安装：

1. 把 `CSTPN-otp-v7.js` 复制到 `<kit>/web/`
2. 在 `<kit>/web/index.html` 的 `</head>` 前加入上面的 `<script>` 标签
3. 重启 server 并强刷浏览器（`Ctrl + F5`）

## 实测

8/8 项通过：入口存在、内嵌表单、三个输入框、按钮带「Next」、无 overlay、
`ready` 标记、DOM 锚点正确、真实端到端（桌面 + 服务端 v2 补丁）。
