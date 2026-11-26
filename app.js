(() => {
  /* 1. Load & Filter Public Product Catalog */
  let CATALOG = [];
  const catalogGrid = document.getElementById("catalog-grid");

  function renderCatalog(filter) {
    const items = CATALOG.filter((item) => filter === "ALL" || item.status === filter);
    catalogGrid.innerHTML = items.map((item, idx) => {
      const isFeatured = item.sku === "CD-SVC-01";
      const pillClass = item.status === "ROADMAP" ? "pill pill-road" : "pill";
      const btnClass = isFeatured ? "btn-primary full" : "btn-secondary full";
      const bullets = (item.bullets || []).map((b) => `<li>${b}</li>`).join("");
      return `
        <article class="offer-card ${isFeatured ? "featured" : ""}">
          <span class="${pillClass}">${item.badge}</span>
          <h3>${item.name}</h3>
          <p class="price">${item.price} <span>${item.recurring}</span></p>
          <p style="font-size:0.92rem;color:#334155;margin:0;">${item.summary}</p>
          <ul>${bullets}</ul>
          <p class="scope-note">Entry / Alt Option: ${item.scopeDown}</p>
          <a class="${btnClass}" href="${item.ctaHref}" data-prefill="${item.name}">${item.ctaLabel}</a>
        </article>`;
    }).join("");
  }

  fetch("./public-catalog.json")
    .then((r) => r.json())
    .then((data) => {
      CATALOG = data;
      renderCatalog("READY");
    })
    .catch(() => {
      catalogGrid.innerHTML = "<p>Unable to load catalog snapshot.</p>";
    });

  document.querySelectorAll("#catalog .filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#catalog .filter-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderCatalog(btn.dataset.filter);
    });
  });

  /* 2. Live Synthetic Freight Quote-to-CRM Sandbox */
  const KEY = "cavinDigitalLiveSandboxV3";
  const OPERATORS = [
    { id: "op-1", name: "Dana Mercer", focus: ["Flatbed", "Heavy Haul", "Oversize"], capacity: 8, weight: 2 },
    { id: "op-2", name: "Carlos Vega", focus: ["Dry Van"], capacity: 10, weight: 1 },
    { id: "op-3", name: "Hannah Brooks", focus: ["Refrigerated", "Hazmat"], capacity: 8, weight: 2 }
  ];

  const SEED_LEADS = [
    { num: 1001, name: "Sam Patel", company: "Willamette Timber Supply (Sample)", pickup: "Portland, OR", delivery: "Tacoma, WA", equipment: "Flatbed / Step Deck", timeline: "Urgent - Today / Next 24h", priority: 90, utm_source: "google", utm_campaign: "pnw-flatbed", click_id: "demo-gclid-8821", operator: null, status: "new" },
    { num: 1002, name: "Rachel Kim", company: "Yakima Cold Produce (Sample)", pickup: "Yakima, WA", delivery: "Eugene, OR", equipment: "Refrigerated (Reefer)", timeline: "This Week (2-5 Days)", priority: 65, utm_source: "organic", utm_campaign: "reefer-lane", click_id: "", operator: "Hannah Brooks", status: "quoted" }
  ];

  const params = new URLSearchParams(window.location.search);
  if (params.get("utm_source")) document.getElementById("inp-utm-source").value = params.get("utm_source");
  if (params.get("utm_campaign")) document.getElementById("inp-utm-campaign").value = params.get("utm_campaign");

  function loadLeads() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || "null");
      if (Array.isArray(saved) && saved.length) return saved;
    } catch {}
    return structuredClone(SEED_LEADS);
  }

  let leads = loadLeads();
  const form = document.getElementById("sandbox-form");
  const msg = document.getElementById("sandbox-msg");
  const listEl = document.getElementById("sandbox-list");
  const kpiEl = document.getElementById("sandbox-kpis");

  function saveLeads() {
    try { localStorage.setItem(KEY, JSON.stringify(leads)); } catch {}
  }

  function inferPriority(timeline, equipment) {
    const t = timeline.toLowerCase();
    const e = equipment.toLowerCase();
    if (t.includes("today") || t.includes("urgent")) return 90;
    if (e.includes("heavy") || e.includes("hazmat")) return 75;
    if (t.includes("week")) return 65;
    return 50;
  }

  function chooseOp(equipment) {
    const counts = new Map(OPERATORS.map((o) => [o.name, leads.filter((l) => l.operator === o.name).length]));
    const eligible = OPERATORS.filter((o) => (counts.get(o.name) || 0) < o.capacity).sort((a, b) => {
      const d = (counts.get(a.name) || 0) - (counts.get(b.name) || 0);
      return d !== 0 ? d : b.weight - a.weight;
    });
    const match = eligible.find((o) => o.focus.some((f) => equipment.toLowerCase().includes(f.toLowerCase())));
    return (match || eligible[0] || OPERATORS[0]).name;
  }

  function renderLeads() {
    const hot = leads.filter((l) => l.priority >= 75 && l.status !== "quoted").length;
    const unassigned = leads.filter((l) => !l.operator).length;
    const attributed = leads.filter((l) => l.utm_source && l.utm_source !== "direct").length;
    kpiEl.innerHTML = [
      ["Quotes", leads.length],
      ["Hot (>=75)", hot],
      ["Unassigned", unassigned],
      ["UTM Attributed", attributed]
    ].map(([k, v]) => `<div class="mini-kpi"><span>${k}</span><strong>${v}</strong></div>`).join("");

    listEl.innerHTML = leads.map((l) => `
      <div class="lead-item">
        <div class="lead-top">
          <strong>#${l.num} ${l.company || l.name}</strong>
          <div>
            <span class="tag ${l.priority >= 75 ? "hot" : ""}">P${l.priority}</span>
            <span class="tag ${l.operator ? "assigned" : ""}">${l.operator || "Unassigned"}</span>
          </div>
        </div>
        <div>${l.pickup} &rarr; ${l.delivery} &bull; ${l.equipment}</div>
        <div style="color:#94a3b8;font-size:0.78rem;margin-top:4px;">Source: ${l.utm_source || "direct"} / ${l.utm_campaign || "-"} ${l.click_id ? `&bull; ClickID: ${l.click_id}` : ""}</div>
      </div>`).join("");
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(form).entries());
    const nextNum = Math.max(...leads.map((l) => l.num), 1000) + 1;
    const priority = inferPriority(fd.timeline, fd.equipment);
    const liveClickId = params.get("gclid") || params.get("fbclid") || (fd.utm_source === "google" ? `demo-gclid-${nextNum}` : "");
    leads.unshift({
      num: nextNum, name: fd.name, company: fd.company, pickup: fd.pickup, delivery: fd.delivery,
      equipment: fd.equipment, timeline: fd.timeline, priority,
      utm_source: fd.utm_source || "direct", utm_campaign: fd.utm_campaign || "",
      click_id: liveClickId, operator: null, status: "new"
    });
    saveLeads();
    renderLeads();
    msg.textContent = `Quote #${nextNum} captured (Priority ${priority}). Click "Run Weighted Routing" to assign.`;
  });

  document.getElementById("btn-demo-distribute").addEventListener("click", () => {
    let assigned = 0;
    for (const l of leads) {
      if (!l.operator) { l.operator = chooseOp(l.equipment); l.status = "assigned"; assigned += 1; }
    }
    saveLeads();
    renderLeads();
    msg.textContent = assigned ? `Assigned ${assigned} quote(s) by equipment specialty & daily capacity weight.` : "All quotes are already assigned.";
  });

  document.getElementById("btn-demo-csv").addEventListener("click", () => {
    const safeCell = (v) => {
      const s = String(v ?? "");
      const guarded = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${guarded.replace(/"/g, '""')}"`;
    };
    const header = "lead_num,company,pickup,delivery,equipment,priority,utm_source,utm_campaign,click_id,operator,status";
    const rows = leads.map((l) => [l.num, l.company, l.pickup, l.delivery, l.equipment, l.priority, l.utm_source, l.utm_campaign, l.click_id, l.operator || "Unassigned", l.status].map(safeCell).join(","));
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "cavin-freight-demo-leads.csv";
    a.click();
  });

  document.getElementById("btn-demo-reset").addEventListener("click", () => {
    leads = structuredClone(SEED_LEADS);
    saveLeads();
    renderLeads();
    msg.textContent = "Sandbox reset to default synthetic sample leads.";
  });
  renderLeads();

  /* 3. Interactive Cavin Brief Studio Allow-List Demo */
  const internalCard = document.getElementById("brief-internal-card");
  const briefAlert = document.getElementById("brief-alert");
  document.getElementById("btn-brief-split").addEventListener("click", (e) => {
    internalCard.classList.remove("hidden");
    briefAlert.classList.add("hidden");
    setActiveBriefBtn(e.target);
  });
  document.getElementById("btn-brief-client").addEventListener("click", (e) => {
    internalCard.classList.add("hidden");
    briefAlert.classList.add("hidden");
    setActiveBriefBtn(e.target);
  });
  document.getElementById("btn-brief-blocker").addEventListener("click", (e) => {
    internalCard.classList.remove("hidden");
    briefAlert.textContent = "BLOCKED BY SELLER-IMAGE GUARD: Detected external wholesale image host (wholesale-auction.example/lot-884.jpg). Production client export is locked until re-hosted to client-safe storage.";
    briefAlert.classList.remove("hidden");
    setActiveBriefBtn(e.target);
  });
  function setActiveBriefBtn(active) {
    document.querySelectorAll("#brief-preview .filter-btn").forEach((b) => b.classList.remove("active"));
    active.classList.add("active");
  }

  /* 4. Interactive Agentic Branch-Guard & Skill Eval Terminal */
  const TERM_OUTPUTS = {
    "main-push": `$ git commit -m "agent edit directly on main"\n[acme-guard] Refusing direct commit on 'main'. Switch to a branch: git switch -c mac-eng/<topic>\n             (Explicit operator override: TEAM_ALLOW_MAIN=1)\nExit code: 1 (Main branch protected — 0 unreviewed agent pushes)`,
    "peer-branch": `$ git switch -c linux-gpu/refactor && git commit -m "edit peer branch"\n[acme-guard] Branch 'linux-gpu/refactor' belongs to peer namespace 'linux-gpu'.\n             Create your own branch: git switch -c mac-eng/<topic>\nExit code: 1 (Cross-machine collision prevented)`,
    "skill-eval": `$ npm run validate:skills && npm test\nValidated 9/9 SKILL.md modules against manifests/skills.json\n  ✔ cinematic-web-platform-router\n  ✔ spline-runtime-nextjs-integration\n  ✔ spline-interactivity-state-machine\n  ✔ spline-performance-accessibility-gate\n  ✔ emergent-mcp-job-orchestrator + emergent-github-handoff\n  ✔ cinematic-release-verification\nTests: 12/12 PASS | Read-only Codex trace sandbox verified`
  };
  const termBox = document.getElementById("terminal-out");
  document.querySelectorAll(".term-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      termBox.textContent = TERM_OUTPUTS[btn.dataset.cmd] || "";
    });
  });

  /* 5. Scope Request Mailto Builder */
  document.getElementById("scope-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const offer = document.getElementById("scope-offer").value;
    const company = document.getElementById("scope-company").value.trim();
    const notes = document.getElementById("scope-notes").value.trim();
    const subject = encodeURIComponent(`[Cavin Digital Scope] ${offer} — ${company}`);
    const body = encodeURIComponent(`Hi Cavin Digital,\n\nI would like a 15-minute systems discovery & walkthrough.\n\nOffer of Interest: ${offer}\nCompany / Website: ${company}\nPrimary Bottleneck:\n${notes || "(To discuss on call)"}\n\nBest regards,`);
    window.location.href = `mailto:cavinindustriesllc@outlook.com?subject=${subject}&body=${body}`;
  });
})();
