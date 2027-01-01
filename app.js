"use strict";

const ROOT_PATH = "fg_v7";
const DAILY_BENCHMARK_BYTES = 360 * 1024 * 1024;
const DEFAULT_DB_URL = "https://familyzz11-default-rtdb.firebaseio.com";

const FEATURES = [
  { key: "liveGps", label: "Live GPS" },
  { key: "trips7d", label: "7-Day Trips" },
  { key: "safeZones", label: "Safe Zones (5)" },
  { key: "calls", label: "Calls" },
  { key: "sms", label: "SMS" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "contacts", label: "Contacts" },
  { key: "nightWatch", label: "Night Watch" },
  { key: "appUsage", label: "App Usage" },
];

const state = {
  dbUrl: localStorage.getItem("fg_admin_db_url") || DEFAULT_DB_URL,
  apiKey: localStorage.getItem("fg_admin_api_key") || "",
  idToken: sessionStorage.getItem("fg_admin_id_token") || "",
  refreshToken: sessionStorage.getItem("fg_admin_refresh_token") || "",
  tokenExp: Number(sessionStorage.getItem("fg_admin_token_exp") || 0),
  uid: sessionStorage.getItem("fg_admin_uid") || "",
  email: sessionStorage.getItem("fg_admin_email") || "",
  bytesDown: 0,
  bytesUp: 0,
  parentIds: [],
  parents: {},
  childrenByParent: {},
  selectedParentId: null,
  filter: "ALL",
  search: "",
  config: {},
  removalRequests: [],
};

const $ = (id) => document.getElementById(id);

function esc(val) {
  return String(val ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function fmtBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function trackBytes(down = 0, up = 0) {
  state.bytesDown += down;
  state.bytesUp += up;
  const total = state.bytesDown + state.bytesUp;
  $("quota-text").textContent = fmtBytes(total);
  const pct = Math.min(100, Math.max(2, (total / DAILY_BENCHMARK_BYTES) * 100));
  $("quota-fill").style.width = `${pct.toFixed(2)}%`;
  $("sec-bytes-down").textContent = fmtBytes(state.bytesDown);
  $("sec-bytes-up").textContent = fmtBytes(state.bytesUp);
}

let toastTimer = null;
function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 3400);
}

function formatDate(ts) {
  if (!ts || Number(ts) <= 0) return "-";
  return new Date(Number(ts)).toLocaleString("en-GB", { timeZone: "Asia/Colombo" });
}

function timeAgo(ts) {
  if (!ts || Number(ts) <= 0) return "Never";
  const diff = Date.now() - Number(ts);
  if (diff < 60000) return "Just now";
  const m = Math.floor(diff / 60000);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function effectiveStatus(p) {
  if (!p) return "PENDING";
  if (p.status === "ACTIVE" && Date.now() >= Number(p.expiresAt || 0)) {
    return "EXPIRED";
  }
  return p.status || "PENDING";
}

function genFamilyCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const arr = new Uint8Array(6);
  crypto.getRandomValues(arr);
  const s = Array.from(arr, (b) => chars[b % chars.length]).join("");
  return `FG${s}`;
}

function normalizePhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("94") && digits.length === 11) return "0" + digits.slice(2);
  if (digits.length === 9 && digits.startsWith("7")) return "0" + digits;
  return digits;
}

// ---------- Live Sri Lanka Clock ----------
function startClock() {
  const tick = () => {
    const now = new Date();
    $("live-clock").textContent = now.toLocaleTimeString("en-GB", { timeZone: "Asia/Colombo" });
    $("live-date").textContent =
      now.toLocaleDateString("en-GB", { timeZone: "Asia/Colombo", weekday: "short", day: "2-digit", month: "short" }) +
      " (LK)";
  };
  tick();
  setInterval(tick, 1000);
}

// ---------- Firebase Auth REST ----------
async function ensureAuthToken() {
  if (!state.idToken) return false;
  if (Date.now() < state.tokenExp - 60000) return true;
  if (!state.refreshToken || !state.apiKey) return false;
  const res = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(state.apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(state.refreshToken)}`,
  });
  if (!res.ok) return false;
  const data = await res.json();
  state.idToken = data.id_token;
  state.refreshToken = data.refresh_token || state.refreshToken;
  state.uid = data.user_id || state.uid;
  state.tokenExp = Date.now() + Number(data.expires_in || 3600) * 1000;
  saveSession();
  return true;
}

function saveSession() {
  sessionStorage.setItem("fg_admin_id_token", state.idToken);
  sessionStorage.setItem("fg_admin_refresh_token", state.refreshToken);
  sessionStorage.setItem("fg_admin_token_exp", String(state.tokenExp));
  sessionStorage.setItem("fg_admin_uid", state.uid);
  sessionStorage.setItem("fg_admin_email", state.email);
}

function clearSession() {
  state.idToken = "";
  state.refreshToken = "";
  state.uid = "";
  state.tokenExp = 0;
  sessionStorage.clear();
}

async function rtdb(path, { method = "GET", body = null, query = "" } = {}) {
  const ok = await ensureAuthToken();
  if (!ok) throw new Error("Session expired. Please sign in again.");
  const clean = path.replace(/^\/+/, "");
  const q = `auth=${encodeURIComponent(state.idToken)}${query ? "&" + query : ""}`;
  const url = `${state.dbUrl.replace(/\/+$/, "")}/${ROOT_PATH}/${clean}.json?${q}`;
  const opts = { method, headers: {} };
  if (body !== null) {
    const raw = JSON.stringify(body);
    opts.body = raw;
    opts.headers["Content-Type"] = "application/json";
    trackBytes(0, raw.length);
  }
  const resp = await fetch(url, opts);
  const text = await resp.text();
  trackBytes(text.length, 0);
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}: ${text.slice(0, 140)}`);
  }
  return text === "null" || !text.trim() ? null : JSON.parse(text);
}

