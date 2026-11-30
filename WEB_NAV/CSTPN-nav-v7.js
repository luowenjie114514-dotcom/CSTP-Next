/**
 * CSTP Next · WEB_NAV（v0.7 网页版）
 *
 * 会话右侧轮次导航条：细刻度、右对齐、可点击跳转。
 *
 * v0.7 DOM 依据（实测自 chat-D2730x-R.js）：
 *   消息容器 .chat-message-surface（非滚动容器）
 *   滚动容器 .conversation（overflow:hidden auto）
 *   轮次     .conversation > .turn
 *
 * 与 v0.6.2 版一致的行为契约：
 *   - 挂载在 .chat-message-surface（不是 .conversation，否则会随滚动消失）
 *   - 刻度 20/30/44px，高度 2~3px，右对齐
 *   - 每格 6~14px，轮次多时压缩
 */
(() => {
	const SURFACE = ".chat-message-surface";
	const SCROLLER = ".conversation";
	const TURN = ".turn";
	const TICK = 500;

	let nav = null;
	let marks = [];
	let curIndex = 0;

	function injectStyle() {
		if (document.getElementById("cstpn-nav-style")) return;
		const s = document.createElement("style");
		s.id = "cstpn-nav-style";
		s.textContent = `
.cstpn-nav{position:absolute;top:50%;right:6px;transform:translateY(-50%);width:50px;z-index:30;display:flex;flex-direction:column;align-items:flex-end;justify-content:center;gap:0;padding:12px 0;pointer-events:auto;max-height:86%}
.cstpn-nav::before{content:"";position:absolute;right:2px;top:10px;bottom:10px;width:1px;background:rgba(127,127,127,.13)}
.cstpn-nav-mark{position:relative;flex:none;width:50px;border:none;background:transparent;padding:0;cursor:pointer;display:flex;align-items:center;justify-content:flex-end;min-height:7px}
.cstpn-nav-mark::after{content:"";width:20px;height:2px;border-radius:1px;background:rgba(127,127,127,.34);transition:background .12s ease,width .12s ease,opacity .12s ease}
.cstpn-nav-mark[data-tier="recent"]::after{background:rgba(127,127,127,.66);width:30px}
.cstpn-nav-mark[data-tier="current"]::after{background:var(--accent,#8ab4f8);width:44px;height:3px}
.cstpn-nav-mark:hover::after{width:40px;background:var(--accent,#8ab4f8);opacity:.9}
.cstpn-nav-tip{position:fixed;z-index:2147000000;max-width:min(340px,68vw);padding:8px 11px;border-radius:9px;background:rgba(24,29,34,.97);color:#f2f5f7;font-size:12px;line-height:1.5;box-shadow:0 10px 28px rgba(0,0,0,.44);border:1px solid rgba(255,255,255,.1);pointer-events:none;white-space:pre-wrap;word-break:break-word}
`;
		document.head.appendChild(s);
	}

	function findScroller() {
		return document.querySelector(SCROLLER);
	}

	function turnText(turnEl) {
		const raw = (turnEl.innerText || "").trim();
		return raw.length > 220 ? raw.slice(0, 220) + "…" : raw;
	}

	/** 重建刻度。 */
	function rebuild() {
		const surface = document.querySelector(SURFACE);
		const scroller = findScroller();
		if (!surface || !scroller) {
			nav?.remove();
			nav = null;
			marks = [];
			return;
		}
		const turns = [...scroller.querySelectorAll(TURN)];
		if (!turns.length) {
			nav?.remove();
			nav = null;
			marks = [];
			return;
		}

		injectStyle();

		if (!nav?.isConnected) {
			nav = document.createElement("div");
			nav.className = "cstpn-nav";
			nav.setAttribute("data-cstpn-nav", "");
			surface.appendChild(nav);
		}

		nav.textContent = "";
		marks = [];
		const total = turns.length;
		const RECENT = 4;
		const gap = Math.max(6, Math.min(14, Math.floor(280 / total)));

		turns.forEach((turnEl, i) => {
			const fromEnd = total - 1 - i;
			const tier = fromEnd === 0 ? "current" : fromEnd < RECENT ? "recent" : "early";

			const mark = document.createElement("button");
			mark.type = "button";
			mark.className = "cstpn-nav-mark";
			mark.dataset.tier = tier;
			mark.dataset.index = String(i);
			mark.style.minHeight = `${gap}px`;
			mark.setAttribute("aria-label", `第 ${i + 1} 轮`);

			const tip = document.createElement("div");
			tip.className = "cstpn-nav-tip";
			tip.hidden = true;
			tip.textContent = turnText(turnEl).slice(0, 300);
			mark.appendChild(tip);

			mark.addEventListener("click", () => {
				turnEl.scrollIntoView({ behavior: "smooth", block: "center" });
			});
			mark.addEventListener("mouseenter", () => {
				const rect = mark.getBoundingClientRect();
				tip.hidden = false;
				tip.style.left = `${Math.max(8, rect.left - tip.offsetWidth - 10)}px`;
				tip.style.top = `${Math.max(8, rect.top - 8)}px`;
			});
			mark.addEventListener("mouseleave", () => { tip.hidden = true; });

			nav.appendChild(mark);
			marks.push(mark);
		});

		markCurrent();
	}

	/** 依据滚动位置标记当前轮。 */
	function markCurrent() {
		const scroller = findScroller();
		if (!scroller || !marks.length) return;
		const turns = [...scroller.querySelectorAll(TURN)];
		if (!turns.length) return;

		const mid = scroller.scrollTop + scroller.clientHeight / 2;
		let idx = 0;
		for (let i = 0; i < turns.length; i++) {
			if (turns[i].offsetTop <= mid) idx = i;
			else break;
		}
		if (idx === curIndex && marks[idx]?.dataset.tier === "current") return;
		curIndex = idx;

		marks.forEach((m, i) => {
			if (i === idx) m.dataset.tier = "current";
			else {
				const fromEnd = marks.length - 1 - i;
				m.dataset.tier = fromEnd < 4 ? "recent" : "early";
			}
		});
	}

	/** 位置固定：确保不在滚动容器里。 */
	function ensureMount() {
		const surface = document.querySelector(SURFACE);
		if (!surface || !nav) return;
		if (nav.parentElement !== surface) surface.appendChild(nav);
	}

	function tick() {
		try {
			rebuild();
			ensureMount();
			markCurrent();
		} catch { /* 静默 */ }
	}

	// 滚动时更新当前轮
	document.addEventListener("scroll", () => {
		try { markCurrent(); } catch { /* 静默 */ }
	}, true);

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", tick, { once: true });
	} else tick();
	window.setInterval(tick, TICK);

	document.documentElement.setAttribute("data-cstpn-nav", "ready");
	window.__cstpnNav = { rebuild, markCurrent };
})();
