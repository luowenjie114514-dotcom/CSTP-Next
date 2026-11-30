/**
 * CSTP Next · WEB_OTP（v0.7 网页版）
 *
 * 登录页加「使用六位验证码登录」入口，共两处：
 *   1. 登录方式选择页：「APIKEY 登录」按钮下方
 *   2. 二维码登录页：「改用 CSTOA APIKEY」按钮下方
 *
 * 背景（源码 + 实测确认）：
 *   CSTOA 走 RFC 8628 设备码流程。后端 /api/oauth/device_authorization 返回：
 *     user_code: "399378"
 *     verification_uri_complete: https://www.cstoa.top/#/oauth/device?code=399378
 *   但 crates/cst-kit/src/auth/oa.rs:169 把传给 GUI 的 user_code 写死为空串：
 *     user_code: String::new(),
 *   导致前端 oauth-panel 的「授权码：」后面永远是空的。
 *
 * 本补丁不改后端，从前端已渲染的授权链接里提取六位码并展示。
 * 不发起新请求、不拦截登录流程，失败静默。
 */
(() => {
	const TICK = 700;
	const MARK = "data-cstpn-otp";
	const LABEL = "使用六位验证码登录";

	let dlgTimer = null;

	function injectStyle() {
		if (document.getElementById("cstpn-otp-style")) return;
		const s = document.createElement("style");
		s.id = "cstpn-otp-style";
		s.textContent = `
.cstpn-otp-btn{display:flex;align-items:center;justify-content:center;gap:6px;box-sizing:border-box;width:100%;margin-top:8px;padding:9px 14px;border-radius:10px;border:1px solid rgba(127,127,127,.28);background:transparent;color:inherit;font-size:13px;font-family:inherit;line-height:1.3;cursor:pointer;opacity:.9;transition:opacity .15s ease,border-color .15s ease}
.cstpn-otp-btn:hover{opacity:1;border-color:rgba(138,180,248,.6)}
.cstpn-otp-overlay{position:fixed;inset:0;z-index:2147000000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.52);padding:20px}
.cstpn-otp-card{box-sizing:border-box;width:min(380px,100%);display:flex;flex-direction:column;gap:15px;padding:22px;border-radius:14px;background:#1c1f24;color:#e8ecef;box-shadow:0 18px 48px rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.1);font-family:inherit;text-align:center}
.cstpn-otp-title{margin:0;font-size:15px;font-weight:600}
.cstpn-otp-sub{margin:0;font-size:12px;opacity:.62;line-height:1.6}
.cstpn-otp-code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:var(--accent,#8ab4f8);padding:6px 0;user-select:all;cursor:pointer}
.cstpn-otp-code[data-empty="1"]{font-size:13px;letter-spacing:normal;opacity:.55;font-weight:400;line-height:1.7;cursor:default}
.cstpn-otp-foot{display:flex;justify-content:center;gap:10px;flex-wrap:wrap}
.cstpn-otp-act{padding:8px 16px;border-radius:9px;border:1px solid rgba(255,255,255,.18);background:transparent;color:inherit;font-size:13px;cursor:pointer;font-family:inherit;text-decoration:none;display:inline-flex;align-items:center}
.cstpn-otp-act[data-primary="1"]{background:var(--accent,#8ab4f8);border-color:transparent;color:#14181d;font-weight:600}
`;
		document.head.appendChild(s);
	}

	/** 从 verificationUri 提取六位码。 */
	function extractCode(uri) {
		if (typeof uri !== "string" || !uri) return "";
		const m = uri.match(/[?&#]code=(\d{4,8})/i);
		return m ? m[1] : "";
	}

	/** 从页面已渲染的授权链接里找验证码。 */
	function findCode() {
		const links = document.querySelectorAll('a[href*="oauth/device"], a[href*="code="]');
		for (const a of links) {
			const href = a.getAttribute("href") || "";
			const code = extractCode(href);
			if (code) return { code, uri: href };
		}
		return null;
	}

	function copyText(text) {
		try {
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
		refresh.textContent = "刷新";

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
			const found = findCode();
			if (found) {
				codeEl.textContent = found.code;
				codeEl.removeAttribute("data-empty");
				codeEl.title = "点击复制";
				go.href = found.uri;
				codeEl.onclick = () => {
					if (copyText(found.code)) {
						codeEl.textContent = "已复制";
						window.setTimeout(() => { codeEl.textContent = found.code; }, 900);
					}
				};
			} else {
				codeEl.textContent = "尚未生成验证码。请先点击上方「使用 CSTOA 扫码登录」发起授权，随后回到此处即可看到六位码。";
				codeEl.setAttribute("data-empty", "1");
				codeEl.title = "";
				codeEl.onclick = null;
			}
		};

		refresh.addEventListener("click", update);

		card.append(title, sub, codeEl, foot);
		ov.appendChild(card);

		const stop = () => {
			if (dlgTimer) { window.clearInterval(dlgTimer); dlgTimer = null; }
		};
		const origRemove = ov.remove.bind(ov);
		ov.remove = () => { stop(); origRemove(); };

		ov.addEventListener("click", e => { if (e.target === ov) ov.remove(); });
		document.body.appendChild(ov);

		update();
		dlgTimer = window.setInterval(update, 1000);
	}

	/** 造一个和原生同款式的按钮。 */
	function buildButton(classNames) {
		const btn = document.createElement("button");
		btn.type = "button";
		btn.className = classNames;
		btn.setAttribute(MARK, "");
		btn.textContent = LABEL;
		btn.addEventListener("click", e => {
			e.preventDefault();
			e.stopPropagation();
			openDialog();
		});
		return btn;
	}

	/** 登录方式选择页：插在「APIKEY 登录」后面。 */
	function ensureChoicePage() {
		const stack = document.querySelector('.login-stack[data-step="choice"]');
		if (!stack) return;
		const group = stack.querySelector(".login-stack-group");
		if (!group) return;
		if (group.querySelector(`[${MARK}]`)) return;

		// 定位文字为「APIKEY 登录」的按钮
		const btns = [...group.querySelectorAll("button.login-choice-btn")];
		const target = btns.find(b => (b.textContent || "").trim() === "APIKEY 登录")
			|| btns.find(b => (b.textContent || "").includes("APIKEY"));

		injectStyle();
		const btn = buildButton("tier-1-btn-outline login-choice-btn cstpn-otp-btn");
		if (target) target.insertAdjacentElement("afterend", btn);
		else group.appendChild(btn);
	}

	/** 二维码登录页：插在「改用 CSTOA APIKEY」后面。 */
	function ensureQrPage() {
		const action = [...document.querySelectorAll("button.login-action-btn")]
			.find(b => (b.textContent || "").includes("改用"));
		if (!action) return;
		if (action.parentElement?.querySelector(`[${MARK}]`)) return;

		injectStyle();
		const btn = buildButton("tier-1-btn-outline login-action-btn cstpn-otp-btn");
		action.insertAdjacentElement("afterend", btn);
	}

	function tick() {
		try {
			ensureChoicePage();
			ensureQrPage();
		} catch { /* 静默 */ }
	}

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", tick, { once: true });
	} else tick();
	window.setInterval(tick, TICK);

	document.documentElement.setAttribute("data-cstpn-otp", "ready");
	window.__cstpnOtp = { openDialog, extractCode, findCode };
})();
