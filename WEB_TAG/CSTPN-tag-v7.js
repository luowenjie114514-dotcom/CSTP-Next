/**
 * CSTP Next · WEB_TAG（v0.7 网页版）
 *
 * 会话标签分类：右键菜单「设置标签（Next）」+ 行内徽章 + 顶部筛选栏。
 *
 * v0.7 DOM 依据（实测自 session-entry / session-menu bundle）：
 *   会话行   .sidebar-session-row > .sidebar-session-visual > .sidebar-selection-text
 *   行 ID    .sidebar-session[data-session-id]
 *   菜单容器 .session-menu-surface.session-menu  (role="menu")
 *   菜单项   button.menu-row                    (role="menuitem")
 *   危险项   button.menu-row.danger
 *   分隔线   hr.menu-sep
 *
 * 约束：不删除 React 节点；自带菜单项用 data-cstpn 标记并在每轮重建。
 */
(() => {
	const ROW = ".sidebar-session[data-session-id]";
	const MENU = ".session-menu";
	const ITEM = '[role="menuitem"]';
	const TAG_KEY = "cstpn-v7-tags";
	const TAGS_KEY = "cstpn-v7-taglist";
	const FILTER_KEY = "cstpn-v7-filter";
	const TICK = 400;

	let lastRow = null;
	let filterBar = null;

	function injectStyle() {
		if (document.getElementById("cstpn-tag-style")) return;
		const s = document.createElement("style");
		s.id = "cstpn-tag-style";
		s.textContent = `
.cstpn-tag-badge{display:inline-flex;gap:3px;margin-left:6px;vertical-align:middle}
.cstpn-tag-chip{padding:1px 5px;border-radius:4px;background:rgba(138,180,248,.22);color:var(--accent,#8ab4f8);font-size:10px;line-height:1.4;white-space:nowrap}
.cstpn-tag-more{padding:1px 4px;border-radius:4px;background:rgba(127,127,127,.22);font-size:10px;opacity:.7}
.cstpn-tagbar{display:flex;flex-wrap:wrap;gap:4px;padding:6px 10px 8px}
.cstpn-tagbar-item{padding:2px 8px;border-radius:10px;border:1px solid rgba(127,127,127,.3);background:transparent;color:inherit;font-size:11px;cursor:pointer;font-family:inherit;opacity:.72}
.cstpn-tagbar-item[data-on="1"]{background:var(--accent,#8ab4f8);border-color:transparent;color:#14181d;opacity:1;font-weight:600}
.cstpn-tagdlg-overlay{position:fixed;inset:0;z-index:2147000000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.52);padding:20px}
.cstpn-tagdlg-card{box-sizing:border-box;width:min(360px,100%);display:flex;flex-direction:column;gap:12px;padding:18px;border-radius:14px;background:#1c1f24;color:#e8ecef;box-shadow:0 18px 48px rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.1);font-family:inherit}
.cstpn-tagdlg-title{margin:0;font-size:15px;font-weight:600}
.cstpn-tagdlg-sub{margin:0;font-size:12px;opacity:.6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cstpn-tagdlg-input{padding:7px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:inherit;font-size:13px;font-family:inherit;outline:none}
.cstpn-tagdlg-input:focus{border-color:rgba(138,180,248,.7)}
.cstpn-tagdlg-list{display:flex;flex-wrap:wrap;gap:5px;min-height:26px}
.cstpn-tagdlg-chip{padding:3px 9px;border-radius:8px;border:none;background:rgba(138,180,248,.22);color:var(--accent,#8ab4f8);font-size:12px;cursor:pointer;font-family:inherit}
.cstpn-tagdlg-empty{font-size:12px;opacity:.45}
.cstpn-tagdlg-foot{display:flex;justify-content:flex-end;gap:8px}
.cstpn-tagdlg-btn{padding:7px 15px;border-radius:9px;border:1px solid rgba(255,255,255,.16);background:transparent;color:inherit;font-size:13px;cursor:pointer;font-family:inherit}
.cstpn-tagdlg-save{background:var(--accent,#8ab4f8);border-color:transparent;color:#14181d;font-weight:600}
`;
		document.head.appendChild(s);
	}

	// ---------------- 存储 ----------------
	function tagMap() {
		try { return JSON.parse(localStorage.getItem(TAG_KEY) || "{}") || {}; } catch { return {}; }
	}
	function allTags() {
		try { return JSON.parse(localStorage.getItem(TAGS_KEY) || "[]") || []; } catch { return []; }
	}
	function tagsOf(id) {
		const m = tagMap();
		return Array.isArray(m[id]) ? m[id] : [];
	}
	function setTags(id, list) {
		const m = tagMap();
		const clean = [...new Set((list || []).map(t => String(t).trim()).filter(Boolean))];
		if (clean.length) m[id] = clean; else delete m[id];
		localStorage.setItem(TAG_KEY, JSON.stringify(m));
		const all = new Set();
		Object.values(m).forEach(v => (v || []).forEach(t => all.add(t)));
		localStorage.setItem(TAGS_KEY, JSON.stringify([...all]));
		applyTags();
		applyFilter();
		renderBar();
	}
	function currentFilter() { return localStorage.getItem(FILTER_KEY) || ""; }
	function setFilter(t) {
		if (t) localStorage.setItem(FILTER_KEY, t); else localStorage.removeItem(FILTER_KEY);
		applyFilter();
		renderBar();
	}

	// ---------------- 行内徽章 ----------------
	function applyTags() {
		const rows = [...document.querySelectorAll(ROW)];
		const map = tagMap();
		for (const row of rows) {
			const id = row.getAttribute("data-session-id");
			const list = Array.isArray(map[id]) ? map[id] : [];
			const host = row.querySelector(".sidebar-selection-text") || row;
			row.querySelectorAll(".cstpn-tag-badge").forEach(el => el.remove());
			if (!list.length) continue;
			const wrap = document.createElement("span");
			wrap.className = "cstpn-tag-badge";
			list.slice(0, 3).forEach(t => {
				const c = document.createElement("span");
				c.className = "cstpn-tag-chip";
				c.textContent = t;
				wrap.appendChild(c);
			});
			if (list.length > 3) {
				const m = document.createElement("span");
				m.className = "cstpn-tag-more";
				m.textContent = `+${list.length - 3}`;
				wrap.appendChild(m);
			}
			host.appendChild(wrap);
		}
	}

	function applyFilter() {
		const f = currentFilter();
		for (const row of document.querySelectorAll(ROW)) {
			const id = row.getAttribute("data-session-id");
			const ok = !f || tagsOf(id).includes(f);
			row.style.display = ok ? "" : "none";
		}
	}

	// ---------------- 筛选栏 ----------------
	function renderBar() {
		const tags = allTags();
		const cur = currentFilter();
		if (!tags.length) {
			filterBar?.remove();
			filterBar = null;
			return;
		}
		const firstRow = document.querySelector(ROW);
		if (!firstRow) return;
		// 会话行 → visual → row → 分组容器
		const group = firstRow.closest(".sidebar-session-row")?.parentElement || firstRow.parentElement;
		if (!group) return;
		const root = group.parentElement || group;

		if (!filterBar?.isConnected) {
			injectStyle();
			filterBar = document.createElement("div");
			filterBar.className = "cstpn-tagbar";
			root.insertBefore(filterBar, group);
		} else if (filterBar.parentElement !== root) {
			root.insertBefore(filterBar, group);
		}

		filterBar.textContent = "";
		const mk = (label, val, on) => {
			const b = document.createElement("button");
			b.type = "button";
			b.className = "cstpn-tagbar-item";
			b.textContent = label;
			if (on) b.setAttribute("data-on", "1");
			b.addEventListener("click", () => setFilter(val));
			filterBar.appendChild(b);
		};
		mk("全部", "", !cur);
		tags.forEach(t => mk(t, t === cur ? "" : t, t === cur));
	}

	// ---------------- 标签对话框 ----------------
	function openDialog(row) {
		const id = row?.getAttribute?.("data-session-id");
		if (!id) return;
		document.querySelector("[data-cstpn-tagdlg]")?.remove();
		injectStyle();

		const ov = document.createElement("div");
		ov.className = "cstpn-tagdlg-overlay";
		ov.setAttribute("data-cstpn-tagdlg", "");

		const card = document.createElement("div");
		card.className = "cstpn-tagdlg-card";

		const h = document.createElement("h3");
		h.className = "cstpn-tagdlg-title";
		h.textContent = "标签（Next）";

		const sub = document.createElement("p");
		sub.className = "cstpn-tagdlg-sub";
		sub.textContent = row.getAttribute("title") || "";

		const input = document.createElement("input");
		input.className = "cstpn-tagdlg-input";
		input.placeholder = "输入标签后回车";
		input.setAttribute("aria-label", "标签名");

		const list = document.createElement("div");
		list.className = "cstpn-tagdlg-list";
		const cur = new Set(tagsOf(id));

		const refresh = () => {
			list.textContent = "";
			if (!cur.size) {
				const e = document.createElement("span");
				e.className = "cstpn-tagdlg-empty";
				e.textContent = "暂无标签";
				list.appendChild(e);
				return;
			}
			cur.forEach(t => {
				const b = document.createElement("button");
				b.type = "button";
				b.className = "cstpn-tagdlg-chip";
				b.textContent = t + " ×";
				b.title = "点击移除";
				b.addEventListener("click", () => { cur.delete(t); refresh(); });
				list.appendChild(b);
			});
		};
		refresh();

		input.addEventListener("keydown", e => {
			e.stopPropagation();
			if (e.key === "Enter") {
				e.preventDefault();
				const v = input.value.trim();
				if (v) { cur.add(v); input.value = ""; refresh(); }
			} else if (e.key === "Escape") ov.remove();
		});

		const foot = document.createElement("div");
		foot.className = "cstpn-tagdlg-foot";
		const cancel = document.createElement("button");
		cancel.type = "button";
		cancel.className = "cstpn-tagdlg-btn";
		cancel.textContent = "取消";
		cancel.addEventListener("click", () => ov.remove());
		const save = document.createElement("button");
		save.type = "button";
		save.className = "cstpn-tagdlg-btn cstpn-tagdlg-save";
		save.textContent = "保存";
		save.addEventListener("click", () => { setTags(id, [...cur]); ov.remove(); });

		foot.append(cancel, save);
		card.append(h, sub, input, list, foot);
		ov.appendChild(card);
		ov.addEventListener("click", e => { if (e.target === ov) ov.remove(); });
		document.body.appendChild(ov);
		input.focus();
	}

	// ---------------- 菜单项注入 ----------------
	function buildItem() {
		const btn = document.createElement("button");
		btn.type = "button";
		btn.className = "menu-row";
		btn.setAttribute("role", "menuitem");
		btn.setAttribute("data-cstpn-tag-item", "");
		const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
		svg.setAttribute("width", "16");
		svg.setAttribute("height", "16");
		svg.setAttribute("viewBox", "0 0 24 24");
		svg.setAttribute("fill", "none");
		svg.setAttribute("stroke", "currentColor");
		svg.setAttribute("stroke-width", "2");
		svg.setAttribute("aria-hidden", "true");
		const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
		p.setAttribute("d", "M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82ZM7 7h.01");
		svg.appendChild(p);
		btn.appendChild(svg);
		const span = document.createElement("span");
		span.textContent = "设置标签（Next）";
		btn.appendChild(span);
		btn.addEventListener("click", e => {
			e.preventDefault();
			e.stopPropagation();
			const row = lastRow || document.querySelector(`${ROW}[aria-current="page"]`);
			openDialog(row);
		});
		return btn;
	}

	function ensureMenu() {
		const menu = document.querySelector(MENU);
		if (!menu) return;
		// 每轮重建：右键目标会变，绑死会失效
		menu.querySelectorAll("[data-cstpn-tag-item]").forEach(el => el.remove());
		// 只在非管理态显示（管理态只有删除）
		if (menu.querySelector(".menu-row.danger") && [...menu.querySelectorAll(ITEM)].length <= 1) return;
		const sep = menu.querySelector(".menu-sep");
		const item = buildItem();
		if (sep?.parentElement) sep.parentElement.insertBefore(item, sep);
		else menu.appendChild(item);
	}

	// ---------------- 调度 ----------------
	document.addEventListener("contextmenu", e => {
		try { lastRow = e.target?.closest?.(ROW) || null; } catch { lastRow = null; }
	}, true);

	function tick() {
		try {
			ensureMenu();
			applyTags();
			applyFilter();
			renderBar();
		} catch { /* 静默 */ }
	}

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", tick, { once: true });
	} else tick();
	window.setInterval(tick, TICK);

	document.documentElement.setAttribute("data-cstpn-tag", "ready");
	window.__cstpnTag = { setTags, tagsOf, allTags, setFilter, openDialog };
})();
