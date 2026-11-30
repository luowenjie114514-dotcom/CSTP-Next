/**
 * CSTP Next · WEB_TOOLS（v0.7 网页版）
 *
 * 会话页头「更多」菜单新增「工具调用（Next）」，弹出面板按轮次展示工具调度。
 *
 * v0.7 DOM 依据（实测自 chat-D2730x-R.js）：
 *   页头菜单容器 .chat-more-popover .tier-2-menu-list
 *   菜单项       .menu-row（含 <span>文字</span>）
 *   消息容器     .chat-message-surface
 *
 * 数据来源：GET /api/sessions/<id> 的 entries（与 v0.6.2 一致）
 */
(() => {
	const MENU_LIST = ".tier-2-menu-list";
	const SURFACE = ".chat-message-surface";
	const TICK = 500;

	let lastSessionId = "";

	function injectStyle() {
		if (document.getElementById("cstpn-tools-style")) return;
		const s = document.createElement("style");
		s.id = "cstpn-tools-style";
		s.textContent = `
.cstpn-tools-overlay{position:fixed;inset:0;z-index:2147000000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.52);padding:20px}
.cstpn-tools-overlay[hidden]{display:none}
.cstpn-tools-card{box-sizing:border-box;width:min(640px,100%);max-height:min(78vh,760px);display:flex;flex-direction:column;border-radius:14px;background:#1c1f24;color:#e8ecef;box-shadow:0 18px 48px rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.1);font-family:inherit;overflow:hidden}
.cstpn-tools-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:16px 18px 10px}
.cstpn-tools-title{margin:0;font-size:15px;font-weight:600}
.cstpn-tools-sub{margin:2px 0 0;font-size:12px;opacity:.6}
.cstpn-tools-close{border:none;background:transparent;color:inherit;font-size:20px;line-height:1;cursor:pointer;opacity:.7;padding:2px 6px;border-radius:6px}
.cstpn-tools-close:hover{opacity:1;background:rgba(255,255,255,.1)}
.cstpn-tools-body{overflow:auto;padding:4px 18px 18px}
.cstpn-tools-empty{padding:24px 0;text-align:center;font-size:13px;opacity:.6}
.cstpn-turn-sect{margin-top:14px}
.cstpn-turn-head{display:flex;align-items:baseline;gap:8px;font-size:12px;opacity:.66;margin-bottom:6px}
.cstpn-turn-idx{font-weight:600;opacity:.9}
.cstpn-tool{display:flex;gap:9px;padding:7px 10px;border-radius:8px;background:rgba(127,127,127,.1);margin-bottom:4px;font-size:12px;font-family:ui-monospace,Menlo,Consolas,monospace}
.cstpn-tool-name{flex:none;font-weight:600;color:var(--accent,#8ab4f8)}
.cstpn-tool-args{flex:1;min-width:0;opacity:.78;word-break:break-all}
.cstpn-tool-res{flex:none;opacity:.5;font-size:11px}
`;
		document.head.appendChild(s);
	}

	function sessionId() {
		const el = document.querySelector(".chat-loaded[data-session-id]");
		return el?.getAttribute("data-session-id") || "";
	}

	/** 从快照抽取每轮工具调用。 */
	function extractTurns(snapshot) {
		const entries = snapshot?.entries || [];
		const turns = [];
		let cur = null;
		for (const e of entries) {
			if (e?.type === "message" && e.message?.role === "user") {
				cur = { prompt: String(e.message.content ?? "").slice(0, 80), tools: [] };
				turns.push(cur);
			} else if (e?.type === "message" && e.message?.role === "assistant") {
				const content = e.message.content;
				const parts = Array.isArray(content) ? content : [];
				for (const p of parts) {
					if (p?.type === "toolCall" || p?.toolName) {
						if (!cur) { cur = { prompt: "（开头）", tools: [] }; turns.push(cur); }
						cur.tools.push({
							name: p.toolName || p.name || "tool",
							args: JSON.stringify(p.args || p.arguments || {}).slice(0, 160),
						});
					}
				}
			}
		}
		return turns.filter(t => t.tools.length);
	}

	async function openPanel() {
		injectStyle();
		const id = sessionId();
		document.querySelector("[data-cstpn-tools]")?.remove();

		const ov = document.createElement("div");
		ov.className = "cstpn-tools-overlay";
		ov.setAttribute("data-cstpn-tools", "overlay");

		const card = document.createElement("div");
		card.className = "cstpn-tools-card";

		const head = document.createElement("div");
		head.className = "cstpn-tools-head";
		const left = document.createElement("div");
		const h = document.createElement("h3");
		h.className = "cstpn-tools-title";
		h.textContent = "工具调用（Next）";
		const sub = document.createElement("p");
		sub.className = "cstpn-tools-sub";
		sub.textContent = "按轮次展示本会话的工具调度";
		left.append(h, sub);
		const close = document.createElement("button");
		close.type = "button";
		close.className = "cstpn-tools-close";
		close.textContent = "×";
		close.title = "关闭";
		close.addEventListener("click", () => ov.remove());
		head.append(left, close);

		const bd = document.createElement("div");
		bd.className = "cstpn-tools-body";
		const loading = document.createElement("div");
		loading.className = "cstpn-tools-empty";
		loading.textContent = "正在读取…";
		bd.appendChild(loading);

		card.append(head, bd);
		ov.appendChild(card);
		ov.addEventListener("click", e => { if (e.target === ov) ov.remove(); });
		document.body.appendChild(ov);

		if (!id) {
			loading.textContent = "未识别到当前会话";
			return;
		}

		try {
			const res = await fetch(`/api/sessions/${encodeURIComponent(id)}`, {
				credentials: "same-origin",
				headers: { Accept: "application/json" },
			});
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const snap = await res.json();
			const turns = extractTurns(snap);
			bd.textContent = "";
			if (!turns.length) {
				const e = document.createElement("div");
				e.className = "cstpn-tools-empty";
				e.textContent = "本会话没有工具调用记录";
				bd.appendChild(e);
				return;
			}
			turns.forEach((t, i) => {
				const sect = document.createElement("div");
				sect.className = "cstpn-turn-sect";
				const th = document.createElement("div");
				th.className = "cstpn-turn-head";
				const idx = document.createElement("span");
				idx.className = "cstpn-turn-idx";
				idx.textContent = `第 ${i + 1} 轮`;
				const pr = document.createElement("span");
				pr.textContent = t.prompt;
				th.append(idx, pr);
				sect.appendChild(th);
				t.tools.forEach(tool => {
					const row = document.createElement("div");
					row.className = "cstpn-tool";
					const n = document.createElement("span");
					n.className = "cstpn-tool-name";
					n.textContent = tool.name;
					const a = document.createElement("span");
					a.className = "cstpn-tool-args";
					a.textContent = tool.args;
					row.append(n, a);
					sect.appendChild(row);
				});
				bd.appendChild(sect);
			});
		} catch (err) {
			loading.textContent = `读取失败：${err.message}`;
		}
	}

	function buildItem() {
		const btn = document.createElement("button");
		btn.type = "button";
		btn.className = "menu-row";
		btn.setAttribute("data-cstpn-tools-item", "");
		const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
		svg.setAttribute("width", "16");
		svg.setAttribute("height", "16");
		svg.setAttribute("viewBox", "0 0 24 24");
		svg.setAttribute("fill", "none");
		svg.setAttribute("stroke", "currentColor");
		svg.setAttribute("stroke-width", "2");
		svg.setAttribute("aria-hidden", "true");
		const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
		p.setAttribute("d", "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z");
		svg.appendChild(p);
		btn.appendChild(svg);
		const span = document.createElement("span");
		span.textContent = "工具调用（Next）";
		btn.appendChild(span);
		btn.addEventListener("click", e => {
			e.preventDefault();
			e.stopPropagation();
			void openPanel();
		});
		return btn;
	}

	function ensureMenu() {
		const list = document.querySelector(MENU_LIST);
		if (!list) return;
		list.querySelectorAll("[data-cstpn-tools-item]").forEach(el => el.remove());
		// 插到「分享」之后（最后）
		list.appendChild(buildItem());
	}

	function tick() {
		try { ensureMenu(); } catch { /* 静默 */ }
	}

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", tick, { once: true });
	} else tick();
	window.setInterval(tick, TICK);

	document.documentElement.setAttribute("data-cstpn-tools", "ready");
	window.__cstpnTools = { openPanel, extractTurns };
})();
