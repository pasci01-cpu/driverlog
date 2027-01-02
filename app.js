/* DriversLog — UI Controller, 4-Tier Chronology, Category Popover, Detail Modal & Leasing Analytics */
(function () {
  "use strict";

  const D = window.DriversLogData;
  const $ = (id) => document.getElementById(id);

  const CATEGORIES = [
    { key: "geschaeftlich", label: "Geschäftlich", color: "#00adef" },
    { key: "arbeitsweg", label: "Arbeitsweg", color: "#a78bfa" },
    { key: "privat", label: "Privat", color: "#6d28d9" },
    { key: "offen", label: "Offen", color: "#64748b" }
  ];

  const state = {
    activeTab: "status",
    demoLock: false, // true when opened with ?demo=1
    dataSource: "demo", // "real" | "demo"
    syncStatus: "", // "" | "ok" | "busy" | "err"
    classEnabled: false,
    hierarchyView: "all", // "all" | "days" | "weeks" | "months" | "years"
    selectedMonth: "all", // "all" | "YYYY-MM"
    selectedYear: "all",  // "all" | "YYYY"
    filterCategory: "all",
    searchQuery: "",
    dateFrom: "",
    dateTo: "",
    statsPeriod: "all",
    rawRealCsv: "",
    realLiveStatus: null,
    liveStatus: null,
    demoDefaultMeta: {},
    trips: [],
    chargingEvents: [],
    zaptecSessions: [],
    realZaptecSessions: [],
    manualCharges: {},
    activeChargeEditId: null,
    compareMode: "months", // "weeks" | "months" | "years"
    compareKeyA: "",
    compareKeyB: "",
    leasingChartMode: "diff", // "diff" | "proj" | "week"
    selectedLeasingWeekKey: null,
    showAllLeasingWeeks: false,
    tripMeta: {},
    aliases: [],
    geoCache: {},
    leasingCfg: D.DEFAULT_LEASING_CFG,
    openGroups: new Set(),
    allGroupsExpanded: false,
    activeCatMenuTripId: null,
    activeDetailTripId: null,
    detailMap: null,
    detailMapTileMode: "dark",
    detailRouteCoords: null,
    pickingTurnaround: false
  };

  function isDemo() {
    return state.dataSource === "demo";
  }

  /* ---------- Utilities ---------- */
  function esc(v) {
    return String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function chevronSvg() {
    return `<svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`;
  }

  let bannerTimer = null;
  function showBanner(text, type) {
    const el = $("statusBanner");
    el.className = `status-banner ${type || "info"}`;
    $("statusText").textContent = text;
    el.classList.remove("hidden");
    if (bannerTimer) clearTimeout(bannerTimer);
    if (type !== "error") {
      bannerTimer = setTimeout(() => hideBanner(), 3600);
    }
  }

  function hideBanner() {
    if (bannerTimer) clearTimeout(bannerTimer);
    $("statusBanner").classList.add("hidden");
  }

  function setSyncDot(status) {
    state.syncStatus = status || "";
    const dot = $("syncDot");
    if (dot) dot.className = "sync-dot" + (status ? ` ${status}` : "");
    updateGlobalSyncIndicator();
  }

  function updateGlobalSyncIndicator() {
    const gDot = $("globalSyncDot");
    const mDot = $("mobileSyncDot");
    const sBtn = $("setupBtn");
    const mBtn = $("mobileSetupBtn");
    if (!gDot || !sBtn) return;

    const applyDot = (dotCls, titleText) => {
      gDot.className = dotCls;
      if (mDot) mDot.className = `${dotCls} mobile-sync-dot`;
      sBtn.title = titleText;
      if (mBtn) mBtn.title = titleText;
    };

    if (state.syncStatus === "busy") {
      applyDot("sync-dot busy", "Synchronisiere…");
      return;
    }
    if (state.syncStatus === "err") {
      applyDot("sync-dot err", "Sync-Fehler — Setup öffnen");
      return;
    }
    if (isDemo()) {
      applyDot("sync-dot ok", state.demoLock ? "Setup (Demo-Ansicht)" : "Setup & Einstellungen (Demo aktiv)");
      return;
    }
    if (state.rawRealCsv) {
      const zPart = state.realZaptecSessions.length > 0 ? ` · Zaptec (${state.realZaptecSessions.length})` : "";
      applyDot("sync-dot ok", `Sync OK (${state.trips.length} Fahrten${zPart}) — Setup öffnen`);
    } else {
      applyDot("sync-dot", "Noch nicht synchronisiert — Setup öffnen");
    }
  }

  function getTripMeta(tripId) {
    const base = isDemo() ? (state.demoDefaultMeta[tripId] || {}) : {};
    const m = Object.assign({}, base, state.tripMeta[tripId] || {});
    return {
      category: m.category || "offen",
      partner: m.partner || "",
      cause: m.cause || "",
      note: m.note || "",
      chained: Boolean(m.chained),
      turnaroundCoord: m.turnaroundCoord || null
    };
  }

  function setTripMeta(tripId, patch) {
    const prev = getTripMeta(tripId);
    state.tripMeta[tripId] = Object.assign({}, prev, patch);
    D.saveTripMetaMap(state.tripMeta, isDemo());
  }

  function getCategoryInfo(key) {
    return CATEGORIES.find((c) => c.key === key) || CATEGORIES[3];
  }

  function getEffectiveCoord(raw, parsedCoord) {
    if (parsedCoord) return parsedCoord;
    const low = String(raw || "").trim().toLowerCase();
    if (!low) return null;
    for (const a of state.aliases) {
      if (Array.isArray(a.textHints) && a.textHints.includes(low) && typeof a.lat === "number" && typeof a.lon === "number") {
        return { lat: a.lat, lon: a.lon, raw };
      }
    }
    return null;
  }

  function resolveTripPlaces(trip) {
    const startCoord = getEffectiveCoord(trip.startRaw, trip.startCoord);
    const endCoord = getEffectiveCoord(trip.endRaw, trip.endCoord);
    const start = D.resolvePlaceSync(trip.startRaw, startCoord, state.aliases, state.geoCache, isDemo());
    const end = D.resolvePlaceSync(trip.endRaw, endCoord, state.aliases, state.geoCache, isDemo());
    if (start.pendingGeocode && startCoord) {
      D.enqueueReverseGeocode(startCoord, handleGeocodeResolved);
    }
    if (end.pendingGeocode && endCoord) {
      D.enqueueReverseGeocode(endCoord, handleGeocodeResolved);
    }
    return {
      startLabel: start.label,
      endLabel: end.label,
      startInfo: start,
      endInfo: end,
      startCoord,
      endCoord
    };
  }

  let geocodeRenderTimer = null;
  function handleGeocodeResolved(key, label) {
    state.geoCache[key] = label;
    if (geocodeRenderTimer) clearTimeout(geocodeRenderTimer);
    geocodeRenderTimer = setTimeout(() => renderAll(), 350);
  }

  function calcWeightedStats(trips) {
    let totalKm = 0;
    let totalMin = 0;
    let weightedConsKm = 0;
    let weightedEnergy = 0;
    let totalEnergy = 0;

    for (const t of trips) {
      totalKm += t.distKm || 0;
      totalMin += t.durationMin || 0;
      totalEnergy += t.effectiveEnergyKwh || 0;
      if (t.displayCons !== null && t.distKm > 0) {
        weightedConsKm += t.distKm;
        weightedEnergy += (t.displayCons * t.distKm) / 100;
      }
    }

    const avgCons = weightedConsKm > 0 ? (weightedEnergy / weightedConsKm) * 100 : null;
    return {
      count: trips.length,
      totalKm,
      totalMin,
      totalEnergy: weightedEnergy > 0 ? weightedEnergy : totalEnergy,
      avgCons
    };
  }

  /* ---------- Filtering (incl. Month & Year filters) ---------- */
  function getTripMonthKey(t) {
    return `${t.startDt.getFullYear()}-${String(t.startDt.getMonth() + 1).padStart(2, "0")}`;
  }

  function getTripYearKey(t) {
    return String(t.startDt.getFullYear());
  }

  function getFilteredTrips() {
    return state.trips.filter((t) => {
      if (state.selectedYear !== "all" && getTripYearKey(t) !== state.selectedYear) {
        return false;
      }
      if (state.selectedMonth !== "all" && getTripMonthKey(t) !== state.selectedMonth) {
        return false;
      }
      const meta = getTripMeta(t.id);
      if (state.classEnabled && state.filterCategory !== "all" && meta.category !== state.filterCategory) {
        return false;
      }
      if (state.classEnabled && state.dateFrom) {
        if (D.formatDateIso(t.startDt) < state.dateFrom) return false;
      }
      if (state.classEnabled && state.dateTo) {
        if (D.formatDateIso(t.startDt) > state.dateTo) return false;
      }
      if (state.classEnabled && state.searchQuery) {
        const q = state.searchQuery.toLowerCase();
        const places = resolveTripPlaces(t);
        const hay = [
          places.startLabel,
          places.endLabel,
          meta.partner,
          meta.cause,
          meta.note,
          D.formatDateCH(t.startDt)
        ].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  /* ---------- Data Loading (Strictly Isolated Demo vs. Real) ---------- */
  function loadModeState() {
    const demo = isDemo();
    state.tripMeta = D.loadTripMetaMap(demo);
    state.manualCharges = D.loadManualCharges(demo);
    state.aliases = D.loadCustomAliases(demo);
    state.leasingCfg = D.loadLeasingCfg(demo);
  }

  function loadActiveDataset(preserveOpen) {
    loadModeState();
    let csv = "";
    if (isDemo()) {
      const generated = D.generateDemoDataset();
      csv = generated.csv;
      state.demoDefaultMeta = generated.defaultTripMeta;
    } else {
      csv = state.rawRealCsv;
      state.demoDefaultMeta = {};
    }

    state.trips = D.parseFahrtenbuchCsv(csv);
    state.liveStatus = isDemo() ? D.generateDemoStatusJson(state.trips) : state.realLiveStatus;
    const rawCharges = D.detectChargingEvents(state.trips);
    state.zaptecSessions = isDemo()
      ? D.generateDemoZaptecSessions(state.trips, rawCharges)
      : state.realZaptecSessions;
    state.chargingEvents = D.enrichChargingEventsWithZaptec(rawCharges, state.trips, state.zaptecSessions, state.manualCharges);

    // Validate selectedMonth/Year still exist in active dataset
    const availMonths = new Set(state.trips.map(getTripMonthKey));
    const availYears = new Set(state.trips.map(getTripYearKey));
    if (state.selectedMonth !== "all" && !availMonths.has(state.selectedMonth)) state.selectedMonth = "all";
    if (state.selectedYear !== "all" && !availYears.has(state.selectedYear)) state.selectedYear = "all";

    if (!preserveOpen) {
      state.openGroups.clear();
      state.allGroupsExpanded = false;
      if (state.trips.length > 0) {
        const latest = state.trips[state.trips.length - 1];
        state.openGroups.add(`day:${D.formatDateIso(latest.startDt)}`);
      }
    }

    closeCategoryMenu();
    renderAll();
  }

  async function runGitHubSync(silent) {
    const cfg = {
      repo: $("cfgRepo").value.trim() || D.DEFAULT_REPO_CFG.repo,
      path: $("cfgPath").value.trim() || D.DEFAULT_REPO_CFG.path,
      branch: $("cfgBranch").value.trim() || D.DEFAULT_REPO_CFG.branch,
      rememberToken: $("cfgRememberToken").checked
    };
    const token = $("cfgToken").value.trim();

    D.saveRepoCfg(cfg);
    D.saveToken(token, cfg.rememberToken);

    if (!token) {
      if (!silent) {
        $("syncModalStatus").textContent = "Bitte Fine-Grained PAT eingeben.";
        showBanner("Bitte gib deinen GitHub Fine-Grained PAT im HA Sync Dialog ein.", "error");
      }
      return false;
    }

    setSyncDot("busy");
    $("syncModalStatus").textContent = "Synchronisiere CSV von GitHub…";

    try {
      const csvText = await D.fetchGitHubCsv(cfg, token);
      // Optional private aliases.json sync from private repo
      const remoteAliases = await D.fetchPrivateAliasesJson(cfg, token);
      if (Array.isArray(remoteAliases) && remoteAliases.length > 0) {
        const localAliases = D.loadCustomAliases(false);
        const byId = new Map();
        remoteAliases.forEach((a) => byId.set(a.id || `${a.name}:${a.lat}:${a.lon}`, a));
        localAliases.forEach((a) => byId.set(a.id || `${a.name}:${a.lat}:${a.lon}`, a));
        D.saveCustomAliases(Array.from(byId.values()), false);
      }

      state.rawRealCsv = csvText;

      // Optional private status.json live vehicle status sync from private repo
      const remoteStatus = await D.fetchPrivateStatusJson(cfg, token);
      if (remoteStatus && typeof remoteStatus === "object") {
        state.realLiveStatus = remoteStatus;
      }

      // Optional private driverslog-config.json -> auto-sync Zaptec without requiring a second password!
      const privRes = await D.fetchPrivateDriversLogConfig(cfg, token);
      let zapUrl = D.loadZaptecCfg().url;
      let zapPwd = D.loadZaptecPassword();
      let zapUserFilter = D.loadZaptecCfg().userFilter;
      let zapSourceNote = "";
      if (privRes && privRes.ok && privRes.config) {
        const privCfg = privRes.config;
        if (privCfg.zaptecUrl) zapUrl = String(privCfg.zaptecUrl).trim();
        if (privCfg.zaptecPassword) {
          zapPwd = String(privCfg.zaptecPassword).trim();
          zapSourceNote = "via driverslog-config.json";
        }
        if (typeof privCfg.zaptecUserFilter === "string") zapUserFilter = privCfg.zaptecUserFilter.trim();
        D.saveZaptecCfg({ url: zapUrl, userFilter: zapUserFilter, rememberPassword: D.loadZaptecCfg().rememberPassword !== false });
      }
      let zapErrMsg = "";
      if (zapUrl && zapPwd) {
        try {
          state.realZaptecSessions = await D.fetchZaptecSessions(zapUrl, zapPwd, zapUserFilter);
        } catch (zErr) {
          zapErrMsg = zErr.message;
        }
      }

      state.dataSource = "real";
      localStorage.setItem(D.STORAGE_KEYS.dataSource, "real");
      setSyncDot("ok");
      loadActiveDataset(false);
      const count = state.trips.length;
      const nowStr = D.formatTime(new Date());
      const zapNote = state.realZaptecSessions.length > 0 ? ` • ${state.realZaptecSessions.length} Zaptec-Sitzungen` : "";
      $("syncModalStatus").textContent = `Synchronisiert um ${nowStr} (${count} Fahrten${zapNote}).`;
      if (zapErrMsg) {
        $("zaptecSyncStatus").textContent = `Zaptec-Fehler${zapSourceNote ? ` (${zapSourceNote})` : ""}: ${zapErrMsg}`;
      } else {
        updateZaptecStatusText(zapSourceNote);
      }
      if (!silent) {
        showBanner(`GitHub Sync erfolgreich: ${count} Fahrten geladen${zapNote}.`, "success");
      }
      return true;
    } catch (err) {
      setSyncDot("err");
      $("syncModalStatus").textContent = `Fehler: ${err.message}`;
      if (!silent) {
        showBanner(`GitHub Sync fehlgeschlagen: ${err.message}`, "error");
      }
      return false;
    }
  }

  /* ---------- Render Header, Setup Status & Banners ---------- */
  function renderHeader() {
    const toggleBtn = $("toggleClassBtn");
    toggleBtn.classList.toggle("active", state.classEnabled);
    toggleBtn.setAttribute("aria-pressed", String(state.classEnabled));
    const lbl = $("toggleClassLabel");
    if (lbl) lbl.textContent = state.classEnabled ? "An" : "Aus";

    $("srcRealBtn").classList.toggle("active", !isDemo());
    $("srcDemoBtn").classList.toggle("active", isDemo());

    document.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === state.activeTab);
    });
    $("tabStatus").classList.toggle("hidden", state.activeTab !== "status");
    $("tabLogbook").classList.toggle("hidden", state.activeTab !== "logbook");
    $("tabStats").classList.toggle("hidden", state.activeTab !== "stats");
    $("tabLeasing").classList.toggle("hidden", state.activeTab !== "leasing");

    // Demo banners (hide "Zu Echte Daten" & customize copy when locked in pure Demo build)
    $("demoBannerStatus").classList.toggle("hidden", !isDemo());
    $("demoBannerLogbook").classList.toggle("hidden", !isDemo());
    $("demoBannerStats").classList.toggle("hidden", !isDemo());
    $("demoBannerLeasing").classList.toggle("hidden", !isDemo());
    $("switchRealFromDemo0").classList.toggle("hidden", state.demoLock);
    $("switchRealFromDemo1").classList.toggle("hidden", state.demoLock);
    $("switchRealFromDemo2").classList.toggle("hidden", state.demoLock);
    $("switchRealFromDemo3").classList.toggle("hidden", state.demoLock);
    document.querySelectorAll(".demo-guide-link").forEach((el) => {
      el.classList.toggle("hidden", !state.demoLock);
    });
    const setupDemoGuideRow = $("setupDemoGuideRow");
    if (setupDemoGuideRow) setupDemoGuideRow.classList.toggle("hidden", !state.demoLock);
    if (state.demoLock) {
      const b0 = $("demoBannerStatus").querySelector("span");
      if (b0) b0.innerHTML = "<strong>Fahrtenbuch Demo (Status)</strong> — interaktive Vorschau mit fiktivem Schweizer Fahrzeugstatus.";
      const b1 = $("demoBannerLogbook").querySelector("span");
      if (b1) b1.innerHTML = "<strong>Fahrtenbuch Demo</strong> — interaktive Vorschau mit fiktiven Schweizer Beispieldaten.";
      const b2 = $("demoBannerStats").querySelector("span");
      if (b2) b2.innerHTML = "<strong>Fahrtenbuch Demo (Statistiken)</strong> — fiktive Schweizer Auswertungen &amp; Demo-Kategorien.";
      const b3 = $("demoBannerLeasing").querySelector("span");
      if (b3) b3.innerHTML = "<strong>Fahrtenbuch Demo (Leasing)</strong> — fiktiver Demo-Leasingvertrag (01.01.2026 · 15'000 km/Jahr).";
    }

    // Hide private sync sections completely in pure ?demo=1 showcase mode
    $("setupDataSourceRow").classList.toggle("hidden", state.demoLock);
    $("setupHaSection").classList.toggle("hidden", state.demoLock);
    $("setupZaptecSection").classList.toggle("hidden", state.demoLock);
    $("setupBackupSection").classList.toggle("hidden", state.demoLock);
    $("setupStatusSummary").classList.toggle("hidden", state.demoLock);
    $("setupHaBadge").classList.toggle("hidden", state.demoLock);
    $("setupZaptecBadge").classList.toggle("hidden", state.demoLock);

    // Setup Modal Status Badges
    const haBadge = $("setupHaBadge");
    const haLabel = $("setupHaLabel");
    if (!state.demoLock && haBadge && haLabel) {
      if (state.rawRealCsv) {
        haBadge.className = "zaptec-status-pill connected";
        haLabel.textContent = `HA Sync (${state.trips.length})`;
      } else {
        haBadge.className = "zaptec-status-pill";
        haLabel.textContent = "HA: aus";
      }
    }

    const zPill = $("setupZaptecBadge");
    const zDot = $("zaptecHeaderDot");
    const zLabel = $("zaptecHeaderLabel");
    if (zPill && zDot && zLabel) {
      if (isDemo()) {
        zPill.className = "zaptec-status-pill demo";
        zDot.className = "sync-dot ok";
        zLabel.textContent = `Zaptec Demo (${state.zaptecSessions.length})`;
      } else if (state.realZaptecSessions.length > 0) {
        zPill.className = "zaptec-status-pill connected";
        zDot.className = "sync-dot ok";
        zLabel.textContent = `Zaptec (${state.realZaptecSessions.length})`;
      } else {
        zPill.className = "zaptec-status-pill";
        zDot.className = "sync-dot";
        zLabel.textContent = "Zaptec aus";
      }
    }

    updateGlobalSyncIndicator();
  }

  /* ---------- Render Tab 1: Classification ---------- */
  function renderClassificationPanel() {
    const panel = $("classificationPanel");
    panel.classList.toggle("hidden", !state.classEnabled);
    if (!state.classEnabled) return;

    // Base trips respect active year/month filter so category breakdown matches visible period
    const periodTrips = state.trips.filter((t) => {
      if (state.selectedYear !== "all" && getTripYearKey(t) !== state.selectedYear) return false;
      if (state.selectedMonth !== "all" && getTripMonthKey(t) !== state.selectedMonth) return false;
      return true;
    });

    const totals = { geschaeftlich: { km: 0, n: 0 }, arbeitsweg: { km: 0, n: 0 }, privat: { km: 0, n: 0 }, offen: { km: 0, n: 0 } };
    let grandKm = 0;
    for (const t of periodTrips) {
      const cat = getTripMeta(t.id).category;
      const bucket = totals[cat] || totals.offen;
      bucket.km += t.distKm || 0;
      bucket.n += 1;
      grandKm += t.distKm || 0;
    }

    $("classBar").innerHTML = CATEGORIES.map((c) => {
      const pct = grandKm > 0 ? (totals[c.key].km / grandKm) * 100 : 0;
      return `<div class="class-bar-seg" style="width:${pct.toFixed(2)}%; background:${c.color};" title="${c.label}: ${pct.toFixed(1)}%"></div>`;
    }).join("");

    $("classTiles").innerHTML = CATEGORIES.map((c) => {
      const b = totals[c.key];
      const pct = grandKm > 0 ? (b.km / grandKm) * 100 : 0;
      const active = state.filterCategory === c.key ? " active" : "";
      return `
        <button class="class-tile${active}" type="button" data-cat-filter="${c.key}">
          <div class="class-tile-head">
            <span class="cat-dot" style="background:${c.color}"></span>
            <span>${c.label}</span>
          </div>
          <div class="class-tile-val tabular">${D.formatSwissDecimal(b.km, 1)} km</div>
          <div class="class-tile-sub tabular">${pct.toFixed(1)}% • ${b.n} Fahrten</div>
        </button>
      `;
    }).join("");
  }

  /* ---------- Floating Category Dropdown Menu (Punkt 2) ---------- */
  function openCategoryMenu(tripId, anchorBtn) {
    const pop = $("catMenuPopover");
    if (state.activeCatMenuTripId === tripId && !pop.classList.contains("hidden")) {
      closeCategoryMenu();
      return;
    }
    state.activeCatMenuTripId = tripId;
    const current = getTripMeta(tripId).category;

    pop.innerHTML = CATEGORIES.map((c) => `
      <button class="cat-menu-item${c.key === current ? " active" : ""}" type="button" role="menuitem" data-select-cat="${c.key}">
        <span class="cat-menu-left">
          <span class="cat-dot" style="background:${c.color}"></span>
          <span>${c.label}</span>
        </span>
        <span style="color:var(--accent-bright); font-size:12px;">${c.key === current ? "✓" : ""}</span>
      </button>
    `).join("");

    pop.classList.remove("hidden");
    const rect = anchorBtn.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    let top = rect.bottom + 6;
    if (top + popRect.height > window.innerHeight - 12) {
      top = Math.max(12, rect.top - popRect.height - 6);
    }
    let left = rect.left;
    if (left + popRect.width > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - popRect.width - 12);
    }
    pop.style.top = `${top}px`;
    pop.style.left = `${left}px`;
  }

  function closeCategoryMenu() {
    state.activeCatMenuTripId = null;
    const pop = $("catMenuPopover");
    if (pop) pop.classList.add("hidden");
  }

  /* ---------- Contextual Month / Year Filter Strip (Punkt 3) ---------- */
  function renderPeriodSubFilter() {
    const strip = $("periodSubFilter");
    const showMonths = state.hierarchyView === "months" || state.selectedMonth !== "all";
    const showYears = state.hierarchyView === "years" || state.selectedYear !== "all";

    if ((!showMonths && !showYears) || state.trips.length === 0) {
      strip.classList.add("hidden");
      strip.innerHTML = "";
      return;
    }

    const parts = [];
    if (showYears) {
      const years = buildYearsList(state.trips);
      parts.push(`<span class="subfilter-label">Jahr filtern:</span>`);
      parts.push(`<button class="filter-pill${state.selectedYear === "all" ? " active" : ""}" type="button" data-select-year="all">Alle Jahre</button>`);
      years.forEach((y) => {
        parts.push(`<button class="filter-pill${state.selectedYear === y.yearKey ? " active" : ""}" type="button" data-select-year="${y.yearKey}">${y.yearKey} (${y.trips.length})</button>`);
      });
    }

    if (showMonths) {
      const baseTrips = state.selectedYear === "all"
        ? state.trips
        : state.trips.filter((t) => getTripYearKey(t) === state.selectedYear);
      const months = buildMonthsList(baseTrips);
      if (parts.length > 0) parts.push(`<span style="width:1px; height:18px; background:var(--border); margin:0 4px;"></span>`);
      parts.push(`<span class="subfilter-label">Monat filtern:</span>`);
      parts.push(`<button class="filter-pill${state.selectedMonth === "all" ? " active" : ""}" type="button" data-select-month="all">Alle Monate</button>`);
      months.forEach((m) => {
        parts.push(`<button class="filter-pill${state.selectedMonth === m.monthKey ? " active" : ""}" type="button" data-select-month="${m.monthKey}">${D.formatMonthShort(m.year, m.monthIdx)}</button>`);
      });
    }

    strip.innerHTML = parts.join("");
    strip.classList.remove("hidden");
  }

  /* ---------- 4-Tier Collapsible Chronology (Year -> Month -> Week -> Day -> Trip) ---------- */
  function renderMetricGrid(distKm, avgCons, includeChevron) {
    const kmTxt = `${D.formatSwissDecimal(distKm, 1)} km`;
    const consTxt = avgCons !== null ? `${D.formatSwissDecimal(avgCons, 1)} kWh/100km` : "– kWh/100km";
    const consCls = avgCons !== null ? "metric-cons tabular" : "metric-cons muted tabular";
    return `
      <div class="metric-grid">
        <span class="metric-km tabular">${kmTxt}</span>
        <span class="${consCls}">${consTxt}</span>
        ${includeChevron ? chevronSvg() : `<span class="chevron" style="opacity:0.45; display:grid; place-items:center;">›</span>`}
      </div>
    `;
  }

  function renderChargeRow(ev) {
    const coord = getEffectiveCoord(ev.rawLoc, ev.coord);
    const loc = D.resolvePlaceSync(ev.rawLoc, coord, state.aliases, state.geoCache, isDemo()).label;
    const socPart = ev.socFrom !== null && ev.socTo !== null
      ? `${Math.round(ev.socFrom)}% → ${Math.round(ev.socTo)}% (+${Math.round(ev.socDelta)}%)`
      : "SoC erhöht";

    if (ev.costInfo) {
      const c = ev.costInfo;
      const isManual = c.source === "manual";
      const badge = isManual
        ? `<span class="charge-badge-manual">Manuell</span>`
        : `<span class="charge-badge-zaptec">Zaptec</span>`;
      const title = isManual ? esc(c.charger) : `Zaptec · ${esc(c.charger)}`;
      const details = [
        socPart,
        c.avgKw ? `${D.formatSwissDecimal(c.avgKw, 1)} kW` : "",
        c.durationMin ? D.formatDurationMin(c.durationMin) : "",
        c.priceRpKwh ? `${D.formatSwissDecimal(c.priceRpKwh, 1)} Rp./kWh` : "",
        c.lossPct !== null ? `Ladeverlust ${D.formatSwissDecimal(c.lossPct, 1)}%` : ""
      ].filter(Boolean).join(" • ");
      return `
        <div class="charge-row">
          <div class="charge-left">
            <div class="charge-icon" aria-hidden="true">⚡</div>
            <div style="min-width:0;">
              <div class="charge-title">${title}${badge}</div>
              <div class="charge-sub">${details}</div>
            </div>
          </div>
          <div class="charge-actions-right">
            <div class="charge-right tabular">
              <span>${c.energyKwh !== null ? `+${D.formatSwissDecimal(c.energyKwh, 1)} kWh` : ""}</span>
              ${c.costChf !== null ? `<span class="charge-cost-pill">CHF ${D.formatSwissDecimal(c.costChf, 2)}</span>` : ""}
            </div>
            <button class="btn btn-sm" type="button" data-edit-charge="${esc(ev.id)}" title="Ladekosten bearbeiten">✎</button>
          </div>
        </div>
      `;
    }

    const kwhPart = ev.estKwh !== null ? `+${D.formatSwissDecimal(ev.estKwh, 1)} kWh` : "";
    const rangePart = ev.rangeDelta !== null && ev.rangeDelta > 0 ? `• +${ev.rangeDelta} km Reichweite` : "";
    const hasAnyZaptec = state.zaptecSessions.length > 0;
    return `
      <div class="charge-row">
        <div class="charge-left">
          <div class="charge-icon" aria-hidden="true">⚡</div>
          <div style="min-width:0;">
            <div class="charge-title">${hasAnyZaptec ? "Externer Ladevorgang erkannt" : "Ladevorgang erkannt"}</div>
            <div class="charge-sub">${esc(loc)} • ${socPart} ${rangePart}</div>
          </div>
        </div>
        <div class="charge-actions-right">
          <div class="charge-right tabular"><span>${kwhPart || `+${ev.rangeDelta || 0} km`}</span></div>
          <button class="btn btn-soft btn-sm" type="button" data-edit-charge="${esc(ev.id)}">+ Kosten</button>
        </div>
      </div>
    `;
  }

  function renderTripRow(trip, chargeBefore) {
    const places = resolveTripPlaces(trip);
    const meta = getTripMeta(trip.id);
    const catInfo = getCategoryInfo(meta.category);
    const odoStr = (trip.startKm !== null && trip.endKm !== null)
      ? `${D.formatSwissInt(trip.startKm)} → ${D.formatSwissInt(trip.endKm)} km`
      : "";
    const socStr = (trip.socStart !== null && trip.socEnd !== null)
      ? `${Math.round(trip.socStart)}% → ${Math.round(trip.socEnd)}%`
      : "";

    const preBadge = trip.precond.active
      ? (trip.precond.mode === "timer"
        ? `<span class="badge-precond timer">🕒 ${esc(trip.precond.short)}</span>`
        : `<span class="badge-precond">❄️ ${esc(trip.precond.short)}</span>`)
      : "";

    const chainBadge = state.classEnabled && meta.chained
      ? `<span class="badge-chain">🔗 Verkettet</span>`
      : "";

    const catPill = state.classEnabled
      ? `<button class="cat-pill ${meta.category}" type="button" data-open-cat-menu="${trip.id}" aria-haspopup="menu" title="Kategorie wählen">
           <span class="cat-dot" style="background:${catInfo.color}; width:6px; height:6px;"></span>
           <span>${catInfo.label}</span>
           <span style="opacity:0.75; font-size:9.5px; margin-left:1px;">▾</span>
         </button>`
      : "";

    const noteLine = state.classEnabled && (meta.partner || meta.cause || meta.note)
      ? `<div class="trip-note-preview">${esc([meta.partner, meta.cause, meta.note].filter(Boolean).join(" • "))}</div>`
      : "";

    return `
      ${chargeBefore ? renderChargeRow(chargeBefore) : ""}
      <div class="trip-row" data-trip-id="${trip.id}" role="button" tabindex="0">
        <div class="trip-left">
          <div class="trip-top-meta tabular">
            <span class="trip-num">#${trip.tripNumber}</span>
            <span>${D.formatTime(trip.startDt)} → ${D.formatTime(trip.endDt)}</span>
            ${trip.durationMin ? `<span>(${D.formatDurationMin(trip.durationMin)})</span>` : ""}
            ${odoStr ? `<span class="trip-odo-desktop">• ${odoStr}</span>` : ""}
            ${socStr ? `<span class="trip-soc">• ${socStr}</span>` : ""}
            ${preBadge}
            ${catPill}
            ${chainBadge}
          </div>
          <div class="trip-route">
            <span>${esc(places.startLabel)}</span>
            <span class="trip-arrow">→</span>
            <span>${esc(places.endLabel)}</span>
          </div>
          ${noteLine}
        </div>
        ${renderMetricGrid(trip.distKm, trip.displayCons, false)}
      </div>
    `;
  }

  function renderGroupChargeBadge(trips, chargeByBeforeTripId, isOpen) {
    if (isOpen) return "";
    const charges = trips.map((t) => chargeByBeforeTripId.get(t.id)).filter(Boolean);
    if (charges.length === 0) return "";
    let totalKwh = 0;
    let hasKwh = false;
    let totalChf = 0;
    let hasChf = false;
    let totalSocDelta = 0;
    for (const ev of charges) {
      const ci = ev.costInfo;
      const kwh = ci && ci.energyKwh !== null ? ci.energyKwh : ev.estKwh;
      if (kwh !== null && kwh !== undefined && kwh > 0) {
        totalKwh += kwh;
        hasKwh = true;
      }
      if (ci && ci.costChf !== null && ci.costChf !== undefined) {
        totalChf += ci.costChf;
        hasChf = true;
      }
      if (ev.socDelta !== null && ev.socDelta > 0) {
        totalSocDelta += ev.socDelta;
      }
    }
    const parts = [];
    if (hasKwh) parts.push(`+${D.formatSwissDecimal(totalKwh, 1)} kWh`);
    else if (totalSocDelta > 0) parts.push(`+${Math.round(totalSocDelta)}%`);
    if (hasChf) parts.push(`CHF ${D.formatSwissDecimal(totalChf, 2)}`);
    if (parts.length === 0) return "";
    const sessionCount = charges.reduce((acc, ev) => acc + ((ev.costInfo && ev.costInfo.sessionCount) || 1), 0);
    return `<span class="day-charge-pill tabular">${sessionCount}× ⚡ ${parts.join(", ")}</span>`;
  }

  function renderDayCard(dayObj, chargeByBeforeTripId) {
    const key = `day:${dayObj.dateKey}`;
    const isOpen = state.openGroups.has(key);
    const stats = calcWeightedStats(dayObj.trips);
    const dateObj = dayObj.trips[0].startDt;
    const weekday = D.formatWeekdayShort(dateObj);
    const title = D.formatDateCH(dateObj);
    const tripCountLabel = `${stats.count} ${stats.count === 1 ? "Fahrt" : "Fahrten"}`;
    const sortedDayTrips = dayObj.trips.slice().sort((a, b) => a.startDt.getTime() - b.startDt.getTime());
    const chargeBadge = renderGroupChargeBadge(sortedDayTrips, chargeByBeforeTripId, isOpen);

    return `
      <div class="group-card level-day${isOpen ? " open" : ""}">
        <button class="group-header" type="button" data-toggle-group="${key}" aria-expanded="${isOpen}">
          <div class="group-left">
            <span class="level-badge day">${weekday}</span>
            <span class="group-title tabular">${title}</span>
            <span class="group-meta tabular">• ${tripCountLabel}</span>
          </div>
          <div class="group-right">
            ${chargeBadge}
            ${renderMetricGrid(stats.totalKm, stats.avgCons, true)}
          </div>
        </button>
        ${isOpen ? `
          <div class="group-body trips-nested">
            ${sortedDayTrips.map((t) => renderTripRow(t, chargeByBeforeTripId.get(t.id))).join("")}
          </div>
        ` : ""}
      </div>
    `;
  }

  function renderWeekCard(weekObj, chargeByBeforeTripId) {
    const key = `week:${weekObj.weekKey}`;
    const isOpen = state.openGroups.has(key);
    const stats = calcWeightedStats(weekObj.trips);
    const title = D.getWeekRangeLabel(weekObj.monday);
    const tripCountLabel = `${stats.count} ${stats.count === 1 ? "Fahrt" : "Fahrten"}`;
    const chargeBadge = renderGroupChargeBadge(weekObj.trips, chargeByBeforeTripId, isOpen);

    return `
      <div class="group-card level-week${isOpen ? " open" : ""}">
        <button class="group-header" type="button" data-toggle-group="${key}" aria-expanded="${isOpen}">
          <div class="group-left">
            <span class="level-badge week">KW ${weekObj.kw}</span>
            <span class="group-title tabular">${title}</span>
            <span class="group-meta tabular">• ${tripCountLabel}</span>
          </div>
          <div class="group-right">
            ${chargeBadge}
            ${renderMetricGrid(stats.totalKm, stats.avgCons, true)}
          </div>
        </button>
        ${isOpen ? `
          <div class="group-body nested">
            ${weekObj.days.map((d) => renderDayCard(d, chargeByBeforeTripId)).join("")}
          </div>
        ` : ""}
      </div>
    `;
  }

  function renderMonthCard(monthObj, chargeByBeforeTripId) {
    const key = `month:${monthObj.monthKey}`;
    const isOpen = state.openGroups.has(key);
    const stats = calcWeightedStats(monthObj.trips);
    const title = D.formatMonthName(monthObj.year, monthObj.monthIdx);
    const tripCountLabel = `${stats.count} ${stats.count === 1 ? "Fahrt" : "Fahrten"}`;
    const chargeBadge = renderGroupChargeBadge(monthObj.trips, chargeByBeforeTripId, isOpen);

    return `
      <div class="group-card level-month${isOpen ? " open" : ""}">
        <button class="group-header" type="button" data-toggle-group="${key}" aria-expanded="${isOpen}">
          <div class="group-left">
            <span class="level-badge month">Monat</span>
            <span class="group-title">${title}</span>
            <span class="group-meta tabular">• ${tripCountLabel}</span>
          </div>
          <div class="group-right">
            ${chargeBadge}
            ${renderMetricGrid(stats.totalKm, stats.avgCons, true)}
          </div>
        </button>
        ${isOpen ? `
          <div class="group-body nested">
            ${monthObj.weeks.map((w) => renderWeekCard(w, chargeByBeforeTripId)).join("")}
          </div>
        ` : ""}
      </div>
    `;
  }

  function renderYearCard(yearObj, chargeByBeforeTripId) {
    const key = `year:${yearObj.yearKey}`;
    const isOpen = state.openGroups.has(key);
    const stats = calcWeightedStats(yearObj.trips);
    const tripCountLabel = `${stats.count} ${stats.count === 1 ? "Fahrt" : "Fahrten"}`;
    const chargeBadge = renderGroupChargeBadge(yearObj.trips, chargeByBeforeTripId, isOpen);

    return `
      <div class="group-card level-year${isOpen ? " open" : ""}">
        <button class="group-header" type="button" data-toggle-group="${key}" aria-expanded="${isOpen}">
          <div class="group-left">
            <span class="level-badge year">Jahr</span>
            <span class="group-title">${yearObj.yearKey}</span>
            <span class="group-meta tabular">• ${tripCountLabel}</span>
          </div>
          <div class="group-right">
            ${chargeBadge}
            ${renderMetricGrid(stats.totalKm, stats.avgCons, true)}
          </div>
        </button>
        ${isOpen ? `
          <div class="group-body nested">
            ${yearObj.months.map((m) => renderMonthCard(m, chargeByBeforeTripId)).join("")}
          </div>
        ` : ""}
      </div>
    `;
  }

  function buildDaysList(trips) {
    const map = new Map();
    for (const t of trips) {
      const dk = D.formatDateIso(t.startDt);
      if (!map.has(dk)) map.set(dk, { dateKey: dk, trips: [] });
      map.get(dk).trips.push(t);
    }
    return Array.from(map.values()).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }

  function buildWeeksList(trips) {
    const map = new Map();
    for (const t of trips) {
      const monday = D.getMonday(t.startDt);
      const wkKey = D.formatDateIso(monday);
      if (!map.has(wkKey)) {
        map.set(wkKey, { weekKey: wkKey, monday, kw: D.getIsoWeekNumber(monday), trips: [] });
      }
      map.get(wkKey).trips.push(t);
    }
    return Array.from(map.values())
      .sort((a, b) => b.weekKey.localeCompare(a.weekKey))
      .map((w) => Object.assign(w, { days: buildDaysList(w.trips) }));
  }

  function buildMonthsList(trips) {
    const map = new Map();
    for (const t of trips) {
      const y = t.startDt.getFullYear();
      const m = t.startDt.getMonth();
      const mk = `${y}-${String(m + 1).padStart(2, "0")}`;
      if (!map.has(mk)) map.set(mk, { monthKey: mk, year: y, monthIdx: m, trips: [] });
      map.get(mk).trips.push(t);
    }
    return Array.from(map.values())
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey))
      .map((mo) => Object.assign(mo, { weeks: buildWeeksList(mo.trips) }));
  }

  function buildYearsList(trips) {
    const map = new Map();
    for (const t of trips) {
      const yk = String(t.startDt.getFullYear());
      if (!map.has(yk)) map.set(yk, { yearKey: yk, year: t.startDt.getFullYear(), trips: [] });
      map.get(yk).trips.push(t);
    }
    return Array.from(map.values())
      .sort((a, b) => b.yearKey.localeCompare(a.yearKey))
      .map((yr) => Object.assign(yr, { months: buildMonthsList(yr.trips) }));
  }

  function renderTimeline(filteredTrips) {
    const container = $("timelineContainer");
    const visStats = calcWeightedStats(filteredTrips);
    const countPart = filteredTrips.length === state.trips.length
      ? `${filteredTrips.length} Fahrten`
      : `${filteredTrips.length} von ${state.trips.length} Fahrten`;
    $("visibleCountLabel").textContent = filteredTrips.length > 0
      ? `${countPart} · ${D.formatSwissDecimal(visStats.totalKm, 1)} km`
      : countPart;

    document.querySelectorAll("#hierarchyPills .filter-pill").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === state.hierarchyView);
    });
    $("toggleAllGroupsBtn").textContent = state.allGroupsExpanded ? "Alle einklappen" : "Alle ausklappen";
    renderPeriodSubFilter();

    if (filteredTrips.length === 0) {
      if (!isDemo() && state.trips.length === 0) {
        container.innerHTML = `
          <div class="empty-state">
            <div style="font-size:15px; font-weight:600; color:#fff;">Noch keine echten CSV-Daten geladen</div>
            <div style="max-width:420px; font-size:13px;">Verbinde dich über <strong>HA Sync</strong> mit deinem privaten GitHub-Repo <code>pasci01-cpu/fahrtenbuch-data</code> oder wechsle oben auf <strong>Demo 2026</strong>.</div>
            <div class="form-actions">
              <button class="btn btn-accent" type="button" id="emptyOpenSyncBtn">HA Sync öffnen</button>
              <button class="btn" type="button" id="emptySwitchDemoBtn">Demo 2026 ansehen</button>
            </div>
          </div>
        `;
        const sBtn = $("emptyOpenSyncBtn");
        if (sBtn) sBtn.onclick = openSyncModal;
        const dBtn = $("emptySwitchDemoBtn");
        if (dBtn) dBtn.onclick = () => switchDataSource("demo");
      } else {
        container.innerHTML = `
          <div class="empty-state">
            <div style="font-size:15px; font-weight:600; color:#fff;">Keine Fahrten für die aktuellen Filter gefunden</div>
            <button class="btn btn-sm" type="button" id="emptyResetFiltersBtn">Filter zurücksetzen</button>
          </div>
        `;
        const rBtn = $("emptyResetFiltersBtn");
        if (rBtn) rBtn.onclick = clearFilters;
      }
      return;
    }

    const chargeByBefore = new Map();
    state.chargingEvents.forEach((ev) => chargeByBefore.set(ev.beforeTripId, ev));

    if (state.hierarchyView === "days") {
      container.innerHTML = buildDaysList(filteredTrips).map((d) => renderDayCard(d, chargeByBefore)).join("");
      return;
    }
    if (state.hierarchyView === "weeks") {
      container.innerHTML = buildWeeksList(filteredTrips).map((w) => renderWeekCard(w, chargeByBefore)).join("");
      return;
    }
    if (state.hierarchyView === "months") {
      container.innerHTML = buildMonthsList(filteredTrips).map((m) => renderMonthCard(m, chargeByBefore)).join("");
      return;
    }
    if (state.hierarchyView === "years") {
      container.innerHTML = buildYearsList(filteredTrips).map((y) => renderYearCard(y, chargeByBefore)).join("");
      return;
    }

    // Default "Alle" — 4-tier collapsible hierarchy (Monday week start):
    // 1) Current week (Mon–Sun) -> individual Day cards
    // 2) Earlier weeks in current month -> Week cards (KW)
    // 3) Earlier months in current year -> Month cards
    // 4) Earlier years -> collapsible Year cards
    const refTrip = filteredTrips[filteredTrips.length - 1];
    const refDate = refTrip.startDt;
    const currentWeekMonday = D.getMonday(refDate);
    const currentWeekKey = D.formatDateIso(currentWeekMonday);
    const currentMonthKey = getTripMonthKey(refTrip);
    const currentYearKey = getTripYearKey(refTrip);

    const currentWeekTrips = [];
    const earlierSameMonthTrips = [];
    const earlierSameYearTrips = [];
    const earlierYearsTrips = [];

    for (const t of filteredTrips) {
      const mondayKey = D.formatDateIso(D.getMonday(t.startDt));
      const monthKey = getTripMonthKey(t);
      const yearKey = getTripYearKey(t);
      if (mondayKey === currentWeekKey) {
        currentWeekTrips.push(t);
      } else if (monthKey === currentMonthKey) {
        earlierSameMonthTrips.push(t);
      } else if (yearKey === currentYearKey) {
        earlierSameYearTrips.push(t);
      } else {
        earlierYearsTrips.push(t);
      }
    }

    const parts = [];
    if (currentWeekTrips.length > 0) {
      parts.push(`<div class="section-title" style="padding:2px 4px;">Aktuelle Woche (KW ${D.getIsoWeekNumber(currentWeekMonday)})</div>`);
      buildDaysList(currentWeekTrips).forEach((d) => parts.push(renderDayCard(d, chargeByBefore)));
    }
    if (earlierSameMonthTrips.length > 0) {
      parts.push(`<div class="section-title" style="padding:8px 4px 2px;">Frühere Wochen im ${D.formatMonthName(refDate.getFullYear(), refDate.getMonth())}</div>`);
      buildWeeksList(earlierSameMonthTrips).forEach((w) => parts.push(renderWeekCard(w, chargeByBefore)));
    }
    if (earlierSameYearTrips.length > 0) {
      parts.push(`<div class="section-title" style="padding:8px 4px 2px;">Frühere Monate ${currentYearKey}</div>`);
      buildMonthsList(earlierSameYearTrips).forEach((m) => parts.push(renderMonthCard(m, chargeByBefore)));
    }
    if (earlierYearsTrips.length > 0) {
      parts.push(`<div class="section-title" style="padding:8px 4px 2px;">Frühere Jahre</div>`);
      buildYearsList(earlierYearsTrips).forEach((y) => parts.push(renderYearCard(y, chargeByBefore)));
    }

    container.innerHTML = parts.join("");
  }

  /* ---------- Trip Detail Modal ---------- */
  function renderEndpointRow(which, tagLabel, label, info, coord, rawText) {
    const isAlias = info && info.source === "alias";
    const radiusTxt = isAlias && info.alias ? ` · ${info.alias.radiusM || 250} m` : "";
    const badge = isAlias ? `<span class="alias-badge">✓ Alias${radiusTxt}</span>` : "";
    const btnCls = isAlias ? "btn btn-soft btn-sm" : "btn btn-sm";
    const btnTxt = isAlias ? "Alias bearbeiten" : "+ Alias erstellen";
    const canEdit = Boolean(coord) || Boolean(rawText);

    return `
      <div class="endpoint-row${isAlias ? " is-alias" : ""}">
        <div class="endpoint-info">
          <div class="endpoint-tag">${tagLabel}${badge}</div>
          <div class="endpoint-name">${esc(label)}</div>
          <div class="endpoint-coord tabular">${coord ? `${coord.lat.toFixed(5)}, ${coord.lon.toFixed(5)}` : esc(rawText || "–")}</div>
        </div>
        ${canEdit ? `<button class="${btnCls}" type="button" data-edit-alias="${which}">${btnTxt}</button>` : ""}
      </div>
      <div id="aliasEditor${which === "start" ? "Start" : "End"}" class="alias-editor hidden"></div>
    `;
  }

  function openTripDetail(tripId) {
    const trip = state.trips.find((t) => t.id === tripId);
    if (!trip) return;
    closeCategoryMenu();
    state.activeDetailTripId = tripId;
    state.detailRouteCoords = null;
    state.pickingTurnaround = false;

    const places = resolveTripPlaces(trip);
    const meta = getTripMeta(trip.id);
    const startCoord = places.startCoord;
    const endCoord = places.endCoord;
    const roundTrip = D.isRoundTrip(trip);
    const hasTrack = Array.isArray(trip.trackPoints) && trip.trackPoints.length >= 2;

    $("detailModalTitle").textContent = `Fahrt #${trip.tripNumber} • ${D.formatWeekdayShort(trip.startDt)}, ${D.formatDateCH(trip.startDt)}`;
    $("detailModalSubtitle").textContent = `${D.formatTime(trip.startDt)} → ${D.formatTime(trip.endDt)} (${D.formatDurationMin(trip.durationMin)}${trip.hasExactDrivenTime ? " · Bordcomputer" : ""}) • ${D.formatSwissDecimal(trip.distKm, 1)} km`;

    let gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(places.endLabel)}`;
    if (startCoord && endCoord) {
      const wp = meta.turnaroundCoord ? `&waypoints=${meta.turnaroundCoord.lat},${meta.turnaroundCoord.lon}` : "";
      gmapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${startCoord.lat},${startCoord.lon}&destination=${endCoord.lat},${endCoord.lon}${wp}&travelmode=driving`;
    }

    const weatherInfo = D.describeWeather(trip.weatherRaw, null);
    const useGpsWeather = !isDemo() && Boolean(startCoord || endCoord);
    const tempDisplay = useGpsWeather
      ? "Lade via GPS…"
      : (trip.hasValidCsvTemp
        ? (trip.ambientTempStart !== null && trip.ambientTempEnd !== null && trip.ambientTempStart !== trip.ambientTempEnd
          ? `${D.formatSwissDecimal(trip.ambientTempStart, 1)}°C → ${D.formatSwissDecimal(trip.ambientTempEnd, 1)}°C`
          : `${D.formatSwissDecimal(trip.ambientTempStart ?? trip.ambientTempEnd, 1)}°C`)
        : "Lade via Open-Meteo…");
    const weatherDisplay = useGpsWeather
      ? "Lade via GPS…"
      : (trip.weatherRaw ? `${weatherInfo.icon} ${esc(weatherInfo.label)}` : "Lade via Open-Meteo…");
    const weatherSub = useGpsWeather
      ? "Open-Meteo (Fahrort)"
      : (trip.weatherRaw ? "Demo / HA-Log" : "Open-Meteo");

    const altDisplayStart = trip.altStart !== null ? `${Math.round(trip.altStart)} m` : "–";
    const altDisplayEnd = trip.altEnd !== null ? `${Math.round(trip.altEnd)} m` : "–";
    const altDisplayDiff = trip.altDiff !== null ? `${trip.altDiff >= 0 ? "+" : ""}${Math.round(trip.altDiff)} m` : "–";

    const battSub = trip.hasValidBattTemp
      ? `Batterie: ${Math.round(trip.battTempStart ?? trip.battTempEnd)}°C → ${Math.round(trip.battTempEnd ?? trip.battTempStart)}°C`
      : "Komfortstatus";

    $("detailModalBody").innerHTML = `
      <!-- Map -->
      <div class="map-shell">
        <div id="detailMap"></div>
        <div class="map-overlay-top">
          <span id="mapRouteBadge" class="map-badge tabular">${D.formatSwissDecimal(trip.distKm, 1)} km • ${D.formatDurationMin(trip.durationMin)}${hasTrack ? ` • Track (${trip.trackPoints.length} Pkt)` : ""}</span>
        </div>
        <div class="map-overlay-bottom">
          <button id="toggleMapStyleBtn" class="btn btn-sm" type="button">${state.detailMapTileMode === "dark" ? "OSM Hell" : "Dark Map"}</button>
          <a class="btn btn-accent btn-sm" href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">Google Maps ↗</a>
        </div>
      </div>

      <!-- Start / Ziel + GPS Alias Editor (Punkt 4) -->
      <div class="detail-section">
        <h3 class="section-title">Route &amp; GPS-Aliase</h3>
        <div class="endpoint-list">
          ${renderEndpointRow("start", "Startort", places.startLabel, places.startInfo, startCoord, trip.startRaw)}
          ${renderEndpointRow("end", "Zielort", places.endLabel, places.endInfo, endCoord, trip.endRaw)}
        </div>
      </div>

      <!-- EV Energie & Reichweite -->
      <div class="detail-section">
        <h3 class="section-title">EV Energie &amp; Reichweite</h3>
        <div class="detail-grid tabular">
          <div class="stat-box">
            <div class="stat-box-label">Bordcomputer (ab Start)</div>
            <div class="stat-box-val accent">${trip.consBoardStart !== null ? `${D.formatSwissDecimal(trip.consBoardStart, 1)} kWh/100km` : "–"}</div>
            <div class="stat-box-sub">${trip.consBoardReset !== null ? `Ab Reset: ${D.formatSwissDecimal(trip.consBoardReset, 1)} kWh/100km` : "–"}</div>
          </div>
          <div class="stat-box">
            <div class="stat-box-label">SoC-Verlauf &amp; Energie</div>
            <div class="stat-box-val">${trip.socStart !== null && trip.socEnd !== null ? `${Math.round(trip.socStart)}% → ${Math.round(trip.socEnd)}%` : "–"}</div>
            <div class="stat-box-sub">${trip.energySocKwh !== null ? `${D.formatSwissDecimal(trip.energySocKwh, 2)} kWh` : "–"}${trip.consSoc !== null ? ` (${D.formatSwissDecimal(trip.consSoc, 1)} kWh/100)` : ""}</div>
          </div>
          <div class="stat-box">
            <div class="stat-box-label">Restreichweite</div>
            <div class="stat-box-val">${trip.rangeStart !== null && trip.rangeEnd !== null ? `${Math.round(trip.rangeStart)} → ${Math.round(trip.rangeEnd)} km` : "–"}</div>
            <div class="stat-box-sub">${trip.rangeDiff !== null ? `Δ ${trip.rangeDiff >= 0 ? "+" : ""}${Math.round(trip.rangeDiff)} km` : "–"}</div>
          </div>
          <div class="stat-box">
            <div class="stat-box-label">Ø Tempo &amp; Kilometerstand</div>
            <div class="stat-box-val">${trip.avgSpeed !== null ? `${Math.round(trip.avgSpeed)} km/h` : "–"}</div>
            <div class="stat-box-sub">${trip.startKm !== null && trip.endKm !== null ? `${D.formatSwissInt(trip.startKm)} → ${D.formatSwissInt(trip.endKm)} km` : "–"}</div>
          </div>
        </div>
      </div>

      <!-- Höhenprofil (Punkt 5) -->
      <div class="detail-section">
        <h3 class="section-title">
          <span>Höhenprofil</span>
          <span id="elevSummaryTag" class="tabular" style="font-weight:600; color:var(--text);">Start ${altDisplayStart} → Ziel ${altDisplayEnd} (${altDisplayDiff})</span>
        </h3>
        ${roundTrip && !hasTrack ? `
          <div id="roundtripBox" class="roundtrip-hint">
            <span>${meta.turnaroundCoord
              ? "Wendepunkt manuell gesetzt – Route & Höhenprofil werden über Start → Wendepunkt → Ziel berechnet."
              : `Rundfahrt (Start ≈ Ziel, ${D.formatSwissDecimal(trip.distKm, 1)} km) ohne gespeicherte Zwischenpunkte. Künftige Fahrten mit HA Track-Points zeigen das Profil automatisch.`
            }</span>
            <div class="form-actions">
              <button id="pickTurnaroundBtn" class="btn btn-soft btn-sm" type="button">${meta.turnaroundCoord ? "Wendepunkt ändern" : "Wendepunkt auf Karte setzen"}</button>
              ${meta.turnaroundCoord ? `<button id="clearTurnaroundBtn" class="btn btn-sm" type="button">Zurücksetzen</button>` : ""}
            </div>
          </div>
        ` : ""}
        <div id="elevChartBox" class="elev-chart-wrap">
          <div class="kpi-sub">Lade Höhenprofil über Open-Meteo…</div>
        </div>
      </div>

      <!-- Komfort & Wetter (Punkt 6: echte Open-Meteo Fallbacks, KEIN Reifendruck/Eco/12V) -->
      <div class="detail-section">
        <h3 class="section-title">Komfort &amp; Wetter</h3>
        <div class="detail-grid tabular">
          <div class="stat-box">
            <div class="stat-box-label">Vorklimatisierung</div>
            <div class="stat-box-val">${trip.precond.active ? `${trip.precond.mode === "timer" ? "🕒" : "❄️"} ${esc(trip.precond.label)}` : "Aus"}</div>
            <div class="stat-box-sub">${battSub}</div>
          </div>
          <div class="stat-box">
            <div class="stat-box-label">Aussentemperatur</div>
            <div id="detailTempVal" class="stat-box-val">${esc(tempDisplay)}</div>
            <div id="detailTempSub" class="stat-box-sub">${weatherSub}</div>
          </div>
          <div class="stat-box">
            <div class="stat-box-label">Wetterlage</div>
            <div id="detailWeatherVal" class="stat-box-val">${weatherDisplay}</div>
            <div id="detailWeatherSub" class="stat-box-sub">${weatherSub}</div>
          </div>
        </div>
      </div>

      <!-- Klassifizierung & Notizen -->
      <div class="detail-section">
        <h3 class="section-title">
          <span>Klassifizierung &amp; Notizen (lokal gespeichert)</span>
          <span style="font-size:11px; color:var(--emerald); text-transform:none;">Ohne 7-Tage-Sperre</span>
        </h3>
        <div class="form-grid">
          <div class="field">
            <label for="metaCategory">Kategorie</label>
            <select id="metaCategory" class="select">
              ${CATEGORIES.map((c) => `<option value="${c.key}"${meta.category === c.key ? " selected" : ""}>${c.label}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label for="metaPartner">Geschäftspartner</label>
            <input id="metaPartner" class="input" type="text" value="${esc(meta.partner)}" placeholder="z. B. Kunde / Firma" />
          </div>
          <div class="field">
            <label for="metaCause">Anlass</label>
            <input id="metaCause" class="input" type="text" value="${esc(meta.cause)}" placeholder="z. B. Kundenbesuch, Skitag" />
          </div>
        </div>
        <div class="field">
          <label for="metaNote">Notiz</label>
          <textarea id="metaNote" class="textarea" rows="2" placeholder="Optionale Bemerkungen zur Fahrt…">${esc(meta.note)}</textarea>
        </div>
        <label class="checkbox-row">
          <input id="metaChained" type="checkbox"${meta.chained ? " checked" : ""} />
          <span>Mit vorheriger Fahrt verketten (zusammenhängende Reise)</span>
        </label>
        <div class="form-actions">
          <button id="saveTripMetaBtn" class="btn btn-accent btn-sm" type="button">Änderungen speichern</button>
          <span id="saveTripMetaStatus" class="kpi-sub"></span>
        </div>
      </div>
    `;

    $("detailModal").classList.remove("hidden");
    bindDetailModalEvents(trip, places);
    initDetailMapAndEnrichment(trip, places);
  }

  function bindDetailModalEvents(trip, places) {
    $("toggleMapStyleBtn").onclick = () => {
      state.detailMapTileMode = state.detailMapTileMode === "dark" ? "osm" : "dark";
      $("toggleMapStyleBtn").textContent = state.detailMapTileMode === "dark" ? "OSM Hell" : "Dark Map";
      renderDetailMap(trip, places, state.detailRouteCoords);
    };

    const pickBtn = $("pickTurnaroundBtn");
    if (pickBtn) {
      pickBtn.onclick = () => {
        state.pickingTurnaround = !state.pickingTurnaround;
        pickBtn.textContent = state.pickingTurnaround ? "Klicke auf die Karte…" : "Wendepunkt auf Karte setzen";
        const mapEl = $("detailMap");
        if (mapEl) mapEl.style.cursor = state.pickingTurnaround ? "crosshair" : "";
        if (state.pickingTurnaround) {
          $("detailModalBody").scrollTo({ top: 0, behavior: "smooth" });
        }
      };
    }

    const clearTurnBtn = $("clearTurnaroundBtn");
    if (clearTurnBtn) {
      clearTurnBtn.onclick = () => {
        setTripMeta(trip.id, { turnaroundCoord: null });
        openTripDetail(trip.id);
      };
    }

    $("detailModalBody").querySelectorAll("[data-edit-alias]").forEach((btn) => {
      btn.onclick = () => {
        const which = btn.dataset.editAlias;
        const coord = which === "start" ? places.startCoord : places.endCoord;
        const rawText = which === "start" ? trip.startRaw : trip.endRaw;
        const info = which === "start" ? places.startInfo : places.endInfo;
        const existingAlias = info && info.source === "alias" ? info.alias : null;
        const currentLabel = existingAlias ? existingAlias.name : (which === "start" ? places.startLabel : places.endLabel);
        const currentRadius = existingAlias ? (existingAlias.radiusM || 250) : 250;

        const box = $(which === "start" ? "aliasEditorStart" : "aliasEditorEnd");
        box.classList.remove("hidden");
        box.innerHTML = `
          <input class="input" type="text" data-alias-name value="${esc(currentLabel)}" placeholder="Ortsname (z. B. Zuhause, Büro)" />
          <input class="input tabular" type="number" data-alias-radius value="${currentRadius}" min="50" max="2000" step="50" title="Radius in Metern" />
          <button class="btn btn-accent btn-sm" type="button" data-alias-save>Speichern</button>
          <button class="btn btn-sm" type="button" data-alias-cancel>Abbrechen</button>
        `;
        box.querySelector("[data-alias-cancel]").onclick = () => box.classList.add("hidden");
        box.querySelector("[data-alias-save]").onclick = () => {
          const name = box.querySelector("[data-alias-name]").value.trim();
          const radiusM = Math.max(50, Number(box.querySelector("[data-alias-radius]").value) || 250);
          if (!name) return;

          if (existingAlias) {
            existingAlias.name = name;
            existingAlias.radiusM = radiusM;
            D.saveCustomAliases(state.aliases, isDemo());
          } else {
            const newAlias = {
              id: "user_" + Date.now().toString(36),
              name,
              lat: coord ? Number(coord.lat.toFixed(5)) : null,
              lon: coord ? Number(coord.lon.toFixed(5)) : null,
              radiusM,
              textHints: !coord && rawText ? [rawText.trim().toLowerCase()] : undefined
            };
            if (coord) {
              state.aliases = state.aliases.filter((a) =>
                typeof a.lat !== "number" || D.haversineMeters(a.lat, a.lon, newAlias.lat, newAlias.lon) > 60
              );
            }
            state.aliases.push(newAlias);
            D.saveCustomAliases(state.aliases, isDemo());
          }
          renderAll();
          openTripDetail(trip.id);
        };
      };
    });

    $("saveTripMetaBtn").onclick = () => {
      setTripMeta(trip.id, {
        category: $("metaCategory").value,
        partner: $("metaPartner").value.trim(),
        cause: $("metaCause").value.trim(),
        note: $("metaNote").value.trim(),
        chained: $("metaChained").checked
      });
      $("saveTripMetaStatus").textContent = "Gespeichert ✓";
      renderAll();
    };
  }

  function destroyDetailMap() {
    if (state.detailMap) {
      state.detailMap.remove();
      state.detailMap = null;
    }
  }

  function renderDetailMap(trip, places, routeCoords) {
    const mapEl = $("detailMap");
    if (!mapEl) return;
    destroyDetailMap();

    if (typeof window.L === "undefined") {
      mapEl.innerHTML = `<div style="height:100%; display:grid; place-items:center; color:var(--text-muted); font-size:13px;">Karte offline (Leaflet nicht geladen)</div>`;
      return;
    }

    const start = places.startCoord;
    const end = places.endCoord;
    const meta = getTripMeta(trip.id);
    const center = start ? [start.lat, start.lon] : (end ? [end.lat, end.lon] : [47.0, 8.5]);

    const map = window.L.map(mapEl, { zoomControl: true, attributionControl: false }).setView(center, 12);
    state.detailMap = map;

    if (state.detailMapTileMode === "dark") {
      window.L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 16 }
      ).addTo(map);
      window.L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 16, opacity: 0.85 }
      ).addTo(map);
    } else {
      window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18 }).addTo(map);
    }

    map.on("click", (ev) => {
      if (!state.pickingTurnaround) return;
      state.pickingTurnaround = false;
      setTripMeta(trip.id, {
        turnaroundCoord: {
          lat: Number(ev.latlng.lat.toFixed(5)),
          lon: Number(ev.latlng.lng.toFixed(5))
        }
      });
      openTripDetail(trip.id);
    });

    const boundsPts = [];
    if (start) {
      window.L.circleMarker([start.lat, start.lon], {
        radius: 7, color: "#fff", weight: 2, fillColor: "#10b981", fillOpacity: 1
      }).addTo(map).bindTooltip("Start");
      boundsPts.push([start.lat, start.lon]);
    }
    if (meta.turnaroundCoord) {
      window.L.circleMarker([meta.turnaroundCoord.lat, meta.turnaroundCoord.lon], {
        radius: 7, color: "#fff", weight: 2, fillColor: "#f59e0b", fillOpacity: 1
      }).addTo(map).bindTooltip("Wendepunkt");
      boundsPts.push([meta.turnaroundCoord.lat, meta.turnaroundCoord.lon]);
    }
    if (end) {
      window.L.circleMarker([end.lat, end.lon], {
        radius: 7, color: "#fff", weight: 2, fillColor: "#00adef", fillOpacity: 1
      }).addTo(map).bindTooltip("Ziel");
      boundsPts.push([end.lat, end.lon]);
    }

    if (Array.isArray(routeCoords) && routeCoords.length >= 2) {
      const poly = window.L.polyline(routeCoords, {
        color: "#00adef",
        weight: 4,
        opacity: 0.92,
        lineJoin: "round"
      }).addTo(map);
      map.fitBounds(poly.getBounds(), { padding: [32, 32] });
    } else if (boundsPts.length >= 2) {
      window.L.polyline(boundsPts, {
        color: "#38bdf8",
        weight: 3,
        dashArray: "6 6",
        opacity: 0.8
      }).addTo(map);
      map.fitBounds(window.L.latLngBounds(boundsPts), { padding: [36, 36] });
    } else {
      map.setView(center, 13);
    }

    setTimeout(() => {
      if (state.detailMap === map) map.invalidateSize();
    }, 60);
  }

  function renderElevationSvg(profile) {
    const pts = profile.points;
    const min = Math.min(...pts);
    const max = Math.max(...pts);
    const span = Math.max(10, max - min);
    const w = 520;
    const h = 86;
    const padX = 6;
    const padY = 10;

    const coords = pts.map((val, idx) => {
      const x = padX + (idx / (pts.length - 1)) * (w - padX * 2);
      const y = h - padY - ((val - min) / span) * (h - padY * 2);
      return [x, y];
    });
    const linePath = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c[0].toFixed(1)},${c[1].toFixed(1)}`).join(" ");
    const areaPath = `${linePath} L${coords[coords.length - 1][0].toFixed(1)},${h} L${coords[0][0].toFixed(1)},${h} Z`;

    return `
      <svg class="elev-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
        <defs>
          <linearGradient id="elevGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#00adef" stop-opacity="0.38" />
            <stop offset="100%" stop-color="#00adef" stop-opacity="0.02" />
          </linearGradient>
        </defs>
        <path d="${areaPath}" fill="url(#elevGrad)" />
        <path d="${linePath}" fill="none" stroke="#38bdf8" stroke-width="2.4" stroke-linejoin="round" />
      </svg>
      <div class="leasing-bar-labels tabular" style="margin-top:6px;">
        <span>Start: <strong>${profile.start} m</strong></span>
        <span>Min: <strong>${profile.min} m</strong></span>
        <span>Max: <strong>${profile.max} m</strong></span>
        <span>Ziel: <strong>${profile.end} m</strong></span>
        <span>↗ <strong style="color:#38bdf8">+${profile.ascent} hm</strong> · ↘ <strong style="color:#34d399">-${profile.descent} hm</strong></span>
      </div>
    `;
  }

  async function initDetailMapAndEnrichment(trip, places) {
    const startCoord = places.startCoord;
    const endCoord = places.endCoord;
    const meta = getTripMeta(trip.id);
    const hasTrack = Array.isArray(trip.trackPoints) && trip.trackPoints.length >= 2;
    const roundTrip = D.isRoundTrip(trip);

    // 1. Route: Recorded HA trackPoints take priority, else OSRM (with optional manual turnaround)
    let routeCoords = hasTrack ? trip.trackPoints : null;
    state.detailRouteCoords = routeCoords;
    renderDetailMap(trip, places, routeCoords);

    if (!hasTrack && startCoord && endCoord) {
      const waypoints = meta.turnaroundCoord
        ? [startCoord, meta.turnaroundCoord, endCoord]
        : [startCoord, endCoord];
      try {
        const route = await D.fetchOsrmRoute(waypoints);
        if (state.activeDetailTripId !== trip.id) return;
        if (route && route.coords) {
          routeCoords = route.coords;
          state.detailRouteCoords = routeCoords;
          renderDetailMap(trip, places, routeCoords);
          const badge = $("mapRouteBadge");
          if (badge) {
            badge.textContent = `${D.formatSwissDecimal(trip.distKm, 1)} km • ${D.formatDurationMin(trip.durationMin)} (OSRM ~${D.formatSwissDecimal(route.distanceKm, 1)} km)`;
          }
        }
      } catch {
        // Keep fallback
      }
    }

    // 2. Elevation Profile (skip flat line if round-trip without trackPoints or turnaround)
    const elevBox = $("elevChartBox");
    if (roundTrip && !hasTrack && !meta.turnaroundCoord) {
      if (elevBox) {
        elevBox.innerHTML = `<div class="kpi-sub">Kein Zwischenprofil vorhanden (nur Start- und Zielpunkt am selben Ort). Nutze oben <strong>„Wendepunkt auf Karte setzen“</strong> oder aktiviere HA Track-Points.</div>`;
      }
    } else if (startCoord && endCoord && elevBox) {
      try {
        const profile = await D.fetchElevationProfile(startCoord, endCoord, routeCoords);
        if (state.activeDetailTripId !== trip.id) return;
        if (profile) {
          elevBox.innerHTML = renderElevationSvg(profile);
          const tag = $("elevSummaryTag");
          if (tag) {
            tag.textContent = `↗ +${profile.ascent} hm · ↘ -${profile.descent} hm (Netto ${profile.diff >= 0 ? "+" : ""}${profile.diff} m)`;
          }
        } else {
          elevBox.innerHTML = `<div class="kpi-sub">Kein Höhenprofil verfügbar.</div>`;
        }
      } catch {
        if (state.activeDetailTripId !== trip.id) return;
        if (trip.altStart !== null && trip.altEnd !== null) {
          const pts = [Math.round(trip.altStart), Math.round((trip.altStart + trip.altEnd) / 2), Math.round(trip.altEnd)];
          elevBox.innerHTML = renderElevationSvg(D.computeElevationStats(pts));
        } else {
          elevBox.innerHTML = `<div class="kpi-sub">Höhenprofil offline nicht verfügbar.</div>`;
        }
      }
    } else if (elevBox) {
      elevBox.innerHTML = `<div class="kpi-sub">Keine GPS-Koordinaten für Höhenprofil vorhanden.</div>`;
    }

    // 3. Location-accurate Open-Meteo GPS weather (always preferred in Real Mode over fixed HA weather.home!)
    const useGpsWeather = !isDemo() && Boolean(startCoord || endCoord);
    const needsWeather = useGpsWeather || !trip.hasValidCsvTemp || !trip.weatherRaw;
    if (needsWeather && (startCoord || endCoord)) {
      try {
        const distinctEnd = startCoord && endCoord && D.haversineMeters(startCoord.lat, startCoord.lon, endCoord.lat, endCoord.lon) > 3000;
        const [wxStart, wxEnd] = await Promise.all([
          D.fetchHistoricalWeather(startCoord || endCoord, trip.startDt),
          distinctEnd ? D.fetchHistoricalWeather(endCoord, trip.endDt || trip.startDt) : Promise.resolve(null)
        ]);
        if (state.activeDetailTripId !== trip.id) return;
        const tv = $("detailTempVal");
        const ts = $("detailTempSub");
        const wv = $("detailWeatherVal");
        const ws = $("detailWeatherSub");

        if (wxStart) {
          if (tv) {
            if (wxEnd && Math.abs(wxEnd.tempC - wxStart.tempC) >= 0.3) {
              tv.textContent = `${D.formatSwissDecimal(wxStart.tempC, 1)}°C → ${D.formatSwissDecimal(wxEnd.tempC, 1)}°C`;
            } else {
              tv.textContent = `${D.formatSwissDecimal(wxStart.tempC, 1)}°C`;
            }
          }
          if (ts) ts.textContent = distinctEnd ? "Open-Meteo (Start → Ziel GPS)" : "Open-Meteo (Fahrort GPS)";
          if (wxStart.wmoCode !== null && wv) {
            const info = D.describeWeather(null, wxStart.wmoCode);
            wv.textContent = `${info.icon} ${info.label}`;
            if (ws) ws.textContent = "Open-Meteo (Fahrort GPS)";
          }
        } else {
          // Offline fallback to HA log if Open-Meteo unreachable
          if (tv) tv.textContent = trip.hasValidCsvTemp ? `${D.formatSwissDecimal(trip.ambientTempStart ?? trip.ambientTempEnd, 1)}°C` : "–";
          if (ts) ts.textContent = trip.hasValidCsvTemp ? "HA-Log (Fallback)" : "Nicht verfügbar";
          if (wv) {
            const info = D.describeWeather(trip.weatherRaw, null);
            wv.textContent = `${info.icon} ${info.label}`;
          }
          if (ws) ws.textContent = trip.weatherRaw ? "HA-Log (Fallback)" : "Nicht verfügbar";
        }
      } catch {
        if (state.activeDetailTripId !== trip.id) return;
        const tv = $("detailTempVal");
        if (tv && tv.textContent.startsWith("Lade")) tv.textContent = trip.hasValidCsvTemp ? `${D.formatSwissDecimal(trip.ambientTempStart ?? trip.ambientTempEnd, 1)}°C` : "–";
        const wv = $("detailWeatherVal");
        if (wv && wv.textContent.startsWith("Lade")) wv.textContent = "🌡️ Offline / nicht verfügbar";
      }
    }
  }

  function closeTripDetail() {
    $("detailModal").classList.add("hidden");
    state.activeDetailTripId = null;
    state.pickingTurnaround = false;
    destroyDetailMap();
  }

  /* ---------- Render Tab 2: Statistiken & Leasing (Isolated Demo vs Real) ---------- */
  function renderLeasingTracker() {
    const cfg = state.leasingCfg;
    const defaultCfg = isDemo() ? D.DEMO_LEASING_CFG : D.DEFAULT_LEASING_CFG;
    const startDt = D.parseDateTime(`${cfg.startDate} 00:00`) || new Date(2026, 5, 5);
    const months = Math.max(6, Number(cfg.months) || defaultCfg.months);
    const annualKm = Math.max(1000, Number(cfg.annualKm) || defaultCfg.annualKm);
    const startKm = Math.max(0, Number(cfg.startKm) || 0);
    const totalQuotaKm = Math.round((annualKm / 12) * months);

    const endDt = new Date(startDt.getFullYear(), startDt.getMonth() + months, startDt.getDate());
    const latestTrip = state.trips[state.trips.length - 1];
    const refDt = latestTrip ? latestTrip.startDt : new Date();
    const currentOdo = latestTrip && latestTrip.endKm !== null ? latestTrip.endKm : startKm;
    const drivenKm = Math.max(0, currentOdo - startKm);

    const totalDays = Math.max(1, (endDt.getTime() - startDt.getTime()) / 86400000);
    const elapsedDays = Math.max(1, Math.min(totalDays, (refDt.getTime() - startDt.getTime()) / 86400000));
    const remainingDays = Math.max(1, totalDays - elapsedDays);
    const remainingMonths = Math.max(0.1, remainingDays / 30.4375);

    const sollKm = (elapsedDays / 365.25) * annualKm;
    const diffKm = drivenKm - sollKm;
    const projectedAnnualKm = (drivenKm / elapsedDays) * 365.25;
    const projectedTotalKm = (drivenKm / elapsedDays) * totalDays;
    const remainingQuotaKm = totalQuotaKm - drivenKm;
    const restPerMonth = remainingQuotaKm / remainingMonths;

    $("leasingHeadline").textContent = `${isDemo() ? "[Demo] " : ""}Vertrag ab ${D.formatDateCH(startDt)} bis ${D.formatDateCH(endDt)} • ${D.formatSwissInt(annualKm)} km/Jahr (${D.formatSwissInt(totalQuotaKm)} km gesamt) • Stand ${D.formatDateCH(refDt)}`;

    $("leaseStartDate").value = cfg.startDate;
    $("leaseStartKm").value = String(startKm);
    $("leaseAnnualKm").value = String(annualKm);
    $("leaseMonths").value = String(months);
    $("resetLeasingBtn").textContent = isDemo()
      ? "Demo-Standard (01.01.2026 · 15'000 km/J)"
      : "Standard (05.06.2026 · 18'000 km/J)";

    const diffColor = diffKm > 300 ? "#f87171" : (diffKm > 0 ? "#fbbf24" : "#34d399");
    const diffSign = diffKm >= 0 ? "+" : "";

    $("leasingKpis").innerHTML = `
      <div class="stat-box tabular">
        <div class="stat-box-label">Ist-Kilometer (seit Übergabe)</div>
        <div class="stat-box-val">${D.formatSwissInt(drivenKm)} km</div>
        <div class="stat-box-sub">Tacho: ${D.formatSwissInt(currentOdo)} km (Start ${D.formatSwissInt(startKm)} km)</div>
      </div>
      <div class="stat-box tabular">
        <div class="stat-box-label">Soll-Kilometer (pro rata)</div>
        <div class="stat-box-val">${D.formatSwissInt(sollKm)} km</div>
        <div class="stat-box-sub">${Math.round(elapsedDays)} Tage seit Vertragsbeginn</div>
      </div>
      <div class="stat-box tabular">
        <div class="stat-box-label">Abweichung (Ist vs. Soll)</div>
        <div class="stat-box-val" style="color:${diffColor}">${diffSign}${D.formatSwissInt(diffKm)} km</div>
        <div class="stat-box-sub">${diffKm > 0 ? "Über Kontingent" : "Im grünen Bereich"}</div>
      </div>
      <div class="stat-box tabular">
        <div class="stat-box-label">Hochrechnung &amp; Restbudget</div>
        <div class="stat-box-val accent">${D.formatSwissInt(projectedAnnualKm)} km/J</div>
        <div class="stat-box-sub">Ende: ~${D.formatSwissInt(projectedTotalKm)} km • Rest: ${D.formatSwissInt(Math.max(0, restPerMonth))} km/Mt</div>
      </div>
    `;

    const istPct = Math.min(100, (drivenKm / totalQuotaKm) * 100);
    const sollPct = Math.min(100, (sollKm / totalQuotaKm) * 100);
    const fill = $("leasingBarFill");
    fill.style.width = `${istPct.toFixed(2)}%`;
    fill.classList.toggle("over", diffKm > 0);
    $("leasingSollMarker").style.left = `${sollPct.toFixed(2)}%`;

    $("leasingBarLabels").innerHTML = `
      <span>Ist: <strong>${D.formatSwissInt(drivenKm)} km</strong> (${istPct.toFixed(1)}%)</span>
      <span>Soll-Marke: <strong>${D.formatSwissInt(sollKm)} km</strong> (${sollPct.toFixed(1)}%)</span>
      <span>Gesamt: <strong>${D.formatSwissInt(totalQuotaKm)} km</strong></span>
    `;

    renderLeasingTrend(startDt, endDt, startKm, annualKm, totalDays);
  }

  function buildLeasingWeeklySeries(startDt, endDt, startKm, annualKm, totalDays) {
    const eligible = state.trips
      .filter((t) => t.startDt >= startDt)
      .slice()
      .sort((a, b) => a.startDt.getTime() - b.startDt.getTime());

    const weeksAsc = buildWeeksList(eligible).reverse();
    const weeklyBudgetKm = annualKm / 52.1786;
    const yearsSet = new Set(weeksAsc.map((w) => w.monday.getFullYear()));
    const multiYear = yearsSet.size > 1;

    const points = [];
    let runningOdo = startKm;

    for (const w of weeksAsc) {
      const sorted = w.trips.slice().sort((a, b) => a.startDt.getTime() - b.startDt.getTime());
      const weekKm = sorted.reduce((acc, t) => acc + (t.distKm || 0), 0);
      const lastWithOdo = sorted.slice().reverse().find((t) => t.endKm !== null);
      const lastTrip = sorted[sorted.length - 1];
      const odo = lastWithOdo ? lastWithOdo.endKm : (runningOdo + weekKm);
      runningOdo = odo;

      const refDt = lastTrip.endDt || lastTrip.startDt;
      const drivenKm = Math.max(0, odo - startKm);
      const elapsedDays = Math.max(1, Math.min(totalDays, (refDt.getTime() - startDt.getTime()) / 86400000));
      const sollKm = (elapsedDays / 365.25) * annualKm;
      const diffKm = drivenKm - sollKm;
      const projectedAnnualKm = (drivenKm / elapsedDays) * 365.25;
      const shortLabel = multiYear
        ? `KW ${w.kw}/${String(w.monday.getFullYear()).slice(-2)}`
        : `KW ${w.kw}`;

      points.push({
        weekKey: w.weekKey,
        kw: w.kw,
        monday: w.monday,
        shortLabel,
        rangeLabel: D.getWeekRangeLabel(w.monday),
        tripCount: sorted.length,
        weekKm,
        weeklyBudgetKm,
        odo,
        drivenKm,
        sollKm,
        diffKm,
        projectedAnnualKm,
        wowDiffKm: null,
        wowProjKm: null
      });
    }

    for (let i = 1; i < points.length; i++) {
      points[i].wowDiffKm = points[i].diffKm - points[i - 1].diffKm;
      points[i].wowProjKm = points[i].projectedAnnualKm - points[i - 1].projectedAnnualKm;
    }

    return points;
  }

  function renderLeasingTrendChartSvg(points, mode, annualKm, selectedKey) {
    const W = 760;
    const H = 228;
    const padL = 64;
    const padR = 22;
    const padT = 26;
    const padB = 32;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const n = points.length;

    const niceStep = (rawStep) => {
      if (!Number.isFinite(rawStep) || rawStep <= 0) return 100;
      const exp = Math.floor(Math.log10(rawStep));
      const base = Math.pow(10, exp);
      const frac = rawStep / base;
      const nice = frac <= 1 ? 1 : (frac <= 2 ? 2 : (frac <= 2.5 ? 2.5 : (frac <= 5 ? 5 : 10)));
      return nice * base;
    };

    const weeklyBudget = annualKm / 52.1786;
    const vals = points.map((p) => (mode === "diff" ? p.diffKm : (mode === "proj" ? p.projectedAnnualKm : p.weekKm)));
    const refLineVal = mode === "diff" ? 0 : (mode === "proj" ? annualKm : weeklyBudget);

    let rawMin = Math.min(refLineVal, ...vals);
    let rawMax = Math.max(refLineVal, ...vals);
    if (mode === "week") rawMin = 0;

    const rawSpan = Math.max(1, rawMax - rawMin);
    const padTopVal = mode === "week" ? rawSpan * 0.2 : rawSpan * 0.18;
    const padBotVal = mode === "week" ? 0 : rawSpan * 0.16;
    const targetSpan = Math.max(mode === "week" ? 100 : 200, (rawMax + padTopVal) - (rawMin - padBotVal));
    const step = niceStep(targetSpan / 3.2);

    const minV = mode === "week" ? 0 : Math.floor((rawMin - padBotVal) / step) * step;
    let maxV = Math.ceil((rawMax + padTopVal) / step) * step;
    if (maxV <= minV) maxV = minV + step * 3;
    const span = Math.max(1, maxV - minV);

    let xAt;
    if (mode === "week") {
      const maxGroupW = Math.min(plotW, Math.max(220, n * 124));
      const groupStart = padL + (plotW - maxGroupW) / 2;
      const slotSpan = maxGroupW / n;
      xAt = (i) => groupStart + (i + 0.5) * slotSpan;
    } else {
      const insetX = n <= 4 ? Math.min(115, plotW * 0.24) : Math.min(28, plotW * 0.04);
      xAt = (i) => (n === 1 ? padL + plotW / 2 : padL + insetX + (i / (n - 1)) * (plotW - insetX * 2));
    }
    const yAt = (v) => padT + (1 - (v - minV) / span) * plotH;

    // Clean rounded horizontal gridlines
    const gridLines = [];
    for (let val = minV; val <= maxV + step * 0.001; val += step) {
      const rounded = Math.abs(val) < 1e-6 ? 0 : val;
      const y = yAt(rounded);
      const lbl = mode === "diff"
        ? `${rounded > 0 ? "+" : ""}${D.formatSwissInt(rounded)}`
        : D.formatSwissInt(rounded);
      gridLines.push(`
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#1e293b" stroke-width="1" />
        <text x="${padL - 10}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="#64748b" font-size="10.5" font-family="Inter,system-ui,sans-serif">${lbl}</text>
      `);
    }

    // Reference line underneath series + pill label rendered ABOVE series so nothing overlaps
    const yRef = yAt(refLineVal);
    const refLabel = mode === "diff"
      ? "Soll · 0 km"
      : (mode === "proj" ? `Kontingent · ${D.formatSwissInt(annualKm)} km/J` : `Budget · ${D.formatSwissInt(weeklyBudget)} km/Wo`);
    const refLineSvg = `
      <line x1="${padL}" y1="${yRef.toFixed(1)}" x2="${W - padR}" y2="${yRef.toFixed(1)}" stroke="#94a3b8" stroke-width="1.35" stroke-dasharray="5 4" />
    `;
    const pillW = Math.max(96, refLabel.length * 6.3 + 18);
    const pillH = 20;
    const pillX = W - padR - pillW;
    const pillY = Math.max(padT - 12, Math.min(H - padB - pillH - 2, yRef - pillH / 2));
    const refPillSvg = `
      <g pointer-events="none">
        <rect x="${pillX.toFixed(1)}" y="${pillY.toFixed(1)}" width="${pillW.toFixed(1)}" height="${pillH}" rx="6" fill="#0d1520" fill-opacity="0.92" stroke="#334155" stroke-width="1" />
        <text x="${(pillX + pillW / 2).toFixed(1)}" y="${(pillY + 13.5).toFixed(1)}" text-anchor="middle" fill="#e2e8f0" font-size="10.5" font-weight="600" font-family="Inter,system-ui,sans-serif">${refLabel}</text>
      </g>
    `;

    // X-axis tick labels (up to 8 evenly spaced labels)
    const maxLabels = 8;
    const tickStep = n <= maxLabels ? 1 : Math.ceil((n - 1) / (maxLabels - 1));
    const xLabels = [];
    for (let i = 0; i < n; i++) {
      if (i === 0 || i === n - 1 || i % tickStep === 0) {
        const x = xAt(i);
        const isSel = points[i].weekKey === selectedKey;
        xLabels.push(`<text x="${x.toFixed(1)}" y="${H - 10}" text-anchor="middle" fill="${isSel ? "#e2e8f0" : "#64748b"}" font-size="10.5" font-weight="${isSel ? "600" : "500"}" font-family="Inter,system-ui,sans-serif">${esc(points[i].shortLabel)}</text>`);
      }
    }

    let seriesSvg = "";
    if (mode === "week") {
      const maxGroupW = Math.min(plotW, Math.max(220, n * 124));
      const slotSpan = maxGroupW / n;
      const barW = Math.min(58, Math.max(12, slotSpan * 0.54));
      const yBase = yAt(0);
      const defs = `
        <defs>
          <linearGradient id="leasingBarAmber" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#fbbf24" />
            <stop offset="100%" stop-color="#d97706" />
          </linearGradient>
          <linearGradient id="leasingBarCyan" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#38bdf8" />
            <stop offset="100%" stop-color="#0284c7" />
          </linearGradient>
        </defs>
      `;
      const bars = points.map((p, i) => {
        const cx = xAt(i);
        const y = yAt(p.weekKm);
        const h = Math.max(3, yBase - y);
        const over = p.weekKm > p.weeklyBudgetKm;
        const fill = over ? "url(#leasingBarAmber)" : "url(#leasingBarCyan)";
        const isSel = p.weekKey === selectedKey;
        const valLabel = n <= 12
          ? `<text x="${cx.toFixed(1)}" y="${Math.max(14, y - 7).toFixed(1)}" text-anchor="middle" fill="${isSel ? "#ffffff" : "#cbd5e1"}" font-size="11" font-weight="600" font-family="Inter,system-ui,sans-serif">${D.formatSwissInt(p.weekKm)} km</text>`
          : "";
        return `
          <g class="leasing-pt-hit" data-leasing-week="${esc(p.weekKey)}">
            <rect x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="${fill}" fill-opacity="${isSel ? "1" : "0.84"}" stroke="${isSel ? "#ffffff" : "none"}" stroke-width="${isSel ? "1.6" : "0"}" />
            ${valLabel}
            <title>${esc(p.shortLabel)} (${esc(p.rangeLabel)}): ${D.formatSwissDecimal(p.weekKm, 1)} km</title>
          </g>
        `;
      }).join("");
      seriesSvg = `${defs}${bars}`;
    } else {
      const coords = points.map((p, i) => [xAt(i), yAt(mode === "diff" ? p.diffKm : p.projectedAnnualKm)]);
      const linePath = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c[0].toFixed(1)},${c[1].toFixed(1)}`).join(" ");
      const refRatio = Math.max(0, Math.min(1, (yRef - padT) / plotH));
      const areaPath = n >= 2
        ? `${linePath} L${coords[n - 1][0].toFixed(1)},${yRef.toFixed(1)} L${coords[0][0].toFixed(1)},${yRef.toFixed(1)} Z`
        : "";

      const gradId = `leasingGrad_${mode}`;
      const defs = `
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#f87171" stop-opacity="0.34" />
            <stop offset="${(refRatio * 100).toFixed(1)}%" stop-color="#f59e0b" stop-opacity="0.08" />
            <stop offset="${(refRatio * 100).toFixed(1)}%" stop-color="#10b981" stop-opacity="0.08" />
            <stop offset="100%" stop-color="#10b981" stop-opacity="0.34" />
          </linearGradient>
        </defs>
      `;

      const dots = points.map((p, i) => {
        const [cx, cy] = coords[i];
        const over = mode === "diff" ? p.diffKm > 0 : p.projectedAnnualKm > annualKm;
        const severelyOver = mode === "diff" ? p.diffKm > 300 : p.projectedAnnualKm > annualKm * 1.05;
        const col = severelyOver ? "#f87171" : (over ? "#fbbf24" : "#34d399");
        const isSel = p.weekKey === selectedKey;
        const r = isSel ? 6 : (n > 20 ? 3.2 : 4.5);
        const valText = mode === "diff"
          ? `${p.diffKm >= 0 ? "+" : ""}${D.formatSwissInt(p.diffKm)} km`
          : `${D.formatSwissInt(p.projectedAnnualKm)} km/J`;
        const valLabel = n <= 8
          ? `<text x="${cx.toFixed(1)}" y="${Math.max(14, cy - 11).toFixed(1)}" text-anchor="middle" fill="${isSel ? "#ffffff" : "#cbd5e1"}" font-size="11" font-weight="600" font-family="Inter,system-ui,sans-serif">${valText}</text>`
          : "";
        return `
          <g class="leasing-pt-hit" data-leasing-week="${esc(p.weekKey)}">
            <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="12" fill="transparent" />
            <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${col}" stroke="${isSel ? "#ffffff" : "#0b111a"}" stroke-width="${isSel ? "2.2" : "1.5"}" />
            ${valLabel}
            <title>${esc(p.shortLabel)} (${esc(p.rangeLabel)}): ${valText}</title>
          </g>
        `;
      }).join("");

      seriesSvg = `
        ${defs}
        ${areaPath ? `<path d="${areaPath}" fill="url(#${gradId})" />` : ""}
        ${n >= 2 ? `<path d="${linePath}" fill="none" stroke="#38bdf8" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" />` : ""}
        ${dots}
      `;
    }

    return `
      <svg class="leasing-chart-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Wöchentlicher Leasing-Verlauf">
        ${gridLines.join("")}
        ${refLineSvg}
        ${seriesSvg}
        ${refPillSvg}
        ${xLabels.join("")}
      </svg>
    `;
  }

  function renderLeasingTrend(startDt, endDt, startKm, annualKm, totalDays) {
    document.querySelectorAll("#leasingChartModeSwitch button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.leasingChart === state.leasingChartMode);
    });

    const chartBox = $("leasingTrendChart");
    const focusBox = $("leasingWeekFocus");
    const listBox = $("leasingWeeklyList");
    const toggleBtn = $("toggleAllLeasingWeeksBtn");
    const subEl = $("leasingTrendSub");
    if (!chartBox || !listBox) return;

    const points = buildLeasingWeeklySeries(startDt, endDt, startKm, annualKm, totalDays);
    if (points.length === 0) {
      chartBox.innerHTML = `<div class="kpi-sub" style="padding:10px 4px;">Noch keine Fahrten seit Vertragsbeginn (${D.formatDateCH(startDt)}) vorhanden.</div>`;
      if (focusBox) focusBox.classList.add("hidden");
      listBox.innerHTML = "";
      if (toggleBtn) toggleBtn.classList.add("hidden");
      return;
    }

    const latest = points[points.length - 1];
    if (!state.selectedLeasingWeekKey || !points.some((p) => p.weekKey === state.selectedLeasingWeekKey)) {
      state.selectedLeasingWeekKey = latest.weekKey;
    }
    const activePt = points.find((p) => p.weekKey === state.selectedLeasingWeekKey) || latest;

    if (subEl) {
      const budgetWo = D.formatSwissInt(annualKm / 52.1786);
      subEl.textContent = `${points.length} ${points.length === 1 ? "erfasste Woche" : "erfasste Wochen"} • Wochenbudget: ${budgetWo} km/Wo${points.length < 2 ? " • Mit jeder neuen Woche wächst die Verlaufskurve automatisch" : ""}`;
    }

    chartBox.innerHTML = renderLeasingTrendChartSvg(points, state.leasingChartMode, annualKm, activePt.weekKey);

    // Selected week focus readout
    if (focusBox) {
      const diffCol = activePt.diffKm > 300 ? "#f87171" : (activePt.diffKm > 0 ? "#fbbf24" : "#34d399");
      const diffStr = `${activePt.diffKm >= 0 ? "+" : ""}${D.formatSwissInt(activePt.diffKm)} km`;
      let wowHtml = `<span class="wow-badge neutral">1. erfasste Woche</span>`;
      if (activePt.wowDiffKm !== null) {
        const wCls = activePt.wowDiffKm < -5 ? "good" : (activePt.wowDiffKm > 5 ? "warn" : "neutral");
        const wSign = activePt.wowDiffKm > 0 ? "+" : "";
        wowHtml = `<span class="wow-badge ${wCls}">Δ Vorwoche: ${wSign}${D.formatSwissInt(activePt.wowDiffKm)} km</span>`;
      }
      focusBox.innerHTML = `
        <div>
          <strong style="color:#fff;">${esc(activePt.shortLabel)}</strong>
          <span style="color:var(--text-secondary);"> (${esc(activePt.rangeLabel)})</span>
        </div>
        <div class="leasing-focus-metrics">
          <span>Gefahren: <strong>${D.formatSwissDecimal(activePt.weekKm, 1)} km</strong></span>
          <span>Abweichung: <strong style="color:${diffCol};">${diffStr}</strong></span>
          ${wowHtml}
          <span>Hochrechnung: <strong style="color:var(--accent-bright);">${D.formatSwissInt(activePt.projectedAnnualKm)} km/J</strong></span>
        </div>
      `;
      focusBox.classList.remove("hidden");
    }

    // Weekly history list (newest first)
    const desc = points.slice().reverse();
    const limit = state.showAllLeasingWeeks ? desc.length : 8;
    const shown = desc.slice(0, limit);

    if (toggleBtn) {
      if (desc.length > 8) {
        toggleBtn.classList.remove("hidden");
        toggleBtn.textContent = state.showAllLeasingWeeks ? "Weniger anzeigen" : `Alle ${desc.length} Wochen anzeigen`;
      } else {
        toggleBtn.classList.add("hidden");
      }
    }

    const headRow = `
      <div class="leasing-week-head">
        <span>Kalenderwoche</span>
        <span class="leasing-col-num">Gefahren</span>
        <span class="leasing-col-num">Abweichung</span>
        <span class="leasing-col-num">Δ Vorwoche</span>
        <span class="leasing-col-num">Hochrechnung</span>
      </div>
    `;

    const rowsHtml = shown.map((p) => {
      const isSel = p.weekKey === activePt.weekKey;
      const diffCol = p.diffKm > 300 ? "#f87171" : (p.diffKm > 0 ? "#fbbf24" : "#34d399");
      const diffStr = `${p.diffKm >= 0 ? "+" : ""}${D.formatSwissInt(p.diffKm)} km`;
      let wowBadge = `<span class="wow-badge neutral">Start</span>`;
      if (p.wowDiffKm !== null) {
        const cls = p.wowDiffKm < -5 ? "good" : (p.wowDiffKm > 5 ? "warn" : "neutral");
        const sign = p.wowDiffKm > 0 ? "+" : "";
        wowBadge = `<span class="wow-badge ${cls}">${sign}${D.formatSwissInt(p.wowDiffKm)} km</span>`;
      }
      return `
        <div class="leasing-week-row tabular${isSel ? " selected" : ""}" data-leasing-week="${esc(p.weekKey)}" role="button" tabindex="0">
          <div style="min-width:0;">
            <strong style="color:#fff;">${esc(p.shortLabel)}</strong>
            <span class="kpi-sub" style="margin-left:5px;">${esc(p.rangeLabel)}</span>
          </div>
          <span class="leasing-col-num leasing-desktop-cell">${D.formatSwissDecimal(p.weekKm, 1)} km</span>
          <span class="leasing-col-num leasing-desktop-cell" style="color:${diffCol}; font-weight:600;">${diffStr}</span>
          <span class="leasing-col-num">${wowBadge}</span>
          <span class="leasing-col-num leasing-desktop-cell" style="color:var(--accent-bright); font-weight:600;">${D.formatSwissInt(p.projectedAnnualKm)} km/J</span>
          <div class="leasing-mobile-meta">
            <span>Gefahren: <strong>${D.formatSwissDecimal(p.weekKm, 1)} km</strong></span>
            <span>Abw.: <strong style="color:${diffCol};">${diffStr}</strong></span>
            <span style="color:var(--accent-bright); font-weight:600;">${D.formatSwissInt(p.projectedAnnualKm)} km/J</span>
          </div>
        </div>
      `;
    }).join("");

    listBox.innerHTML = headRow + rowsHtml;
  }

  function renderStatsTab() {
    renderLeasingTracker();

    const years = buildYearsList(state.trips);
    const months = buildMonthsList(state.trips);
    const select = $("statsPeriodSelect");
    const prevVal = state.statsPeriod;
    const options = [`<option value="all">Gesamter Zeitraum (${state.trips.length} Fahrten)</option>`];
    if (years.length > 1) {
      years.forEach((y) => options.push(`<option value="year:${y.yearKey}">Jahr ${y.yearKey} (${y.trips.length} Fahrten)</option>`));
    }
    months.forEach((m) => {
      options.push(`<option value="month:${m.monthKey}">${D.formatMonthName(m.year, m.monthIdx)} (${m.trips.length} Fahrten)</option>`);
    });
    select.innerHTML = options.join("");
    const validVals = new Set(["all", ...years.map((y) => `year:${y.yearKey}`), ...months.map((m) => `month:${m.monthKey}`)]);
    if (validVals.has(prevVal)) {
      select.value = prevVal;
    } else {
      state.statsPeriod = "all";
      select.value = "all";
    }

    const periodTrips = state.statsPeriod === "all"
      ? state.trips
      : state.statsPeriod.startsWith("year:")
        ? state.trips.filter((t) => getTripYearKey(t) === state.statsPeriod.slice(5))
        : state.trips.filter((t) => getTripMonthKey(t) === state.statsPeriod.slice(6));

    const stats = calcWeightedStats(periodTrips);
    const precondCount = periodTrips.filter((t) => t.precond.active).length;
    const precondTimerCount = periodTrips.filter((t) => t.precond.mode === "timer").length;

    // Charging costs (Zaptec + Manual combined) in selected period
    const periodTripIds = new Set(periodTrips.map((t) => t.id));
    const periodCharges = state.chargingEvents.filter((c) => periodTripIds.has(c.beforeTripId));
    const pricedCharges = periodCharges.filter((c) => c.costInfo);
    const totalChargeKwh = pricedCharges.reduce((a, c) => a + (c.costInfo.energyKwh || 0), 0);
    const totalChargeChf = pricedCharges.reduce((a, c) => a + (c.costInfo.costChf || 0), 0);
    const manualCount = pricedCharges.filter((c) => c.costInfo.source === "manual").length;
    const avgRp = totalChargeKwh > 0 && totalChargeChf > 0 ? (totalChargeChf / totalChargeKwh) * 100 : null;
    const chfPer100 = (stats.totalKm > 0 && totalChargeChf > 0) ? (totalChargeChf / stats.totalKm) * 100 : null;
    const losses = pricedCharges.map((c) => c.costInfo.lossPct).filter((v) => v !== null);
    const avgLoss = losses.length > 0 ? losses.reduce((a, b) => a + b, 0) / losses.length : null;

    $("statsSummaryKpis").innerHTML = `
      <div class="stat-box tabular">
        <div class="stat-box-label">Distanz</div>
        <div class="stat-box-val">${D.formatSwissDecimal(stats.totalKm, 1)} km</div>
        <div class="stat-box-sub">${stats.count} Fahrten • Ø ${stats.count ? D.formatSwissDecimal(stats.totalKm / stats.count, 1) : "–"} km</div>
      </div>
      <div class="stat-box tabular">
        <div class="stat-box-label">Ø Verbrauch</div>
        <div class="stat-box-val accent">${stats.avgCons !== null ? `${D.formatSwissDecimal(stats.avgCons, 1)} kWh/100km` : "–"}</div>
        <div class="stat-box-sub">Energie: ${D.formatSwissDecimal(stats.totalEnergy, 1)} kWh</div>
      </div>
      <div class="stat-box tabular">
        <div class="stat-box-label">Gesamtfahrzeit</div>
        <div class="stat-box-val">${D.formatDurationMin(stats.totalMin)}</div>
        <div class="stat-box-sub">${stats.totalMin > 0 ? `Ø ${Math.round((stats.totalKm / stats.totalMin) * 60)} km/h` : "–"}</div>
      </div>
      <div class="stat-box tabular">
        <div class="stat-box-label">Vorklimatisierung</div>
        <div class="stat-box-val">${precondCount}×</div>
        <div class="stat-box-sub">${stats.count > 0 ? `${Math.round((precondCount / stats.count) * 100)}%` : "–"}${precondTimerCount > 0 ? ` (davon ${precondTimerCount}× Geplante Abfahrt)` : ""}</div>
      </div>
      ${pricedCharges.length > 0 ? `
        <div class="stat-box tabular">
          <div class="stat-box-label">Ladekosten</div>
          <div class="stat-box-val" style="color:#fde68a;">CHF ${D.formatSwissDecimal(totalChargeChf, 2)}</div>
          <div class="stat-box-sub">${pricedCharges.length} Ladungen${manualCount > 0 ? ` (${manualCount} manuell)` : ""} • ${D.formatSwissDecimal(totalChargeKwh, 1)} kWh</div>
        </div>
        <div class="stat-box tabular">
          <div class="stat-box-label">Kosten / 100 km</div>
          <div class="stat-box-val" style="color:#34d399;">${chfPer100 !== null ? `CHF ${D.formatSwissDecimal(chfPer100, 2)} / 100 km` : "–"}</div>
          <div class="stat-box-sub">${avgRp !== null ? `Ø ${D.formatSwissDecimal(avgRp, 1)} Rp./kWh` : "–"}${avgLoss !== null ? ` • Ø Verlust ${D.formatSwissDecimal(avgLoss, 1)}%` : ""}</div>
        </div>
      ` : ""}
    `;

    renderComparisonBlock();

    const maxMonthKm = Math.max(1, ...months.map((m) => calcWeightedStats(m.trips).totalKm));
    $("monthlyChart").innerHTML = months.length === 0
      ? `<div class="kpi-sub">Keine Monatsdaten vorhanden.</div>`
      : months.map((m) => {
          const ms = calcWeightedStats(m.trips);
          const pct = (ms.totalKm / maxMonthKm) * 100;
          const cons = ms.avgCons !== null ? `${D.formatSwissDecimal(ms.avgCons, 1)} kWh/100` : "–";
          return `
            <div class="mbar-row tabular">
              <span style="color:var(--text-secondary);">${D.formatMonthShort(m.year, m.monthIdx)}</span>
              <div class="mbar-track"><div class="mbar-fill" style="width:${pct.toFixed(1)}%"></div></div>
              <span style="text-align:right; white-space:nowrap;"><strong>${D.formatSwissInt(ms.totalKm)} km</strong> <span style="color:var(--accent-bright);">· ${cons}</span></span>
            </div>
          `;
        }).join("");

    const destMap = new Map();
    for (const t of periodTrips) {
      const endLabel = resolveTripPlaces(t).endLabel;
      if (!destMap.has(endLabel)) destMap.set(endLabel, { name: endLabel, count: 0, km: 0 });
      const entry = destMap.get(endLabel);
      entry.count += 1;
      entry.km += t.distKm || 0;
    }
    const top5 = Array.from(destMap.values())
      .sort((a, b) => b.count - a.count || b.km - a.km)
      .slice(0, 5);

    $("topDestinations").innerHTML = top5.length === 0
      ? `<div class="kpi-sub">Keine Ziele im Zeitraum.</div>`
      : top5.map((d, i) => `
          <div class="top-dest-row">
            <div style="display:flex; align-items:center; gap:9px; min-width:0;">
              <span class="dest-rank">${i + 1}</span>
              <span style="font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(d.name)}</span>
            </div>
            <span class="kpi-sub tabular nowrap">${d.count}× • ${D.formatSwissDecimal(d.km, 1)} km</span>
          </div>
        `).join("");

    const catTotals = { geschaeftlich: 0, arbeitsweg: 0, privat: 0, offen: 0 };
    const catCounts = { geschaeftlich: 0, arbeitsweg: 0, privat: 0, offen: 0 };
    let totalPeriodKm = 0;
    for (const t of periodTrips) {
      const cat = getTripMeta(t.id).category;
      catTotals[cat] = (catTotals[cat] || 0) + (t.distKm || 0);
      catCounts[cat] = (catCounts[cat] || 0) + 1;
      totalPeriodKm += t.distKm || 0;
    }

    const allCsvBtn = $("statsExportAllCsvBtn");
    const allXlsxBtn = $("statsExportAllXlsxBtn");
    if (allCsvBtn) allCsvBtn.disabled = periodTrips.length === 0;
    if (allXlsxBtn) allXlsxBtn.disabled = periodTrips.length === 0;

    $("statsCategoryBreakdown").innerHTML = CATEGORIES.map((c) => {
      const km = catTotals[c.key] || 0;
      const count = catCounts[c.key] || 0;
      const pct = totalPeriodKm > 0 ? (km / totalPeriodKm) * 100 : 0;
      return `
        <div class="top-dest-row cat-breakdown-row">
          <div class="cat-breakdown-main">
            <div style="display:flex; align-items:center; gap:8px; min-width:0;">
              <span class="cat-dot" style="background:${c.color}"></span>
              <span style="font-weight:500;">${c.label}</span>
              <span class="kpi-sub tabular">(${count})</span>
            </div>
            <span class="tabular nowrap" style="font-size:12.5px;"><strong>${D.formatSwissDecimal(km, 1)} km</strong> <span style="color:var(--text-muted);">(${pct.toFixed(1)}%)</span></span>
          </div>
          <div class="cat-export-btns">
            <button class="mini-export-btn" type="button" data-export-cat="${c.key}" data-export-fmt="csv" ${count === 0 ? "disabled" : ""} title="${c.label} als CSV exportieren">CSV</button>
            <button class="mini-export-btn accent" type="button" data-export-cat="${c.key}" data-export-fmt="xlsx" ${count === 0 ? "disabled" : ""} title="${c.label} als Excel (.xlsx) exportieren">Excel</button>
          </div>
        </div>
      `;
    }).join("");
  }

  function getStatsPeriodTripsAndSlug() {
    if (state.statsPeriod === "all") {
      return { trips: state.trips, slug: null };
    }
    if (state.statsPeriod.startsWith("year:")) {
      const y = state.statsPeriod.slice(5);
      return { trips: state.trips.filter((t) => getTripYearKey(t) === y), slug: y };
    }
    const m = state.statsPeriod.slice(6);
    return { trips: state.trips.filter((t) => getTripMonthKey(t) === m), slug: m };
  }

  /* ---------- Period Comparison (Weeks / Months / Years) ---------- */
  function buildComparisonBuckets(mode) {
    if (mode === "weeks") {
      return buildWeeksList(state.trips).map((w) => ({
        key: w.weekKey,
        label: `KW ${w.kw} (${D.getWeekRangeLabel(w.monday)})`,
        shortLabel: `KW ${w.kw}/${String(w.monday.getFullYear()).slice(-2)}`,
        trips: w.trips
      }));
    }
    if (mode === "years") {
      return buildYearsList(state.trips).map((y) => ({
        key: y.yearKey,
        label: `Jahr ${y.yearKey}`,
        shortLabel: y.yearKey,
        trips: y.trips
      }));
    }
    return buildMonthsList(state.trips).map((m) => ({
      key: m.monthKey,
      label: D.formatMonthName(m.year, m.monthIdx),
      shortLabel: D.formatMonthShort(m.year, m.monthIdx),
      trips: m.trips
    }));
  }

  function calcPeriodMetrics(trips) {
    const base = calcWeightedStats(trips);
    const ids = new Set(trips.map((t) => t.id));
    const charges = state.chargingEvents.filter((c) => ids.has(c.beforeTripId));
    const priced = charges.filter((c) => c.costInfo);
    const totalChf = priced.reduce((a, c) => a + (c.costInfo.costChf || 0), 0);
    const totalKwh = priced.reduce((a, c) => a + (c.costInfo.energyKwh || 0), 0);
    const chfPer100 = (base.totalKm > 0 && totalChf > 0) ? (totalChf / base.totalKm) * 100 : null;
    return {
      totalKm: base.totalKm,
      avgCons: base.avgCons,
      totalEnergy: base.totalEnergy,
      count: base.count,
      totalMin: base.totalMin,
      totalChf,
      totalKwh,
      chfPer100,
      hasCosts: priced.length > 0
    };
  }

  function renderCompareCardItem(title, labelA, labelB, valA, valB, fmtFn, lowerIsBetter) {
    const aOk = valA !== null && valA !== undefined && Number.isFinite(valA);
    const bOk = valB !== null && valB !== undefined && Number.isFinite(valB);
    const maxVal = Math.max(0.001, aOk ? valA : 0, bOk ? valB : 0);
    const pctA = aOk ? (valA / maxVal) * 100 : 0;
    const pctB = bOk ? (valB / maxVal) * 100 : 0;

    let deltaText = "–";
    let deltaClass = "neutral";
    if (aOk && bOk) {
      const diff = valA - valB;
      const rel = valB > 0 ? (diff / valB) * 100 : null;
      const sign = diff > 0 ? "+" : "";
      deltaText = `${sign}${fmtFn(diff)}${rel !== null ? ` (${sign}${rel.toFixed(0)}%)` : ""}`;
      if (lowerIsBetter === true) {
        deltaClass = diff < -0.05 ? "good" : (diff > 0.05 ? "warn" : "neutral");
      } else if (lowerIsBetter === false) {
        deltaClass = diff > 0.05 ? "good" : (diff < -0.05 ? "warn" : "neutral");
      }
    }

    return `
      <div class="compare-box tabular">
        <div class="compare-box-head">
          <span>${title}</span>
          <span class="compare-delta ${deltaClass}">${deltaText}</span>
        </div>
        <div class="compare-pair">
          <div class="compare-line">
            <span style="color:var(--accent-bright); font-weight:600;">${esc(labelA)}</span>
            <strong>${aOk ? fmtFn(valA) : "–"}</strong>
          </div>
          <div class="compare-bar-track"><div class="compare-bar-a" style="width:${pctA.toFixed(1)}%"></div></div>
          <div class="compare-line">
            <span style="color:var(--text-secondary);">${esc(labelB)}</span>
            <span style="color:var(--text-secondary);">${bOk ? fmtFn(valB) : "–"}</span>
          </div>
          <div class="compare-bar-track"><div class="compare-bar-b" style="width:${pctB.toFixed(1)}%"></div></div>
        </div>
      </div>
    `;
  }

  function renderComparisonBlock() {
    document.querySelectorAll("#compareModeSwitch button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.compareMode === state.compareMode);
    });

    const buckets = buildComparisonBuckets(state.compareMode);
    const selA = $("compareSelectA");
    const selB = $("compareSelectB");
    const grid = $("compareResultsGrid");

    if (buckets.length < 2) {
      selA.innerHTML = buckets.length === 1 ? `<option>${esc(buckets[0].label)}</option>` : `<option>–</option>`;
      selB.innerHTML = `<option>–</option>`;
      grid.innerHTML = `<div class="kpi-sub">Für einen ${state.compareMode === "years" ? "Jahres" : (state.compareMode === "weeks" ? "Wochen" : "Monats")}-Vergleich werden mindestens 2 Zeiträume benötigt.</div>`;
      return;
    }

    const keys = new Set(buckets.map((b) => b.key));
    if (!keys.has(state.compareKeyA)) state.compareKeyA = buckets[0].key;
    if (!keys.has(state.compareKeyB) || state.compareKeyB === state.compareKeyA) {
      state.compareKeyB = (buckets.find((b) => b.key !== state.compareKeyA) || buckets[1]).key;
    }

    const opts = buckets.map((b) => `<option value="${esc(b.key)}">${esc(b.label)} (${b.trips.length})</option>`).join("");
    selA.innerHTML = opts;
    selB.innerHTML = opts;
    selA.value = state.compareKeyA;
    selB.value = state.compareKeyB;

    const bucketA = buckets.find((b) => b.key === state.compareKeyA) || buckets[0];
    const bucketB = buckets.find((b) => b.key === state.compareKeyB) || buckets[1];
    const mA = calcPeriodMetrics(bucketA.trips);
    const mB = calcPeriodMetrics(bucketB.trips);

    const cards = [
      renderCompareCardItem("Distanz", bucketA.shortLabel, bucketB.shortLabel, mA.totalKm, mB.totalKm, (v) => `${D.formatSwissDecimal(v, 1)} km`, null),
      renderCompareCardItem("Ø Verbrauch", bucketA.shortLabel, bucketB.shortLabel, mA.avgCons, mB.avgCons, (v) => `${D.formatSwissDecimal(v, 1)} kWh/100`, true),
      renderCompareCardItem("Gesamtenergie", bucketA.shortLabel, bucketB.shortLabel, mA.totalEnergy, mB.totalEnergy, (v) => `${D.formatSwissDecimal(v, 1)} kWh`, true),
      renderCompareCardItem("Fahrten", bucketA.shortLabel, bucketB.shortLabel, mA.count, mB.count, (v) => `${Math.round(v)}`, null)
    ];

    if (mA.hasCosts || mB.hasCosts) {
      cards.push(renderCompareCardItem("Ladekosten", bucketA.shortLabel, bucketB.shortLabel, mA.totalChf, mB.totalChf, (v) => `CHF ${D.formatSwissDecimal(v, 2)}`, true));
      cards.push(renderCompareCardItem("Kosten / 100 km", bucketA.shortLabel, bucketB.shortLabel, mA.chfPer100, mB.chfPer100, (v) => `CHF ${D.formatSwissDecimal(v, 2)}`, true));
    }

    grid.innerHTML = cards.join("");
  }

  function updateZaptecStatusText(sourceNote) {
    const el = $("zaptecSyncStatus");
    if (!el) return;
    const zMeta = D.readJson(D.STORAGE_KEYS.zaptecMeta, null);
    if (zMeta && zMeta.syncedAt) {
      const dt = new Date(zMeta.syncedAt);
      const gen = zMeta.generated ? ` • Stand Zaptec: ${D.formatDateCH(new Date(zMeta.generated))}` : "";
      const via = sourceNote ? ` (${sourceNote})` : "";
      el.textContent = `${zMeta.count || 0} Sitzungen geladen${via} · ${D.formatDateCH(dt)} ${D.formatTime(dt)}${gen}.`;
    } else {
      el.textContent = "Noch keine Zaptec-Daten geladen.";
    }
  }

  async function runZaptecSync(silent) {
    const cfg = {
      url: $("cfgZaptecUrl").value.trim() || D.DEFAULT_ZAPTEC_CFG.url,
      userFilter: $("cfgZaptecUserFilter").value.trim(),
      rememberPassword: $("cfgRememberZaptecPwd").checked
    };
    let pwd = $("cfgZaptecPassword").value.trim();
    let sourceNote = "";

    // If password field is empty, automatically check driverslog-config.json in the private GitHub repo!
    if (!pwd) {
      const ghToken = $("cfgToken").value.trim() || D.loadToken();
      const repoCfg = {
        repo: $("cfgRepo").value.trim() || D.loadRepoCfg().repo,
        branch: $("cfgBranch").value.trim() || D.loadRepoCfg().branch
      };
      if (ghToken) {
        $("zaptecSyncStatus").textContent = `Prüfe driverslog-config.json in ${repoCfg.repo}…`;
        const privRes = await D.fetchPrivateDriversLogConfig(repoCfg, ghToken);
        if (privRes && privRes.ok && privRes.config && privRes.config.zaptecPassword) {
          pwd = String(privRes.config.zaptecPassword).trim();
          if (privRes.config.zaptecUrl) {
            cfg.url = String(privRes.config.zaptecUrl).trim();
            $("cfgZaptecUrl").value = cfg.url;
          }
          if (typeof privRes.config.zaptecUserFilter === "string" && !cfg.userFilter) {
            cfg.userFilter = privRes.config.zaptecUserFilter.trim();
            $("cfgZaptecUserFilter").value = cfg.userFilter;
          }
          sourceNote = "via driverslog-config.json";
        } else if (!silent) {
          const reason = privRes && privRes.error ? privRes.error : "Kein zaptecPassword in driverslog-config.json gefunden.";
          $("zaptecSyncStatus").textContent = `${reason} Bitte Passwort direkt eingeben oder driverslog-config.json prüfen.`;
          showBanner(`Zaptec-Konfiguration nicht geladen: ${reason}`, "error");
          return false;
        }
      }
    }

    D.saveZaptecCfg(cfg);
    if ($("cfgZaptecPassword").value.trim()) {
      D.saveZaptecPassword(pwd, cfg.rememberPassword);
    }

    if (!pwd) {
      if (!silent) {
        $("zaptecSyncStatus").textContent = "Bitte Zaptec Seitenpasswort eingeben oder GitHub-PAT + driverslog-config.json hinterlegen.";
      }
      return false;
    }

    $("zaptecSyncStatus").textContent = `Lade & entschlüssle Zaptec-Sitzungen${sourceNote ? ` (${sourceNote})` : ""}…`;
    try {
      state.realZaptecSessions = await D.fetchZaptecSessions(cfg.url, pwd, cfg.userFilter);
      loadActiveDataset(true);
      updateZaptecStatusText(sourceNote);
      if (!silent) {
        showBanner(`Zaptec verbunden${sourceNote ? ` (${sourceNote})` : ""}: ${state.realZaptecSessions.length} Sitzungen geladen.`, "success");
      }
      return true;
    } catch (err) {
      $("zaptecSyncStatus").textContent = `Fehler: ${err.message}`;
      if (!silent) {
        showBanner(`Zaptec Sync fehlgeschlagen: ${err.message}`, "error");
      }
      return false;
    }
  }

  /* ---------- Manual Charging Cost Modal ---------- */
  function updateChargeComputedRp() {
    const kwh = Number($("chgEnergyKwh").value);
    const chf = Number($("chgCostChf").value);
    const el = $("chgComputedRp");
    if (kwh > 0 && chf >= 0 && $("chgCostChf").value !== "") {
      const rp = (chf / kwh) * 100;
      el.textContent = `Berechneter Strompreis: ${D.formatSwissDecimal(rp, 1)} Rp./kWh`;
    } else {
      el.textContent = "Tipp: Kosten in CHF und kWh eingeben, dann wird der Preis in Rp./kWh automatisch berechnet.";
    }
  }

  function openChargeModal(chargeId) {
    const ev = state.chargingEvents.find((c) => c.id === chargeId);
    if (!ev) return;
    closeCategoryMenu();
    state.activeChargeEditId = chargeId;

    const coord = getEffectiveCoord(ev.rawLoc, ev.coord);
    const loc = D.resolvePlaceSync(ev.rawLoc, coord, state.aliases, state.geoCache, isDemo()).label;
    const existingManual = state.manualCharges[chargeId];
    const baseInfo = ev.costInfo;

    $("chargeModalTitle").textContent = existingManual ? "Manuelle Ladekosten bearbeiten" : "Ladekosten hinzufügen";
    $("chargeModalSubtitle").textContent = `${D.formatDateCH(ev.timestamp)} • ${ev.socFrom !== null ? `${Math.round(ev.socFrom)}% → ${Math.round(ev.socTo)}% (+${Math.round(ev.socDelta)}%)` : loc}`;

    $("chgStation").value = existingManual ? (existingManual.station || "") : (baseInfo ? baseInfo.charger : loc);
    $("chgEnergyKwh").value = existingManual && existingManual.energyKwh !== null
      ? String(existingManual.energyKwh)
      : (baseInfo && baseInfo.energyKwh !== null ? String(baseInfo.energyKwh) : (ev.estKwh !== null ? String(ev.estKwh) : ""));
    $("chgCostChf").value = existingManual && existingManual.costChf !== null
      ? String(existingManual.costChf)
      : (baseInfo && baseInfo.costChf !== null ? String(baseInfo.costChf) : "");
    $("chgAvgKw").value = existingManual && existingManual.avgKw
      ? String(existingManual.avgKw)
      : (baseInfo && baseInfo.avgKw ? String(baseInfo.avgKw) : "");
    $("chgDurMin").value = existingManual && existingManual.durationMin
      ? String(existingManual.durationMin)
      : (baseInfo && baseInfo.durationMin ? String(baseInfo.durationMin) : "");

    $("deleteChargeCostBtn").classList.toggle("hidden", !existingManual);
    updateChargeComputedRp();
    $("chargeModal").classList.remove("hidden");
  }

  function closeChargeModal() {
    $("chargeModal").classList.add("hidden");
    state.activeChargeEditId = null;
  }

  /* ---------- Sync Modal & Alias Manager ---------- */
  function openSyncModal() {
    closeCategoryMenu();
    const cfg = D.loadRepoCfg();
    $("cfgRepo").value = cfg.repo;
    $("cfgPath").value = cfg.path;
    $("cfgBranch").value = cfg.branch;
    $("cfgRememberToken").checked = cfg.rememberToken !== false;
    $("cfgToken").value = D.loadToken();

    const zCfg = D.loadZaptecCfg();
    $("cfgZaptecUrl").value = zCfg.url;
    $("cfgZaptecUserFilter").value = zCfg.userFilter || "";
    $("cfgRememberZaptecPwd").checked = zCfg.rememberPassword !== false;
    $("cfgZaptecPassword").value = D.loadZaptecPassword();
    updateZaptecStatusText();

    const meta = D.readJson(D.STORAGE_KEYS.cachedSyncMeta, null);
    if (meta && meta.syncedAt) {
      const dt = new Date(meta.syncedAt);
      $("syncModalStatus").textContent = `Letzter Sync: ${D.formatDateCH(dt)} ${D.formatTime(dt)} (${meta.repo})`;
    } else {
      $("syncModalStatus").textContent = "Noch kein GitHub Sync durchgeführt.";
    }

    renderAliasList();
    $("syncModal").classList.remove("hidden");
  }

  function closeSyncModal() {
    $("syncModal").classList.add("hidden");
  }

  function renderAliasList() {
    const el = $("aliasListContainer");
    if (state.aliases.length === 0) {
      el.innerHTML = `<div class="kpi-sub">Noch keine persönlichen GPS-Aliase gespeichert. Öffne eine Fahrt und klicke auf <strong>+ Alias erstellen</strong> (oder hinterlege optional eine <code>aliases.json</code> in deinem privaten Repo).</div>`;
      return;
    }
    el.innerHTML = state.aliases.map((a) => `
      <div class="endpoint-row is-alias">
        <div class="endpoint-info">
          <div class="endpoint-name">${esc(a.name)} <span class="alias-badge">✓ Alias</span></div>
          <div class="endpoint-coord tabular">${typeof a.lat === "number" ? `${a.lat.toFixed(5)}, ${a.lon.toFixed(5)} • ` : ""}Radius ${a.radiusM || 250} m</div>
        </div>
        <button class="btn btn-danger-soft btn-sm" type="button" data-delete-alias="${esc(a.id)}">Löschen</button>
      </div>
    `).join("");

    el.querySelectorAll("[data-delete-alias]").forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.deleteAlias;
        state.aliases = state.aliases.filter((a) => a.id !== id);
        D.saveCustomAliases(state.aliases, isDemo());
        renderAliasList();
        renderAll();
      };
    });
  }

  /* ---------- Export CSV, Native Excel (.xlsx) & JSON Backup ---------- */
  const EXPORT_COLUMNS_FULL = [
    { key: "tripNumber", header: "Fahrt", type: "int", width: 8 },
    { key: "startStr", header: "Startzeit", type: "str", width: 17 },
    { key: "endStr", header: "Endzeit", type: "str", width: 17 },
    { key: "durationMin", header: "Dauer (Min)", type: "int", width: 12 },
    { key: "startLabel", header: "Startort", type: "str", width: 26 },
    { key: "endLabel", header: "Zielort", type: "str", width: 26 },
    { key: "startKm", header: "Start (km)", type: "num", width: 12 },
    { key: "endKm", header: "Ende (km)", type: "num", width: 12 },
    { key: "distKm", header: "Distanz (km)", type: "num", width: 13 },
    { key: "socStart", header: "SoC Start (%)", type: "int", width: 13 },
    { key: "socEnd", header: "SoC Ende (%)", type: "int", width: 13 },
    { key: "displayCons", header: "Verbrauch (kWh/100km)", type: "num", width: 20 },
    { key: "consBoardStart", header: "Bordcomputer (kWh/100km)", type: "num", width: 22 },
    { key: "effectiveEnergyKwh", header: "Energie (kWh)", type: "num", width: 14 },
    { key: "rangeStart", header: "Reichweite Start (km)", type: "int", width: 19 },
    { key: "rangeEnd", header: "Reichweite Ende (km)", type: "int", width: 19 },
    { key: "precond", header: "Vorklimatisierung", type: "str", width: 18 },
    { key: "ambientTempStart", header: "Aussen Start (°C)", type: "num", width: 16 },
    { key: "weather", header: "Wetter", type: "str", width: 16 },
    { key: "category", header: "Kategorie", type: "str", width: 15 },
    { key: "partner", header: "Geschäftspartner", type: "str", width: 22 },
    { key: "cause", header: "Anlass", type: "str", width: 22 },
    { key: "note", header: "Notiz", type: "str", width: 28 },
    { key: "chained", header: "Verkettet", type: "str", width: 11 }
  ];

  const EXPORT_COLUMNS_CATEGORY = [
    { key: "startLabel", header: "Start", type: "str", width: 26 },
    { key: "endLabel", header: "Ende", type: "str", width: 26 },
    { key: "startKm", header: "Start-km", type: "num", width: 12 },
    { key: "endKm", header: "Ende-km", type: "num", width: 12 },
    { key: "distKm", header: "Distanz (km)", type: "num", width: 14 },
    { key: "category", header: "Kategorie", type: "str", width: 16 },
    { key: "partner", header: "Geschäftspartner", type: "str", width: 24 }
  ];

  function buildExportRows(trips) {
    return trips.map((t) => {
      const places = resolveTripPlaces(t);
      const m = getTripMeta(t.id);
      return {
        tripNumber: t.tripNumber,
        startStr: t.startStr,
        endStr: t.endStr,
        durationMin: t.durationMin,
        startLabel: places.startLabel,
        endLabel: places.endLabel,
        startKm: t.startKm,
        endKm: t.endKm,
        distKm: t.distKm,
        socStart: t.socStart,
        socEnd: t.socEnd,
        displayCons: t.displayCons,
        consBoardStart: t.consBoardStart,
        effectiveEnergyKwh: t.effectiveEnergyKwh,
        rangeStart: t.rangeStart,
        rangeEnd: t.rangeEnd,
        precond: t.precond.label,
        ambientTempStart: t.hasValidCsvTemp ? t.ambientTempStart : null,
        weather: t.weatherRaw ? D.describeWeather(t.weatherRaw, null).label : "",
        category: getCategoryInfo(m.category).label,
        partner: m.partner,
        cause: m.cause,
        note: m.note.replace(/[\r\n]+/g, " ").trim(),
        chained: m.chained ? "Ja" : "Nein"
      };
    });
  }

  function xmlEsc(str) {
    return String(str ?? "")
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function colIdxToLetters(idx) {
    let n = idx + 1;
    let out = "";
    while (n > 0) {
      const rem = (n - 1) % 26;
      out = String.fromCharCode(65 + rem) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out;
  }

  const CRC32_TABLE = (() => {
    const tbl = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      tbl[i] = c >>> 0;
    }
    return tbl;
  })();

  function crc32Bytes(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function buildZipStoreBlob(files, mimeType) {
    const enc = new TextEncoder();
    const localChunks = [];
    const centralChunks = [];
    let offset = 0;

    for (const f of files) {
      const nameBytes = enc.encode(f.name);
      const dataBytes = enc.encode(f.content);
      const crc = crc32Bytes(dataBytes);
      const len = dataBytes.length;

      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, len, true);
      lv.setUint32(22, len, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);

      localChunks.push(local, dataBytes);

      const central = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, len, true);
      cv.setUint32(24, len, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      central.set(nameBytes, 46);

      centralChunks.push(central);
      offset += local.length + dataBytes.length;
    }

    const centralSize = centralChunks.reduce((acc, b) => acc + b.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localChunks, ...centralChunks, eocd], { type: mimeType });
  }

  function buildXlsxBlob(sheetTitle, columns, rows, summaryStats) {
    const safeSheet = String(sheetTitle || "Fahrten")
      .replace(/[\\/?*[\]:]/g, " ")
      .trim()
      .slice(0, 31) || "Fahrten";
    const lastCol = colIdxToLetters(columns.length - 1);
    const lastDataRow = rows.length + 1;

    const colsXml = `<cols>${columns.map((c, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${c.width || 14}" customWidth="1"/>`).join("")}</cols>`;

    const rowXmls = [];
    // Header row (style 1)
    const headerCells = columns.map((c, ci) => `<c r="${colIdxToLetters(ci)}1" t="inlineStr" s="1"><is><t>${xmlEsc(c.header)}</t></is></c>`).join("");
    rowXmls.push(`<row r="1" ht="22" customHeight="1">${headerCells}</row>`);

    // Data rows
    rows.forEach((row, ri) => {
      const rNum = ri + 2;
      const cells = columns.map((c, ci) => {
        const ref = `${colIdxToLetters(ci)}${rNum}`;
        const val = row[c.key];
        if (val === null || val === undefined || val === "") {
          return `<c r="${ref}" t="inlineStr"><is><t></t></is></c>`;
        }
        if ((c.type === "num" || c.type === "int") && typeof val === "number" && Number.isFinite(val)) {
          const styleId = c.type === "int" ? 3 : 2;
          return `<c r="${ref}" t="n" s="${styleId}"><v>${val}</v></c>`;
        }
        return `<c r="${ref}" t="inlineStr"><is><t>${xmlEsc(val)}</t></is></c>`;
      }).join("");
      rowXmls.push(`<row r="${rNum}">${cells}</row>`);
    });

    // Summary row (styles 4/5/6)
    if (summaryStats) {
      const sRow = rows.length + 2;
      const hasTripNumberCol = columns.some((col) => col.key === "tripNumber");
      const sCells = columns.map((c, ci) => {
        const ref = `${colIdxToLetters(ci)}${sRow}`;
        if (ci === 0) {
          const label = hasTripNumberCol ? "Total" : `Total (${summaryStats.count} ${summaryStats.count === 1 ? "Fahrt" : "Fahrten"})`;
          return `<c r="${ref}" t="inlineStr" s="4"><is><t>${xmlEsc(label)}</t></is></c>`;
        }
        if (c.key === "startStr") {
          return `<c r="${ref}" t="inlineStr" s="4"><is><t>${xmlEsc(`${summaryStats.count} ${summaryStats.count === 1 ? "Fahrt" : "Fahrten"}`)}</t></is></c>`;
        }
        if (c.key === "durationMin") {
          return `<c r="${ref}" t="n" s="6"><v>${Math.round(summaryStats.totalMin)}</v></c>`;
        }
        if (c.key === "distKm") {
          return `<c r="${ref}" t="n" s="5"><v>${Number(summaryStats.totalKm.toFixed(1))}</v></c>`;
        }
        if (c.key === "displayCons" && summaryStats.avgCons !== null) {
          return `<c r="${ref}" t="n" s="5"><v>${Number(summaryStats.avgCons.toFixed(1))}</v></c>`;
        }
        if (c.key === "effectiveEnergyKwh") {
          return `<c r="${ref}" t="n" s="5"><v>${Number(summaryStats.totalEnergy.toFixed(1))}</v></c>`;
        }
        return `<c r="${ref}" t="inlineStr" s="4"><is><t></t></is></c>`;
      }).join("");
      rowXmls.push(`<row r="${sRow}" ht="21" customHeight="1">${sCells}</row>`);
    }

    const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  ${colsXml}
  <sheetData>${rowXmls.join("")}</sheetData>
  <autoFilter ref="A1:${lastCol}${lastDataRow}"/>
</worksheet>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="0.0"/>
  </numFmts>
  <fonts count="3">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E293B"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border><left/><right/><top style="thin"><color rgb="FF94A3B8"/></top><bottom style="double"><color rgb="FF64748B"/></bottom><diagonal/></border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="7">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
    <xf numFmtId="1" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="164" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1"/>
    <xf numFmtId="1" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1"/>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

    const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="${xmlEsc(safeSheet)}" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;

    const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

    return buildZipStoreBlob([
      { name: "[Content_Types].xml", content: contentTypesXml },
      { name: "_rels/.rels", content: rootRelsXml },
      { name: "xl/workbook.xml", content: workbookXml },
      { name: "xl/_rels/workbook.xml.rels", content: workbookRelsXml },
      { name: "xl/styles.xml", content: stylesXml },
      { name: "xl/worksheets/sheet1.xml", content: sheetXml }
    ], "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportTrips(format, categoryKey, sourceTrips, periodSlug, schemaMode) {
    const catKey = categoryKey || "all";
    const isCategorySchema = schemaMode === "category";
    const columns = isCategorySchema ? EXPORT_COLUMNS_CATEGORY : EXPORT_COLUMNS_FULL;
    const baseTrips = Array.isArray(sourceTrips) ? sourceTrips : state.trips;
    const trips = catKey === "all"
      ? baseTrips
      : baseTrips.filter((t) => getTripMeta(t.id).category === catKey);

    const catLabel = catKey === "all" ? (isCategorySchema ? "Alle Fahrten" : "Alle Daten") : getCategoryInfo(catKey).label;
    if (trips.length === 0) {
      showBanner(`Keine Fahrten in „${catLabel}“ zum Exportieren vorhanden.`, "error");
      return;
    }

    const rows = buildExportRows(trips);
    const slugCat = catKey === "all" ? (isCategorySchema ? "alle_kategorien" : "alle_daten") : catKey;
    const slugDate = periodSlug || D.formatDateIso(new Date());

    if (format === "xlsx") {
      const stats = calcWeightedStats(trips);
      const blob = buildXlsxBlob(catLabel, columns, rows, stats);
      triggerBlobDownload(blob, `fahrtenbuch_${slugCat}_${slugDate}.xlsx`);
      showBanner(`Excel-Export „${catLabel}“ gespeichert (${trips.length} Fahrten).`, "success");
      return;
    }

    const csvCell = (v) => {
      if (v === null || v === undefined) return "";
      const s = String(v).replace(/[\r\n]+/g, " ");
      if (/[;"]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };
    const headerLine = columns.map((c) => csvCell(c.header)).join(";");
    const dataLines = rows.map((row) => columns.map((c) => csvCell(row[c.key])).join(";"));
    const blob = new Blob(["\uFEFF" + [headerLine, ...dataLines].join("\r\n")], { type: "text/csv;charset=utf-8;" });
    triggerBlobDownload(blob, `fahrtenbuch_${slugCat}_${slugDate}.csv`);
    showBanner(`CSV-Export „${catLabel}“ gespeichert (${trips.length} Fahrten).`, "success");
  }

  function exportJsonBackup() {
    const payload = {
      version: 3,
      exportedAt: new Date().toISOString(),
      tripMeta: D.loadTripMetaMap(false),
      manualCharges: D.loadManualCharges(false),
      customAliases: D.loadCustomAliases(false),
      leasingCfg: D.loadLeasingCfg(false)
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `driverslog_backup_${D.formatDateIso(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showBanner("JSON-Backup (echte Klassifizierungen, Aliase, Leasing) gespeichert.", "success");
  }

  function importJsonBackup(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || "{}"));
        if (data.tripMeta && typeof data.tripMeta === "object") {
          const merged = Object.assign({}, D.loadTripMetaMap(false), data.tripMeta);
          D.saveTripMetaMap(merged, false);
        }
        if (data.manualCharges && typeof data.manualCharges === "object") {
          const mergedChg = Object.assign({}, D.loadManualCharges(false), data.manualCharges);
          D.saveManualCharges(mergedChg, false);
        }
        if (Array.isArray(data.customAliases)) {
          D.saveCustomAliases(data.customAliases, false);
        }
        if (data.leasingCfg && typeof data.leasingCfg === "object") {
          D.saveLeasingCfg(Object.assign({}, D.DEFAULT_LEASING_CFG, data.leasingCfg), false);
        }
        loadModeState();
        renderAliasList();
        renderAll();
        showBanner("JSON-Backup erfolgreich wiederhergestellt.", "success");
      } catch (err) {
        showBanner(`Backup ungültig: ${err.message}`, "error");
      }
    };
    reader.readAsText(file, "utf-8");
  }

  /* ---------- Actions & Event Wiring ---------- */
  function switchDataSource(src) {
    if (state.demoLock && src !== "demo") return;
    state.dataSource = src;
    if (!state.demoLock) {
      localStorage.setItem(D.STORAGE_KEYS.dataSource, src);
    }
    state.selectedMonth = "all";
    state.selectedYear = "all";
    state.filterCategory = "all";
    loadActiveDataset(false);
    if (src === "real" && !state.rawRealCsv && D.loadToken()) {
      runGitHubSync(true);
    }
  }

  function clearFilters() {
    state.filterCategory = "all";
    state.selectedMonth = "all";
    state.selectedYear = "all";
    state.searchQuery = "";
    state.dateFrom = "";
    state.dateTo = "";
    $("searchInput").value = "";
    $("dateFromInput").value = "";
    $("dateToInput").value = "";
    renderAll();
  }

  function toggleAllGroups() {
    const filtered = getFilteredTrips();
    if (state.allGroupsExpanded) {
      state.openGroups.clear();
      state.allGroupsExpanded = false;
    } else {
      buildDaysList(filtered).forEach((d) => state.openGroups.add(`day:${d.dateKey}`));
      buildWeeksList(filtered).forEach((w) => state.openGroups.add(`week:${w.weekKey}`));
      buildMonthsList(filtered).forEach((m) => state.openGroups.add(`month:${m.monthKey}`));
      buildYearsList(filtered).forEach((y) => state.openGroups.add(`year:${y.yearKey}`));
      state.allGroupsExpanded = true;
    }
    renderAll();
  }

  /* ---------- Render Tab 0: Status (Live HA status.json + Graceful Fallback) ---------- */
  function parseStatusTimestamp(raw) {
    if (!raw) return null;
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) return d;
    return D.parseDateTime(raw);
  }

  function renderStatusTab() {
    const st = state.liveStatus;
    const latestTrip = state.trips.length > 0 ? state.trips[state.trips.length - 1] : null;
    const hasLive = Boolean(st && typeof st === "object" && (st.soc !== undefined || st.odometer_km !== undefined || st.range_electric_km !== undefined));

    const syncBtn = $("statusRefreshSyncBtn");
    if (syncBtn) {
      syncBtn.classList.toggle("hidden", isDemo());
    }

    // Determine effective values (prefer live status.json; fall back seamlessly to latest trip)
    const liveDt = hasLive ? parseStatusTimestamp(st.updated_at) : null;
    const refDt = liveDt || (latestTrip ? (latestTrip.endDt || latestTrip.startDt) : null);

    const numOrNull = (v) => {
      if (v === null || v === undefined || v === "" || v === "unknown" || v === "unavailable") return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    };
    const boolOrNull = (v) => {
      if (v === true || v === "true" || v === "on" || v === 1 || v === "1") return true;
      if (v === false || v === "false" || v === "off" || v === 0 || v === "0") return false;
      return null;
    };

    const liveRange = hasLive ? numOrNull(st.range_electric_km) : null;
    const rangeKm = liveRange !== null ? liveRange : (latestTrip && latestTrip.rangeEnd !== null ? latestTrip.rangeEnd : null);

    const liveSoc = hasLive ? numOrNull(st.soc) : null;
    const socPct = liveSoc !== null ? Math.max(0, Math.min(100, Math.round(liveSoc))) : (latestTrip && latestTrip.socEnd !== null ? Math.round(latestTrip.socEnd) : null);

    const maxSoc = hasLive ? numOrNull(st.max_soc) : null;

    const liveOdo = hasLive ? numOrNull(st.odometer_km) : null;
    const tripOdo = latestTrip && latestTrip.endKm !== null ? latestTrip.endKm : null;
    const odoKm = liveOdo !== null && (tripOdo === null || liveOdo >= tripOdo) ? liveOdo : (tripOdo !== null ? tripOdo : liveOdo);

    const chargingActive = hasLive ? boolOrNull(st.charging_active) : null;
    const chargingPowerKw = hasLive ? numOrNull(st.charging_power_kw) : null;
    const cableConnected = hasLive ? boolOrNull(st.cable_connected) : null;
    const endOfChargeTime = hasLive && st.end_of_charge_time ? String(st.end_of_charge_time).trim() : "";
    const locked = hasLive ? boolOrNull(st.locked) : null;
    const windowsClosed = hasLive ? boolOrNull(st.windows_closed) : null;
    const precondActive = hasLive ? boolOrNull(st.precond_active) : null;
    const ignitionState = hasLive ? numOrNull(st.ignition_state) : null;
    const battTemp = hasLive ? numOrNull(st.battery_temp_c) : (latestTrip && latestTrip.battTempEnd !== null ? latestTrip.battTempEnd : null);
    const ambientTemp = hasLive ? numOrNull(st.ambient_temp_c) : (latestTrip && latestTrip.ambientTempEnd !== null ? latestTrip.ambientTempEnd : null);
    const weatherCode = hasLive && st.weather ? String(st.weather).trim() : (latestTrip ? latestTrip.weatherCond : "");

    // Resolve current location via aliases + Nominatim
    let locLabel = "–";
    let locCoord = null;
    if (hasLive && numOrNull(st.lat) !== null && numOrNull(st.lon) !== null) {
      locCoord = { lat: Number(st.lat), lon: Number(st.lon) };
      const res = D.resolvePlaceSync(st.location_label || "", locCoord, state.aliases, state.geoCache, isDemo());
      if (res.pendingGeocode) D.enqueueReverseGeocode(locCoord, handleGeocodeResolved);
      locLabel = res.label;
    } else if (hasLive && st.location_label) {
      const res = D.resolvePlaceSync(st.location_label, null, state.aliases, state.geoCache, isDemo());
      locLabel = res.label;
    } else if (latestTrip) {
      const places = resolveTripPlaces(latestTrip);
      locLabel = places.endLabel;
    }

    // Hero live badge
    const srcPill = $("statusSourcePill");
    const srcText = $("statusSourceText");
    if (srcPill && srcText) {
      if (chargingActive) {
        srcPill.className = "status-live-pill charging";
        const kwTxt = chargingPowerKw && chargingPowerKw > 0.2 ? ` · ${D.formatSwissDecimal(chargingPowerKw, 1)} kW` : "";
        srcText.textContent = isDemo() ? `Demo · Lädt${kwTxt}` : `Lädt aktiv${kwTxt}`;
      } else if (hasLive) {
        const ageHours = liveDt ? (Date.now() - liveDt.getTime()) / 3600000 : 0;
        if (!isDemo() && liveDt && ageHours > 12) {
          srcPill.className = "status-live-pill stale";
          srcText.textContent = "HA Status (älter)";
        } else {
          srcPill.className = "status-live-pill";
          srcText.textContent = isDemo() ? "Demo · Live-Status (HA)" : "Live-Status (HA)";
        }
      } else {
        srcPill.className = "status-live-pill fallback";
        srcText.textContent = "Stand letzte Fahrt";
      }
    }

    // Hero range + SoC bar
    $("statusRangeNum").textContent = rangeKm !== null ? D.formatSwissInt(rangeKm) : "–";
    $("statusSocText").textContent = socPct !== null ? `${socPct} %` : "– %";
    $("statusTargetText").textContent = maxSoc !== null ? `· Ladeziel ${Math.round(maxSoc)} %` : "";

    const fillEl = $("statusSocFill");
    if (fillEl) {
      fillEl.style.width = `${socPct !== null ? socPct : 0}%`;
      fillEl.className = "status-soc-fill" + (chargingActive ? " charging" : (socPct !== null && socPct <= 20 ? " low" : ""));
    }
    const markerEl = $("statusSocTargetMarker");
    if (markerEl) {
      if (maxSoc !== null && maxSoc >= 20 && maxSoc <= 100) {
        markerEl.style.left = `${Math.round(maxSoc)}%`;
        markerEl.title = `Ladeziel ${Math.round(maxSoc)} %`;
        markerEl.classList.remove("hidden");
      } else {
        markerEl.classList.add("hidden");
      }
    }

    const updatedPrefix = hasLive ? (isDemo() ? "Demo HA" : "Stand HA") : "Letzte Fahrt";
    $("statusUpdatedLine").textContent = refDt
      ? `${updatedPrefix} · ${D.formatDateCH(refDt)} · ${D.formatTime(refDt)}`
      : "Noch keine Fahrzeugdaten geladen";

    // Hero quick chips: ONLY active/alert states (no duplication of location or locked status shown below)
    const chips = [];
    if (chargingActive) {
      const kwTxt = chargingPowerKw && chargingPowerKw > 0.2 ? `${D.formatSwissDecimal(chargingPowerKw, 1)} kW` : "Aktiv";
      const etaTxt = endOfChargeTime ? ` · bis ${esc(endOfChargeTime)}` : "";
      chips.push(`<span class="status-chip emerald">⚡ Lädt · ${kwTxt}${etaTxt}</span>`);
    } else if (cableConnected === true) {
      chips.push(`<span class="status-chip accent">🔌 Ladekabel angesteckt</span>`);
    }
    if (locked === false) {
      chips.push(`<span class="status-chip amber">🔓 Entriegelt</span>`);
    }
    if (windowsClosed === false) {
      chips.push(`<span class="status-chip amber">⚠️ Fenster offen</span>`);
    }
    if (precondActive === true) {
      chips.push(`<span class="status-chip accent">❄️ Vorklimatisierung aktiv</span>`);
    }
    if (ignitionState === 4) {
      chips.push(`<span class="status-chip accent">🚗 Fahrt aktiv</span>`);
    }
    const pillsEl = $("statusHeroPills");
    pillsEl.innerHTML = chips.join("");
    pillsEl.classList.toggle("hidden", chips.length === 0);

    // 3-Column KPI Strip (Kilometerstand, Ø Verbrauch, Letzte Ladung — zero duplicate HA timestamps!)
    const statsAll = calcWeightedStats(state.trips);
    $("statusKpiOdo").textContent = odoKm !== null ? `${D.formatSwissInt(odoKm)} km` : "–";
    $("statusKpiOdoSub").textContent = state.trips.length > 0
      ? `Gesamt · ${D.formatSwissInt(statsAll.count)} Fahrten erfasst`
      : "Gesamtlaufleistung";

    $("statusKpiCons").textContent = statsAll.avgCons !== null ? `${D.formatSwissDecimal(statsAll.avgCons, 1)} kWh/100 km` : "–";
    $("statusKpiConsSub").textContent = state.trips.length > 0
      ? `${D.formatSwissInt(statsAll.totalKm)} km aufgezeichnet`
      : "Keine Fahrten geladen";

    // Latest charging session (prefer latest Zaptec session if newer, else latest detected charging event)
    const latestChargeEv = state.chargingEvents.length > 0 ? state.chargingEvents[state.chargingEvents.length - 1] : null;
    const sortedZap = state.zaptecSessions.slice().sort((a, b) => (a.endDt || a.startDt) - (b.endDt || b.startDt));
    const latestZap = sortedZap.length > 0 ? sortedZap[sortedZap.length - 1] : null;
    let lastChgKwh = null;
    let lastChgSub = "Noch keine Ladung";
    const evTime = latestChargeEv && latestChargeEv.time ? latestChargeEv.time.getTime() : 0;
    const zapTime = latestZap && (latestZap.endDt || latestZap.startDt) ? (latestZap.endDt || latestZap.startDt).getTime() : 0;
    if (latestZap && zapTime >= evTime) {
      lastChgKwh = latestZap.energyKwh;
      const zDt = latestZap.endDt || latestZap.startDt;
      const parts = [D.formatDateCH(zDt)];
      if (latestZap.costChf !== null && latestZap.costChf !== undefined) {
        parts.push(`CHF ${D.formatSwissDecimal(latestZap.costChf, 2)}`);
      }
      if (latestZap.charger) parts.push(latestZap.charger);
      lastChgSub = parts.join(" · ");
    } else if (latestChargeEv) {
      lastChgKwh = latestChargeEv.energyKwh || latestChargeEv.estKwh || null;
      const parts = [latestChargeEv.time ? D.formatDateCH(latestChargeEv.time) : ""];
      if (latestChargeEv.costChf !== null && latestChargeEv.costChf !== undefined) {
        parts.push(`CHF ${D.formatSwissDecimal(latestChargeEv.costChf, 2)}`);
      }
      if (latestChargeEv.socFrom !== undefined && latestChargeEv.socTo !== undefined) {
        parts.push(`${Math.round(latestChargeEv.socFrom)}% → ${Math.round(latestChargeEv.socTo)}%`);
      }
      lastChgSub = parts.filter(Boolean).join(" · ");
    }
    $("statusKpiCharges").textContent = lastChgKwh !== null ? `+${D.formatSwissDecimal(lastChgKwh, 1)} kWh` : "–";
    $("statusKpiChargesSub").textContent = lastChgSub;

    // Bottom Left Card: Fahrzeug & Umgebung
    const badgeEl = $("statusStateBadge");
    if (badgeEl) {
      if (chargingActive) {
        badgeEl.className = "status-mini-badge ok";
        badgeEl.textContent = "Ladevorgang aktiv";
      } else if (ignitionState === 4) {
        badgeEl.className = "status-mini-badge accent";
        badgeEl.textContent = "Unterwegs";
      } else if (locked === false) {
        badgeEl.className = "status-mini-badge warn";
        badgeEl.textContent = "Entriegelt";
      } else {
        badgeEl.className = "status-mini-badge";
        badgeEl.textContent = "Parkiert";
      }
    }

    const weatherInfo = D.describeWeather(weatherCode);
    const lockText = locked === true ? "Verriegelt" : (locked === false ? "Entriegelt" : "–");
    const winText = windowsClosed === true ? "Alle Fenster zu" : (windowsClosed === false ? "Fenster offen!" : (hasLive ? "Status n/v" : "via status.json"));
    const chargeText = chargingActive
      ? `Lädt${chargingPowerKw && chargingPowerKw > 0.2 ? ` (${D.formatSwissDecimal(chargingPowerKw, 1)} kW)` : ""}`
      : (cableConnected === true ? "Kabel angesteckt" : (hasLive ? "Nicht angesteckt" : "–"));
    const chargeSub = endOfChargeTime
      ? `Fertig ~${endOfChargeTime}`
      : (maxSoc !== null ? `Ladeziel ${Math.round(maxSoc)} %` : "via status.json");
    const tempText = ambientTemp !== null ? `${D.formatSwissDecimal(ambientTemp, 1)} °C` : "–";
    const tempSub = [
      weatherInfo && weatherInfo.label && weatherInfo.label !== "Unbekannt" ? `${weatherInfo.icon} ${weatherInfo.label}` : "",
      battTemp !== null && battTemp > 0 ? `Akku ${D.formatSwissDecimal(battTemp, 1)} °C` : ""
    ].filter(Boolean).join(" · ") || "Umgebung";

    $("statusVehicleGrid").innerHTML = `
      <div class="status-kv-box">
        <div class="status-kv-label">Standort</div>
        <div class="status-kv-val" title="${esc(locLabel)}">${esc(locLabel)}</div>
        <div class="status-kv-sub">${ignitionState === 4 ? "Zündung ein" : "Parkposition"}</div>
      </div>
      <div class="status-kv-box">
        <div class="status-kv-label">Laden &amp; Kabel</div>
        <div class="status-kv-val" style="${chargingActive ? "color:#34d399" : ""}">${esc(chargeText)}</div>
        <div class="status-kv-sub">${esc(chargeSub)}</div>
      </div>
      <div class="status-kv-box">
        <div class="status-kv-label">Türen &amp; Fenster</div>
        <div class="status-kv-val" style="${locked === false || windowsClosed === false ? "color:#fbbf24" : ""}">${esc(lockText)}</div>
        <div class="status-kv-sub">${esc(winText)}</div>
      </div>
      <div class="status-kv-box">
        <div class="status-kv-label">Klima &amp; Wetter</div>
        <div class="status-kv-val">${esc(tempText)}</div>
        <div class="status-kv-sub">${precondActive === true ? "❄️ Vorklima an · " : ""}${esc(tempSub)}</div>
      </div>
    `;

    // Bottom Right Card: Last Trip detail preview (Leasing intentionally removed from Status page)
    const lastTripEl = $("statusLastTripMini");
    if (latestTrip) {
      const places = resolveTripPlaces(latestTrip);
      const socStr = latestTrip.socStart !== null && latestTrip.socEnd !== null
        ? `${Math.round(latestTrip.socStart)}% → ${Math.round(latestTrip.socEnd)}%`
        : "–";
      const consStr = latestTrip.displayCons !== null ? `${D.formatSwissDecimal(latestTrip.displayCons, 1)} kWh/100 km` : "–";
      const odoStr = latestTrip.startKm !== null && latestTrip.endKm !== null
        ? `${D.formatSwissInt(latestTrip.startKm)} → ${D.formatSwissInt(latestTrip.endKm)} km`
        : "";
      lastTripEl.dataset.tripId = latestTrip.id;
      lastTripEl.classList.remove("hidden");
      lastTripEl.innerHTML = `
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:6px;">
          <span style="font-size:12px; color:var(--text-secondary); font-weight:600;">${D.formatWeekdayShort(latestTrip.startDt)}, ${D.formatDateCH(latestTrip.startDt)}</span>
          <span class="kpi-sub tabular">${D.formatTime(latestTrip.startDt)} – ${D.formatTime(latestTrip.endDt)} (${D.formatDurationMin(latestTrip.durationMin)})</span>
        </div>
        <div style="font-size:15px; font-weight:600; color:#fff; margin-bottom:10px; line-height:1.35;">${esc(places.startLabel)} → ${esc(places.endLabel)}</div>
        <div class="status-kv-grid">
          <div class="status-kv-box" style="background:var(--card);">
            <div class="status-kv-label">Distanz</div>
            <div class="status-kv-val tabular">${D.formatSwissDecimal(latestTrip.distKm, 1)} km</div>
            ${odoStr ? `<div class="status-kv-sub tabular">${odoStr}</div>` : ""}
          </div>
          <div class="status-kv-box" style="background:var(--card);">
            <div class="status-kv-label">Verbrauch &amp; Akku</div>
            <div class="status-kv-val accent tabular">${consStr}</div>
            <div class="status-kv-sub tabular">SoC ${socStr}</div>
          </div>
        </div>
      `;
    } else {
      lastTripEl.removeAttribute("data-trip-id");
      lastTripEl.classList.add("hidden");
    }
  }

  function renderAll() {
    renderHeader();
    if (state.activeTab === "status") {
      renderStatusTab();
    }
    const filtered = getFilteredTrips();
    renderClassificationPanel();
    renderTimeline(filtered);
    if (state.activeTab === "stats") {
      renderStatsTab();
    } else if (state.activeTab === "leasing") {
      renderLeasingTracker();
    }
  }

  function wireEvents() {
    $("statusDismissBtn").onclick = hideBanner;

    $("toggleClassBtn").onclick = () => {
      state.classEnabled = !state.classEnabled;
      localStorage.setItem(D.STORAGE_KEYS.classEnabled, String(state.classEnabled));
      closeCategoryMenu();
      renderAll();
    };

    $("srcRealBtn").onclick = () => switchDataSource("real");
    $("srcDemoBtn").onclick = () => switchDataSource("demo");
    $("switchRealFromDemo0").onclick = () => switchDataSource("real");
    $("switchRealFromDemo1").onclick = () => switchDataSource("real");
    $("switchRealFromDemo2").onclick = () => switchDataSource("real");
    $("switchRealFromDemo3").onclick = () => switchDataSource("real");
    if ($("statusRefreshSyncBtn")) {
      $("statusRefreshSyncBtn").onclick = () => runGitHubSync(false);
    }
    if ($("statusGotoLogbookBtn")) {
      $("statusGotoLogbookBtn").onclick = () => {
        state.activeTab = "logbook";
        window.scrollTo({ top: 0, behavior: "instant" });
        renderAll();
      };
    }
    if ($("statusLastTripMini")) {
      $("statusLastTripMini").onclick = () => {
        const tid = $("statusLastTripMini").dataset.tripId;
        if (tid) openTripDetail(tid);
      };
    }
    $("setupBtn").onclick = openSyncModal;
    if ($("mobileSetupBtn")) $("mobileSetupBtn").onclick = openSyncModal;
    $("exportCsvBtn").onclick = () => exportTrips("csv", "all", state.trips, null, "full");
    $("exportXlsxBtn").onclick = () => exportTrips("xlsx", "all", state.trips, null, "full");
    $("statsExportAllCsvBtn").onclick = () => {
      const { trips, slug } = getStatsPeriodTripsAndSlug();
      exportTrips("csv", "all", trips, slug, "category");
    };
    $("statsExportAllXlsxBtn").onclick = () => {
      const { trips, slug } = getStatsPeriodTripsAndSlug();
      exportTrips("xlsx", "all", trips, slug, "category");
    };
    $("statsCategoryBreakdown").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-export-cat][data-export-fmt]");
      if (!btn || btn.disabled) return;
      const { trips, slug } = getStatsPeriodTripsAndSlug();
      exportTrips(btn.dataset.exportFmt, btn.dataset.exportCat, trips, slug, "category");
    });

    document.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.onclick = () => {
        state.activeTab = btn.dataset.tab;
        window.scrollTo({ top: 0, behavior: "instant" });
        renderAll();
      };
    });

    // Hierarchy pills (Alle, Tage, Wochen, Monate, Jahre)
    $("hierarchyPills").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-view]");
      if (!btn) return;
      state.hierarchyView = btn.dataset.view;
      if (state.hierarchyView === "all") {
        state.selectedMonth = "all";
        state.selectedYear = "all";
      }
      renderAll();
    });

    // Month / Year sub-filter clicks
    $("periodSubFilter").addEventListener("click", (e) => {
      const mBtn = e.target.closest("[data-select-month]");
      if (mBtn) {
        state.selectedMonth = mBtn.dataset.selectMonth;
        if (state.selectedMonth !== "all") {
          state.openGroups.add(`month:${state.selectedMonth}`);
        }
        renderAll();
        return;
      }
      const yBtn = e.target.closest("[data-select-year]");
      if (yBtn) {
        state.selectedYear = yBtn.dataset.selectYear;
        state.selectedMonth = "all";
        if (state.selectedYear !== "all") {
          state.openGroups.add(`year:${state.selectedYear}`);
        }
        renderAll();
      }
    });

    $("toggleAllGroupsBtn").onclick = toggleAllGroups;

    $("classTiles").addEventListener("click", (e) => {
      const tile = e.target.closest("[data-cat-filter]");
      if (!tile) return;
      const cat = tile.dataset.catFilter;
      state.filterCategory = state.filterCategory === cat ? "all" : cat;
      renderAll();
    });

    $("searchInput").oninput = (e) => {
      state.searchQuery = e.target.value.trim();
      renderAll();
    };
    $("dateFromInput").onchange = (e) => {
      state.dateFrom = e.target.value;
      renderAll();
    };
    $("dateToInput").onchange = (e) => {
      state.dateTo = e.target.value;
      renderAll();
    };
    $("clearFiltersBtn").onclick = clearFilters;

    // Floating Category Menu click selection
    $("catMenuPopover").addEventListener("click", (e) => {
      const item = e.target.closest("[data-select-cat]");
      if (!item || !state.activeCatMenuTripId) return;
      setTripMeta(state.activeCatMenuTripId, { category: item.dataset.selectCat });
      closeCategoryMenu();
      renderAll();
    });

    // Close category popover on outside click / scroll
    document.addEventListener("click", (e) => {
      if (!state.activeCatMenuTripId) return;
      if (e.target.closest("#catMenuPopover") || e.target.closest("[data-open-cat-menu]")) return;
      closeCategoryMenu();
    });
    window.addEventListener("scroll", () => {
      if (state.activeCatMenuTripId) closeCategoryMenu();
    }, true);

    // Delegated timeline clicks
    $("timelineContainer").addEventListener("click", (e) => {
      const chgBtn = e.target.closest("[data-edit-charge]");
      if (chgBtn) {
        e.stopPropagation();
        openChargeModal(chgBtn.dataset.editCharge);
        return;
      }

      const catBtn = e.target.closest("[data-open-cat-menu]");
      if (catBtn) {
        e.stopPropagation();
        openCategoryMenu(catBtn.dataset.openCatMenu, catBtn);
        return;
      }

      const groupBtn = e.target.closest("[data-toggle-group]");
      if (groupBtn) {
        closeCategoryMenu();
        const key = groupBtn.dataset.toggleGroup;
        if (state.openGroups.has(key)) state.openGroups.delete(key);
        else state.openGroups.add(key);
        renderAll();
        return;
      }

      const tripRow = e.target.closest("[data-trip-id]");
      if (tripRow) {
        openTripDetail(tripRow.dataset.tripId);
      }
    });

    // Leasing editor
    $("toggleLeasingEditBtn").onclick = () => {
      $("leasingEditForm").classList.toggle("hidden");
    };
    $("saveLeasingBtn").onclick = () => {
      const def = isDemo() ? D.DEMO_LEASING_CFG : D.DEFAULT_LEASING_CFG;
      state.leasingCfg = {
        startDate: $("leaseStartDate").value || def.startDate,
        startKm: Math.max(0, Number($("leaseStartKm").value) || 0),
        annualKm: Math.max(1000, Number($("leaseAnnualKm").value) || def.annualKm),
        months: Math.max(6, Number($("leaseMonths").value) || def.months)
      };
      D.saveLeasingCfg(state.leasingCfg, isDemo());
      $("leasingEditForm").classList.add("hidden");
      renderStatsTab();
      showBanner("Leasing-Vertragsdaten gespeichert.", "success");
    };
    $("resetLeasingBtn").onclick = () => {
      state.leasingCfg = Object.assign({}, isDemo() ? D.DEMO_LEASING_CFG : D.DEFAULT_LEASING_CFG);
      D.saveLeasingCfg(state.leasingCfg, isDemo());
      renderStatsTab();
    };
    $("leasingChartModeSwitch").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-leasing-chart]");
      if (!btn) return;
      state.leasingChartMode = btn.dataset.leasingChart;
      renderLeasingTracker();
    });
    $("leasingTrendChart").addEventListener("click", (e) => {
      const pt = e.target.closest("[data-leasing-week]");
      if (!pt) return;
      state.selectedLeasingWeekKey = pt.dataset.leasingWeek;
      renderLeasingTracker();
    });
    $("leasingWeeklyList").addEventListener("click", (e) => {
      const row = e.target.closest("[data-leasing-week]");
      if (!row) return;
      state.selectedLeasingWeekKey = row.dataset.leasingWeek;
      renderLeasingTracker();
    });
    $("toggleAllLeasingWeeksBtn").onclick = () => {
      state.showAllLeasingWeeks = !state.showAllLeasingWeeks;
      renderLeasingTracker();
    };
    $("statsPeriodSelect").onchange = (e) => {
      state.statsPeriod = e.target.value;
      renderStatsTab();
    };

    // Comparison controls
    $("compareModeSwitch").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-compare-mode]");
      if (!btn) return;
      state.compareMode = btn.dataset.compareMode;
      state.compareKeyA = "";
      state.compareKeyB = "";
      renderComparisonBlock();
    });
    $("compareSelectA").onchange = (e) => {
      state.compareKeyA = e.target.value;
      renderComparisonBlock();
    };
    $("compareSelectB").onchange = (e) => {
      state.compareKeyB = e.target.value;
      renderComparisonBlock();
    };

    // Zaptec sync controls
    $("runZaptecSyncBtn").onclick = () => runZaptecSync(false);
    $("clearZaptecBtn").onclick = () => {
      D.clearZaptecData();
      state.realZaptecSessions = [];
      $("cfgZaptecPassword").value = "";
      updateZaptecStatusText();
      loadActiveDataset(true);
      showBanner("Zaptec-Passwort und zwischengespeicherte Sitzungen wurden gelöscht.", "info");
    };

    // Sync modal
    $("closeSyncModalBtn").onclick = closeSyncModal;
    $("syncModal").addEventListener("click", (e) => {
      if (e.target === $("syncModal")) closeSyncModal();
    });
    $("runSyncBtn").onclick = () => runGitHubSync(false);
    $("clearTokenBtn").onclick = () => {
      D.clearToken();
      $("cfgToken").value = "";
      setSyncDot("");
      $("syncModalStatus").textContent = "Token vom Gerät entfernt.";
      showBanner("GitHub-Token wurde vom Gerät gelöscht.", "info");
    };
    $("localCsvInput").onchange = (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || "");
        state.rawRealCsv = text;
        localStorage.setItem(D.STORAGE_KEYS.cachedCsv, text);
        state.dataSource = "real";
        localStorage.setItem(D.STORAGE_KEYS.dataSource, "real");
        loadActiveDataset(false);
        closeSyncModal();
        showBanner(`Lokale CSV geladen (${state.trips.length} Fahrten).`, "success");
      };
      reader.readAsText(file, "utf-8");
      e.target.value = "";
    };
    $("exportBackupBtn").onclick = exportJsonBackup;
    $("importBackupInput").onchange = (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) importJsonBackup(file);
      e.target.value = "";
    };

    // Detail & Charge modal close + save
    $("closeChargeModalBtn").onclick = closeChargeModal;
    $("chargeModal").addEventListener("click", (e) => {
      if (e.target === $("chargeModal")) closeChargeModal();
    });
    $("chgEnergyKwh").oninput = updateChargeComputedRp;
    $("chgCostChf").oninput = updateChargeComputedRp;
    $("saveChargeCostBtn").onclick = () => {
      if (!state.activeChargeEditId) return;
      const station = $("chgStation").value.trim() || "Externer Ladevorgang";
      const energyKwh = $("chgEnergyKwh").value !== "" ? Number($("chgEnergyKwh").value) : null;
      const costChf = $("chgCostChf").value !== "" ? Number($("chgCostChf").value) : null;
      const avgKw = $("chgAvgKw").value !== "" ? Number($("chgAvgKw").value) : null;
      const durationMin = $("chgDurMin").value !== "" ? Number($("chgDurMin").value) : null;
      state.manualCharges[state.activeChargeEditId] = { station, energyKwh, costChf, avgKw, durationMin };
      D.saveManualCharges(state.manualCharges, isDemo());
      closeChargeModal();
      loadActiveDataset(true);
      showBanner("Manuelle Ladekosten gespeichert.", "success");
    };
    $("deleteChargeCostBtn").onclick = () => {
      if (!state.activeChargeEditId) return;
      delete state.manualCharges[state.activeChargeEditId];
      D.saveManualCharges(state.manualCharges, isDemo());
      closeChargeModal();
      loadActiveDataset(true);
      showBanner("Manueller Ladekosten-Eintrag entfernt.", "info");
    };

    $("closeDetailModalBtn").onclick = closeTripDetail;
    $("detailModal").addEventListener("click", (e) => {
      if (e.target === $("detailModal")) closeTripDetail();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeCategoryMenu();
        if (!$("chargeModal").classList.contains("hidden")) closeChargeModal();
        if (!$("detailModal").classList.contains("hidden")) closeTripDetail();
        if (!$("syncModal").classList.contains("hidden")) closeSyncModal();
      }
    });
  }

  /* ---------- Bootstrap ---------- */
  function init() {
    const params = new URLSearchParams(window.location.search);
    state.demoLock = Boolean(window.DRIVERSLOG_FORCE_DEMO) || params.get("demo") === "1" || params.get("demo") === "true";

    state.geoCache = D.readJson(D.STORAGE_KEYS.geoCache, {});
    const savedClass = localStorage.getItem(D.STORAGE_KEYS.classEnabled);
    state.classEnabled = state.demoLock
      ? (savedClass === null ? true : savedClass === "true")
      : savedClass === "true";
    state.rawRealCsv = state.demoLock ? "" : (localStorage.getItem(D.STORAGE_KEYS.cachedCsv) || "");
    state.realLiveStatus = state.demoLock ? null : D.loadCachedStatusJson();
    state.realZaptecSessions = state.demoLock ? [] : D.loadCachedZaptecSessions();

    const savedSource = localStorage.getItem(D.STORAGE_KEYS.dataSource);
    const hasToken = !state.demoLock && Boolean(D.loadToken());
    if (state.demoLock) {
      state.dataSource = "demo";
    } else if (savedSource === "real" || savedSource === "demo") {
      state.dataSource = savedSource;
    } else {
      state.dataSource = (state.rawRealCsv || hasToken) ? "real" : "demo";
    }

    const repoCfg = D.loadRepoCfg();
    $("cfgRepo").value = repoCfg.repo;
    $("cfgPath").value = repoCfg.path;
    $("cfgBranch").value = repoCfg.branch;
    $("cfgRememberToken").checked = repoCfg.rememberToken !== false;
    $("cfgToken").value = state.demoLock ? "" : D.loadToken();

    if (state.rawRealCsv) setSyncDot("ok");

    wireEvents();
    loadActiveDataset(false);

    if (hasToken && !isDemo()) {
      runGitHubSync(true);
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  }

  init();
})();