// ---------- Login Flow ----------
async function handleLogin(e) {
  e.preventDefault();
  const errBox = $("login-error");
  errBox.classList.add("hidden");

  const dbUrl = ($("cfg-db-url").value.trim() || DEFAULT_DB_URL).replace(/\/+$/, "");
  const apiKey = $("cfg-api-key").value.trim();
  const email = $("login-email").value.trim();
  const password = $("login-password").value;

  if (!apiKey) {
    $("conn-settings").open = true;
    errBox.textContent = "Please enter your Firebase Web API Key once under Connection Settings.";
    errBox.classList.remove("hidden");
    return;
  }

  const btn = $("login-btn");
  btn.disabled = true;
  btn.textContent = "Verifying Admin...";

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      }
    );
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data?.error?.message || "Invalid login credentials.");
    }

    state.dbUrl = dbUrl;
    state.apiKey = apiKey;
    state.idToken = data.idToken;
    state.refreshToken = data.refreshToken;
    state.uid = data.localId;
    state.email = data.email;
    state.tokenExp = Date.now() + Number(data.expiresIn || 3600) * 1000;

    // Verify Admin privilege strictly against /fg_v7/admins/<uid>
    const isAdmin = await rtdb(`admins/${state.uid}`);
    if (isAdmin !== true) {
      clearSession();
      throw new Error(`UID "${state.uid}" is not listed under /fg_v7/admins/${state.uid}: true`);
    }

    localStorage.setItem("fg_admin_db_url", dbUrl);
    localStorage.setItem("fg_admin_api_key", apiKey);
    saveSession();
    enterApp();
  } catch (err) {
    errBox.textContent = err.message;
    errBox.classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.textContent = "🔐 Sign In to Admin Panel";
  }
}

async function enterApp() {
  $("login-view").classList.add("hidden");
  $("app-view").classList.remove("hidden");
  $("admin-email-label").textContent = state.email;
  $("sec-admin-uid").textContent = state.uid;
  await Promise.all([loadConfig(), loadParentsShallow()]);
}

// ---------- Data Loading (Shallow Mode!) ----------
async function loadParentsShallow() {
  $("sync-status").textContent = "Loading shallow parent IDs...";
  try {
    const shallow = await rtdb("parentMeta", { query: "shallow=true" });
    state.parentIds = shallow ? Object.keys(shallow) : [];
    state.parents = {};

    // Fetch compact parentMeta objects in small parallel batches
    const batch = state.parentIds.slice(0, 120);
    await Promise.all(
      batch.map(async (pid) => {
        const meta = await rtdb(`parentMeta/${pid}`);
        if (meta && typeof meta === "object") {
          state.parents[pid] = { id: pid, ...meta };
        }
      })
    );
    $("sync-status").textContent = `Loaded ${Object.keys(state.parents).length} parent accounts (shallow mode)`;
    renderKpis();
    renderParentsList();
    if (state.selectedParentId && state.parents[state.selectedParentId]) {
      renderParentDetail(state.selectedParentId);
    }
  } catch (err) {
    $("sync-status").textContent = `Error: ${err.message}`;
    toast(`Load failed: ${err.message}`);
  }
}

function renderKpis() {
  const all = Object.values(state.parents);
  const pending = all.filter((p) => effectiveStatus(p) === "PENDING").length;
  const active = all.filter((p) => effectiveStatus(p) === "ACTIVE").length;
  const inactive = all.filter((p) => ["EXPIRED", "PAUSED", "BLOCKED"].includes(effectiveStatus(p))).length;

  $("kpi-total").textContent = all.length;
  $("kpi-pending").textContent = pending;
  $("kpi-active").textContent = active;
  $("kpi-inactive").textContent = inactive;

  const badge = $("nav-pending-badge");
  badge.textContent = pending;
  badge.classList.toggle("hidden", pending === 0);
}

function filteredParents() {
  const q = state.search.trim().toLowerCase();
  return Object.values(state.parents)
    .filter((p) => {
      const st = effectiveStatus(p);
      if (state.filter === "PENDING" && st !== "PENDING") return false;
      if (state.filter === "ACTIVE" && st !== "ACTIVE") return false;
      if (state.filter === "EXPIRED" && st !== "EXPIRED") return false;
      if (state.filter === "PAUSED" && !["PAUSED", "BLOCKED"].includes(st)) return false;
      if (!q) return true;
      return `${p.displayName || ""} ${p.phone || ""} ${p.familyCode || ""} ${p.referralCode || ""} ${p.id}`
        .toLowerCase()
        .includes(q);
    })
    .sort((a, b) => {
      const order = { PENDING: 0, EXPIRED: 1, PAUSED: 2, BLOCKED: 3, ACTIVE: 4 };
      const diff = (order[effectiveStatus(a)] ?? 9) - (order[effectiveStatus(b)] ?? 9);
      if (diff !== 0) return diff;
      return Number(b.createdAt || 0) - Number(a.createdAt || 0);
    });
}

