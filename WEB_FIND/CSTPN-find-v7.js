/**
 * CSTP Next · WEB_FIND（v0.7 网页版）
 *
 * 会话内搜索：页头三点菜单左侧加搜索按钮，点击弹出搜索条，高亮命中并逐个跳转。
 *
 * v0.7 DOM（实测自 chat-D2730x-R.js）：
 *   页头       header.chat-header
 *   菜单按钮   button.chat-menu-trigger（aria-label="消息菜单"）
 *   消息容器   .chat-loaded
 *   对话区     .conversation
 *   轮次       .conversation > .turn
 */
(() => {
	const HEADER = ".chat-header";
	const TRIGGER = ".chat-menu-trigger";
	const CONV = ".conversation";
	const TICK = 500;

	let bar = null;
	let hits = [];
	let idx = -1;

	function injectStyle() {
		if (document.getElementById("cstpn-find-style")) return;
		const s = document.createElement("style");
		s.id = "cstpn-find-style";
		s.textContent = `
.cstpn-find-btn{display:inline-flex;align-items:center;justify-content:center}
.cstpn-findbar{position:fixed;top:14px;right:18px;z-index:2147000000;display:flex;align-items:center;gap:6px;padding:8px 10px;border-radius:11px;background:rgba(24,29,34,.97);color:#f2f5f7;font-size:13px;font-family:inherit;box-shadow:0 12px 30px rgba(0,0,0,.44);border:1px solid rgba(255,255,255,.12)}
.cstpn-findbar input{width:210px;padding:5px 9px;border-radius:7px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.08);color:inherit;font:inherit;font-size:13px;outline:none}
.cstpn-findbar input:focus{border-color:rgba(138,180,248,.7)}
.cstpn-findbar .cnt{min-width:52px;text-align:center;opacity:.75;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px}
.cstpn-findbar button{border:none;background:transparent;color:inherit;cursor:pointer;opacity:.75;font-size:14px;padding:2px 6px;border-radius:6px}
.cstpn-findbar button:hover{opacity:1;background:rgba(255,255,255,.1)}
.cstpn-hl{background:rgba(255,196,64,.45);color:inherit;border-radius:2px}
.cstpn-hl[data-active="1"]{background:rgba(255,150,40,.85);color:#14181d}
`;
		document.head.appendChild(s);
	}

	function clearHl() {
		for (const el of document.querySelectorAll(".cstpn-hl")) {
			const p = el.parentNode;
			if (!p) continue;
			p.replaceChild(document.createTextNode(el.textContent), el);
			p.normalize();
		}
		hits = [];
		idx = -1;
	}

	function highlight(root, q) {
		const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
			acceptNode(node) {
				if (!node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
				if (node.parentElement?.closest("script,style,.cstpn-findbar")) return NodeFilter.FILTER_REJECT;
				return NodeFilter.FILTER_ACCEPT;
			},
		});
		const targets = [];
		while (walker.nextNode()) targets.push(walker.currentNode);

		const needle = q.toLowerCase();
		for (const node of targets) {
			const text = node.nodeValue;
			const lower = text.toLowerCase();
			let pos = lower.indexOf(needle);
			if (pos < 0) continue;
			const frag = document.createDocumentFragment();
			let last = 0;
			while (pos >= 0) {
				frag.appendChild(document.createTextNode(text.slice(last, pos)));
				const mark = document.createElement("span");
				mark.className = "cstpn-hl";
				mark.textContent = text.slice(pos, pos + needle.length);
				frag.appendChild(mark);
				last = pos + needle.length;
				pos = lower.indexOf(needle, last);
			}
			frag.appendChild(document.createTextNode(text.slice(last)));
			node.parentNode.replaceChild(frag, node);
		}
		return [...root.querySelectorAll(".cstpn-hl")];
	}

	function updateCnt() {
		const c = bar?.querySelector(".cnt");
		if (c) c.textContent = hits.length ? `${idx + 1}/${hits.length}` : "0/0";
	}

	function jump(dir) {
		if (!hits.length) return;
		if (hits[idx]) hits[idx].removeAttribute("data-active");
		idx = (idx + dir + hits.length) % hits.length;
		const el = hits[idx];
		el.setAttribute("data-active", "1");
		el.scrollIntoView({ behavior: "smooth", block: "center" });
		updateCnt();
	}

	function openBar() {
		injectStyle();
		if (bar?.isConnected) {
			bar.querySelector("input").focus();
			return;
		}
		bar = document.createElement("div");
		bar.className = "cstpn-findbar";

		const input = document.createElement("input");
		input.placeholder = "在会话中搜索（Next）…";
		input.setAttribute("aria-label", "会话内搜索");

		const cnt = document.createElement("span");
		cnt.className = "cnt";
		cnt.textContent = "0/0";

		const prev = document.createElement("button");
		prev.textContent = "↑";
		prev.title = "上一个";
		prev.addEventListener("click", () => jump(-1));

		const next = document.createElement("button");
		next.textContent = "↓";
		next.title = "下一个";
		next.addEventListener("click", () => jump(1));

		const close = document.createElement("button");
		close.textContent = "×";
		close.title = "关闭 (Esc)";
		close.addEventListener("click", closeBar);

		bar.append(input, cnt, prev, next, close);
		document.body.appendChild(bar);
		input.focus();

		let timer = null;
		input.addEventListener("input", () => {
			window.clearTimeout(timer);
			timer = window.setTimeout(() => {
				clearHl();
				const q = input.value.trim();
				if (!q) { updateCnt(); return; }
				const conv = document.querySelector(CONV);
				if (!conv) return;
				hits = highlight(conv, q);
				idx = -1;
				if (hits.length) jump(1); else updateCnt();
			}, 200);
		});
		input.addEventListener("keydown", e => {
			e.stopPropagation();
			if (e.key === "Enter") { e.preventDefault(); jump(e.shiftKey ? -1 : 1); }
			else if (e.key === "Escape") closeBar();
		});
	}

	function closeBar() {
		clearHl();
		bar?.remove();
		bar = null;
	}

	function ensureButton() {
		const header = document.querySelector(HEADER);
		if (!header) return;
		if (header.querySelector("[data-cstpn-find]")) return;
		const trigger = header.querySelector(TRIGGER);
		if (!trigger) return;

		injectStyle();
		const btn = document.createElement("button");
		btn.type = "button";
		btn.className = "btn-icon sm-28 chat-menu-trigger cstpn-find-btn";
		btn.setAttribute("data-cstpn-find", "");
		btn.setAttribute("aria-label", "会话内搜索");
		btn.title = "会话内搜索（Next）";
		const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
		svg.setAttribute("width", "16");
		svg.setAttribute("height", "16");
		svg.setAttribute("viewBox", "0 0 24 24");
		svg.setAttribute("fill", "none");
		svg.setAttribute("stroke", "currentColor");
		svg.setAttribute("stroke-width", "2");
		svg.setAttribute("aria-hidden", "true");
		const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
		c.setAttribute("cx", "11");
		c.setAttribute("cy", "11");
		c.setAttribute("r", "7");
		const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
		p.setAttribute("d", "m20 20-3.5-3.5");
		svg.append(c, p);
		btn.appendChild(svg);
		btn.addEventListener("click", e => {
			e.preventDefault();
			e.stopPropagation();
			openBar();
		});
		trigger.parentElement.insertBefore(btn, trigger);
	}

	function tick() {
		try { ensureButton(); } catch { /* 静默 */ }
	}

	document.addEventListener("keydown", e => {
		if (e.key === "Escape" && bar?.isConnected) closeBar();
	}, true);

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", tick, { once: true });
	} else tick();
	window.setInterval(tick, TICK);

	document.documentElement.setAttribute("data-cstpn-find", "ready");
	window.__cstpnFind = { openBar, closeBar };
})();
