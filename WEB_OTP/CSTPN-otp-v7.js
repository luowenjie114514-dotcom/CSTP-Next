/**
 * CSTP Next · WEB_OTP（v0.7 网页版）
 *
 * 登录页「使用 CSTOA APIKEY 登录」下方新增「使用六位验证码」，点击后弹出六位码。
 *
 * 背景（源码 + 实测确认）：
 *   CSTOA 走 RFC 8628 设备码流程，后端 /api/oauth/device_authorization
 *   返回 user_code（六位）与 verification_uri_complete（含 ?code=XXXXXX）。
 *
 *   但 v0.7 的 crates/cst-kit/src/auth/oa.rs:169 把传给 GUI 的 user_code
 *   写死为空串：
 *       user_code: String::new(),
 *   导致前端 oauth-panel 的「授权码：」后面永远是空的。
 *
 * 本补丁不改后端，在前端做两件事：
 *   1. 登录方式选择页加一个「使用六位验证码」按钮
 *   2. 从 flow 状态里的 verificationUri 的 hash（#/oauth/device?code=XXXXXX）
 *      提取六位码并显示，同时给「打开授权页面」链接
 *
 * 不拦截、不改写任何请求；只读 DOM 与已由页面获取的 flow 状态。
 */
(() => {
	const TICK = 800;
	const MARK = "data-cstpn-otp";

	let panel = null;
	let lastFlow = null;

	function injectStyle() {
		if (document.getElementById("cstpn-otp-style")) return;
		const s = document.createElement("style");
		s.id = "cstpn-otp-style";
		s.textContent = `
.cstpn-otp-btn{display:flex;align-items:center;justify-content:center;gap:6px;box-sizing:border-box;width:100%;margin-top:8px;padding:9px 14px;border-radius:10px;border:1px solid rgba(127,127,127,.28);background:transparent;color:inherit;font-size:13px;font-family:inherit;line-height:1.3;cursor:pointer;opacity:.9;transition:opacity .15s ease,border-color .15s ease}
.cstpn-otp-btn:hover{opacity:1;border-color:rgba(138,180,248,.6)}
.cstpn-otp-overlay{position:fixed;inset:0;z-index:2147000000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.52);padding:20px}
.cstpn-otp-card{box-sizing:border-box;width:min(380px,100%);display:flex;flex-direction:column;gap:16px;padding:22px;border-radius:14px;background:#1c1f24;color:#e8ecef;box-shadow:0 18px 48px rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.1);font-family:inherit;text-align:center}
.cstpn-otp-title{margin:0;font-size:15px;font-weight:600}
.cstpn-otp-sub{margin:0;font-size:12px;opacity:.62;line-height:1.6}
.cstpn-otp-code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:var(--accent,#8ab4f8);padding:10px 0;user-select:all}
.cstpn-otp-code[data-empty="1"]{font-size:14px;letter-spacing:normal;opacity:.5;font-weight:400}
.cstpn-otp-foot{display:flex;justify-content:center;gap:10px;flex-wrap:wrap}
.cstpn-otp-act{padding:8px 16px;border-radius:9px;border:1px solid rgba(255,255,255,.18);background:transparent;color:inherit;font-size:13px;cursor:pointer;font-family:inherit;text-decoration:none;display:inline-flex;align-items:center}
.cstpn-otp-act[data-primary="1"]{background:var(--accent,#8ab4f8);border-color:transparent;color:#14181d;font-weight:600}
`;
		document.head.appendChild(s);
	}

	/** 从 verificationUri 提取六位码。 */
	function extractCode(uri) {
		if (typeof uri !== "string" || !uri) return "";
		// 形如 https://www.cstoa.top/#/oauth/device?code=399378
		const m = uri.match(/[?&#]code=(\d{4,8})/i);
		if (m) return m[1];
		return "";
	}

	/** 从页面已拿到的 flow 状态里找 verificationUri。 */
	function findVerificationUri() {
		// 1) 「打开授权页面」链接的 href
		const link = document.querySelector('a[href*="oauth/device"]');
		if (link) {
			const code = extractCode(link.getAttribute("href"));
			if (code) return { uri: link.getAttribute("href"), code };
		}
		// 2) 二维码容器上的链接
		const qrLink = document.querySelector(".login-qr a[href]");
		if (qrLink) {
			const code = extractCode(qrLink.getAttribute("href"));
			if (code) return { uri: qrLink.getAttribute("href"), code };
		}
		return null;
	}

	function copyText(text) {
		try {
			// 优先用剪贴板 API
			if (navigator.clipboard?.writeText) {
				navigator.clipboard.writeText(text).catch(() => { });
				return true;
			}
			const ta = document.createElement("textarea");
			ta.value = text;
			ta.style.cssText = "position:fixed;left:-9999px";
			document.body.appendChild(ta);
			ta.select();
			document.execCommand("copy");
			ta.remove();
			return true;
		} catch { return false; }
	}

	function openDialog() {
		injectStyle();
		document.querySelector("[data-cstpn-otp-dlg]")?.remove();

		const ov = document.createElement("div");
		ov.className = "cstpn-otp-overlay";
		ov.setAttribute("data-cstpn-otp-dlg", "");

		const card = document.createElement("div");
		card.className = "cstpn-otp-card";

		const title = document.createElement("h3");
		title.className = "cstpn-otp-title";
		title.textContent = "六位验证码（Next）";

		const sub = document.createElement("p");
		sub.className = "cstpn-otp-sub";
		sub.textContent = "在 CSTOA 授权页面输入此码完成登录";

		const codeEl = document.createElement("div");
		codeEl.className = "cstpn-otp-code";

		const foot = document.createElement("div");
		foot.className = "cstpn-otp-foot";

		const refresh = document.createElement("button");
		refresh.type = "button";
		refresh.className = "cstpn-otp-act";
		refresh.textContent = "刷新验证码";

		const go = document.createElement("a");
		go.className = "cstpn-otp-act";
		go.setAttribute("data-primary", "1");
		go.setAttribute("target", "_blank");
		go.setAttribute("rel", "noopener noreferrer");
		go.textContent = "打开授权页面";
		go.href = "https://www.cstoa.top/#/oauth/device";

		const close = document.createElement("button");
		close.type = "button";
		close.className = "cstpn-otp-act";
		close.textContent = "关闭";
		close.addEventListener("click", () => ov.remove());

		foot.append(refresh, go, close);

		const update = () => {
			const found = findVerificationUri();
			if (found) {
				codeEl.textContent = found.code;
				codeEl.removeAttribute("data-empty");
				go.href = found.uri;
				// 点击码即复制
				codeEl.title = "点击复制";
				codeEl.onclick = () => {
					if (copyText(found.code)) {
						const old = codeEl.textContent;
						codeEl.textContent = "已复制";
						window.setTimeout(() => { codeEl.textContent = old; }, 900);
					}
				};
			} else {
				codeEl.textContent = "暂未取到验证码，请先在上方选择「扫码登录」发起一次授权";
				codeEl.setAttribute("data-empty", "1");
			}
		};

		refresh.addEventListener("click", update);

		card.append(title, sub, codeEl, foot);
		ov.appendChild(card);
		ov.addEventListener("click", e => { if (e.target === ov) ov.remove(); });
		document.body.appendChild(ov);

		update();
		// 弹窗期间轮询刷新（等待授权流程产生 code）
		panel = window.setInterval(update, 1000);
		const obs = new MutationObserver(() => { });
		obs.observe(ov, { childList: false });
		// 关闭时清定时器
		const origRemove = ov.remove.bind(ov);
		ov.remove = () => { window.clearInterval(panel); panel = null; obs.disconnect(); origRemove(); };
	}

	/** 在登录方式选择页插入按钮。 */
	function ensureButton() {
		// 只在「选择登录方式」这一步
		const stack = document.querySelector('.login-stack[data-step="choice"]');
		if (!stack) return;
		if (stack.querySelector(`[${MARK}]`)) return;

		// 找到「使用 CSTOA APIKEY 登录」或「使用 CSTOA 扫码登录」按钮
		const primary = stack.querySelector(".login-choice-primary");
		if (!primary) return;

		injectStyle();
		const btn = document.createElement("button");
		btn.type = "button";
		btn.className = "cstpn-otp-btn";
		btn.setAttribute(MARK, "");
		btn.textContent = "使用六位验证码";
		btn.addEventListener("click", e => {
			e.preventDefault();
			e.stopPropagation();
			openDialog();
		});

		// 插在主按钮后面
		primary.insertAdjacentElement("afterend", btn);
	}

	function tick() {
		try { ensureButton(); } catch { /* 静默 */ }
	}

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", tick, { once: true });
	} else tick();
	window.setInterval(tick, TICK);

	document.documentElement.setAttribute("data-cstpn-otp", "ready");
	window.__cstpnOtp = { openDialog, extractCode, findVerificationUri };
})();
