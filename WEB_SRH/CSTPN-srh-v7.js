/**
 * CSTP Next · WEB_SRH（v0.7 网页版）
 *
 * 侧栏会话列表搜索：顶部输入框，按标题/ID 过滤会话行。
 *
 * v0.7 DOM（实测自 session-entry / sessions bundle）：
 *   会话行  .sidebar-session[data-session-id]
 *   标题    .sidebar-selection-text
 *   侧栏    .sidebar
 *
 * 注意：.chat-loaded 也带 data-session-id，必须限定在 .sidebar-session 内。
 */
(() => {
	const ROW = ".sidebar-session[data-session-id]";
	const SIDEBAR = ".sidebar";
	const TICK = 600;

	let box = null;
	let input = null;

	function injectStyle() {
		if (document.getElementById("cstpn-srh-style")) return;
		const s = document.createElement("style");
		s.id = "cstpn-srh-style";
		s.textContent = `
.cstpn-srh{display:flex;align-items:center;gap:6px;padding:6px 10px 2px}
.cstpn-srh input{flex:1;min-width:0;padding:5px 9px;border-radius:7px;border:1px solid rgba(127,127,127,.28);background:rgba(127,127,127,.1);color:inherit;font-size:12px;font-family:inherit;outline:none}
.cstpn-srh input:focus{border-color:var(--accent,#8ab4f8)}
.cstpn-srh input::placeholder{opacity:.5}
.cstpn-srh-clear{border:none;background:transparent;color:inherit;cursor:pointer;opacity:.6;font-size:14px;padding:2px 4px;border-radius:5px}
.cstpn-srh-clear:hover{opacity:1;background:rgba(127,127,127,.16)}
`;
		document.head.appendChild(s);
	}

	function rows() {
		return [...document.querySelectorAll(ROW)];
	}

	function apply() {
		const q = (input?.value || "").trim().toLowerCase();
		for (const row of rows()) {
			const text = (row.querySelector(".sidebar-selection-text")?.textContent || row.getAttribute("title") || "").toLowerCase();
			const id = (row.getAttribute("data-session-id") || "").toLowerCase();
			const ok = !q || text.includes(q) || id.includes(q);
			row.style.display = ok ? "" : "none";
			// 同时隐藏外层行容器，避免留白
			const wrap = row.closest(".sidebar-session-row");
			if (wrap) wrap.style.display = ok ? "" : "none";
		}
	}

	function ensureBox() {
		const sidebar = document.querySelector(SIDEBAR);
		if (!sidebar) return;
		if (box?.isConnected) return;

		injectStyle();
		box = document.createElement("div");
		box.className = "cstpn-srh";

		input = document.createElement("input");
		input.type = "search";
		input.placeholder = "搜索会话（Next）…";
		input.setAttribute("aria-label", "搜索会话");

		const clear = document.createElement("button");
		clear.type = "button";
		clear.className = "cstpn-srh-clear";
		clear.textContent = "×";
		clear.title = "清空搜索";
		clear.addEventListener("click", () => {
			input.value = "";
			apply();
			input.focus();
		});

		input.addEventListener("input", apply);
		input.addEventListener("keydown", e => {
			e.stopPropagation();
			if (e.key === "Escape") {
				input.value = "";
				apply();
				input.blur();
			}
		});

		box.append(input, clear);

		// 插到侧栏顶部区域之后
		const top = sidebar.querySelector(".sidebar-top");
		if (top?.parentElement === sidebar) sidebar.insertBefore(box, top.nextSibling);
		else sidebar.insertBefore(box, sidebar.firstChild);

		// Ctrl/Cmd+K 聚焦
		document.addEventListener("keydown", e => {
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
				if (document.activeElement?.closest("textarea,input,[contenteditable]")) return;
				e.preventDefault();
				input.focus();
				input.select();
			}
		}, true);
	}

	function tick() {
		try {
			ensureBox();
			if (input?.value) apply();
		} catch { /* 静默 */ }
	}

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", tick, { once: true });
	} else tick();
	window.setInterval(tick, TICK);

	document.documentElement.setAttribute("data-cstpn-srh", "ready");
	window.__cstpnSrh = { apply, getInput: () => input };
})();