function renderParentsList() {
  const list = filteredParents();
  $("shown-count").textContent = list.length;
  const container = $("parents-list");
  if (list.length === 0) {
    container.innerHTML = `<div class="empty-state">No matching parent accounts.</div>`;
    return;
  }

  const phoneCounts = {};
  Object.values(state.parents).forEach((x) => {
    const np = normalizePhone(x.phone);
    if (np.length >= 8) phoneCounts[np] = (phoneCounts[np] || 0) + 1;
  });

  container.innerHTML = list
    .map((p) => {
      const st = effectiveStatus(p);
      const sel = p.id === state.selectedParentId ? "selected" : "";
      const np = normalizePhone(p.phone);
      const isDup = np.length >= 8 && phoneCounts[np] > 1;
      const exp =
        p.expiresAt && Number(p.expiresAt) > 0
          ? `${Math.max(0, Math.ceil((Number(p.expiresAt) - Date.now()) / 86400000))}d left`
          : "No expiry set";
      return `
        <div class="parent-row ${sel}" data-pid="${esc(p.id)}">
          <div class="parent-row-top">
            <strong>${esc(p.displayName || "Parent")}</strong>
            <span class="status-chip ${esc(st)}">${esc(st)}</span>
          </div>
          <div class="parent-row-sub">🔑 <strong>${esc(p.familyCode || "-")}</strong> • 📞 ${esc(p.phone || "-")} ${isDup ? `<span class="warn-pill">DUP</span>` : ""}</div>
          <div class="parent-row-sub">${p.email ? `✉️ ${esc(p.email)} • ` : ""}Limit: ${Number(p.maxChildren || 0) === 0 ? "∞" : Number(p.maxChildren)} • ${esc(exp)}</div>
        </div>
      `;
    })
    .join("");

  container.querySelectorAll(".parent-row").forEach((el) => {
    el.addEventListener("click", () => selectParent(el.dataset.pid));
  });
}

async function selectParent(pid) {
  state.selectedParentId = pid;
  renderParentsList();
  renderParentDetail(pid, true);
  try {
    const [childrenObj, chatObj] = await Promise.all([
      rtdb("childMeta", { query: `orderBy=${encodeURIComponent('"parentId"')}&equalTo=${encodeURIComponent(`"${pid}"`)}` }),
      rtdb(`adminChat/${pid}`),
    ]);
    state.childrenByParent[pid] = childrenObj ? Object.entries(childrenObj).map(([id, v]) => ({ id, ...v })) : [];
    renderParentDetail(pid, false, chatObj);
  } catch (err) {
    toast(`Could not load details: ${err.message}`);
  }
}

