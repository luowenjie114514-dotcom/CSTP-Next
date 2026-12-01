/**
 * CSTP Next · WEB_OTP（v0.7 网页版）
 *
 * 基于旧版 totp-login.js 的视觉与交互。
 * 在 CSTOA 扫码卡片下方加「使用动态码登录（Next）」链接，
 * 点击在卡片内嵌展开一个登录表单（不弹小窗）：
 *   学号 / 用户名 + CSTOA 密码 + Authenticator 6 位动态码
 *
 * 提交走 POST /api/auth/cstoa/totp，凭据只存在于本次请求体，页面不持久化。
 */
(() => {
	const MARK = "data-cstpn-otp";
	const ENDPOINT = "/api/auth/cstoa/totp";
	const QR_SELECTOR = '[data-method="cstoa"] .login-qr';

	function injectStyle() {
		if (document.getElementById("cstpn-otp-style")) return;
		const s = document.createElement("style");
		s.id = "cstpn-otp-style";
		s.textContent = `
.cstpn-otp-link{display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:100%;margin-top:8px;padding:9px 14px;border-radius:10px;border:1px solid rgba(26,32,36,.18);background:transparent;color:inherit;font-size:13px;font-family:inherit;line-height:1.3;text-decoration:none;cursor:pointer;opacity:.9;transition:opacity .15s,border-color .15s}
.cstpn-otp-link:hover{opacity:1;border-color:rgba(26,32,36,.42)}
.cstpn-otp-panel{display:flex;flex-direction:column;gap:10px;width:100%;margin-top:10px;padding:14px;border-radius:12px;border:1px solid var(--chat-input-border,#d5dee3);background:var(--login-card,#fff);color:var(--chat-ink,#1a2024);box-shadow:0 10px 28px rgba(26,32,36,.12)}
.cstpn-otp-hint{margin:0;font-size:12px;line-height:1.6;opacity:.72}
.cstpn-otp-field{display:flex;flex-direction:column;gap:5px;font-size:12px;opacity:.9}
.cstpn-otp-input{box-sizing:border-box;width:100%;height:38px;padding:0 10px;border-radius:9px;border:1px solid var(--chat-input-border,#d5dee3);background:var(--login-input-bg,#fff);color:inherit;font-size:13px;font-family:inherit;outline:none}
.cstpn-otp-input:focus{border-color:var(--app-send,#1a2024)}
.cstpn-otp-code{letter-spacing:.35em;font-variant-numeric:tabular-nums}
.cstpn-otp-error{margin:0;font-size:12px;line-height:1.5;color:#bf091b}
.cstpn-otp-submit{height:40px;border:none;border-radius:9px;background:var(--app-send,#1a2024);color:var(--app-send-icon,#fff);font-size:13px;font-family:inherit;cursor:pointer}
.cstpn-otp-submit[disabled]{opacity:.6;cursor:default}
`;
		document.head.appendChild(s);
	}

	let panel = null;
	let busy = false;

	function close() {
		if (panel) panel.remove();
		panel = null;
	}

	function build(qr) {
		injectStyle();
		panel = document.createElement("div");
		panel.className = "cstpn-otp-panel";
		panel.setAttribute(MARK, "panel");
		panel.innerHTML = `
<p class="cstpn-otp-hint">输入学号、密码与 Authenticator 上的 6 位动态码。凭据只在本机内存中使用，不写入任何文件。</p>
<form class="cstpn-otp-form" novalidate>
  <label class="cstpn-otp-field">学号 / 用户名
    <input class="cstpn-otp-input" name="id" autocomplete="username" spellcheck="false" required />
  </label>
  <label class="cstpn-otp-field">CSTOA 密码
    <input class="cstpn-otp-input" name="password" type="password" autocomplete="current-password" required />
  </label>
  <label class="cstpn-otp-field">Authenticator 6 位动态码
    <input class="cstpn-otp-input cstpn-otp-code" name="totpCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" required />
  </label>
  <p class="cstpn-otp-error" role="alert" hidden></p>
  <button type="submit" class="cstpn-otp-submit">使用动态码登录（Next）</button>
</form>`;
		qr.appendChild(panel);
		panel.querySelector("form").addEventListener("submit", submit);
		window.setTimeout(() => panel?.querySelector('[name="id"]')?.focus(), 30);
	}

	async function submit(event) {
		event.preventDefault();
		if (busy || !panel) return;
		const f = panel.querySelector("form");
		const id = f.elements.id.value.trim();
		const password = f.elements.password.value;
		const totpCode = f.elements.totpCode.value.trim();
		const errorEl = panel.querySelector(".cstpn-otp-error");
		const button = panel.querySelector(".cstpn-otp-submit");
		const fail = (msg) => { errorEl.textContent = msg; errorEl.hidden = false; };

		if (!id) return fail("请输入学号或用户名");
		if (!password) return fail("请输入 CSTOA 密码");
		if (!/^\d{6}$/.test(totpCode)) return fail("动态验证码为 6 位数字");

		busy = true;
		button.disabled = true;
		button.textContent = "正在登录…";
		errorEl.hidden = true;
		try {
			const response = await fetch(ENDPOINT, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"X-CST-Web-Request": "1",
					"Idempotency-Key": crypto.randomUUID(),
				},
				body: JSON.stringify({ id, password, totpCode }),
			});
			const result = await response.json().catch(() => null);
			if (!response.ok) throw new Error(result?.error?.message || `登录未完成（HTTP ${response.status}）`);
			location.assign("/");
		} catch (error) {
			fail(error instanceof Error && error.message ? error.message : "登录未完成，请重试。");
		} finally {
			busy = false;
			button.disabled = false;
			button.textContent = "使用动态码登录（Next）";
		}
	}

	function ensure() {
		injectStyle();
		const qr = document.querySelector(QR_SELECTOR);
		if (!qr) {
			if (panel) close();
			return;
		}
		const entry = qr.querySelector(`:scope > [${MARK}="entry"]`);
		if (!entry) {
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = "cstpn-otp-link";
			btn.setAttribute(MARK, "entry");
			btn.textContent = "使用动态码登录（Next）";
			btn.title = "输入学号、密码与 Authenticator 动态码";
			btn.addEventListener("click", () => {
				if (panel) close(); else build(qr);
			});
			qr.appendChild(btn);
		}
	}

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", ensure, { once: true });
	} else ensure();
	window.setInterval(ensure, 800);

	document.documentElement.setAttribute("data-cstpn-otp", "ready");
	window.__cstpnOtp = { close };
})();
