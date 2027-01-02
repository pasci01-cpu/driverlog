/* DriversLog — Data Layer, CSV Parser, GitHub Sync, GPS Aliases, APIs & Anonymous Demo Dataset */
(function (global) {
  "use strict";

  const BATTERY_NET_KWH = 94.0;

  const STORAGE_KEYS = {
    repoCfg: "driverslog_repo_cfg_v2",
    tokenPersist: "driverslog_pat_persist_v2",
    tokenSession: "driverslog_pat_session_v2",
    cachedCsv: "driverslog_cached_csv_v2",
    cachedSyncMeta: "driverslog_sync_meta_v2",
    dataSource: "driverslog_data_source_v2",
    classEnabled: "driverslog_class_enabled_v2",
    tripMeta: "driverslog_trip_meta_v2",
    demoTripMeta: "driverslog_demo_trip_meta_v2",
    customAliases: "driverslog_gps_aliases_v2",
    demoAliases: "driverslog_demo_aliases_v2",
    geoCache: "driverslog_geo_cache_v2",
    weatherCache: "driverslog_weather_cache_v3",
    elevCache: "driverslog_elev_cache_v3",
    routeCache: "driverslog_route_cache_v3",
    leasingCfg: "driverslog_leasing_cfg_v2",
    demoLeasingCfg: "driverslog_demo_leasing_cfg_v2",
    zaptecCfg: "driverslog_zaptec_cfg_v1",
    zaptecPwdPersist: "driverslog_zaptec_pwd_persist_v1",
    zaptecPwdSession: "driverslog_zaptec_pwd_session_v1",
    zaptecCache: "driverslog_zaptec_cache_v1",
    zaptecMeta: "driverslog_zaptec_meta_v1",
    manualCharges: "driverslog_manual_charges_v1",
    demoManualCharges: "driverslog_demo_manual_charges_v1",
    cachedStatus: "driverslog_cached_status_v1"
  };

  const DEFAULT_ZAPTEC_CFG = {
    url: "https://pasci01-cpu.github.io/zaptec-laden/data.enc.json",
    userFilter: "",
    rememberPassword: true
  };

  const DEFAULT_REPO_CFG = {
    repo: "pasci01-cpu/fahrtenbuch-data",
    path: "fahrtenbuch.csv",
    branch: "main",
    rememberToken: true
  };

  // Real vehicle leasing defaults (GLC 400 4MATIC EQ)
  const DEFAULT_LEASING_CFG = {
    startDate: "2026-06-05",
    startKm: 0,
    annualKm: 18000,
    months: 48
  };

  // Completely separate fictional leasing config for Demo Mode
  const DEMO_LEASING_CFG = {
    startDate: "2026-01-01",
    startKm: 0,
    annualKm: 15000,
    months: 36
  };

  // Zero private coordinates or addresses in the public repository!
  // Personal aliases are stored locally in the browser (and optionally synced from private aliases.json).
  const DEFAULT_ALIASES = [];

  // Purely public Swiss landmarks used ONLY in Demo Mode
  const DEMO_DEFAULT_ALIASES = [
    { id: "demo-zrh", name: "Büro Zürich (Demo)", lat: 47.3779, lon: 8.5402, radiusM: 300, demo: true },
    { id: "demo-bern", name: "Kunde Bern (Demo)", lat: 46.9480, lon: 7.4474, radiusM: 300, demo: true },
    { id: "demo-luzern", name: "Parkhaus Luzern (Demo)", lat: 47.0502, lon: 8.3102, radiusM: 300, demo: true }
  ];

  // Public Swiss station landmarks for instant offline labels in Demo Mode
  const DEMO_PUBLIC_PLACES = [
    { name: "Zürich, Bahnhofplatz 1", lat: 47.3779, lon: 8.5402, radiusM: 250 },
    { name: "Bern, Bundesplatz 3", lat: 46.9480, lon: 7.4474, radiusM: 250 },
    { name: "Basel, Centralbahnplatz 1", lat: 47.5474, lon: 7.5896, radiusM: 250 },
    { name: "Luzern, Bahnhofplatz 1", lat: 47.0502, lon: 8.3102, radiusM: 250 },
    { name: "Winterthur, Bahnhofplatz 5", lat: 47.5003, lon: 8.7239, radiusM: 250 },
    { name: "St. Gallen, Bahnhofplatz 2", lat: 47.4232, lon: 9.3698, radiusM: 250 },
    { name: "Baden, Bahnhofplatz 1", lat: 47.4765, lon: 8.3077, radiusM: 250 },
    { name: "Aarau, Bahnhofplatz 3", lat: 47.3914, lon: 8.0513, radiusM: 250 },
    { name: "Zug, Bahnhofplatz 4", lat: 47.1736, lon: 8.5153, radiusM: 250 },
    { name: "Schaffhausen, Bahnhofstrasse 40", lat: 47.6982, lon: 8.6327, radiusM: 250 }
  ];

  const WMO_LABELS = {
    0: { label: "Klar", icon: "☀️" },
    1: { label: "Überwiegend klar", icon: "🌤️" },
    2: { label: "Teilweise bewölkt", icon: "⛅" },
    3: { label: "Bedeckt", icon: "☁️" },
    45: { label: "Nebel", icon: "🌫️" },
    48: { label: "Reifnebel", icon: "🌫️" },
    51: { label: "Leichter Nieselregen", icon: "🌦️" },
    53: { label: "Nieselregen", icon: "🌦️" },
    55: { label: "Starker Nieselregen", icon: "🌧️" },
    56: { label: "Gefrierender Nieselregen", icon: "🌧️" },
    57: { label: "Starker gefrierender Nieselregen", icon: "🌧️" },
    61: { label: "Leichter Regen", icon: "🌦️" },
    63: { label: "Regen", icon: "🌧️" },
    65: { label: "Starker Regen", icon: "🌧️" },
    66: { label: "Gefrierender Regen", icon: "🌧️" },
    67: { label: "Starker gefrierender Regen", icon: "🌧️" },
    71: { label: "Leichter Schneefall", icon: "🌨️" },
    73: { label: "Schneefall", icon: "❄️" },
    75: { label: "Starker Schneefall", icon: "❄️" },
    77: { label: "Schneegriesel", icon: "🌨️" },
    80: { label: "Leichte Regenschauer", icon: "🌦️" },
    81: { label: "Regenschauer", icon: "🌧️" },
    82: { label: "Starke Regenschauer", icon: "⛈️" },
    85: { label: "Leichte Schneeschauer", icon: "🌨️" },
    86: { label: "Starke Schneeschauer", icon: "❄️" },
    95: { label: "Gewitter", icon: "⛈️" },
    96: { label: "Gewitter mit Hagel", icon: "⛈️" },
    99: { label: "Starkes Gewitter mit Hagel", icon: "⛈️" }
  };

  const HA_WEATHER_MAP = {
    "clear-night": { label: "Klare Nacht", icon: "🌙" },
    "cloudy": { label: "Bewölkt", icon: "☁️" },
    "fog": { label: "Nebel", icon: "🌫️" },
    "hail": { label: "Hagel", icon: "⛈️" },
    "lightning": { label: "Gewitter", icon: "⛈️" },
    "lightning-rainy": { label: "Gewitter & Regen", icon: "⛈️" },
    "partlycloudy": { label: "Teilweise bewölkt", icon: "⛅" },
    "pouring": { label: "Starkregen", icon: "🌧️" },
    "rainy": { label: "Regen", icon: "🌧️" },
    "snowy": { label: "Schnee", icon: "❄️" },
    "snowy-rainy": { label: "Schneeregen", icon: "🌨️" },
    "sunny": { label: "Sonnig", icon: "☀️" },
    "windy": { label: "Windig", icon: "💨" },
    "windy-variant": { label: "Windig & bewölkt", icon: "💨" },
    "exceptional": { label: "Unwetter", icon: "⚠️" }
  };

  /* ---------- Storage Helpers ---------- */
  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore quota errors
    }
  }

  function loadRepoCfg() {
    return Object.assign({}, DEFAULT_REPO_CFG, readJson(STORAGE_KEYS.repoCfg, {}));
  }

  function saveRepoCfg(cfg) {
    writeJson(STORAGE_KEYS.repoCfg, Object.assign({}, DEFAULT_REPO_CFG, cfg));
  }

  function loadToken() {
    try {
      const persisted = localStorage.getItem(STORAGE_KEYS.tokenPersist);
      if (persisted) return persisted;
      return sessionStorage.getItem(STORAGE_KEYS.tokenSession) || "";
    } catch {
      return "";
    }
  }

  function saveToken(token, remember) {
    const clean = (token || "").trim();
    try {
      if (!clean) {
        localStorage.removeItem(STORAGE_KEYS.tokenPersist);
        sessionStorage.removeItem(STORAGE_KEYS.tokenSession);
        return;
      }
      if (remember) {
        localStorage.setItem(STORAGE_KEYS.tokenPersist, clean);
        sessionStorage.setItem(STORAGE_KEYS.tokenSession, clean);
      } else {
        localStorage.removeItem(STORAGE_KEYS.tokenPersist);
        sessionStorage.setItem(STORAGE_KEYS.tokenSession, clean);
      }
    } catch {
      // ignore
    }
  }

  function clearToken() {
    saveToken("", false);
  }

  function loadZaptecCfg() {
    return Object.assign({}, DEFAULT_ZAPTEC_CFG, readJson(STORAGE_KEYS.zaptecCfg, {}));
  }

  function saveZaptecCfg(cfg) {
    writeJson(STORAGE_KEYS.zaptecCfg, Object.assign({}, DEFAULT_ZAPTEC_CFG, cfg));
  }

  function loadZaptecPassword() {
    try {
      const p = localStorage.getItem(STORAGE_KEYS.zaptecPwdPersist);
      if (p) return p;
      return sessionStorage.getItem(STORAGE_KEYS.zaptecPwdSession) || "";
    } catch {
      return "";
    }
  }

  function saveZaptecPassword(pwd, remember) {
    const clean = (pwd || "").trim();
    try {
      if (!clean) {
        localStorage.removeItem(STORAGE_KEYS.zaptecPwdPersist);
        sessionStorage.removeItem(STORAGE_KEYS.zaptecPwdSession);
        return;
      }
      if (remember) {
        localStorage.setItem(STORAGE_KEYS.zaptecPwdPersist, clean);
        sessionStorage.setItem(STORAGE_KEYS.zaptecPwdSession, clean);
      } else {
        localStorage.removeItem(STORAGE_KEYS.zaptecPwdPersist);
        sessionStorage.setItem(STORAGE_KEYS.zaptecPwdSession, clean);
      }
    } catch {
      // ignore
    }
  }

  function clearZaptecData() {
    saveZaptecPassword("", false);
    try {
      localStorage.removeItem(STORAGE_KEYS.zaptecCache);
      localStorage.removeItem(STORAGE_KEYS.zaptecMeta);
    } catch {
      // ignore
    }
  }

  function parseZaptecIsoDate(str) {
    if (!str) return null;
    const s = String(str).trim();
    if (!s) return null;
    // Zaptec API often emits UTC timestamps without trailing 'Z' -> treat naive ISO as UTC
    const hasTz = /[Zz]$|[+-]\d{2}:?\d{2}$/.test(s);
    const normalized = (!hasTz && /^\d{4}-\d{2}-\d{2}T/.test(s)) ? `${s}Z` : s;
    const d = new Date(normalized);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function loadCachedZaptecSessions() {
    const raw = readJson(STORAGE_KEYS.zaptecCache, []);
    if (!Array.isArray(raw)) return [];
    return raw.map((s) => Object.assign({}, s, {
      startDt: parseZaptecIsoDate(s.start),
      endDt: parseZaptecIsoDate(s.end || s.start)
    })).filter((s) => s.startDt && !Number.isNaN(s.startDt.getTime()));
  }

  function loadLeasingCfg(isDemo) {
    if (isDemo) {
      return Object.assign({}, DEMO_LEASING_CFG, readJson(STORAGE_KEYS.demoLeasingCfg, {}));
    }
    return Object.assign({}, DEFAULT_LEASING_CFG, readJson(STORAGE_KEYS.leasingCfg, {}));
  }

  function saveLeasingCfg(cfg, isDemo) {
    if (isDemo) {
      writeJson(STORAGE_KEYS.demoLeasingCfg, Object.assign({}, DEMO_LEASING_CFG, cfg));
    } else {
      writeJson(STORAGE_KEYS.leasingCfg, Object.assign({}, DEFAULT_LEASING_CFG, cfg));
    }
  }

  function loadTripMetaMap(isDemo) {
    return readJson(isDemo ? STORAGE_KEYS.demoTripMeta : STORAGE_KEYS.tripMeta, {});
  }

  function saveTripMetaMap(map, isDemo) {
    writeJson(isDemo ? STORAGE_KEYS.demoTripMeta : STORAGE_KEYS.tripMeta, map);
  }

  function loadManualCharges(isDemo) {
    return readJson(isDemo ? STORAGE_KEYS.demoManualCharges : STORAGE_KEYS.manualCharges, {});
  }

  function saveManualCharges(map, isDemo) {
    writeJson(isDemo ? STORAGE_KEYS.demoManualCharges : STORAGE_KEYS.manualCharges, map);
  }

  function loadCustomAliases(isDemo) {
    if (isDemo) {
      const saved = readJson(STORAGE_KEYS.demoAliases, null);
      return Array.isArray(saved) ? saved : DEMO_DEFAULT_ALIASES.map((a) => Object.assign({}, a));
    }
    const saved = readJson(STORAGE_KEYS.customAliases, null);
    return Array.isArray(saved) ? saved : DEFAULT_ALIASES.slice();
  }

  function saveCustomAliases(list, isDemo) {
    writeJson(isDemo ? STORAGE_KEYS.demoAliases : STORAGE_KEYS.customAliases, list);
  }

  /* ---------- Parsing & Formatting ---------- */
  function cleanTextValue(v) {
    if (v === null || v === undefined) return null;
    const s = String(v).trim();
    if (!s) return null;
    const low = s.toLowerCase();
    if (low === "unknown" || low === "unavailable" || low === "none" || low === "null" || low === "nan" || low === "-") {
      return null;
    }
    return s;
  }

  function parseNum(v) {
    const s = cleanTextValue(v);
    if (!s) return null;
    const normalized = s.replace(/'/g, "").replace(",", ".");
    const n = Number(normalized);
    return Number.isFinite(n) ? n : null;
  }

  function parseDateTime(str) {
    if (!str) return null;
    const s = String(str).trim();
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
    if (m) {
      return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] || 0));
    }
    m = s.match(/^(\d{2})\.(\d{2})\.(\d{4})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
    if (m) {
      return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6] || 0));
    }
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function formatDateCH(d) {
    if (!d) return "–";
    return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
  }

  function formatDateIso(d) {
    if (!d) return "";
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function formatTime(d) {
    if (!d) return "–";
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function formatWeekdayShort(d) {
    const names = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
    return d ? names[d.getDay()] : "";
  }

  function formatMonthName(year, monthIdx) {
    const names = [
      "Januar", "Februar", "März", "April", "Mai", "Juni",
      "Juli", "August", "September", "Oktober", "November", "Dezember"
    ];
    return `${names[monthIdx]} ${year}`;
  }

  function formatMonthShort(year, monthIdx) {
    const names = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
    return `${names[monthIdx]} ${String(year).slice(-2)}`;
  }

  function formatSwissInt(n) {
    if (n === null || n === undefined || !Number.isFinite(n)) return "–";
    const rounded = Math.round(n);
    const sign = rounded < 0 ? "-" : "";
    const abs = String(Math.abs(rounded));
    return sign + abs.replace(/\B(?=(\d{3})+(?!\d))/g, "'");
  }

  function formatSwissDecimal(n, decimals) {
    if (n === null || n === undefined || !Number.isFinite(n)) return "–";
    const fixed = n.toFixed(decimals);
    const parts = fixed.split(".");
    const intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, "'");
    return decimals > 0 ? `${intPart}.${parts[1]}` : intPart;
  }

  function formatDurationMin(mins) {
    if (mins === null || mins === undefined || !Number.isFinite(mins) || mins < 0) return "–";
    const total = Math.round(mins);
    const h = Math.floor(total / 60);
    const m = total % 60;
    if (h === 0) return `${m} Min`;
    return `${h}h ${pad2(m)}m`;
  }

  /* ---------- Geo & GPS Alias Resolution ---------- */
  function parseCoord(raw) {
    if (!raw) return null;
    const s = String(raw).trim();
    const m = s.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    if (m) {
      const lat = Number(m[1]);
      const lon = Number(m[2]);
      if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
        return { lat, lon, raw: s };
      }
    }
    return null;
  }

  function parseTrackPoints(raw) {
    const s = cleanTextValue(raw);
    if (!s) return null;
    // Support JSON [[lat,lon],...] or pipe-delimited "lat,lon|lat,lon|..."
    if (s.startsWith("[")) {
      try {
        const arr = JSON.parse(s);
        if (Array.isArray(arr)) {
          const pts = arr
            .filter((p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1])))
            .map((p) => [Number(p[0]), Number(p[1])]);
          return pts.length >= 2 ? pts : null;
        }
      } catch {
        return null;
      }
    }
    const parts = s.split("|").map((p) => p.trim()).filter(Boolean);
    const pts = [];
    for (const part of parts) {
      const c = parseCoord(part);
      if (c) pts.push([c.lat, c.lon]);
    }
    return pts.length >= 2 ? pts : null;
  }

  function haversineMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function isRoundTrip(trip) {
    if (!trip || !trip.startCoord || !trip.endCoord) return false;
    return haversineMeters(trip.startCoord.lat, trip.startCoord.lon, trip.endCoord.lat, trip.endCoord.lon) < 150 && (trip.distKm || 0) >= 0.3;
  }

  function coordCacheKey(coord) {
    if (!coord) return "";
    return `${coord.lat.toFixed(4)},${coord.lon.toFixed(4)}`;
  }

  function resolvePlaceSync(raw, coord, aliases, geoCache, isDemo) {
    const text = String(raw || "").trim();
    const low = text.toLowerCase();

    // 1. Saved GPS aliases (coordinate radius match first)
    if (coord && Array.isArray(aliases)) {
      let best = null;
      let bestDist = Infinity;
      for (const a of aliases) {
        if (typeof a.lat === "number" && typeof a.lon === "number") {
          const d = haversineMeters(coord.lat, coord.lon, a.lat, a.lon);
          const rad = Number(a.radiusM) || 250;
          if (d <= rad && d < bestDist) {
            best = a;
            bestDist = d;
          }
        }
      }
      if (best) return { label: best.name, source: "alias", aliasId: best.id, alias: best };
    }

    // Optional text hint match for user-defined aliases (e.g. HA literal "home")
    if (Array.isArray(aliases)) {
      for (const a of aliases) {
        if (Array.isArray(a.textHints) && a.textHints.some((h) => low === h || (h.length > 4 && low.includes(h)))) {
          return { label: a.name, source: "alias", aliasId: a.id, alias: a };
        }
      }
    }

    // 2. Demo public stations (only in Demo Mode)
    if (isDemo && coord) {
      for (const p of DEMO_PUBLIC_PLACES) {
        if (haversineMeters(coord.lat, coord.lon, p.lat, p.lon) <= p.radiusM) {
          return { label: p.name, source: "known" };
        }
      }
    }

    // 3. Nominatim persistent cache
    if (coord) {
      const k = coordCacheKey(coord);
      if (geoCache && geoCache[k]) {
        return { label: geoCache[k], source: "nominatim" };
      }
      return { label: `${coord.lat.toFixed(4)}, ${coord.lon.toFixed(4)}`, source: "coord", pendingGeocode: true };
    }

    return { label: text || "Unbekannter Ort", source: "raw" };
  }

  function formatNominatimAddress(data) {
    if (!data || !data.address) return data && data.display_name ? data.display_name.split(",").slice(0, 2).join(", ").trim() : "";
    const a = data.address;
    const city = a.city || a.town || a.village || a.municipality || a.hamlet || a.suburb || "";
    const road = a.road || a.pedestrian || a.footway || a.path || a.square || a.place || a.amenity || "";
    const num = a.house_number || "";
    const streetPart = road ? (num ? `${road} ${num}` : road) : (a.amenity || a.building || "");
    if (city && streetPart) return `${city}, ${streetPart}`;
    if (city) return city;
    if (streetPart) return streetPart;
    return data.display_name ? data.display_name.split(",").slice(0, 2).join(", ").trim() : "";
  }

  let nominatimQueue = [];
  let nominatimRunning = false;

  function enqueueReverseGeocode(coord, onResolved) {
    if (!coord) return;
    const k = coordCacheKey(coord);
    const cache = readJson(STORAGE_KEYS.geoCache, {});
    if (cache[k]) return;
    if (nominatimQueue.some((item) => item.key === k)) return;
    nominatimQueue.push({ key: k, coord, onResolved });
    if (!nominatimRunning) processNominatimQueue();
  }

  async function processNominatimQueue() {
    nominatimRunning = true;
    while (nominatimQueue.length > 0) {
      const item = nominatimQueue.shift();
      try {
        const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(item.coord.lat)}&lon=${encodeURIComponent(item.coord.lon)}&accept-language=de&zoom=18`;
        const res = await fetch(url, { headers: { Accept: "application/json" } });
        if (res.ok) {
          const data = await res.json();
          const formatted = formatNominatimAddress(data);
          if (formatted) {
            const cache = readJson(STORAGE_KEYS.geoCache, {});
            cache[item.key] = formatted;
            writeJson(STORAGE_KEYS.geoCache, cache);
            if (typeof item.onResolved === "function") item.onResolved(item.key, formatted);
          }
        }
      } catch {
        // Offline or rate-limited
      }
      await new Promise((r) => setTimeout(r, 1100));
    }
    nominatimRunning = false;
  }

  /* ---------- Weather, Elevation & OSRM APIs ---------- */
  function describeWeather(haValue, wmoCode) {
    const cleaned = cleanTextValue(haValue);
    if (cleaned) {
      const low = cleaned.toLowerCase();
      if (HA_WEATHER_MAP[low]) return HA_WEATHER_MAP[low];
      return { label: cleaned, icon: "🌤️" };
    }
    if (wmoCode !== null && wmoCode !== undefined && WMO_LABELS[Number(wmoCode)]) {
      return WMO_LABELS[Number(wmoCode)];
    }
    return { label: "Keine Wetterdaten", icon: "🌡️" };
  }

  function formatPrecond(raw) {
    const s = cleanTextValue(raw);
    if (!s) return { active: false, mode: "off", label: "Aus", short: "" };
    const low = s.toLowerCase();
    if (low === "off" || low === "false" || low === "0") {
      return { active: false, mode: "off", label: "Aus", short: "" };
    }
    if (low.includes("timer") || low.includes("geplant") || low.includes("abfahrt") || low.includes("schedule")) {
      return { active: true, mode: "timer", label: "Aktiv (Geplante Abfahrt)", short: "Geplante Abfahrt" };
    }
    if (low.includes("app")) {
      return { active: true, mode: "app", label: "Aktiv (App)", short: "Vorklima App" };
    }
    return { active: true, mode: "app", label: "Aktiv", short: "Vorklima" };
  }

  async function fetchOsrmRoute(waypoints) {
    if (!Array.isArray(waypoints) || waypoints.length < 2) return null;
    const valid = waypoints.filter((w) => w && Number.isFinite(w.lat) && Number.isFinite(w.lon));
    if (valid.length < 2) return null;
    if (valid.length === 2 && haversineMeters(valid[0].lat, valid[0].lon, valid[1].lat, valid[1].lon) < 40) {
      return null;
    }

    const key = valid.map((w) => `${w.lat.toFixed(4)},${w.lon.toFixed(4)}`).join("->");
    const cache = readJson(STORAGE_KEYS.routeCache, {});
    if (cache[key]) return cache[key];

    const coordStr = valid.map((w) => `${w.lon},${w.lat}`).join(";");
    const url = `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=simplified&geometries=geojson`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
    const data = await res.json();
    const route = data && data.routes && data.routes[0];
    if (!route || !route.geometry || !Array.isArray(route.geometry.coordinates)) return null;
    const result = {
      distanceKm: route.distance / 1000,
      durationMin: route.duration / 60,
      coords: route.geometry.coordinates.map(([lon, lat]) => [lat, lon])
    };
    const keys = Object.keys(cache);
    if (keys.length > 80) delete cache[keys[0]];
    cache[key] = result;
    writeJson(STORAGE_KEYS.routeCache, cache);
    return result;
  }

  function computeElevationStats(elevations) {
    let ascent = 0;
    let descent = 0;
    for (let i = 1; i < elevations.length; i++) {
      const d = elevations[i] - elevations[i - 1];
      if (d > 0) ascent += d;
      else descent += Math.abs(d);
    }
    return {
      points: elevations,
      start: elevations[0],
      end: elevations[elevations.length - 1],
      min: Math.min(...elevations),
      max: Math.max(...elevations),
      diff: elevations[elevations.length - 1] - elevations[0],
      ascent: Math.round(ascent),
      descent: Math.round(descent)
    };
  }

  async function fetchElevationProfile(startCoord, endCoord, routeCoords) {
    let pts = [];
    if (Array.isArray(routeCoords) && routeCoords.length >= 2) {
      const sampleCount = Math.min(24, routeCoords.length);
      for (let i = 0; i < sampleCount; i++) {
        const idx = Math.round((i / (sampleCount - 1)) * (routeCoords.length - 1));
        pts.push(routeCoords[idx]);
      }
    } else if (startCoord && endCoord) {
      const steps = 10;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        pts.push([
          startCoord.lat + (endCoord.lat - startCoord.lat) * f,
          startCoord.lon + (endCoord.lon - startCoord.lon) * f
        ]);
      }
    }
    if (pts.length < 2) return null;

    const mid = pts[Math.floor(pts.length / 2)];
    const key = `${pts[0][0].toFixed(3)},${pts[0][1].toFixed(3)}|${mid[0].toFixed(3)},${mid[1].toFixed(3)}|${pts[pts.length - 1][0].toFixed(3)},${pts[pts.length - 1][1].toFixed(3)}:${pts.length}`;
    const cache = readJson(STORAGE_KEYS.elevCache, {});
    if (cache[key]) return cache[key];

    const lats = pts.map((p) => p[0].toFixed(5)).join(",");
    const lons = pts.map((p) => p[1].toFixed(5)).join(",");
    const res = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lons}`);
    if (!res.ok) throw new Error(`Elevation HTTP ${res.status}`);
    const data = await res.json();
    if (!data || !Array.isArray(data.elevation) || data.elevation.length < 2) return null;

    const elevations = data.elevation.map((e) => Math.round(Number(e)));
    const result = computeElevationStats(elevations);
    const keys = Object.keys(cache);
    if (keys.length > 100) delete cache[keys[0]];
    cache[key] = result;
    writeJson(STORAGE_KEYS.elevCache, cache);
    return result;
  }

  async function queryOpenMeteoEndpoint(baseUrl, coord, dateStr, hour) {
    const url = `${baseUrl}?latitude=${coord.lat.toFixed(4)}&longitude=${coord.lon.toFixed(4)}&start_date=${dateStr}&end_date=${dateStr}&hourly=temperature_2m,weather_code&timezone=auto`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const temps = data && data.hourly && data.hourly.temperature_2m;
    const codes = data && data.hourly && data.hourly.weather_code;
    if (!Array.isArray(temps) || temps[hour] === null || temps[hour] === undefined) return null;
    return {
      tempC: Number(temps[hour]),
      wmoCode: codes && codes[hour] !== null && codes[hour] !== undefined ? Number(codes[hour]) : null
    };
  }

  async function fetchHistoricalWeather(coord, dateObj) {
    if (!coord || !dateObj) return null;
    const dateStr = formatDateIso(dateObj);
    const hour = dateObj.getHours();
    const key = `${coord.lat.toFixed(2)},${coord.lon.toFixed(2)}@${dateStr}T${pad2(hour)}`;
    const cache = readJson(STORAGE_KEYS.weatherCache, {});
    if (cache[key]) return cache[key];

    const now = new Date();
    const daysAgo = (now.getTime() - dateObj.getTime()) / 86400000;
    const forecastUrl = "https://api.open-meteo.com/v1/forecast";
    const archiveUrl = "https://archive-api.open-meteo.com/v1/archive";

    // Try the most appropriate endpoint first, then fall back cleanly to the other
    const endpoints = daysAgo > 4 ? [archiveUrl, forecastUrl] : [forecastUrl, archiveUrl];
    let result = null;
    for (const ep of endpoints) {
      try {
        result = await queryOpenMeteoEndpoint(ep, coord, dateStr, hour);
        if (result) break;
      } catch {
        // try next endpoint
      }
    }

    if (!result) return null;
    const keys = Object.keys(cache);
    if (keys.length > 150) delete cache[keys[0]];
    cache[key] = result;
    writeJson(STORAGE_KEYS.weatherCache, cache);
    return result;
  }

  /* ---------- 38+1 Column CSV Parser ---------- */
  function hashId(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return "t_" + (h >>> 0).toString(36);
  }

  function parseFahrtenbuchCsv(text) {
    if (!text) return [];
    const lines = String(text).split(/\r?\n/);
    const seenIds = new Map();
    const trips = [];

    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx].trim();
      if (!line) continue;
      if (line.startsWith("Home Assistant notifications") || /^-{5,}$/.test(line)) continue;
      const cols = line.split(";").map((c) => c.trim());
      if (cols.length < 5) continue;
      if (cols[0].toLowerCase().includes("startzeit") || cols[0].toLowerCase() === "start") continue;

      const startDt = parseDateTime(cols[0]);
      const endDt = parseDateTime(cols[1]);
      if (!startDt) continue;

      const startRaw = cols[2] || "";
      const endRaw = cols[3] || "";
      const startCoord = parseCoord(startRaw);
      const endCoord = parseCoord(endRaw);

      const startKm = parseNum(cols[4]);
      const endKm = parseNum(cols[5]);
      let distKm = parseNum(cols[6]);
      if ((distKm === null || distKm <= 0) && startKm !== null && endKm !== null && endKm >= startKm) {
        distKm = Number((endKm - startKm).toFixed(2));
      }
      if (distKm === null) distKm = 0;

      const altStart = parseNum(cols[7]);
      const altEnd = parseNum(cols[8]);
      const altDiff = parseNum(cols[9]) !== null
        ? parseNum(cols[9])
        : (altStart !== null && altEnd !== null ? altEnd - altStart : null);

      const socStart = parseNum(cols[10]);
      const socEnd = parseNum(cols[11]);
      let socDiff = parseNum(cols[12]);
      if (socDiff === null && socStart !== null && socEnd !== null) {
        socDiff = Number((socEnd - socStart).toFixed(1));
      }

      let energySocKwh = parseNum(cols[13]);
      if ((energySocKwh === null || energySocKwh === 0) && socStart !== null && socEnd !== null && socStart > socEnd) {
        energySocKwh = Number((((socStart - socEnd) / 100) * BATTERY_NET_KWH).toFixed(2));
      }
      if (energySocKwh !== null && energySocKwh < 0) energySocKwh = Math.abs(energySocKwh);

      let consSoc = parseNum(cols[14]);
      if ((consSoc === null || consSoc <= 0) && distKm > 0.3 && energySocKwh !== null && energySocKwh > 0) {
        consSoc = Number(((energySocKwh / distKm) * 100).toFixed(1));
      }

      const consBoardStart = parseNum(cols[15]);
      const consBoardReset = parseNum(cols[16]);

      const rangeStart = parseNum(cols[17]);
      const rangeEnd = parseNum(cols[18]);
      const rangeDiff = parseNum(cols[19]) !== null
        ? parseNum(cols[19])
        : (rangeStart !== null && rangeEnd !== null ? rangeEnd - rangeStart : null);

      const battTempStart = parseNum(cols[20]);
      const battTempEnd = parseNum(cols[21]);
      const hasValidBattTemp =
        (battTempStart !== null && battTempStart !== 0) ||
        (battTempEnd !== null && battTempEnd !== 0);

      const precondRaw = cleanTextValue(cols[22]) || "";
      const avgSpeed = parseNum(cols[23]);

      const ambientTempStart = parseNum(cols[35]);
      const ambientTempEnd = parseNum(cols[36]);
      const weatherRaw = cleanTextValue(cols[37]);

      // Treat HA placeholder 0.0 / 0.0 without real HA weather as missing -> triggers Open-Meteo fallback
      const isZeroTempPlaceholder =
        (ambientTempStart === 0 || ambientTempStart === null) &&
        (ambientTempEnd === 0 || ambientTempEnd === null) &&
        !weatherRaw;
      const hasValidCsvTemp =
        !isZeroTempPlaceholder && (ambientTempStart !== null || ambientTempEnd !== null);

      // Optional 39th column: track_points ("lat,lon|lat,lon|..." or JSON)
      const trackPoints = parseTrackPoints(cols[38]);

      // Optional 40th column: exact driving time in minutes from GLC distance_start.drivenTimeStart
      // Mercedes only resets drivenTimeStart after >4h standstill, so ignore cumulative values
      // that exceed the actual clock span (endDt - startDt) by more than 2 minutes.
      const exactDrivenMin = parseNum(cols[39]);
      const clockDurationMin = endDt && endDt >= startDt
        ? Math.max(1, Math.round((endDt.getTime() - startDt.getTime()) / 60000))
        : (avgSpeed && avgSpeed > 0 && distKm > 0 ? Math.max(1, Math.round((distKm / avgSpeed) * 60)) : null);
      const hasExactDrivenTime = exactDrivenMin !== null && exactDrivenMin > 0 &&
        (clockDurationMin === null || exactDrivenMin <= clockDurationMin + 2);
      const durationMin = hasExactDrivenTime ? Math.round(exactDrivenMin) : clockDurationMin;

      const displayCons = (consBoardStart !== null && consBoardStart > 0 && consBoardStart < 95)
        ? consBoardStart
        : (consSoc !== null && consSoc > 0 && consSoc < 120 ? consSoc : null);

      const effectiveEnergyKwh = (displayCons !== null && distKm > 0)
        ? Number(((displayCons * distKm) / 100).toFixed(2))
        : (energySocKwh !== null ? energySocKwh : 0);

      const baseKey = `${cols[0]}|${cols[1]}|${startKm ?? ""}|${endKm ?? ""}|${distKm}`;
      const baseId = hashId(baseKey);
      const count = seenIds.get(baseId) || 0;
      seenIds.set(baseId, count + 1);
      const id = count === 0 ? baseId : `${baseId}_${count}`;

      trips.push({
        id,
        startStr: cols[0],
        endStr: cols[1] || "",
        startDt,
        endDt: endDt || startDt,
        durationMin,
        hasExactDrivenTime,
        startRaw,
        endRaw,
        startCoord,
        endCoord,
        startKm,
        endKm,
        distKm,
        altStart,
        altEnd,
        altDiff,
        socStart,
        socEnd,
        socDiff,
        energySocKwh,
        consSoc,
        consBoardStart,
        consBoardReset,
        displayCons,
        effectiveEnergyKwh,
        rangeStart,
        rangeEnd,
        rangeDiff,
        battTempStart,
        battTempEnd,
        hasValidBattTemp,
        precondRaw,
        precond: formatPrecond(precondRaw),
        avgSpeed,
        ambientTempStart: hasValidCsvTemp ? ambientTempStart : null,
        ambientTempEnd: hasValidCsvTemp ? ambientTempEnd : null,
        hasValidCsvTemp,
        weatherRaw,
        trackPoints
      });
    }

    trips.sort((a, b) => {
      const diff = a.startDt.getTime() - b.startDt.getTime();
      if (diff !== 0) return diff;
      return (a.startKm || 0) - (b.startKm || 0);
    });

    trips.forEach((t, i) => {
      t.tripNumber = i + 1;
    });

    return trips;
  }

  /* ---------- Charging Detection ---------- */
  function detectChargingEvents(sortedTrips) {
    const events = [];
    for (let i = 1; i < sortedTrips.length; i++) {
      const prev = sortedTrips[i - 1];
      const next = sortedTrips[i];
      const socJump = (prev.socEnd !== null && next.socStart !== null)
        ? Number((next.socStart - prev.socEnd).toFixed(1))
        : null;
      const rangeJump = (prev.rangeEnd !== null && next.rangeStart !== null)
        ? Math.round(next.rangeStart - prev.rangeEnd)
        : null;

      const isCharge = (socJump !== null && socJump >= 3) || (socJump === null && rangeJump !== null && rangeJump >= 15);
      if (isCharge) {
        const estKwh = socJump !== null ? Number(((socJump / 100) * BATTERY_NET_KWH).toFixed(1)) : null;
        events.push({
          id: `chg_${prev.id}_${next.id}`,
          afterTripId: prev.id,
          beforeTripId: next.id,
          timestamp: next.startDt,
          dateKey: formatDateIso(next.startDt),
          socFrom: prev.socEnd,
          socTo: next.socStart,
          socDelta: socJump,
          estKwh,
          rangeFrom: prev.rangeEnd,
          rangeTo: next.rangeStart,
          rangeDelta: rangeJump,
          coord: next.startCoord || prev.endCoord,
          rawLoc: next.startRaw || prev.endRaw
        });
      }
    }
    return events;
  }

  /* ---------- GitHub Private Repo Sync ---------- */
  function decodeBase64Utf8(b64) {
    const bin = atob(String(b64 || "").replace(/\s+/g, ""));
    const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
    return new TextDecoder("utf-8").decode(bytes);
  }

  async function fetchGitHubCsv(cfg, token) {
    const repo = String(cfg.repo || "").trim();
    const path = String(cfg.path || "fahrtenbuch.csv").trim().split("/").map(encodeURIComponent).join("/");
    const branch = encodeURIComponent(String(cfg.branch || "main").trim());
    const tok = String(token || "").trim();

    if (!repo || !tok) {
      throw new Error("Bitte Repository (owner/repo) und Fine-Grained PAT angeben.");
    }

    const url = `https://api.github.com/repos/${repo}/contents/${path}?ref=${branch}`;
    const res = await fetch(url, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${tok}`
      },
      cache: "no-store"
    });

    if (res.status === 401) throw new Error("Ungültiger oder abgelaufener GitHub-Token (HTTP 401).");
    if (res.status === 403) throw new Error("Zugriff verweigert – prüfe Repo-Berechtigung des PAT (HTTP 403).");
    if (res.status === 404) throw new Error("Datei oder Repo nicht gefunden (HTTP 404).");
    if (!res.ok) throw new Error(`GitHub API Fehler (HTTP ${res.status}).`);

    const data = await res.json();
    let csvText = "";
    if (data.content) {
      csvText = decodeBase64Utf8(data.content);
    } else if (data.download_url) {
      const rawRes = await fetch(data.download_url, {
        headers: { Authorization: `Bearer ${tok}` },
        cache: "no-store"
      });
      if (!rawRes.ok) throw new Error(`CSV-Download fehlgeschlagen (HTTP ${rawRes.status}).`);
      csvText = await rawRes.text();
    } else {
      throw new Error("Keine CSV-Daten in der GitHub-Antwort gefunden.");
    }

    localStorage.setItem(STORAGE_KEYS.cachedCsv, csvText);
    writeJson(STORAGE_KEYS.cachedSyncMeta, {
      syncedAt: new Date().toISOString(),
      repo,
      path: cfg.path || "fahrtenbuch.csv",
      branch: cfg.branch || "main",
      sha: data.sha || ""
    });
    return csvText;
  }

  // Optional private aliases.json sync from the same private repo (silently ignored if 404)
  async function fetchPrivateAliasesJson(cfg, token) {
    const repo = String(cfg.repo || "").trim();
    const branch = encodeURIComponent(String(cfg.branch || "main").trim());
    const tok = String(token || "").trim();
    if (!repo || !tok) return null;
    try {
      const url = `https://api.github.com/repos/${repo}/contents/aliases.json?ref=${branch}`;
      const res = await fetch(url, {
        headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${tok}` },
        cache: "no-store"
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data.content) return null;
      const parsed = JSON.parse(decodeBase64Utf8(data.content));
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  // Optional private status.json live vehicle status sync from private repo (silently ignored if 404)
  function loadCachedStatusJson() {
    const obj = readJson(STORAGE_KEYS.cachedStatus, null);
    return obj && typeof obj === "object" ? obj : null;
  }

  function saveCachedStatusJson(obj) {
    if (obj && typeof obj === "object") {
      writeJson(STORAGE_KEYS.cachedStatus, obj);
    }
  }

  async function fetchPrivateStatusJson(cfg, token) {
    const repo = String(cfg.repo || "").trim();
    const branch = encodeURIComponent(String(cfg.branch || "main").trim());
    const tok = String(token || "").trim();
    if (!repo || !tok) return null;
    try {
      const url = `https://api.github.com/repos/${repo}/contents/status.json?ref=${branch}`;
      const res = await fetch(url, {
        headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${tok}` },
        cache: "no-store"
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data.content) return null;
      const parsed = JSON.parse(decodeBase64Utf8(data.content));
      if (!parsed || typeof parsed !== "object") return null;
      saveCachedStatusJson(parsed);
      return parsed;
    } catch {
      return null;
    }
  }

  function generateDemoStatusJson(demoTrips) {
    const latest = Array.isArray(demoTrips) && demoTrips.length > 0 ? demoTrips[demoTrips.length - 1] : null;
    const odo = latest && latest.endKm ? Math.round(latest.endKm) : 7482;
    return {
      updated_at: "2026-12-25T16:10:00+01:00",
      odometer_km: odo,
      soc: 78,
      max_soc: 80,
      range_electric_km: 384,
      charging_active: false,
      charging_power_kw: 0,
      charging_status: "not_charging",
      end_of_charge_time: "",
      cable_connected: false,
      ignition_state: 0,
      locked: true,
      windows_closed: true,
      precond_active: false,
      battery_temp_c: 14.0,
      ambient_temp_c: -1.5,
      weather: "partlycloudy",
      lat: 47.3779,
      lon: 8.5402,
      location_label: ""
    };
  }

  // Optional private driverslog-config.json sync from private repo (returns structured status for clear UI feedback)
  async function fetchPrivateDriversLogConfig(cfg, token) {
    const repo = String(cfg.repo || "").trim();
    const branch = encodeURIComponent(String(cfg.branch || "main").trim());
    const tok = String(token || "").trim();
    if (!repo || !tok) {
      return { ok: false, status: 0, error: "Kein GitHub-PAT oder Repo hinterlegt." };
    }
    try {
      const url = `https://api.github.com/repos/${repo}/contents/driverslog-config.json?ref=${branch}`;
      const res = await fetch(url, {
        headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${tok}` },
        cache: "no-store"
      });
      if (res.status === 404) {
        return { ok: false, status: 404, error: `driverslog-config.json nicht in ${repo} gefunden (HTTP 404).` };
      }
      if (!res.ok) {
        return { ok: false, status: res.status, error: `Fehler beim Laden von driverslog-config.json (HTTP ${res.status}).` };
      }
      const data = await res.json();
      if (!data.content) {
        return { ok: false, status: 200, error: "driverslog-config.json ist leer." };
      }
      let parsed = null;
      try {
        parsed = JSON.parse(decodeBase64Utf8(data.content));
      } catch {
        return { ok: false, status: 200, error: "JSON-Syntaxfehler in driverslog-config.json." };
      }
      if (!parsed || typeof parsed !== "object") {
        return { ok: false, status: 200, error: "driverslog-config.json enthält kein gültiges JSON-Objekt." };
      }
      return { ok: true, status: 200, config: parsed };
    } catch (err) {
      return { ok: false, status: 0, error: `Netzwerkfehler bei driverslog-config.json: ${err.message}` };
    }
  }

  /* ---------- Zaptec WebCrypto AES-256-GCM Decryption & Matching ---------- */
  function b64ToBytes(b64) {
    const bin = atob(String(b64 || "").replace(/\s+/g, ""));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function decryptZaptecEncJson(encObj, password) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error("WebCrypto wird in diesem Browser-Kontext (HTTPS/localhost nötig) nicht unterstützt.");
    }
    const enc = new TextEncoder();
    const baseKey = await window.crypto.subtle.importKey(
      "raw",
      enc.encode(String(password || "")),
      "PBKDF2",
      false,
      ["deriveKey"]
    );
    const aesKey = await window.crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: b64ToBytes(encObj.salt),
        iterations: Number(encObj.iter) || 310000,
        hash: "SHA-256"
      },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"]
    );
    try {
      const plainBuf = await window.crypto.subtle.decrypt(
        { name: "AES-GCM", iv: b64ToBytes(encObj.iv) },
        aesKey,
        b64ToBytes(encObj.ct)
      );
      return JSON.parse(new TextDecoder("utf-8").decode(plainBuf));
    } catch {
      throw new Error("Entschlüsselung fehlgeschlagen – prüfe das Zaptec-Seitenpasswort.");
    }
  }

  async function fetchZaptecSessions(url, password, userFilter) {
    const targetUrl = String(url || DEFAULT_ZAPTEC_CFG.url).trim();
    const pwd = String(password || "").trim();
    if (!targetUrl || !pwd) {
      throw new Error("Bitte Zaptec Daten-URL und Seitenpasswort angeben.");
    }
    const res = await fetch(targetUrl, { cache: "no-store" });
    if (!res.ok) throw new Error(`Zaptec-Datei nicht erreichbar (HTTP ${res.status}).`);
    const encObj = await res.json();
    const decrypted = await decryptZaptecEncJson(encObj, pwd);
    const rawSessions = Array.isArray(decrypted.sessions) ? decrypted.sessions : [];
    const filterLow = String(userFilter || "").trim().toLowerCase();

    const sessions = rawSessions
      .filter((s) => (Number(s.energy_kwh) || 0) >= 0.2)
      .filter((s) => {
        if (!filterLow) return true;
        const hay = [s.user, s.tokenName, s.userEmail, s.charger].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(filterLow);
      })
      .map((s) => ({
        id: s.id || `${s.charger}_${s.start}`,
        charger: s.charger || s.deviceName || "Zaptec",
        start: s.start,
        end: s.end || s.start,
        startDt: parseZaptecIsoDate(s.start),
        endDt: parseZaptecIsoDate(s.end || s.start),
        durationMin: s.charge_h_calc ? Math.round(Number(s.charge_h_calc) * 60) : (s.duration_h ? Math.round(Number(s.duration_h) * 60) : null),
        energyKwh: Number(s.energy_kwh) || 0,
        costChf: s.cost_chf !== null && s.cost_chf !== undefined ? Number(s.cost_chf) : null,
        priceRpKwh: s.price_rp_kwh !== null && s.price_rp_kwh !== undefined ? Number(s.price_rp_kwh) : null,
        avgKw: s.avg_kw !== null && s.avg_kw !== undefined ? Number(s.avg_kw) : null,
        peakKw: s.peak_kw !== null && s.peak_kw !== undefined ? Number(s.peak_kw) : null,
        user: s.user || "",
        tokenName: s.tokenName || ""
      }))
      .filter((s) => s.startDt && !Number.isNaN(s.startDt.getTime()));

    // Cache compact serializable records
    writeJson(STORAGE_KEYS.zaptecCache, sessions.map((s) => Object.assign({}, s, { startDt: undefined, endDt: undefined })));
    writeJson(STORAGE_KEYS.zaptecMeta, {
      syncedAt: new Date().toISOString(),
      generated: decrypted.generated || null,
      count: sessions.length
    });
    return sessions;
  }

  function enrichChargingEventsWithZaptec(chargingEvents, sortedTrips, zaptecSessions, manualChargesMap) {
    if (!Array.isArray(chargingEvents) || chargingEvents.length === 0) return [];
    const sessions = Array.isArray(zaptecSessions) ? zaptecSessions : [];
    const manualMap = manualChargesMap && typeof manualChargesMap === "object" ? manualChargesMap : {};
    const tripById = new Map(sortedTrips.map((t) => [t.id, t]));
    const usedSessionIds = new Set();
    const END_PAD_MS = 60 * 60 * 1000;

    return chargingEvents.map((ev) => {
      const prevTrip = tripById.get(ev.afterTripId);
      const nextTrip = tripById.get(ev.beforeTripId);
      // Lower bound = prevTrip.startDt so delayed HA ignition-off endDt (e.g. 50 min late) never misses a charge
      const winStart = prevTrip ? prevTrip.startDt.getTime() : 0;
      const winEnd = nextTrip ? nextTrip.startDt.getTime() + END_PAD_MS : Infinity;

      const matched = sessions.filter((s) => {
        if (usedSessionIds.has(s.id)) return false;
        const st = s.startDt.getTime();
        const en = s.endDt ? s.endDt.getTime() : st;
        return en >= winStart && st <= winEnd;
      });

      let zaptec = null;
      if (matched.length > 0) {
        matched.forEach((s) => usedSessionIds.add(s.id));
        const totalKwh = Number(matched.reduce((a, s) => a + (s.energyKwh || 0), 0).toFixed(2));
        const hasCost = matched.some((s) => s.costChf !== null);
        const totalChf = hasCost ? Number(matched.reduce((a, s) => a + (s.costChf || 0), 0).toFixed(2)) : null;
        const avgRp = (totalChf !== null && totalKwh > 0) ? Number(((totalChf / totalKwh) * 100).toFixed(1)) : matched[0].priceRpKwh;
        const totalDurMin = matched.reduce((a, s) => a + (s.durationMin || 0), 0) || null;
        const peakKw = Math.max(...matched.map((s) => s.peakKw || s.avgKw || 0)) || null;
        const avgKw = matched[0].avgKw || (totalDurMin && totalDurMin > 0 ? Number((totalKwh / (totalDurMin / 60)).toFixed(1)) : null);
        let lossPct = null;
        if (ev.estKwh && ev.estKwh > 1 && totalKwh > ev.estKwh) {
          const pct = ((totalKwh - ev.estKwh) / totalKwh) * 100;
          if (pct >= 0 && pct <= 35) lossPct = Number(pct.toFixed(1));
        }
        zaptec = {
          source: "zaptec",
          charger: matched[0].charger,
          energyKwh: totalKwh,
          costChf: totalChf,
          priceRpKwh: avgRp,
          durationMin: totalDurMin,
          avgKw,
          peakKw: peakKw ? Number(peakKw.toFixed(1)) : null,
          lossPct,
          sessionCount: matched.length
        };
      }

      const man = manualMap[ev.id];
      let manual = null;
      if (man && (man.costChf !== null || man.energyKwh !== null || man.station)) {
        const energyKwh = man.energyKwh !== null && man.energyKwh !== undefined ? Number(man.energyKwh) : (ev.estKwh || null);
        const costChf = man.costChf !== null && man.costChf !== undefined ? Number(man.costChf) : null;
        const priceRpKwh = (costChf !== null && energyKwh && energyKwh > 0) ? Number(((costChf / energyKwh) * 100).toFixed(1)) : null;
        let lossPct = null;
        if (ev.estKwh && ev.estKwh > 1 && energyKwh && energyKwh > ev.estKwh) {
          const pct = ((energyKwh - ev.estKwh) / energyKwh) * 100;
          if (pct >= 0 && pct <= 35) lossPct = Number(pct.toFixed(1));
        }
        manual = {
          source: "manual",
          charger: man.station || "Manueller Ladevorgang",
          energyKwh,
          costChf,
          priceRpKwh,
          durationMin: man.durationMin ? Number(man.durationMin) : null,
          avgKw: man.avgKw ? Number(man.avgKw) : null,
          peakKw: null,
          lossPct
        };
      }

      return Object.assign({}, ev, {
        zaptec,
        manual,
        costInfo: manual || zaptec || null
      });
    });
  }

  function generateDemoZaptecSessions(demoTrips, demoCharges) {
    const tripById = new Map(demoTrips.map((t) => [t.id, t]));
    const sessions = [];
    demoCharges.forEach((ev, idx) => {
      // Leave every 6th charging session unmatched to showcase "Externer Ladevorgang (DC/unterwegs)"
      if (idx % 6 === 3) return;
      const nextTrip = tripById.get(ev.beforeTripId);
      if (!nextTrip) return;
      const battKwh = ev.estKwh || 25.0;
      const lossFactor = 1.08 + ((idx % 4) * 0.01); // 8-11% realistic AC wallbox loss
      const meterKwh = Number((battKwh * lossFactor).toFixed(2));
      const isStationB = idx % 3 === 1;
      const charger = isStationB ? "Wallbox Luzern (Demo)" : "Wallbox Zürich (Demo)";
      const rpKwh = isStationB ? 29.4 : 26.8;
      const costChf = Number(((meterKwh * rpKwh) / 100).toFixed(2));
      const avgKw = 10.4;
      const durMin = Math.max(20, Math.round((meterKwh / avgKw) * 60));
      const endDt = new Date(nextTrip.startDt.getTime() - 20 * 60 * 1000);
      const startDt = new Date(endDt.getTime() - durMin * 60 * 1000);
      sessions.push({
        id: `demo_zap_${idx}`,
        charger,
        start: startDt.toISOString(),
        end: endDt.toISOString(),
        startDt,
        endDt,
        durationMin: durMin,
        energyKwh: meterKwh,
        costChf,
        priceRpKwh: rpKwh,
        avgKw,
        peakKw: 11.0,
        user: "Demo Fahrer",
        tokenName: "Demo RFID"
      });
    });
    return sessions;
  }
  function generateDemoDataset() {
    // Exclusively public Swiss train stations & city squares — ZERO personal addresses/coordinates!
    const P = {
      zurich: { c: "47.37790, 8.54020", alt: 408 },
      bern: { c: "46.94800, 7.44740", alt: 542 },
      basel: { c: "47.54740, 7.58960", alt: 277 },
      luzern: { c: "47.05020, 8.31020", alt: 436 },
      winterthur: { c: "47.50030, 8.72390", alt: 439 },
      stgallen: { c: "47.42320, 9.36980", alt: 670 },
      baden: { c: "47.47650, 8.30770", alt: 385 },
      aarau: { c: "47.39140, 8.05130", alt: 384 },
      zug: { c: "47.17360, 8.51530", alt: 425 },
      schaffhausen: { c: "47.69820, 8.63270", alt: 403 }
    };

    // Synthetic round-trip track over Uetliberg ridge (for Demo Track-Points showcase)
    const uetliTrack = [
      "47.37790,8.54020",
      "47.36750,8.51800",
      "47.35400,8.49600",
      "47.34960,8.49180",
      "47.35950,8.50600",
      "47.37790,8.54020"
    ].join("|");

    const header = [
      "Startzeit", "Endzeit", "Startort", "Zielort", "Start-km", "End-km", "Distanz",
      "altitude_start_m", "altitude_end_m", "altitude_diff_m", "soc_start", "soc_end", "soc_diff",
      "energy_soc_kwh", "cons_soc_kwh_100km", "cons_board_start_kwh_100km", "cons_board_reset_kwh_100km",
      "range_start_km", "range_end_km", "range_diff_km", "battery_temp_start_c", "battery_temp_end_c",
      "precond_active", "avg_speed_kmh", "eco_score_total", "eco_score_accel", "eco_score_const",
      "eco_score_freewhl", "eco_bonus_range_km", "tire_fl_bar", "tire_fr_bar", "tire_rl_bar", "tire_rr_bar",
      "tire_warning", "starter_batt_12v", "ambient_temp_start_c", "ambient_temp_end_c", "weather_condition",
      "track_points"
    ].join(";");

    const rows = [
      "Home Assistant notifications (Log started: 2025-12-20T08:00:00.000000+01:00)",
      "--------------------------------------------------",
      header
    ];

    const plan = [
      // 2025 (2 demo trips so the Years / Jahre filter & 4-tier hierarchy can be tested immediately)
      { d: "2025-12-22", s: "09:10", e: "09:42", from: P.zurich, to: P.winterthur, km: 26.4, cons: 22.1, temp: 2, w: "cloudy", pre: "on (App)", spd: 50, cat: "geschaeftlich", partner: "Demo Partner AG" },
      { d: "2025-12-22", s: "16:30", e: "17:04", from: P.winterthur, to: P.zurich, km: 26.8, cons: 21.6, temp: 3, w: "partlycloudy", pre: "off", spd: 47, cat: "geschaeftlich", partner: "Demo Partner AG" },

      // 2026 — Q1..Q4 Demo trips (realistic Swiss road speeds & distances)
      { d: "2026-01-14", s: "08:00", e: "09:28", from: P.zurich, to: P.bern, km: 124.5, cons: 21.8, temp: 1, w: "fog", pre: "on (Timer)", spd: 85, chargeBefore: 88, cat: "geschaeftlich", partner: "Bundesplatz Consulting" },
      { d: "2026-01-14", s: "16:10", e: "17:42", from: P.bern, to: P.zurich, km: 125.2, cons: 21.2, temp: 2, w: "cloudy", pre: "on (App)", spd: 82, cat: "geschaeftlich", partner: "Bundesplatz Consulting" },
      { d: "2026-02-18", s: "07:45", e: "11:15", from: P.zurich, to: P.basel, km: 295.0, cons: 20.9, temp: 3, w: "rainy", pre: "on (Timer)", spd: 84, chargeBefore: 90, cat: "geschaeftlich", partner: "Messe Basel" },
      { d: "2026-02-19", s: "14:10", e: "17:35", from: P.basel, to: P.zurich, km: 292.0, cons: 20.4, temp: 4, w: "cloudy", pre: "off", spd: 85, chargeBefore: 86, cat: "geschaeftlich", partner: "Messe Basel" },
      { d: "2026-03-19", s: "08:15", e: "11:45", from: P.zurich, to: P.stgallen, km: 286.0, cons: 19.6, temp: 9, w: "partlycloudy", pre: "off", spd: 82, chargeBefore: 88, cat: "arbeitsweg" },
      { d: "2026-03-24", s: "13:00", e: "16:20", from: P.stgallen, to: P.zurich, km: 284.0, cons: 19.1, temp: 10, w: "sunny", pre: "off", spd: 85, chargeBefore: 85, cat: "arbeitsweg" },
      { d: "2026-04-22", s: "08:30", e: "12:15", from: P.zurich, to: P.luzern, km: 318.0, cons: 18.4, temp: 15, w: "sunny", pre: "off", spd: 85, chargeBefore: 90, cat: "privat", cause: "Frühlingsausflug" },
      { d: "2026-04-26", s: "14:00", e: "17:40", from: P.luzern, to: P.zurich, km: 312.0, cons: 18.0, temp: 17, w: "sunny", pre: "off", spd: 85, chargeBefore: 88, cat: "privat", cause: "Frühlingsausflug" },
      { d: "2026-05-20", s: "08:10", e: "11:50", from: P.zurich, to: P.aarau, km: 304.0, cons: 17.8, temp: 19, w: "sunny", pre: "off", spd: 83, chargeBefore: 86, cat: "arbeitsweg" },
      { d: "2026-05-23", s: "13:20", e: "17:05", from: P.aarau, to: P.zurich, km: 308.0, cons: 17.6, temp: 20, w: "partlycloudy", pre: "off", spd: 82, chargeBefore: 84, cat: "arbeitsweg" },
      { d: "2026-06-18", s: "08:00", e: "11:55", from: P.zurich, to: P.bern, km: 342.0, cons: 17.5, temp: 23, w: "sunny", pre: "off", spd: 87, chargeBefore: 92, cat: "geschaeftlich", partner: "Alpen Tech GmbH" },
      { d: "2026-06-21", s: "14:15", e: "18:05", from: P.bern, to: P.zurich, km: 338.0, cons: 17.3, temp: 24, w: "sunny", pre: "off", spd: 88, chargeBefore: 90, cat: "geschaeftlich", partner: "Alpen Tech GmbH" },
      { d: "2026-07-16", s: "07:50", e: "12:10", from: P.zurich, to: P.luzern, km: 365.0, cons: 17.9, temp: 26, w: "sunny", pre: "on (App)", spd: 84, chargeBefore: 92, cat: "privat", cause: "Sommerferien" },
      { d: "2026-07-24", s: "13:00", e: "17:15", from: P.luzern, to: P.zurich, km: 360.0, cons: 17.7, temp: 27, w: "sunny", pre: "on (App)", spd: 85, chargeBefore: 90, cat: "privat", cause: "Sommerferien" },
      { d: "2026-08-21", s: "08:15", e: "12:20", from: P.zurich, to: P.basel, km: 352.0, cons: 18.1, temp: 24, w: "partlycloudy", pre: "off", spd: 86, chargeBefore: 90, cat: "privat" },
      { d: "2026-08-23", s: "14:30", e: "18:30", from: P.basel, to: P.zurich, km: 348.0, cons: 18.0, temp: 25, w: "sunny", pre: "off", spd: 87, chargeBefore: 88, cat: "privat" },
      { d: "2026-09-17", s: "08:05", e: "12:00", from: P.zurich, to: P.stgallen, km: 334.0, cons: 18.6, temp: 17, w: "cloudy", pre: "off", spd: 85, chargeBefore: 88, cat: "geschaeftlich" },
      { d: "2026-09-19", s: "13:30", e: "17:20", from: P.stgallen, to: P.zurich, km: 326.0, cons: 18.4, temp: 18, w: "partlycloudy", pre: "off", spd: 85, chargeBefore: 86, cat: "geschaeftlich" },
      { d: "2026-10-15", s: "08:20", e: "12:15", from: P.zurich, to: P.schaffhausen, km: 324.0, cons: 19.4, temp: 11, w: "rainy", pre: "on (Timer)", spd: 83, chargeBefore: 90, cat: "arbeitsweg" },
      { d: "2026-10-18", s: "13:40", e: "17:30", from: P.schaffhausen, to: P.zurich, km: 316.0, cons: 19.2, temp: 12, w: "cloudy", pre: "off", spd: 82, chargeBefore: 88, cat: "arbeitsweg" },

      // November 2026
      { d: "2026-11-05", s: "07:35", e: "08:08", from: P.zurich, to: P.baden, km: 24.8, cons: 20.8, temp: 5, w: "fog", pre: "on (Timer)", spd: 45, chargeBefore: 82, cat: "arbeitsweg" },
      { d: "2026-11-05", s: "17:20", e: "17:56", from: P.baden, to: P.zurich, km: 25.2, cons: 21.3, temp: 6, w: "cloudy", pre: "on (App)", spd: 42, cat: "arbeitsweg" },
      { d: "2026-11-18", s: "08:10", e: "12:05", from: P.zurich, to: P.bern, km: 332.0, cons: 21.1, temp: 4, w: "cloudy", pre: "on (Timer)", spd: 85, chargeBefore: 90, cat: "geschaeftlich" },
      { d: "2026-11-20", s: "13:30", e: "17:25", from: P.bern, to: P.zurich, km: 328.0, cons: 20.8, temp: 5, w: "rainy", pre: "on (App)", spd: 84, chargeBefore: 88, cat: "geschaeftlich" },

      // December 2026 — Earlier weeks (KW 50, KW 51)
      { d: "2026-12-10", s: "08:15", e: "09:05", from: P.zurich, to: P.zug, km: 34.5, cons: 22.0, temp: 1, w: "fog", pre: "on (Timer)", spd: 42, chargeBefore: 84, cat: "geschaeftlich", partner: "Tech Hub Zug" },
      { d: "2026-12-10", s: "16:50", e: "17:38", from: P.zug, to: P.zurich, km: 34.8, cons: 21.4, temp: 2, w: "cloudy", pre: "on (App)", spd: 44, cat: "geschaeftlich", partner: "Tech Hub Zug" },
      { d: "2026-12-16", s: "08:00", e: "09:24", from: P.zurich, to: P.bern, km: 124.2, cons: 22.8, temp: -1, w: "cloudy", pre: "on (Timer)", spd: 89, chargeBefore: 90, cat: "geschaeftlich" },
      { d: "2026-12-16", s: "17:15", e: "18:40", from: P.bern, to: P.zurich, km: 124.8, cons: 22.2, temp: 0, w: "rainy", pre: "on (App)", spd: 88, cat: "geschaeftlich" },
      { d: "2026-12-19", s: "09:30", e: "10:25", from: P.zurich, to: P.luzern, km: 54.6, cons: 21.9, temp: -2, w: "sunny", pre: "on (App)", spd: 60, chargeBefore: 85, cat: "privat", cause: "Wochenendausflug" },
      { d: "2026-12-19", s: "16:15", e: "17:10", from: P.luzern, to: P.zurich, km: 54.4, cons: 21.1, temp: -1, w: "partlycloudy", pre: "off", spd: 59, cat: "privat" },

      // Current Week KW 52 (Mo 21.12 – Fr 25.12.2026)
      { d: "2026-12-21", s: "07:45", e: "08:16", from: P.zurich, to: P.baden, km: 24.6, cons: 23.1, temp: -1, w: "fog", pre: "on (Timer)", spd: 48, cat: "arbeitsweg" },
      { d: "2026-12-21", s: "17:50", e: "18:24", from: P.baden, to: P.zurich, km: 25.0, cons: 22.6, temp: 0, w: "cloudy", pre: "on (App)", spd: 44, cat: "arbeitsweg" },
      { d: "2026-12-23", s: "09:15", e: "10:12", from: P.zurich, to: P.luzern, km: 54.8, cons: 22.4, temp: -2, w: "partlycloudy", pre: "on (App)", spd: 58, chargeBefore: 86, cat: "privat" },
      { d: "2026-12-24", s: "10:10", e: "11:04", from: P.luzern, to: P.zurich, km: 54.2, cons: 21.5, temp: -1, w: "sunny", pre: "off", spd: 60, cat: "privat" },
      // Fr 25.12.2026 (3 trips: chronological ascending — showcases BOTH Geplante Abfahrt & Vorklima App + Track-Points!)
      { d: "2026-12-25", s: "09:05", e: "09:38", from: P.zurich, to: P.winterthur, km: 26.5, cons: 23.4, temp: -3, w: "sunny", pre: "on (Timer)", spd: 48, chargeBefore: 82, cat: "privat", cause: "Weihnachtsbesuch" },
      { d: "2026-12-25", s: "13:20", e: "13:52", from: P.winterthur, to: P.zurich, km: 26.2, cons: 21.9, temp: -1, w: "sunny", pre: "off", spd: 49, cat: "privat" },
      { d: "2026-12-25", s: "15:30", e: "16:08", from: P.zurich, to: P.zurich, km: 14.2, cons: 24.8, temp: -2, w: "partlycloudy", pre: "on (App)", spd: 28, cat: "offen", track: uetliTrack }
    ];

    let odo = 0.0;
    let soc = 86;
    const defaultTripMeta = {};

    for (const item of plan) {
      if (item.chargeBefore) {
        soc = item.chargeBefore;
      } else if (soc < 24) {
        soc = 84;
      }
      const startKm = Number(odo.toFixed(1));
      const endKm = Number((odo + item.km).toFixed(1));
      odo = endKm;

      const energyKwh = Number(((item.cons * item.km) / 100).toFixed(2));
      const socDrop = Math.max(1, Math.min(72, Math.round((energyKwh / BATTERY_NET_KWH) * 100)));
      if (soc - socDrop < 10) {
        soc = Math.min(95, Math.max(82, socDrop + 18));
      }
      const socStart = soc;
      const socEnd = Math.max(8, socStart - socDrop);
      soc = socEnd;

      const socDiff = socEnd - socStart;
      const energySoc = Number(((socDrop / 100) * BATTERY_NET_KWH).toFixed(2));
      const consSoc = item.km > 0 ? Number(((energySoc / item.km) * 100).toFixed(1)) : item.cons;
      const rangeFactor = item.temp < 4 ? 4.4 : 5.2;
      const rangeStart = Math.round(socStart * rangeFactor);
      const rangeEnd = Math.max(20, Math.round(socEnd * rangeFactor));
      const rangeDiff = rangeEnd - rangeStart;
      const altStart = item.from.alt;
      const altEnd = item.to.alt;
      const altDiff = altEnd - altStart;
      const battStart = Math.max(6, Math.round(item.temp + 6));
      const battEnd = Math.min(34, battStart + (item.km > 60 ? 8 : 3));

      const startStr = `${item.d} ${item.s}`;
      const endStr = `${item.d} ${item.e}`;
      const row = [
        startStr,
        endStr,
        item.from.c,
        item.to.c,
        startKm.toFixed(1),
        endKm.toFixed(1),
        item.km.toFixed(1),
        altStart,
        altEnd,
        altDiff,
        socStart,
        socEnd,
        socDiff,
        energySoc.toFixed(2),
        consSoc.toFixed(1),
        item.cons.toFixed(1),
        (item.cons - 0.5).toFixed(1),
        rangeStart,
        rangeEnd,
        rangeDiff,
        battStart,
        battEnd,
        item.pre,
        item.spd,
        88, 86, 90, 89, 12,
        265.0, 265.0, 275.0, 275.0, "off", "12.8",
        item.temp,
        item.temp,
        item.w,
        item.track || ""
      ].join(";");
      rows.push(row);

      const tripId = hashId(`${startStr}|${endStr}|${startKm}|${endKm}|${item.km}`);
      defaultTripMeta[tripId] = {
        category: item.cat || "offen",
        partner: item.partner || "",
        cause: item.cause || "",
        note: "",
        chained: false
      };
    }

    return { csv: rows.join("\n"), defaultTripMeta };
  }

  /* ---------- ISO Week (Monday Start) Helpers ---------- */
  function getMonday(date) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    return d;
  }

  function getIsoWeekNumber(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  }

  function getWeekRangeLabel(monday) {
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    return `${pad2(monday.getDate())}.${pad2(monday.getMonth() + 1)}. – ${pad2(sunday.getDate())}.${pad2(sunday.getMonth() + 1)}.${sunday.getFullYear()}`;
  }

  global.DriversLogData = {
    BATTERY_NET_KWH,
    STORAGE_KEYS,
    DEFAULT_REPO_CFG,
    DEFAULT_ZAPTEC_CFG,
    DEFAULT_LEASING_CFG,
    DEMO_LEASING_CFG,
    DEFAULT_ALIASES,
    DEMO_DEFAULT_ALIASES,
    readJson,
    writeJson,
    loadRepoCfg,
    saveRepoCfg,
    loadToken,
    saveToken,
    clearToken,
    loadZaptecCfg,
    saveZaptecCfg,
    loadZaptecPassword,
    saveZaptecPassword,
    clearZaptecData,
    loadCachedZaptecSessions,
    loadLeasingCfg,
    saveLeasingCfg,
    loadTripMetaMap,
    saveTripMetaMap,
    loadManualCharges,
    saveManualCharges,
    loadCustomAliases,
    saveCustomAliases,
    cleanTextValue,
    parseNum,
    parseDateTime,
    formatDateCH,
    formatDateIso,
    formatTime,
    formatWeekdayShort,
    formatMonthName,
    formatMonthShort,
    formatSwissInt,
    formatSwissDecimal,
    formatDurationMin,
    parseCoord,
    parseTrackPoints,
    haversineMeters,
    isRoundTrip,
    coordCacheKey,
    resolvePlaceSync,
    enqueueReverseGeocode,
    describeWeather,
    formatPrecond,
    fetchOsrmRoute,
    computeElevationStats,
    fetchElevationProfile,
    fetchHistoricalWeather,
    parseFahrtenbuchCsv,
    detectChargingEvents,
    fetchGitHubCsv,
    fetchPrivateAliasesJson,
    fetchPrivateStatusJson,
    loadCachedStatusJson,
    saveCachedStatusJson,
    generateDemoStatusJson,
    fetchPrivateDriversLogConfig,
    decryptZaptecEncJson,
    fetchZaptecSessions,
    enrichChargingEventsWithZaptec,
    generateDemoZaptecSessions,
    generateDemoDataset,
    getMonday,
    getIsoWeekNumber,
    getWeekRangeLabel
  };
})(window);