function renderParentDetail(pid, loading = false, chatObj = null) {
  const p = state.parents[pid];
  if (!p) return;
  const st = effectiveStatus(p);
  const children = state.childrenByParent[pid] || [];
  const feats = p.features || {};
  const maxChildren = Number(p.maxChildren ?? 0);
  const cleanPhone = String(p.phone || "").replace(/[^\d+]/g, "");
  const waPhone = cleanPhone.replace(/^\+/, "");

  const chatList = chatObj
    ? Object.entries(chatObj)
        .map(([id, v]) => ({ id, ...v }))
        .sort((a, b) => Number(a.ts || 0) - Number(b.ts || 0))
    : [];

  const pane = $("detail-pane");
  pane.innerHTML = `
    <div class="detail-grid">
      <div class="pane-head">
        <div>
          <h3 style="margin:0;">${esc(p.displayName || "Parent")} <span class="status-chip ${esc(st)}">${esc(st)}</span> ${maxChildren > 0 && children.length >= maxChildren ? `<span class="warn-pill">LIMIT REACHED</span>` : ""}</h3>
          <div class="tiny-note">Family Code: <strong>${esc(p.familyCode || "-")}</strong> • ${p.email ? `✉️ ${esc(p.email)} • ` : ""}<button class="link-btn" id="copy-uid-btn">Copy ID</button></div>
        </div>
        <div class="btn-row">
          ${cleanPhone ? `<a class="btn3d cyan sm" href="tel:${esc(cleanPhone)}">📞 Call</a>` : ""}
          ${waPhone ? `<a class="btn3d green sm" href="https://wa.me/${esc(waPhone)}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
        </div>
      </div>

      <!-- Meta Info -->
      <div class="sub-card">
        <div class="meta-grid">
          <div class="meta-item"><span>Family Code</span><strong>${esc(p.familyCode || "-")}</strong> <button class="link-btn" id="copy-fc-btn">Copy</button></div>
          <div class="meta-item"><span>Phone</span><strong>${esc(p.phone || "-")}</strong></div>
          <div class="meta-item"><span>Email</span><strong>${esc(p.email || "Anonymous (Unlinked)")}</strong></div>
          <div class="meta-item"><span>Expires At</span><strong>${esc(formatDate(p.expiresAt))}</strong></div>
          <div class="meta-item"><span>Referral / Ref By</span><strong>${esc(p.referralCode || "-")} / ${esc(p.referredBy || "-")}</strong></div>
          <div class="meta-item"><span>Children Paired / Limit</span><strong>${children.length} / ${maxChildren === 0 ? "Unlimited" : maxChildren}</strong></div>
          <div class="meta-item"><span>Last Admin Action</span><strong>${esc(p.lastAdminAction || "-")}</strong></div>
        </div>
      </div>

      <!-- Approval, Expiry & Child Limit -->
      <div class="sub-card">
        <h4>✅ Approve, Renew & Set Child Limit</h4>
        <div class="row-2">
          <div class="field">
            <label>Extend / Approve Days</label>
            <input id="dt-days" type="number" min="1" max="3650" value="${Number(state.config.defaultTrialDays || 30)}" />
          </div>
          <div class="field">
            <label>Max Children Limit (0 = Unlimited)</label>
            <input id="dt-max-ch" type="number" min="0" max="50" value="${maxChildren}" />
          </div>
        </div>
        <div class="btn-row">
          <button class="btn3d green sm" data-extend="7">+7d</button>
          <button class="btn3d green sm" data-extend="30">+30d</button>
          <button class="btn3d green sm" data-extend="90">+90d</button>
          <button class="btn3d green sm" data-extend="365">+365d</button>
          <button class="btn3d primary sm" id="apply-custom-approve-btn">Apply Custom & Save Limit</button>
          <button class="btn3d amber sm" id="save-limit-only-btn">Save Limit Only</button>
        </div>
        <div class="btn-row" style="margin-top:8px;">
          <button class="btn3d amber sm" id="pause-parent-btn">⏸ Pause</button>
          <button class="btn3d danger sm" id="block-parent-btn">⛔ Block</button>
          <button class="btn3d green sm" id="unblock-parent-btn">▶ Activate</button>
          <button class="btn3d danger sm" id="delete-parent-btn">🗑️ Delete Parent & Data</button>
        </div>
      </div>

      <!-- Feature Kill-Switches -->
      <div class="sub-card">
        <div class="pane-head" style="margin-bottom:6px;">
          <h4 style="margin:0;">🎛️ Feature Kill-Switches (0 KB when OFF)</h4>
          <div class="btn-row">
            <button class="pill" id="preset-all-on">All ON</button>
            <button class="pill" id="preset-gps-only">GPS Only</button>
            <button class="pill" id="preset-all-off">All OFF</button>
          </div>
        </div>
        <div class="switch-grid">
          ${FEATURES.map(
            (f) => `
            <label class="switch-item">
              <span>${esc(f.label)}</span>
              <input type="checkbox" class="feat-toggle" data-key="${f.key}" ${feats[f.key] !== false ? "checked" : ""} />
            </label>`
          ).join("")}
        </div>
        <div class="btn-row" style="margin-top:10px;">
          <button class="btn3d cyan sm" id="save-features-btn">💾 Save Switches & Notify Children</button>
        </div>
      </div>

      <!-- Paired Children -->
      <div class="sub-card">
        <h4>👧 Paired Children (${children.length})</h4>
        ${
          loading
            ? `<div class="tiny-note">Loading children...</div>`
            : children.length === 0
            ? `<div class="tiny-note">No children paired yet.</div>`
            : children
                .map((c) => {
                  const offlineLong = Date.now() - Number(c.lastSeenAt || 0) > 86400000;
                  const lowBatt = Number(c.batteryPct ?? 100) >= 0 && Number(c.batteryPct) < 15;
                  return `
                  <div class="child-card">
                    <div class="child-head">
                      <div>
                        <strong>${esc(c.alias || c.id)}</strong>
                        <span class="status-chip ${esc(c.status || "ACTIVE")}">${esc(c.status || "ACTIVE")}</span>
                        ${offlineLong ? `<span class="warn-pill">Offline >24h</span>` : ""}
                        ${lowBatt ? `<span class="warn-pill">Low Batt ${esc(c.batteryPct)}%</span>` : ""}
                        ${c.gpsEnabled === false ? `<span class="warn-pill">GPS OFF</span>` : ""}
                      </div>
                      <div class="btn-row">
                        <button class="btn3d cyan sm" data-ch-live="${esc(c.id)}">📍 Live</button>
                        <button class="btn3d primary sm" data-ch-sync="${esc(c.id)}">↻ Sync</button>
                        <button class="btn3d amber sm" data-ch-toggle="${esc(c.id)}" data-ch-st="${esc(c.status || "ACTIVE")}">${c.status === "PAUSED" ? "Resume" : "Pause"}</button>
                        <button class="btn3d slate sm" data-ch-clearq="${esc(c.id)}">Clear Queue</button>
                        <button class="btn3d primary sm" data-ch-transfer="${esc(c.id)}" data-ch-uid="${esc(c.authUid || "")}" data-ch-alias="${esc(c.alias || c.id)}">⇄ Transfer</button>
                        <button class="btn3d danger sm" data-ch-del="${esc(c.id)}" data-ch-uid="${esc(c.authUid || "")}" data-ch-alias="${esc(c.alias || c.id)}">Delete</button>
                      </div>
                    </div>
                    <div class="tiny-note" style="margin-top:4px;">
                      ID: <code>${esc(c.id)}</code> • ${esc(c.deviceModel || "Android")} • v${esc(c.appVersion || "-")} • Batt: ${c.batteryPct >= 0 ? esc(c.batteryPct) + "%" : "-"} • Seen: ${esc(timeAgo(c.lastSeenAt))}
                    </div>
                    <div id="live-out-${esc(c.id)}" class="tiny-note" style="margin-top:4px;"></div>
                  </div>`;
                })
                .join("")
        }
      </div>

      <!-- Direct Chat -->
      <div class="sub-card">
        <h4>💬 Direct Chat with Parent</h4>
        <div class="chat-box" id="admin-chat-box">
          ${
            chatList.length === 0
              ? `<div class="tiny-note">No messages yet.</div>`
              : chatList
                  .map(
                    (m) => `
                  <div class="msg ${m.sender === "admin" ? "admin" : "parent"}">
                    ${m.type === "REMOVE_CHILD_REQUEST" ? `<strong>[REMOVE REQUEST]</strong> ` : ""}${esc(m.text)}
                    <small>${esc(formatDate(m.ts))}</small>
                  </div>`
                  )
                  .join("")
          }
        </div>
        <div class="btn-row" style="margin-bottom:8px;">
          <button class="pill" data-tpl="Payment confirmed ✅ Account renewed.">✅ Paid</button>
          <button class="pill" data-tpl="Please send your bank slip reference or photo.">🧾 Ask Slip</button>
          <button class="pill" data-tpl="Child removal completed as requested.">🗑️ Removed</button>
        </div>
        <div class="chat-input-row">
          <input id="admin-chat-input" type="text" placeholder="Reply to parent..." />
          <button id="admin-chat-send" class="btn3d green sm">Send</button>
        </div>
      </div>
    </div>
  `;

  // Wire detail buttons
  $("copy-uid-btn")?.addEventListener("click", () => {
    navigator.clipboard.writeText(pid);
    toast("Parent UID copied!");
  });
  $("copy-fc-btn")?.addEventListener("click", () => {
    navigator.clipboard.writeText(p.familyCode || "");
    toast("Family Code copied!");
  });

  pane.querySelectorAll("[data-extend]").forEach((btn) => {
    btn.addEventListener("click", () => approveAndExtend(pid, Number(btn.dataset.extend)));
  });
  $("apply-custom-approve-btn")?.addEventListener("click", () =>
    approveAndExtend(pid, Number($("dt-days").value || 30))
  );
  $("save-limit-only-btn")?.addEventListener("click", () => saveChildLimit(pid));
  $("pause-parent-btn")?.addEventListener("click", () => setParentStatus(pid, "PAUSED"));
  $("block-parent-btn")?.addEventListener("click", () => setParentStatus(pid, "BLOCKED"));
  $("unblock-parent-btn")?.addEventListener("click", () => setParentStatus(pid, "ACTIVE"));
  $("delete-parent-btn")?.addEventListener("click", () => deleteParentCascade(pid));

  $("preset-all-on")?.addEventListener("click", () => {
    pane.querySelectorAll(".feat-toggle").forEach((c) => (c.checked = true));
  });
  $("preset-gps-only")?.addEventListener("click", () => {
    pane.querySelectorAll(".feat-toggle").forEach((c) => {
      c.checked = ["liveGps", "safeZones"].includes(c.dataset.key);
    });
  });
  $("preset-all-off")?.addEventListener("click", () => {
    pane.querySelectorAll(".feat-toggle").forEach((c) => (c.checked = false));
  });
  $("save-features-btn")?.addEventListener("click", () => saveFeatures(pid));

  // Child buttons
  pane.querySelectorAll("[data-ch-live]").forEach((b) =>
    b.addEventListener("click", () => viewChildLive(b.dataset.chLive))
  );
  pane.querySelectorAll("[data-ch-sync]").forEach((b) =>
    b.addEventListener("click", async () => {
      await rtdb(`commands/${b.dataset.chSync}`, {
        method: "PUT",
        body: { type: "SYNC_LIVE", reqId: `adm_${Date.now()}`, requestedAt: Date.now(), status: "PENDING" },
      });
      toast("SYNC_LIVE sent to child!");
    })
  );
  pane.querySelectorAll("[data-ch-toggle]").forEach((b) =>
    b.addEventListener("click", async () => {
      const next = b.dataset.chSt === "PAUSED" ? "ACTIVE" : "PAUSED";
      await rtdb(`childMeta/${b.dataset.chToggle}`, { method: "PATCH", body: { status: next } });
      await rtdb(`commands/${b.dataset.chToggle}`, {
        method: "PUT",
        body: { type: "REFRESH_CONFIG", reqId: `adm_${Date.now()}`, requestedAt: Date.now(), status: "PENDING" },
      });
      toast(`Child set to ${next}`);
      selectParent(pid);
    })
  );
  pane.querySelectorAll("[data-ch-clearq]").forEach((b) =>
    b.addEventListener("click", async () => {
      await rtdb(`syncQueue/${b.dataset.chClearq}`, { method: "DELETE" });
      toast("Cleared child cloud syncQueue!");
    })
  );
  pane.querySelectorAll("[data-ch-transfer]").forEach((b) =>
    b.addEventListener("click", () => transferChild(pid, b.dataset.chTransfer, b.dataset.chUid, b.dataset.chAlias))
  );
  pane.querySelectorAll("[data-ch-del]").forEach((b) =>
    b.addEventListener("click", () => deleteChildCascade(pid, b.dataset.chDel, b.dataset.chUid, b.dataset.chAlias))
  );

  // Chat quick replies & send
  pane.querySelectorAll("[data-tpl]").forEach((b) =>
    b.addEventListener("click", () => {
      $("admin-chat-input").value = b.dataset.tpl;
    })
  );
  $("admin-chat-send")?.addEventListener("click", async () => {
    const text = $("admin-chat-input").value.trim();
    if (!text) return;
    await rtdb(`adminChat/${pid}/a_${Date.now()}`, {
      method: "PUT",
      body: { sender: "admin", type: "CHAT", text, ts: Date.now() },
    });
    toast("Message sent!");
    selectParent(pid);
  });
}

// ---------- Parent Actions ----------
async function approveAndExtend(pid, days) {
  const p = state.parents[pid];
  if (!p || !days || days < 1) return;
  const maxCh = Math.max(0, Number($("dt-max-ch")?.value ?? p.maxChildren ?? 0));
  const base = Math.max(Date.now(), Number(p.expiresAt || 0));
  const newExp = base + days * 86400000;
  const actionNote = `Approved +${days}d (limit ${maxCh === 0 ? "∞" : maxCh})`;

  await rtdb(`parentMeta/${pid}`, {
    method: "PATCH",
    body: { status: "ACTIVE", expiresAt: newExp, maxChildren: maxCh, lastAdminAction: actionNote, lastAdminActionAt: Date.now() },
  });
  Object.assign(state.parents[pid], { status: "ACTIVE", expiresAt: newExp, maxChildren: maxCh, lastAdminAction: actionNote });
  await notifyChildrenRefresh(pid);
  renderKpis();
  renderParentsList();
  selectParent(pid);
  toast(`Approved +${days} days for ${p.displayName}!`);
}

async function saveChildLimit(pid) {
  const maxCh = Math.max(0, Number($("dt-max-ch")?.value ?? 0));
  await rtdb(`parentMeta/${pid}`, {
    method: "PATCH",
    body: { maxChildren: maxCh, lastAdminAction: `Set maxChildren=${maxCh}`, lastAdminActionAt: Date.now() },
  });
  state.parents[pid].maxChildren = maxCh;
  toast(`Child limit updated (${maxCh === 0 ? "Unlimited" : maxCh}).`);
  renderParentsList();
}

async function setParentStatus(pid, nextStatus) {
  const p = state.parents[pid];
  if (nextStatus === "ACTIVE" && p && Number(p.expiresAt || 0) <= Date.now()) {
    const days = Math.max(1, Number($("dt-days")?.value || state.config.defaultTrialDays || 30));
    await approveAndExtend(pid, days);
    return;
  }
  await rtdb(`parentMeta/${pid}`, {
    method: "PATCH",
    body: { status: nextStatus, lastAdminAction: `Status -> ${nextStatus}`, lastAdminActionAt: Date.now() },
  });
  state.parents[pid].status = nextStatus;
  await notifyChildrenRefresh(pid);
  renderKpis();
  renderParentsList();
  selectParent(pid);
  toast(`Parent set to ${nextStatus}`);
}

async function saveFeatures(pid) {
  const features = {};
  document.querySelectorAll(".feat-toggle").forEach((el) => {
    features[el.dataset.key] = el.checked;
  });
  await rtdb(`parentMeta/${pid}`, {
    method: "PATCH",
    body: { features, lastAdminAction: "Updated Kill-Switches", lastAdminActionAt: Date.now() },
  });
  state.parents[pid].features = features;
  await notifyChildrenRefresh(pid);
  toast("Feature Kill-Switches saved & children notified!");
}

async function notifyChildrenRefresh(pid) {
  const children = state.childrenByParent[pid] || [];
  await Promise.all(
    children.map((c) =>
      rtdb(`commands/${c.id}`, {
        method: "PUT",
        body: { type: "REFRESH_CONFIG", reqId: `adm_${Date.now()}`, requestedAt: Date.now(), status: "PENDING" },
      }).catch(() => {})
    )
  );
}

async function viewChildLive(childId) {
  const out = $(`live-out-${childId}`);
  out.textContent = "Fetching live location...";
  const live = await rtdb(`live/${childId}`);
  if (!live || !live.lat) {
    out.textContent = "No live GPS fix recorded yet.";
    return;
  }
  const mapsUrl = `https://www.google.com/maps?q=${encodeURIComponent(live.lat)},${encodeURIComponent(live.lng)}`;
  out.innerHTML = `📍 <strong>${esc(live.lat.toFixed(5))}, ${esc(live.lng.toFixed(5))}</strong> • ${live.moving ? `${Number(live.speedKmh || 0).toFixed(1)} km/h` : "Stopped"} • ${esc(timeAgo(live.ts))} — <a href="${mapsUrl}" target="_blank" rel="noopener" style="color:#7dd3fc;">Open Map ↗</a>`;
}

