(() => {
  const pages = [...document.querySelectorAll(".page")];
  const header = document.querySelector(".site-header");
  const toggle = document.querySelector(".nav-toggle");
  const links = document.querySelector(".nav-links");
  const dots = document.getElementById("dots");
  const label = document.getElementById("page-label");
  const prevBtn = document.getElementById("prev");
  const nextBtn = document.getElementById("next");
  const chromeBtn = document.getElementById("chrome-toggle");
  const fullBtn = document.getElementById("full-toggle");
  const pagerMid = document.querySelector(".pager-mid");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const counts = new WeakMap();
  let index = -1;

  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  pages.forEach((page) => page.setAttribute("inert", ""));
  document.querySelectorAll([
    ".page-intro", ".story", ".callout", ".method-list li", ".level",
    ".matrix-row[role='button']", ".cause-list li", ".rank-item", ".why",
    ".pull", ".proposal-grid section", ".cohort-bar", ".eval-card",
    ".close-grid article", ".ring-card", ".summary-team", ".team-row"
  ].join(",")).forEach((el) => el.classList.add("zoomable"));
  buildPips();
  buildDots();

  const fromHash = pages.findIndex((page) => page.id === location.hash.slice(1));
  goTo(fromHash >= 0 ? fromHash : 0, "replace");

  prevBtn.addEventListener("click", () => goTo(index - 1, "push"));
  nextBtn.addEventListener("click", () => goTo(index + 1, "push"));
  chromeBtn.addEventListener("click", () => setChrome(!document.body.classList.contains("is-folded")));
  fullBtn.addEventListener("click", toggleFullscreen);
  document.addEventListener("fullscreenchange", paintFullscreen);
  document.addEventListener("webkitfullscreenchange", paintFullscreen);
  try {
    if (sessionStorage.getItem("tna-chrome") === "1") setChrome(true);
  } catch (err) {}
  toggle.addEventListener("click", () => {
    const open = links.classList.toggle("is-open");
    header.classList.toggle("is-open", open);
    document.body.classList.toggle("nav-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "ปิด" : "เมนู";
  });

  document.addEventListener("click", (event) => {
    const go = event.target.closest("[data-go]");
    if (go) {
      event.preventDefault();
      const next = pages.findIndex((page) => page.id === go.dataset.go);
      if (next >= 0) goTo(next, "push");
      return;
    }
    const page = pages[index];
    const block = event.target.closest(".zoomable");
    if (block && block.classList.contains("is-expanded")) {
      closeZoom();
      return;
    }
    if (page && page.classList.contains("has-zoom") && !block) {
      closeZoom();
      return;
    }
    const stat = event.target.closest("[data-stat]");
    if (stat) {
      showStat(stat.dataset.stat);
      return;
    }
    const filter = event.target.closest("[data-filter]");
    if (filter) {
      applyFilter(filter);
      return;
    }
    const cohort = event.target.closest("[data-cohort]");
    if (cohort) {
      selectCohort(cohort.dataset.cohort);
      return;
    }
    const step = event.target.closest(".eval-card");
    if (step) setStep(step);
    const level = event.target.closest(".level");
    if (level) toggleExclusive(level, ".level", "is-open");
    const method = event.target.closest(".method-list li");
    if (method) toggleExclusive(method, "li", "is-open");
    const row = event.target.closest(".matrix-row[role='button']");
    if (row) toggleExclusive(row, ".matrix-row[role='button']", "is-picked");
    if (block) openZoom(block);
  });

  document.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape") {
      if (closeZoom()) {
        event.preventDefault();
        return;
      }
      if (currentFullscreen()) return;
      closeNav();
      return;
    }
    if (event.key === "ArrowRight" || event.key === "PageDown") {
      event.preventDefault();
      goTo(index + 1, "push");
    } else if (event.key === "ArrowLeft" || event.key === "PageUp") {
      event.preventDefault();
      goTo(index - 1, "push");
    } else if (event.key === "Home") {
      event.preventDefault();
      goTo(0, "push");
    } else if (event.key === "End") {
      event.preventDefault();
      goTo(pages.length - 1, "push");
    } else if ((event.key === "Enter" || event.key === " ") && event.target.matches("[role='button']")) {
      event.preventDefault();
      event.target.click();
    }
  });

  let touchX = 0;
  let touchY = 0;
  document.querySelector(".stage").addEventListener("touchstart", (event) => {
    touchX = event.changedTouches[0].clientX;
    touchY = event.changedTouches[0].clientY;
  }, { passive: true });
  document.querySelector(".stage").addEventListener("touchend", (event) => {
    const dx = event.changedTouches[0].clientX - touchX;
    const dy = event.changedTouches[0].clientY - touchY;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy)) goTo(index + (dx < 0 ? 1 : -1), "push");
  }, { passive: true });

  window.addEventListener("popstate", () => {
    const id = location.hash.slice(1) || "top";
    const next = pages.findIndex((page) => page.id === id);
    if (next >= 0) goTo(next, "silent");
  });

  function goTo(n, mode) {
    closeZoom();
    n = Math.max(0, Math.min(pages.length - 1, n));
    if (n === index) {
      replay(pages[n]);
      closeNav();
      return;
    }
    const dir = index < 0 || n > index ? 1 : -1;
    const prev = pages[index];
    const next = pages[n];
    pages.forEach((page) => {
      if (page !== next && page !== prev) {
        page.classList.remove("is-active", "is-playing", "from-left", "from-right", "is-leaving", "has-zoom");
        page.querySelectorAll(".is-expanded").forEach((el) => {
          el.classList.remove("is-expanded");
          clearArt(el);
        });
        page.setAttribute("inert", "");
      }
    });
    if (prev) {
      const token = {};
      prev._token = token;
      prev.classList.remove("is-active", "is-playing", "from-left", "from-right");
      prev.classList.add("is-leaving");
      prev.setAttribute("inert", "");
      setTimeout(() => {
        if (prev._token === token) prev.classList.remove("is-leaving");
      }, 400);
    }
    next.removeAttribute("inert");
    next.classList.remove("is-leaving", "from-left", "from-right", "is-playing");
    next.scrollTop = 0;
    next.classList.add("is-active", dir > 0 ? "from-right" : "from-left");
    index = n;
    resetPage(next);
    void next.offsetWidth;
    next.classList.add("is-playing");
    replay(next);
    paint();
    closeNav();
    document.title = "TNA · บริษัทไบรท์เทคดิจิทัล | " + next.dataset.label;
    const url = "#" + next.id;
    if (mode === "push") history.pushState({ n }, "", url);
    else if (mode === "replace") history.replaceState({ n }, "", url);
  }

  function paint() {
    const page = pages[index];
    document.body.classList.toggle("on-dark", page.classList.contains("page-dark"));
    links.querySelectorAll("a").forEach((link) => {
      const on = link.dataset.go === page.id;
      link.classList.toggle("is-active", on);
      if (on) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    dots.querySelectorAll(".dot").forEach((dot, i) => {
      dot.classList.toggle("is-active", i === index);
      dot.setAttribute("aria-selected", String(i === index));
    });
    label.textContent = (index + 1) + " / " + pages.length + " · " + page.dataset.label;
    prevBtn.disabled = index === 0;
    nextBtn.disabled = index === pages.length - 1;
    prevBtn.setAttribute("aria-label", index === 0 ? "หน้าแรก" : "ก่อนหน้า");
    nextBtn.setAttribute("aria-label", pages[index + 1] ? "ถัดไป · " + pages[index + 1].dataset.label : "หน้าสุดท้าย");
    document.querySelector(".progress span").style.width = ((index + 1) / pages.length * 100) + "%";
  }

  function resetPage(page) {
    if (page.id === "situation") showStat("score", false);
    if (page.id === "causes") applyFilter(page.querySelector("[data-filter='all']"), false);
    if (page.id === "levels") clearPressed(page, ".level", "is-open");
    if (page.id === "gaps") clearPressed(page, ".matrix-row[role='button']", "is-picked");
    if (page.id === "evidence") clearPressed(page, ".method-list li", "is-open");
    if (page.id === "evaluation") setStep(page.querySelector(".eval-card"), false);
    if (page.id === "proposal") selectCohort("1", false);
  }

  function replay(page) {
    animateCounts(page);
    arm(page);
    replayPips(page);
    if (page.id === "proposal") lightSeats();
    if (page.id === "evaluation") setRail(page.querySelector(".eval-card.is-on"));
  }

  function showStat(name, animate) {
    document.querySelectorAll(".stat-btn").forEach((btn) => {
      const on = btn.dataset.stat === name;
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-selected", String(on));
    });
    document.querySelectorAll(".stage-panel").forEach((panel) => {
      const on = panel.dataset.panel === name;
      panel.classList.toggle("is-on", on);
      panel.hidden = !on;
    });
    if (animate !== false) {
      const panel = document.querySelector('.stage-panel[data-panel="' + name + '"]');
      arm(panel);
      replayPips(panel);
    }
  }

  function applyFilter(btn) {
    if (!btn) return;
    const split = document.querySelector("#causes .split");
    split.classList.remove("is-train", "is-system");
    if (btn.dataset.filter === "train") split.classList.add("is-train");
    if (btn.dataset.filter === "system") split.classList.add("is-system");
    btn.parentElement.querySelectorAll("button").forEach((item) => {
      item.setAttribute("aria-pressed", String(item === btn));
    });
  }

  function selectCohort(n, animate) {
    document.querySelectorAll("[data-cohort]").forEach((btn) => {
      btn.setAttribute("aria-selected", String(btn.dataset.cohort === String(n)));
    });
    const name = document.querySelector("[data-cohort-label]");
    if (name) name.textContent = n;
    if (animate !== false) lightSeats();
  }

  function lightSeats() {
    const box = document.querySelector("[data-seats]");
    if (!box) return;
    box.replaceChildren();
    for (let i = 0; i < 15; i += 1) {
      const seat = document.createElement("i");
      seat.style.setProperty("--d", i * 28 + "ms");
      box.append(seat);
    }
  }

  function setStep(card) {
    if (!card) return;
    document.querySelectorAll(".eval-card").forEach((item) => {
      const on = item === card;
      item.classList.toggle("is-on", on);
      item.setAttribute("aria-pressed", String(on));
    });
    setRail(card);
  }

  function setRail(card) {
    const rail = document.querySelector(".eval-rail i");
    if (!rail || !card) return;
    rail.style.width = ((Number(card.dataset.step) + 1) / 4 * 100) + "%";
  }

  function toggleExclusive(item, selector, className) {
    const on = item.classList.contains(className);
    item.parentElement.querySelectorAll(selector).forEach((el) => {
      el.classList.remove(className);
      el.setAttribute("aria-pressed", "false");
    });
    if (!on) {
      item.classList.add(className);
      item.setAttribute("aria-pressed", "true");
    }
  }

  function clearPressed(page, selector, className) {
    page.querySelectorAll(selector).forEach((el) => {
      el.classList.remove(className);
      el.setAttribute("aria-pressed", "false");
    });
  }

  function arm(root) {
    if (!root) return;
    root.querySelectorAll(".meter-fill, .day-track i, .score-bar i").forEach((el) => {
      if (el.closest("[hidden]")) return;
      el.classList.remove("run");
      void el.offsetWidth;
      el.classList.add("run");
    });
  }

  function animateCounts(root) {
    root.querySelectorAll("[data-count]").forEach((el) => {
      const target = Number(el.dataset.count);
      if (reduce) {
        el.textContent = String(target);
        return;
      }
      const job = (counts.get(el) || 0) + 1;
      counts.set(el, job);
      const start = performance.now();
      const tick = (now) => {
        if (counts.get(el) !== job) return;
        const progress = Math.min(1, (now - start) / 850);
        el.textContent = String(Math.round(target * (1 - Math.pow(1 - progress, 3))));
        if (progress < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  function buildPips() {
    document.querySelectorAll("[data-people]").forEach((grid) => {
      const total = Number(grid.dataset.total || 0);
      const bad = Number(grid.dataset.bad || 0);
      for (let i = 0; i < total; i += 1) {
        const pip = document.createElement("span");
        pip.className = "pip" + (i < bad ? " is-bad" : "");
        pip.style.setProperty("--d", i * 16 + "ms");
        grid.append(pip);
      }
    });
  }

  function replayPips(root) {
    if (!root) return;
    root.querySelectorAll(".pips").forEach((grid) => {
      if (grid.closest("[hidden]")) return;
      grid.querySelectorAll(".pip").forEach((pip) => {
        pip.classList.remove("is-pop");
        void pip.offsetWidth;
        pip.classList.add("is-pop");
      });
    });
  }

  function buildDots() {
    pages.forEach((page, i) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "dot";
      dot.setAttribute("aria-label", page.dataset.label);
      dot.addEventListener("click", () => goTo(i, "push"));
      dots.append(dot);
    });
  }

  function scene(kind) {
    const scenes = {
      mark: `<circle cx="140" cy="140" r="78" fill="#143f38"/><circle cx="140" cy="140" r="48" fill="#d6f25c"/><circle cx="162" cy="118" r="16" fill="#fffcf7"/>`,
      quote: `<path d="M48 168 V108 c0-28 18-48 46-48 v28 c-12 0-18 8-18 20 h18 v60 H48z M148 168 V108 c0-28 18-48 46-48 v28 c-12 0-18 8-18 20 h18 v60 h-46z" fill="#143f38"/>`,
      balance: `<rect x="40" y="168" width="48" height="52" rx="12" fill="#143f38"/><rect x="116" y="124" width="48" height="96" rx="12" fill="#d6f25c"/><rect x="192" y="92" width="48" height="128" rx="12" fill="#9c432c"/><path d="M36 228 h208" stroke="#143f38" stroke-width="8" stroke-linecap="round"/>`,
      system: `<rect x="36" y="58" width="64" height="78" rx="10" fill="#143f38"/><path d="M50 80 h36 M50 96 h28" stroke="#d6f25c" stroke-width="6" stroke-linecap="round"/><circle cx="164" cy="96" r="28" fill="#d6f25c"/><circle cx="164" cy="96" r="10" fill="#143f38"/><rect x="186" y="150" width="62" height="74" rx="10" fill="#f4e4c8"/><path d="M200 174 h34 M200 190 h24" stroke="#143f38" stroke-width="6" stroke-linecap="round"/>`,
      people: `<circle cx="78" cy="108" r="26" fill="#143f38"/><circle cx="140" cy="92" r="32" fill="#d6f25c"/><circle cx="202" cy="108" r="26" fill="#9c432c"/><path d="M40 196 c8-32 28-46 48-46 s40 14 48 46 M100 200 c10-38 30-54 52-54 s42 16 52 54 M168 196 c8-32 26-46 46-46 s34 14 42 46" fill="#143f38"/>`,
      search: `<rect x="48" y="46" width="112" height="146" rx="14" fill="#fffcf7" stroke="#143f38" stroke-width="8"/><path d="M72 86 h64 M72 112 h48 M72 138 h56" stroke="#143f38" stroke-width="8" stroke-linecap="round"/><circle cx="184" cy="176" r="36" fill="#d6f25c" stroke="#143f38" stroke-width="8"/><path d="M210 202 236 228" stroke="#143f38" stroke-width="10" stroke-linecap="round"/>`,
      practice: `<rect x="46" y="54" width="78" height="64" rx="12" fill="#143f38"/><rect x="156" y="54" width="78" height="64" rx="12" fill="#d6f25c"/><rect x="100" y="156" width="78" height="64" rx="12" fill="#9c432c"/><path d="M124 86 H156 M134 118 v38" stroke="#143f38" stroke-width="8" stroke-linecap="round"/>`,
      org: `<rect x="58" y="78" width="164" height="126" rx="16" fill="#143f38"/><rect x="86" y="48" width="108" height="36" rx="10" fill="#d6f25c"/><rect x="84" y="112" width="36" height="28" rx="6" fill="#fffcf7"/><rect x="132" y="112" width="36" height="28" rx="6" fill="#fffcf7"/><rect x="180" y="112" width="20" height="28" rx="6" fill="#d6f25c"/>`,
      job: `<rect x="44" y="70" width="88" height="64" rx="12" fill="#143f38"/><rect x="148" y="70" width="88" height="64" rx="12" fill="#d6f25c"/><rect x="96" y="156" width="88" height="64" rx="12" fill="#f4e4c8" stroke="#143f38" stroke-width="6"/>`,
      person: `<circle cx="140" cy="86" r="36" fill="#d6f25c"/><path d="M78 206 c8-46 32-68 62-68 s54 22 62 68" fill="#143f38"/><rect x="188" y="150" width="52" height="14" rx="7" fill="#9c432c"/>`,
      train: `<rect x="48" y="64" width="184" height="124" rx="18" fill="#143f38"/><rect x="68" y="84" width="144" height="84" rx="10" fill="#d6f25c"/><path d="M92 126 h40 M92 146 h64" stroke="#143f38" stroke-width="8" stroke-linecap="round"/>`,
      gear: `<circle cx="108" cy="112" r="36" fill="#143f38"/><circle cx="108" cy="112" r="14" fill="#d6f25c"/><circle cx="186" cy="168" r="28" fill="#9c432c"/><circle cx="186" cy="168" r="10" fill="#fffcf7"/><path d="M140 128 162 148" stroke="#143f38" stroke-width="8" stroke-linecap="round"/>`,
      skill: `<path d="M78 168 h132 a36 36 0 0 0 8-71 48 48 0 0 0-92-16 32 32 0 0 0-48 28 28 28 0 0 0 0 59z" fill="#143f38"/><circle cx="168" cy="132" r="16" fill="#d6f25c"/>`,
      check: `<rect x="52" y="48" width="176" height="184" rx="20" fill="#fffcf7" stroke="#143f38" stroke-width="8"/><path d="M84 104 l16 16 28-32 M84 156 l16 16 28-32" stroke="#143f38" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><path d="M148 112 h40 M148 164 h40" stroke="#d6f25c" stroke-width="10" stroke-linecap="round"/>`,
      time: `<circle cx="140" cy="140" r="78" fill="#143f38"/><circle cx="140" cy="140" r="8" fill="#d6f25c"/><path d="M140 140 V86 M140 140 l36 24" stroke="#d6f25c" stroke-width="8" stroke-linecap="round"/>`,
      kit: `<rect x="48" y="96" width="184" height="112" rx="16" fill="#143f38"/><rect x="104" y="68" width="72" height="36" rx="10" fill="#d6f25c"/><path d="M48 140 h184" stroke="#d6f25c" stroke-width="8"/>`,
      route: `<path d="M58 186 C90 120 110 120 140 150 S196 200 230 96" stroke="#143f38" stroke-width="8" fill="none" stroke-linecap="round"/><circle cx="58" cy="186" r="14" fill="#143f38"/><circle cx="122" cy="132" r="14" fill="#d6f25c"/><circle cx="176" cy="168" r="14" fill="#f4e4c8"/><circle cx="230" cy="96" r="16" fill="#9c432c"/>`,
      evidence: `<rect x="56" y="150" width="42" height="70" rx="10" fill="#9c432c"/><rect x="118" y="96" width="42" height="124" rx="10" fill="#143f38"/><rect x="180" y="124" width="42" height="96" rx="10" fill="#d6f25c"/>`
    };
    const body = scenes[kind] || scenes.mark;
    return `<svg viewBox="0 0 280 280" aria-hidden="true">${body}</svg>`;
  }

  function artKind(block) {
    if (block.matches(".matrix-row, .ring-card, .cohort-bar, .story, .rank-item")) return "";
    if (block.matches(".pull")) return "quote";
    if (block.matches(".why")) return "balance";
    if (block.matches(".callout")) return "system";
    if (block.matches(".team-row, .summary-team")) return "people";
    if (block.matches(".page-intro")) return "mark";
    const indexOf = (el) => [...el.parentElement.children].indexOf(el);
    if (block.matches(".method-list li")) return ["search", "practice", "people"][indexOf(block)] || "search";
    if (block.matches(".level")) return ["org", "job", "person"][indexOf(block)] || "org";
    if (block.matches(".cause-list li")) return block.closest(".train") ? "train" : "gear";
    if (block.matches(".proposal-grid section")) return ["skill", "check", "time", "kit"][indexOf(block)] || "skill";
    if (block.matches(".eval-card")) return "route";
    if (block.matches(".close-grid article")) return ["skill", "evidence", "gear", "check"][indexOf(block)] || "skill";
    return "mark";
  }

  function mountArt(block) {
    block.querySelector(".zoom-art")?.remove();
    const kind = artKind(block);
    if (!kind) {
      block.classList.remove("has-art");
      return;
    }
    const art = document.createElement("div");
    art.className = "zoom-art";
    art.innerHTML = scene(kind);
    block.append(art);
    block.classList.add("has-art");
  }

  function clearArt(block) {
    block.querySelector(".zoom-art")?.remove();
    block.classList.remove("has-art");
  }

  function openZoom(block) {
    const page = block.closest(".page");
    if (!page) return;
    page.querySelectorAll(".is-expanded").forEach((el) => {
      el.classList.remove("is-expanded");
      clearArt(el);
    });
    block.classList.add("is-expanded");
    mountArt(block);
    page.classList.add("has-zoom");
    paintFullscreen();
  }

  function closeZoom() {
    const page = pages[index];
    if (!page || !page.classList.contains("has-zoom")) return false;
    page.classList.remove("has-zoom");
    page.querySelectorAll(".is-expanded").forEach((el) => {
      el.classList.remove("is-expanded");
      clearArt(el);
    });
    paintFullscreen();
    return true;
  }

  function currentFullscreen() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function toggleFullscreen() {
    if (document.querySelector(".page.is-active.has-zoom")) {
      closeZoom();
      return;
    }
    if (currentFullscreen()) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) exit.call(document);
      return;
    }
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (req) req.call(el).catch(() => {});
  }

  function paintFullscreen() {
    const on = Boolean(currentFullscreen());
    const zoomed = Boolean(document.querySelector(".page.is-active.has-zoom"));
    fullBtn.setAttribute("aria-pressed", String(on));
    if (zoomed) {
      fullBtn.textContent = "ย่อ";
      fullBtn.setAttribute("aria-label", "ย่อข้อความนี้ โดยยังอยู่เต็มจอ");
      return;
    }
    fullBtn.textContent = on ? "ออก" : "เต็มจอ";
    fullBtn.setAttribute("aria-label", on ? "ออกจากเต็มจอ" : "แสดงเต็มจอ ซ่อนแถบบราวเซอร์");
  }

  function setChrome(folded) {
    if (folded && header.contains(document.activeElement)) chromeBtn.focus();
    document.body.classList.toggle("is-folded", folded);
    header.toggleAttribute("inert", folded);
    pagerMid.toggleAttribute("inert", folded);
    chromeBtn.setAttribute("aria-pressed", String(folded));
    chromeBtn.textContent = folded ? "แสดงแถบ" : "พับแถบ";
    chromeBtn.setAttribute("aria-label", folded ? "แสดงส่วนหัวและส่วนท้าย" : "พับส่วนหัวและส่วนท้าย");
    if (folded) closeNav();
    try { sessionStorage.setItem("tna-chrome", folded ? "1" : "0"); } catch (err) {}
  }

  function closeNav() {
    links.classList.remove("is-open");
    header.classList.remove("is-open");
    document.body.classList.remove("nav-open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.textContent = "เมนู";
  }
})();
