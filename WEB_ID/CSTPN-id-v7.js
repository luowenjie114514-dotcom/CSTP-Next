/**
 * CSTP Next · WEB_ID（v0.7 网页版）
 *
 * 会话 ID 显示与复制：
 *   - 悬停会话行：浮层显示 sessionID（title 兜底）
 *   - 右键菜单「复制会话 ID（Next）」
 *
 * v0.7 DOM（实测自 session-entry bundle）：
 *   会话行   .sidebar-session[data-session-id]
 *   行容器   .sidebar-session-row
 *   菜单容器 .session-menu-surface.session-menu
 *   菜单项   button.menu-row / a.menu-row
 *   分隔线   hr.menu-sep
 */
(() => {
	const ROW = ".sidebar-session[data-session-id]";
	const MENU = ".session-menu";
	const ITEM = '[role="menuitem"]';
	const TICK = 500;

	let lastRow = null;
	let tip = null;

	function injectStyle() {
		if (document.getElementById("cstpn-id-style")) return;
		const s = document.createElement("style");
		s.id = "cstpn-id-style";
		s.textContent = `
.cstpn-id-tip{position:fixed;z-index:2147000000;padding:6px 10px;border-radius:8px;background:rgba(24,29,34,.97);color:#f2f5f7;font-size:11px;font-family:ui-monospace,Menlo,Consolas,monospace;box-shadow:0 8px 20px rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.1);pointer-events:none;white-space:nowrap;letter-spacing:.2px}
`;
		document.head.appendChild(s);
	}

	function showTip(text, x, y) {
		injectStyle();
		if (!tip) {
			tip = document.createElement("div");
			tip.className = "cstpn-id-tip";
			document.body.appendChild(tip);
		}
		tip.textContent = `sessionID: ${text}`;
		tip.style.display = "";
		// 贴边收进视口
		requestAnimationFrame(() => {
			if (!tip) return;
			const w = tip.offsetWidth, h = tip.offsetHeight;
			tip.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, x))}px`;
			tip.style.top = `${Math.max(8, Math.min(window.innerHeight - h - 8, y + 18))}px`;
		});
	}

	function hideTip() {
		if (tip) tip.style.display = "none";
	}

	function decorate() {
		for (const row of document.querySelectorAll(ROW)) {
			const id = row.getAttribute("data-session-id");
			if (!id) continue;
			// 原生 title 兜底
			const cur = row.getAttribute("title") || "";
			if (!cur.includes("sessionID")) row.setAttribute("data-cstpn-sid", id);
		}
	}

	async function copyText(text) {
		try {
			await navigator.clipboard.writeText(text);
			return true;
		} catch {
			try {
				const ta = document.createElement("textarea");
				ta.value = text;
				ta.style.cssText = "position:fixed;left:-9999px";
				document.body.appendChild(ta);
				ta.select();
				const ok = document.execCommand("copy");
				ta.remove();
				return ok;
			} catch { return false; }
		}
	}

	function currentIds() {
		if (lastRow?.getAttribute?.("data-session-id")) return [lastRow.getAttribute("data-session-id")];
		const active = document.querySelector(`${ROW}[aria-current="page"]`);
		const a = active?.getAttribute("data-session-id");
		return a ? [a] : [];
	}

	function flash(msg) {
		const el = document.createElement("div");
		el.style.cssText = "position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:2147000001;padding:9px 15px;border-radius:10px;background:rgba(24,29,34,.97);color:#f2f5f7;font-size:13px;font-family:system-ui,sans-serif;box-shadow:0 10px 26px rgba(0,0,0,.42)";
		el.textContent = msg;
		document.body.appendChild(el);
		window.setTimeout(() => el.remove(), 2400);
	}

	function buildItem() {
		const btn = document.createElement("button");
		btn.type = "button";
		btn.className = "menu-row";
		btn.setAttribute("role", "menuitem");
		btn.setAttribute("data-cstpn-id-item", "");
		const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
		svg.setAttribute("width", "16");
		svg.setAttribute("height", "16");
		svg.setAttribute("viewBox", "0 0 24 24");
		svg.setAttribute("fill", "none");
		svg.setAttribute("stroke", "currentColor");
		svg.setAttribute("stroke-width", "2");
		svg.setAttribute("aria-hidden", "true");
		for (const d of ["M8 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2",
			"M16 4h2a2 2 0 0 1 2 2v3", "M9 9h6v6H9z"]) {
			const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
			p.setAttribute("d", d);
			svg.appendChild(p);
		}
		btn.appendChild(svg);
		const span = document.createElement("span");
		span.textContent = "复制会话 ID（Next）";
		btn.appendChild(span);
		btn.addEventListener("click", async e => {
			e.preventDefault();
			e.stopPropagation();
			const ids = currentIds();
			if (!ids.length) { flash("没有识别到会话"); return; }
			const ok = await copyText(ids.join("\n"));
			flash(ok ? `已复制 ${ids.length} 个会话 ID` : "复制失败，请手动选中");
		});
		return btn;
	}

	function ensureMenu() {
		const menu = document.querySelector(MENU);
		if (!menu) return;
		menu.querySelectorAll("[data-cstpn-id-item]").forEach(el => el.remove());
		// 管理态（只有删除）不插
		if ([...menu.querySelectorAll(ITEM)].length <= 1) return;
		const sep = menu.querySelector(".menu-sep");
		const item = buildItem();
		if (sep?.parentElement) sep.parentElement.insertBefore(item, sep);
		else menu.appendChild(item);
	}

	// 悬停显示 ID
	document.addEventListener("mouseover", e => {
		const row = e.target?.closest?.(ROW);
		if (!row) return;
		const id = row.getAttribute("data-session-id");
		if (!id) return;
		showTip(id, e.clientX, e.clientY);
	}, true);

	document.addEventListener("mousemove", e => {
		if (tip && tip.style.display !== "none") {
			const row = e.target?.closest?.(ROW);
			if (!row) hideTip();
		}
	}, true);

	document.addEventListener("mouseout", e => {
		if (e.target?.closest?.(ROW) && !e.relatedTarget?.closest?.(ROW)) hideTip();
	}, true);

	document.addEventListener("contextmenu", e => {
		try { lastRow = e.target?.closest?.(ROW) || null; } catch { lastRow = null; }
		hideTip();
	}, true);

	window.addEventListener("scroll", hideTip, true);

	function tick() {
		try {
			decorate();
			ensureMenu();
		} catch { /* 静默 */ }
	}

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", tick, { once: true });
	} else tick();
	window.setInterval(tick, TICK);

	document.documentElement.setAttribute("data-cstpn-id", "ready");
	window.__cstpnId = { currentIds, copyText };
})();