async function transferChild(fromPid, childId, authUid, alias) {
  const choices = Object.entries(state.parents)
    .filter(([id]) => id !== fromPid)
    .map(([id, p]) => `${p.familyCode || id} — ${p.displayName || "Parent"} (${p.phone || "-"})`);
  if (choices.length === 0) {
    toast("No other parent accounts available to transfer to.");
    return;
  }
  const input = prompt(
    `Transfer "${alias}" to which Parent?\nEnter target Family Code (e.g. FGNWA4T3 or FG-NWA4-T3):\n\nAvailable:\n${choices.slice(0, 12).join("\n")}`
  );
  if (!input) return;
  const clean = input.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  const targetEntry = Object.entries(state.parents).find(([id, p]) => {
    const fc = String(p.familyCode || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    return id !== fromPid && (fc === clean || id.toUpperCase() === input.trim().toUpperCase());
  });
  if (!targetEntry) {
    toast("Target parent Family Code not found.");
    return;
  }
  const [toPid, toParent] = targetEntry;
  if (!confirm(`Move "${alias}" to "${toParent.displayName}" (${toParent.familyCode})?`)) return;

  await Promise.allSettled([
    rtdb(`childMeta/${childId}`, {
      method: "PATCH",
      body: { parentId: toPid, familyCode: toParent.familyCode || "" },
    }),
    authUid
      ? rtdb(`linkedChildren/${authUid}`, {
          method: "PATCH",
          body: { parentId: toPid, childId },
        })
      : Promise.resolve(),
    rtdb(`commands/${childId}`, {
      method: "PUT",
      body: { type: "REFRESH_CONFIG", reqId: `tr_${Date.now()}`, requestedAt: Date.now(), status: "PENDING" },
    }),
  ]);
  toast(`Transferred "${alias}" to ${toParent.displayName}! Note: Child phone keeps syncing after app restart/refresh.`);
  selectParent(fromPid);
}

async function deleteChildCascade(pid, childId, authUid, alias) {
  if (!confirm(`Permanently DELETE child "${alias}" (${childId}) and all its cloud data?`)) return;
  await Promise.allSettled([
    rtdb(`childMeta/${childId}`, { method: "DELETE" }),
    rtdb(`live/${childId}`, { method: "DELETE" }),
    rtdb(`safeZones/${childId}`, { method: "DELETE" }),
    rtdb(`commands/${childId}`, { method: "DELETE" }),
    rtdb(`syncQueue/${childId}`, { method: "DELETE" }),
    authUid ? rtdb(`linkedChildren/${authUid}`, { method: "DELETE" }) : Promise.resolve(),
  ]);
  toast(`Deleted child "${alias}".`);
  selectParent(pid);
}

async function deleteParentCascade(pid) {
  const p = state.parents[pid];
  if (!p) return;
  if (!confirm(`Permanently DELETE Parent "${p.displayName}" AND ALL paired children, chats, alerts, and Family Code?`)) return;

  const childrenObj = await rtdb("childMeta", {
    query: `orderBy=${encodeURIComponent('"parentId"')}&equalTo=${encodeURIComponent(`"${pid}"`)}`,
  });
  const children = childrenObj ? Object.entries(childrenObj).map(([id, v]) => ({ id, ...v })) : [];

  for (const c of children) {
    await Promise.allSettled([
      rtdb(`childMeta/${c.id}`, { method: "DELETE" }),
      rtdb(`live/${c.id}`, { method: "DELETE" }),
      rtdb(`safeZones/${c.id}`, { method: "DELETE" }),
      rtdb(`commands/${c.id}`, { method: "DELETE" }),
      rtdb(`syncQueue/${c.id}`, { method: "DELETE" }),
      c.authUid ? rtdb(`linkedChildren/${c.authUid}`, { method: "DELETE" }) : Promise.resolve(),
    ]);
  }

  const normPhone = normalizePhone(p.phone);
  let removePhoneIdx = Promise.resolve();
  if (normPhone.length >= 8) {
    try {
      const idx = await rtdb(`phoneIndex/${normPhone}`);
      if (idx && idx.parentId === pid) {
        removePhoneIdx = rtdb(`phoneIndex/${normPhone}`, { method: "DELETE" });
      }
    } catch (_) {}
  }

  await Promise.allSettled([
    p.familyCode ? rtdb(`pairCodes/${p.familyCode}`, { method: "DELETE" }) : Promise.resolve(),
    removePhoneIdx,
    rtdb(`parentMeta/${pid}`, { method: "DELETE" }),
    rtdb(`parentLive/${pid}`, { method: "DELETE" }),
    rtdb(`alerts/${pid}`, { method: "DELETE" }),
    rtdb(`adminChat/${pid}`, { method: "DELETE" }),
  ]);

  delete state.parents[pid];
  delete state.childrenByParent[pid];
  state.selectedParentId = null;
  $("detail-pane").innerHTML = `<div class="empty-state large"><div class="big-emoji">✅</div><strong>Parent Deleted</strong></div>`;
  renderKpis();
  renderParentsList();
  toast("Parent & all linked data deleted!");
}

// ---------- Add Parent Manually ----------
async function handleAddParent(e) {
  e.preventDefault();
  const name = $("ap-name").value.trim();
  const phone = $("ap-phone").value.trim();
  const normPhone = normalizePhone(phone);
  const status = $("ap-status").value;
  const days = Math.max(0, Number($("ap-days").value || 0));
  const maxChildren = Math.max(0, Number($("ap-max-children").value || 0));
  const pid = `manual_${Date.now()}`;
  const code = genFamilyCode();
  const now = Date.now();
  const exp = status === "ACTIVE" && days > 0 ? now + days * 86400000 : 0;

  await rtdb(`parentMeta/${pid}`, {
    method: "PUT",
    body: {
      displayName: name,
      phone,
      familyCode: code,
      referralCode: `ADM${String(now).slice(-4)}`,
      status,
      expiresAt: exp,
      maxChildren,
      createdAt: now,
      lastAdminAction: "Added manually by Admin",
      lastAdminActionAt: now,
      features: {
        liveGps: true, trips7d: true, safeZones: true,
        calls: true, sms: true, whatsapp: true, contacts: true, nightWatch: true, appUsage: true,
      },
    },
  });
  await rtdb(`pairCodes/${code}`, {
    method: "PUT",
    body: { parentId: pid, parentTag: name, active: true, createdAt: now },
  });
  if (normPhone.length >= 8) {
    await rtdb(`phoneIndex/${normPhone}`, {
      method: "PUT",
      body: { parentId: pid, createdAt: now },
    }).catch(() => {});
  }

  $("add-parent-modal").classList.add("hidden");
  e.target.reset();
  toast(`Created ${name} • Code: ${code}`);
  await loadParentsShallow();
  selectParent(pid);
}

// ---------- Removal Requests Scanner ----------
async function scanRemovalRequests() {
  const container = $("requests-list");
  container.innerHTML = `<div class="empty-state">Scanning chat threads on demand...</div>`;
  const found = [];

  await Promise.all(
    Object.keys(state.parents).map(async (pid) => {
      const chat = await rtdb(`adminChat/${pid}`).catch(() => null);
      if (!chat) return;
      Object.entries(chat).forEach(([msgId, m]) => {
        if (m && m.type === "REMOVE_CHILD_REQUEST" && m.resolved !== true) {
          found.push({ pid, msgId, parentName: state.parents[pid]?.displayName || pid, ...m });
        }
      });
    })
  );

  state.removalRequests = found.sort((a, b) => Number(b.ts || 0) - Number(a.ts || 0));
  const badge = $("nav-requests-badge");
  badge.textContent = found.length;
  badge.classList.toggle("hidden", found.length === 0);

  if (found.length === 0) {
    container.innerHTML = `<div class="empty-state">No pending child removal requests! 🎉</div>`;
    return;
  }

  container.innerHTML = found
    .map(
      (r) => `
      <div class="req-card">
        <div>
          <strong>${esc(r.parentName)}</strong> → Remove <strong>${esc(r.childAlias || r.childId)}</strong>
          <div class="tiny-note">${esc(r.text || "")} • ${esc(formatDate(r.ts))}</div>
        </div>
        <div class="btn-row">
          <button class="btn3d danger sm" data-req-approve="${esc(r.pid)}|${esc(r.msgId)}|${esc(r.childId || "")}|${esc(r.childAlias || "")}">Approve & Delete Child</button>
          <button class="btn3d slate sm" data-req-dismiss="${esc(r.pid)}|${esc(r.msgId)}">Dismiss</button>
        </div>
      </div>`
    )
    .join("");

  container.querySelectorAll("[data-req-approve]").forEach((b) =>
    b.addEventListener("click", async () => {
      const [pid, msgId, childId, alias] = b.dataset.reqApprove.split("|");
      const meta = childId ? await rtdb(`childMeta/${childId}`).catch(() => null) : null;
      await deleteChildCascade(pid, childId, meta?.authUid || "", alias || childId);
      await rtdb(`adminChat/${pid}/${msgId}`, { method: "PATCH", body: { resolved: true } });
      await rtdb(`adminChat/${pid}/a_${Date.now()}`, {
        method: "PUT",
        body: { sender: "admin", type: "CHAT", text: `Removal approved for ${alias || childId}.`, ts: Date.now() },
      });
      scanRemovalRequests();
    })
  );
  container.querySelectorAll("[data-req-dismiss]").forEach((b) =>
    b.addEventListener("click", async () => {
      const [pid, msgId] = b.dataset.reqDismiss.split("|");
      await rtdb(`adminChat/${pid}/${msgId}`, { method: "PATCH", body: { resolved: true } });
      toast("Request dismissed.");
      scanRemovalRequests();
    })
  );
}

// ---------- Global Bank & Notice Config ----------
async function loadConfig() {
  const cfg = (await rtdb("config")) || {};
  state.config = cfg;
  $("cfg-notice").value = cfg.globalNotice || "";
  $("cfg-bank").value = cfg.bankInfo || "";
  $("cfg-support").value = cfg.supportContact || "";
  $("cfg-default-days").value = cfg.defaultTrialDays || 30;
  $("cfg-min-version").value = cfg.minAppVersion || 720;
  $("cfg-pricing").value = cfg.pricingInfo || "";
  updateConfigPreview();
}

function updateConfigPreview() {
  $("prev-notice").textContent = $("cfg-notice").value.trim() || "No global notice set.";
  $("prev-bank").textContent = $("cfg-bank").value.trim() || "Not configured yet.";
  $("prev-support").textContent = $("cfg-support").value.trim() || "-";
  $("prev-pricing").textContent = $("cfg-pricing").value.trim();
}

async function saveConfig(e) {
  e.preventDefault();
  const payload = {
    globalNotice: $("cfg-notice").value.trim(),
    bankInfo: $("cfg-bank").value.trim(),
    supportContact: $("cfg-support").value.trim(),
    defaultTrialDays: Math.max(1, Number($("cfg-default-days").value || 30)),
    minAppVersion: Math.max(100, Number($("cfg-min-version").value || 720)),
    pricingInfo: $("cfg-pricing").value.trim(),
    updatedAt: Date.now(),
  };
  await rtdb("config", { method: "PUT", body: payload });
  state.config = payload;
  toast("Bank details & global notice pushed live to apps! ✅");
}

// ---------- CSV Export ----------
function exportCsv() {
  const rows = [["ParentUID", "Name", "Phone", "Status", "FamilyCode", "MaxChildren", "ExpiresAt", "ReferralCode"]];
  Object.values(state.parents).forEach((p) => {
    rows.push([
      p.id,
      p.displayName || "",
      p.phone || "",
      effectiveStatus(p),
      p.familyCode || "",
      p.maxChildren ?? 0,
      formatDate(p.expiresAt),
      p.referralCode || "",
    ]);
  });
  const csv = rows.map((r) => r.map((x) => `"${String(x).replaceAll('"', '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `child-protection-parents-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  toast("Exported CSV backup!");
}

// ---------- Password Reset / Change ----------
async function handleChangePassword(e) {
  e.preventDefault();
  const newPassword = $("new-admin-pw").value;
  await ensureAuthToken();
  const resp = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:update?key=${encodeURIComponent(state.apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken: state.idToken, password: newPassword, returnSecureToken: true }),
  });
  const data = await resp.json();
  if (!resp.ok) {
    toast(`Error: ${data?.error?.message || "Could not update password"}`);
    return;
  }
  state.idToken = data.idToken;
  state.refreshToken = data.refreshToken;
  state.tokenExp = Date.now() + Number(data.expiresIn || 3600) * 1000;
  saveSession();
  e.target.reset();
  toast("Admin password updated! ✅");
}

async function handleForgotPassword() {
  const email = $("login-email").value.trim();
  const apiKey = $("cfg-api-key").value.trim();
  if (!email || !apiKey) {
    toast("Enter API Key and Admin Email first.");
    return;
  }
  const resp = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ requestType: "PASSWORD_RESET", email }),
  });
  toast(resp.ok ? "Password reset email sent!" : "Failed to send reset email.");
}

