# WEB_FIND

会话内搜索（页头按钮）（v0.7 网页版补丁）。

## 依赖的 DOM 锚点

- `.chat-header`
- `.chat-menu-trigger`
- `.conversation`

## 安装

随 `CSTPN-v7-apply.ps1` 一并安装（推荐），或手动：

```powershell
Copy-Item .\CSTPN-find-v7.js 'C:\path\to\static\'
```

再在静态目录的 `index.html` 的 `</head>` 前追加：

```html
<script type="module" src="/CSTPN-find-v7.js"></script>
```

## 生效条件

cst-server 必须以 `--static-dir` 指向该静态目录：

```
cst-server.exe --static-dir "C:\path\to\static"
```

桌面端直接启动的 Web 界面不带该参数，补丁不会生效。
