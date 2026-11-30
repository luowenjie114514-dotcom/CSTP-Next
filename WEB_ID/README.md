# WEB_ID

会话 ID 悬停显示与右键复制（v0.7 网页版补丁）。

## 依赖的 DOM 锚点

- `.sidebar-session[data-session-id]`
- `.session-menu`

## 安装

随 `CSTPN-v7-apply.ps1` 一并安装（推荐），或手动：

```powershell
Copy-Item .\CSTPN-id-v7.js 'C:\path\to\static\'
```

再在静态目录的 `index.html` 的 `</head>` 前追加：

```html
<script type="module" src="/CSTPN-id-v7.js"></script>
```

## 生效条件

cst-server 必须以 `--static-dir` 指向该静态目录：

```
cst-server.exe --static-dir "C:\path\to\static"
```

桌面端直接启动的 Web 界面不带该参数，补丁不会生效。
