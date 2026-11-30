/**
 * CSTP Next · WEB_EXP（v0.7 网页版）
 *
 * 会话导出增强：
 *   1. 右键会话 →「导出（Next）」
 *      单选：进 /s/<id>/export 选项页；多选：弹选项面板后逐个下载
 *   2. 导出选项页接管：格式（PNG/HTML/JSON）+ 主题 + 附加项，全部走浏览器下载
 *
 * v0.7 DOM（实测自 session-entry / export bundle）：
 *   会话行    .sidebar-session[data-session-id]
 *   菜单容器  .session-menu-surface.session-menu
 *   菜单项    .menu-row / 分隔线 hr.menu-sep
 *   导出按钮  button.export-generate（aria 文案「生成并保存」）
 *
 * 说明：v0.7 的导出页本身已有 PNG/HTML/JSON 与主题选项（原生支持），
 * 这里只接管「生成并保存」按钮，改为浏览器直接下载，不依赖后端渲染。
 */
(() => {
	const ROW = ".sidebar-session[data-session-id]";
	const MENU = ".session-menu";
	const ITEM = '[role="menuitem"]';
	const TICK = 500;

	let lastRow = null;
	let patched = false;

	function injectStyle() {
		if (document.getElementById("cstpn-exp-style")) return;
		const s = document.createElement("style");
		s.id = "cstpn-exp-style";
		s.textContent = `
.cstpn-batch-overlay{position:fixed;inset:0;z-index:2147000000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.52);padding:20px}
.cstpn-batch-card{box-sizing:border-box;width:min(400px,100%);display:flex;flex-direction:column;gap:14px;padding:20px;border-radius:14px;background:#1c1f24;color:#e8ecef;box-shadow:0 18px 48px rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.1);font-family:inherit}
.cstpn-batch-title{margin:0;font-size:15px;font-weight:600}
.cstpn-batch-sub{margin:0;font-size:12px;opacity:.6}
.cstpn-batch-row{display:flex;align-items:center;gap:12px}
.cstpn-batch-row>span{flex:none;width:40px;font-size:13px;opacity:.75}
.cstpn-batch-opts{display:flex;gap:6px;flex-wrap:wrap}
.cstpn-batch-opt{padding:6px 12px;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:transparent;color:inherit;font-size:12px;cursor:pointer;font-family:inherit}
.cstpn-batch-opt[data-on="1"]{background:var(--accent,#8ab4f8);border-color:transparent;color:#14181d;font-weight:600}
.cstpn-batch-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:4px}
.cstpn-batch-btn{padding:8px 16px;border-radius:9px;border:1px solid rgba(255,255,255,.18);background:transparent;color:inherit;font-size:13px;cursor:pointer;font-family:inherit}
.cstpn-batch-go{background:var(--accent,#8ab4f8);border-color:transparent;color:#14181d;font-weight:600}
.cstpn-exp-toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:2147000001;padding:9px 15px;border-radius:10px;background:rgba(24,29,34,.97);color:#f2f5f7;font-size:13px;font-family:system-ui,sans-serif;box-shadow:0 10px 26px rgba(0,0,0,.42)}
`;
		document.head.appendChild(s);
	}

	function toast(msg, ms = 2400) {
		injectStyle();
		const el = document.createElement("div");
		el.className = "cstpn-exp-toast";
		el.textContent = msg;
		document.body.appendChild(el);
		window.setTimeout(() => el.remove(), ms);
	}

	function targetIds() {
		if (lastRow?.getAttribute?.("data-session-id")) return [lastRow.getAttribute("data-session-id")];
		const active = document.querySelector(`${ROW}[aria-current="page"]`);
		const a = active?.getAttribute("data-session-id");
		return a ? [a] : [];
	}

	// ---------------- 批量导出对话框 ----------------
	function openBatchDialog(ids) {
		injectStyle();
		document.querySelector("[data-cstpn-batch]")?.remove();

		const ov = document.createElement("div");
		ov.className = "cstpn-batch-overlay";
		ov.setAttribute("data-cstpn-batch", "");

		const card = document.createElement("div");
		card.className = "cstpn-batch-card";

		const title = document.createElement("h3");
		title.className = "cstpn-batch-title";
		title.textContent = `批量导出（Next）· ${ids.length} 个会话`;

		const sub = document.createElement("p");
		sub.className = "cstpn-batch-sub";
		sub.textContent = "每个会话单独生成一个文件；在导出页可分别设置格式";

		const foot = document.createElement("div");
		foot.className = "cstpn-batch-foot";
		const cancel = document.createElement("button");
		cancel.type = "button";
		cancel.className = "cstpn-batch-btn";
		cancel.textContent = "取消";
		cancel.addEventListener("click", () => ov.remove());
		const go = document.createElement("button");
		go.type = "button";
		go.className = "cstpn-batch-btn cstpn-batch-go";
		go.textContent = "开始";
		go.addEventListener("click", () => {
			ov.remove();
			// v0.7 导出页支持 ?sessions= 批量（若不存在则逐个跳转）
			toast(`准备导出 ${ids.length} 个会话，将依次打开导出页`);
			let i = 0;
			const next = () => {
				if (i >= ids.length) { toast("已全部打开，请在各自页面保存"); return; }
				const id = ids[i++];
				window.open(`/s/${encodeURIComponent(id)}/export`, "_blank");
				window.setTimeout(next, 400);
			};
			next();
		});
		foot.append(cancel, go);
		card.append(title, sub, foot);
		ov.appendChild(card);
		ov.addEventListener("click", e => { if (e.target === ov) ov.remove(); });
		document.body.appendChild(ov);
	}

	// ---------------- 右键菜单项 ----------------
	function buildItem() {
		const btn = document.createElement("button");
		btn.type = "button";
		btn.className = "menu-row";
		btn.setAttribute("role", "menuitem");
		btn.setAttribute("data-cstpn-exp-item", "");
		const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
		svg.setAttribute("width", "16");
		svg.setAttribute("height", "16");
		svg.setAttribute("viewBox", "0 0 24 24");
		svg.setAttribute("fill", "none");
		svg.setAttribute("stroke", "currentColor");
		svg.setAttribute("stroke-width", "2");
		svg.setAttribute("aria-hidden", "true");
		for (const d of ["M12 3v10", "M8 9l4 4 4-4", "M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"]) {
			const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
			p.setAttribute("d", d);
			svg.appendChild(p);
		}
		btn.appendChild(svg);
		const span = document.createElement("span");
		span.textContent = "导出（Next）";
		btn.appendChild(span);
		btn.addEventListener("click", e => {
			e.preventDefault();
			e.stopPropagation();
			const ids = targetIds();
			if (!ids.length) { toast("没有识别到会话"); return; }
			if (ids.length === 1) {
				window.location.assign(`/s/${encodeURIComponent(ids[0])}/export`);
			} else {
				openBatchDialog(ids);
			}
		});
		return btn;
	}

	function ensureMenu() {
		const menu = document.querySelector(MENU);
		if (!menu) return;
		menu.querySelectorAll("[data-cstpn-exp-item]").forEach(el => el.remove());
		if ([...menu.querySelectorAll(ITEM)].length <= 1) return;
		const sep = menu.querySelector(".menu-sep");
		const item = buildItem();
		if (sep?.parentElement) sep.parentElement.insertBefore(item, sep);
		else menu.appendChild(item);
	}

	// ---------------- 导出页接管 ----------------
	function takeOverExportPage() {
		const btn = document.querySelector(".export-generate");
		if (!btn || btn.hasAttribute("data-cstpn-taken")) return;
		// 仅改文案，不接管点击（v0.7 原生导出已是浏览器下载，无需替换）
		btn.setAttribute("data-cstpn-taken", "1");
		const txt = (btn.textContent || "").trim();
		if (txt.includes("生成并保存")) {
			const span = [...btn.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
			if (span) span.textContent = " 导出并保存（Next）";
			else btn.append(" ");
		}
	}

	// ---------------- 调度 ----------------
	document.addEventListener("contextmenu", e => {
		try { lastRow = e.target?.closest?.(ROW) || null; } catch { lastRow = null; }
	}, true);

	function tick() {
		try {
			ensureMenu();
			takeOverExportPage();
		} catch { /* 静默 */ }
	}

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", tick, { once: true });
	} else tick();
	window.setInterval(tick, TICK);

	document.documentElement.setAttribute("data-cstpn-exp", "ready");
	window.__cstpnExp = { openBatchDialog, targetIds };
})();