// ---------- Boot ----------
function init() {
  startClock();
  $("cfg-db-url").value = state.dbUrl;
  $("cfg-api-key").value = state.apiKey;
  if (!state.apiKey) {
    $("conn-settings").open = true;
  }

  $("login-form").addEventListener("submit", handleLogin);
  $("forgot-pw-btn").addEventListener("click", handleForgotPassword);
  $("logout-btn").addEventListener("click", () => {
    clearSession();
    location.reload();
  });
  $("global-refresh-btn").addEventListener("click", async () => {
    await Promise.all([loadConfig(), loadParentsShallow()]);
    toast("Refreshed!");
  });

  // Tabs
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((t) => t.classList.remove("active"));
      btn.classList.add("active");
      const tab = btn.dataset.tab;
      $(`tab-${tab}`).classList.add("active");
      $("page-title").textContent = btn.textContent.replace(/\d+$/, "").trim();
    });
  });

  // Filters & search
  document.querySelectorAll(".filter-pills .pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      document.querySelectorAll(".filter-pills .pill").forEach((x) => x.classList.remove("active"));
      pill.classList.add("active");
      state.filter = pill.dataset.filter;
      renderParentsList();
    });
  });
  $("search-input").addEventListener("input", (e) => {
    state.search = e.target.value;
    renderParentsList();
  });

  // Modals
  $("open-add-parent-btn").addEventListener("click", () => $("add-parent-modal").classList.remove("hidden"));
  document.querySelectorAll("[data-close]").forEach((btn) =>
    btn.addEventListener("click", () => $(btn.dataset.close).classList.add("hidden"))
  );
  $("add-parent-form").addEventListener("submit", handleAddParent);
  $("export-csv-btn").addEventListener("click", exportCsv);
  $("scan-requests-btn").addEventListener("click", scanRemovalRequests);

  // Config & Live preview
  $("config-form").addEventListener("submit", saveConfig);
  ["cfg-notice", "cfg-bank", "cfg-support", "cfg-pricing"].forEach((id) =>
    $(id).addEventListener("input", updateConfigPreview)
  );

  // Security
  $("change-pw-form").addEventListener("submit", handleChangePassword);
  $("clear-saved-key-btn").addEventListener("click", () => {
    localStorage.removeItem("fg_admin_api_key");
    toast("Saved browser API Key cleared.");
  });

  // Resume valid session automatically
  if (state.idToken && state.apiKey && state.uid) {
    ensureAuthToken().then((ok) => {
      if (ok) enterApp();
    });
  }
}

init();
