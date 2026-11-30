/**
 * CSTP Next · WEB_OTP（v0.7 网页版）
 *
 * 基于旧版 cstoa-open-auth.js 的视觉与交互。
 * 在 CSTOA 扫码卡片下方加「使用动态码登录（Next）」入口，
 * 点击打开 CSTOA 官方授权页 —— 用户在官方页输入 Authenticator 的 6 位动态码。
 *
 * 官方授权页地址来自页面已渲染的 deviceCode.verificationUri
 * （形如 https://www.cstoa.top/#/oauth/device?code=XXXXXX），不构造、不猜测。
 * 不拦截、不改写任何请求，失败静默。
 */
(() => {
	const MARK = "data-cstpn-otp";
	const QR_SELECTOR = '[data-method="cstoa"] .login-qr';

	function injectStyle() {
		if (document.getElementById("cstpn-otp-style")) return;
		const s = document.createElement("style");
		s.id = "cstpn-otp-style";
		s.textContent = `
.cstpn-otp-link{display:flex;align-items:center;justify-content:center;gap:6px;box-sizing:border-box;width:100%;margin-top:10px;padding:9px 14px;border-radius:10px;border:1px solid rgba(26,32,36,.18);background:transparent;color:inherit;font-size:13px;font-family:inherit;line-height:1.3;text-decoration:none;cursor:pointer;opacity:.9;transition:opacity .15s ease,border-color .15s ease}
.cstpn-otp-link:hover{opacity:1;border-color:rgba(26,32,36,.42)}
.cstpn-otp-link:active{opacity:.7}
.cstpn-otp-note{margin:6px 0 0;font-size:11px;line-height:1.5;text-align:center;opacity:.55}
`;
		document.head.appendChild(s);
	}

	/** 从页面已渲染的授权链接取官方授权页地址。 */
	function officialUrl() {
		const links = document.querySelectorAll('a[href]');
		for (const a of links) {
			const h = a.getAttribute("href") || "";
			if (/oauth\/device\?code=\d{4,8}/i.test(h)) return h;
		}
		return "";
	}

	function ensure() {
		injectStyle();
		const qr = document.querySelector(QR_SELECTOR);
		if (!qr || qr.querySelector(`:scope > [${MARK}]`)) return;

		const box = document.createElement("div");
		box.setAttribute(MARK, "");

		const link = document.createElement("a");
		link.className = "cstpn-otp-link";
		link.setAttribute("role", "button");
		link.setAttribute("href", "#");
		link.title = "在 CSTOA 官方页面输入二次验证应用的 6 位动态码";
		link.textContent = "使用动态码登录（Next）";
		link.addEventListener("click", (e) => {
			e.preventDefault();
			e.stopPropagation();
			const url = officialUrl();
			if (url) window.open(url, "_blank", "noopener,noreferrer");
		});

		const note = document.createElement("p");
		note.className = "cstpn-otp-note";
		note.textContent = "在 CSTOA 官方页面输入二次验证应用的 6 位动态码";

		box.append(link, note);
		qr.appendChild(box);
	}

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", ensure, { once: true });
	} else ensure();
	window.setInterval(ensure, 800);

	document.documentElement.setAttribute("data-cstpn-otp", "ready");
	window.__cstpnOtp = { officialUrl };
})();
