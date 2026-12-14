
const LS_URL = "expresso_mfg_sheet_url";
const LS_LOTS = "expresso_mfg_lots";
const LS_CONTACTS = "expresso_mfg_contacts";
const LS_WORK = "expresso_mfg_work_entries";
const LS_PAYMENTS = "expresso_mfg_payments";
const LS_USER = "expresso_mfg_user";
const ADMIN_PHONES = ["9574472626", "8200881919"];
const ADMIN_PIN = "expresso123";
const ADMIN_WA_PHONE = "9574472626";
let currentUser = JSON.parse(localStorage.getItem(LS_USER) || "null");
let waQueueItems = [];

function normalizePhone10(p) {
  const d = (p || "").replace(/\D/g, "");
  return d.length >= 10 ? d.slice(-10) : d;
}

function isAdminUser() {
  return Boolean(currentUser && currentUser.isAdmin);
}

function showLoginOverlay() {
  document.getElementById("loginPhoneInput").value = "";
  document.getElementById("loginPinInput").value = "";
  document.getElementById("loginRegName").value = "";
  document.getElementById("loginPinWrap").style.display = "none";
  document.getElementById("loginRegisterWrap").style.display = "none";
  document.getElementById("loginErrMsg").style.display = "none";
  document.getElementById("loginOverlay").classList.add("open");
}

function onLoginPhoneInput() {
  const p10 = normalizePhone10(document.getElementById("loginPhoneInput").value);
  const isAdm = ADMIN_PHONES.includes(p10);
  document.getElementById("loginPinWrap").style.display = isAdm ? "block" : "none";
  document.getElementById("loginRegisterWrap").style.display = "none";
  document.getElementById("loginErrMsg").style.display = "none";
}

async function submitUserLogin() {
  const p10 = normalizePhone10(document.getElementById("loginPhoneInput").value);
  const errEl = document.getElementById("loginErrMsg");
  errEl.style.display = "none";
  if (p10.length !== 10) {
    errEl.textContent = "10 digit ka sahi mobile number daalein.";
    errEl.style.display = "block";
    return;
  }

  if (ADMIN_PHONES.includes(p10)) {
    const pin = document.getElementById("loginPinInput").value.trim();
    if (pin !== ADMIN_PIN) {
      errEl.textContent = "Galat Admin PIN. Sahi PIN daalein.";
      errEl.style.display = "block";
      return;
    }
    currentUser = { phone: p10, name: "SANJAY KUKREJA", role: "ADMIN", isAdmin: true };
    localStorage.setItem(LS_USER, JSON.stringify(currentUser));
    document.getElementById("loginOverlay").classList.remove("open");
    applyRolePermissions();
    renderLots();
    toast("Admin login successful!");
    return;
  }

  const matched = contacts.find(c => normalizePhone10(c.phone) === p10);
  if (matched) {
    currentUser = { phone: p10, name: matched.name, role: matched.role, isAdmin: false };
    localStorage.setItem(LS_USER, JSON.stringify(currentUser));
    document.getElementById("loginOverlay").classList.remove("open");
    applyRolePermissions();
    renderLots();
    toast("Welcome " + matched.name + " (" + matched.role + ")");
    return;
  }

  const regWrap = document.getElementById("loginRegisterWrap");
  if (regWrap.style.display === "none") {
    regWrap.style.display = "block";
    errEl.textContent = "Aapka number list me nahi hai. Naam aur Kaam select karke dubara Login dabayein.";
    errEl.style.display = "block";
    return;
  }

  const regName = document.getElementById("loginRegName").value.trim().toUpperCase();
  const regRole = document.getElementById("loginRegRole").value;
  if (!regName) {
    errEl.textContent = "Apna Naam likhein.";
    errEl.style.display = "block";
    return;
  }

  const newContact = { id: "c_" + Date.now(), role: regRole, name: regName, phone: p10 };
  contacts.push(newContact);
  saveLocal();
  if (sheetUrl) {
    try { await apiCall({ action: "saveContact", contact: newContact }); } catch (e) {}
  }
  currentUser = { phone: p10, name: regName, role: regRole, isAdmin: false };
  localStorage.setItem(LS_USER, JSON.stringify(currentUser));
  document.getElementById("loginOverlay").classList.remove("open");
  applyRolePermissions();
  renderLots();
  toast("Registered & Logged in as " + regName);
}

function logoutUser() {
  localStorage.removeItem(LS_USER);
  currentUser = null;
  document.getElementById("userBar").style.display = "none";
  showLoginOverlay();
}

function applyRolePermissions() {
  if (!currentUser) {
    showLoginOverlay();
    return;
  }
  document.getElementById("userBar").style.display = "flex";
  document.getElementById("headerUserName").textContent = currentUser.name;
  const roleChip = document.getElementById("headerUserRole");
  roleChip.textContent = currentUser.isAdmin ? "ADMIN" : currentUser.role;
  roleChip.className = "role-chip" + (currentUser.isAdmin ? " admin" : "");

  const fab = document.querySelector(".fab");
  const navContacts = document.getElementById("navContacts");
  const navSheet = document.getElementById("navSheet");

  if (currentUser.isAdmin) {
    fab.style.display = "block";
    navContacts.style.display = "flex";
    navSheet.style.display = "flex";
    activeStage = "ALL";
  } else {
    navContacts.style.display = "none";
    navSheet.style.display = "none";
    switchTab("lots");
    fab.style.display = currentUser.role === "CUTTING" ? "block" : "none";
    if (currentUser.role === "CUTTING") activeStage = "ALL";
    else activeStage = currentUser.role;
  }
}

function openWaQueue(title, items) {
  waQueueItems = items.map((it, idx) => ({ ...it, idx, sent: false }));
  document.getElementById("waQueueTitle").textContent = title || "2 WhatsApp Messages Bhejein";
  renderWaQueue();
  document.getElementById("waQueueModal").classList.add("open");
}

function renderWaQueue() {
  document.getElementById("waQueueList").innerHTML = waQueueItems.map((it, i) => `
    <div class="wa-q-card ${it.sent ? 'sent' : ''}">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <div style="font-size:13px;font-weight:700;">${i + 1}. ${it.label}</div>
        <span style="font-size:11px;color:${it.sent ? '#86efac' : 'var(--muted)'};">${it.sent ? '✓ Opened' : (it.phone || 'Select in WA')}</span>
      </div>
      <div class="wa-q-preview">${it.text.replace(/</g, '&lt;')}</div>
      <button class="btn ${it.sent ? 'btn-ghost' : 'btn-wa'}" style="width:100%;" onclick="sendWaQueueItem(${i})">
        ${it.sent ? '✓ Dubara Bhejein (WhatsApp)' : 'WhatsApp Bhejein → ' + it.shortName}
      </button>
    </div>
  `).join("");
}

function sendWaQueueItem(idx) {
  const it = waQueueItems[idx];
  if (!it) return;
  it.sent = true;
  renderWaQueue();
  openWhatsApp(it.phone, it.text);
}

const DEFAULT_SHEET_URL = "https://script.google.com/macros/s/AKfycbxX5xTtE1hY_PmbwLCiRhPDQnianjKI-_F-c1H-k0p0Jx0B9oNPmmgPakFdK0Hjz7Q/exec";
let sheetUrl = localStorage.getItem(LS_URL) || DEFAULT_SHEET_URL;
let activeStage = "ALL";
let activeRole = "ALL";
let currentStageLot = null;
let currentTargetStage = null;
let quickAddTarget = null;

const DEFAULT_LOTS = [
  {
    row: 2, fabric: "SARTIN", cuttingBy: "DHRUV BHAI", item: "CARGO", mtr: "506", average: "2.53",
    date: "29/11/26", lotNo: "#83", pcs: "200", extra: "", totalPcs: "200", dNo: "6773",
    jobber: "DHRUV BHAI", sizeRatio: "3,4,5,6XL", gajBatton: "", washer: "", pressPacking: "",
    deliveryDate: "", shortPcs: "", chalan: ""
  },
  {
    row: 3, fabric: "SARTIN", cuttingBy: "DHRUV BHAI", item: "CAPRY", mtr: "1/2", average: "213.07",
    date: "29/11/26", lotNo: "#84", pcs: "216", extra: "", totalPcs: "216", dNo: "6013",
    jobber: "DHRUV BHAI", sizeRatio: "L TO 3XL", gajBatton: "", washer: "", pressPacking: "",
    deliveryDate: "", shortPcs: "", chalan: ""
  }
];

const DEFAULT_CONTACTS = [
  { id: "c_1", role: "JOBBER", name: "DHRUV BHAI", phone: "" }
];

let lots = JSON.parse(localStorage.getItem(LS_LOTS) || "null") || DEFAULT_LOTS;
let contacts = JSON.parse(localStorage.getItem(LS_CONTACTS) || "null") || DEFAULT_CONTACTS;
let workEntries = JSON.parse(localStorage.getItem(LS_WORK) || "[]");
let payments = JSON.parse(localStorage.getItem(LS_PAYMENTS) || "[]");
let activeLedgerKarigar = "ALL";

function saveLocal() {
  localStorage.setItem(LS_LOTS, JSON.stringify(lots));
  localStorage.setItem(LS_CONTACTS, JSON.stringify(contacts));
  localStorage.setItem(LS_WORK, JSON.stringify(workEntries));
  localStorage.setItem(LS_PAYMENTS, JSON.stringify(payments));
}

function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.style.display = "block";
  clearTimeout(window._tTimer);
  window._tTimer = setTimeout(() => el.style.display = "none", 2600);
}

function todayStr() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2,"0");
  const mm = String(d.getMonth()+1).padStart(2,"0");
  const yy = String(d.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
}

function getLotStage(l) {
  if ((l.deliveryDate || "").trim() || (l.chalan || "").trim()) return "DELIVERED";
  if ((l.pressPacking || "").trim()) return "PRESS PACKING";
  if ((l.washer || "").trim()) return "WASHER";
  if ((l.gajBatton || "").trim()) return "GAJ BATTON";
  return "JOBBER";
}

function switchTab(tab) {
  document.getElementById("viewLots").style.display = tab === "lots" ? "block" : "none";
  document.getElementById("viewContacts").style.display = tab === "contacts" ? "block" : "none";
  document.getElementById("viewLedger").style.display = tab === "ledger" ? "block" : "none";
  document.getElementById("viewSheet").style.display = tab === "sheet" ? "block" : "none";
  document.getElementById("searchBarWrap").style.display = tab === "lots" ? "block" : "none";

  document.getElementById("navLots").classList.toggle("active", tab === "lots");
  document.getElementById("navContacts").classList.toggle("active", tab === "contacts");
  document.getElementById("navLedger").classList.toggle("active", tab === "ledger");
  document.getElementById("navSheet").classList.toggle("active", tab === "sheet");

  if (tab === "contacts") renderContacts();
  if (tab === "ledger") renderLedger();
  if (tab === "sheet") {
    document.getElementById("sheetUrlInput").value = sheetUrl;
    updateSyncUI();
  }
}

function updateSyncUI() {
  const pill = document.getElementById("syncPill");
  const txt = document.getElementById("syncText");
  const msg = document.getElementById("sheetStatusMsg");
  if (sheetUrl) {
    pill.classList.add("live");
    txt.textContent = "Sheet Live";
    if (msg) msg.textContent = "Connected to Google Sheet";
  } else {
    pill.classList.remove("live");
    txt.textContent = "Local Mode";
    if (msg) msg.textContent = "Abhi Local Mode me chal raha hai. Upar URL paste karke live karein.";
  }
}

async function apiCall(payload) {
  if (!sheetUrl) return null;
  const res = await fetch(sheetUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || "Sync failed");
  return data;
}

async function syncNow(silent) {
  if (!sheetUrl) {
    if (!silent) {
      switchTab("sheet");
      toast("Pehle Google Sheet URL set karein");
    }
    return;
  }
  if (!silent) document.getElementById("syncText").textContent = "Syncing...";
  try {
    const res = await fetch(sheetUrl + (sheetUrl.includes("?") ? "&" : "?") + "action=list&_t=" + Date.now());
    const data = await res.json();
    if (data.ok) {
      if (Array.isArray(data.lots)) lots = data.lots;
      if (Array.isArray(data.contacts) && data.contacts.length > 0) contacts = data.contacts;
      if (Array.isArray(data.workEntries)) workEntries = data.workEntries;
      if (Array.isArray(data.payments)) payments = data.payments;
      saveLocal();
      renderLots();
      renderContacts();
      if (document.getElementById("viewLedger").style.display !== "none") renderLedger();
      if (!silent) toast("Google Sheet synced!");
    } else {
      if (!silent) toast("Error: " + (data.error || "Failed"));
    }
  } catch (e) {
    if (!silent) toast("Sync failed, check URL");
  }
  updateSyncUI();
}

function saveSheetUrl() {
  const val = document.getElementById("sheetUrlInput").value.trim();
  sheetUrl = val;
  localStorage.setItem(LS_URL, val);
  updateSyncUI();
  if (val) syncNow();
  else toast("Local mode enabled");
}

function copyAppsScript() {
  const code = document.getElementById("appsScriptSource").textContent;
  navigator.clipboard.writeText(code).then(() => {
    toast("Apps Script code copied!");
  }).catch(() => {
    toast("Copy failed, please select manually");
  });
}

function normName(s) {
  return (s || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function getVisibleLotsForUser() {
  if (!currentUser) return [];
  if (isAdminUser()) return lots;
  const uName = normName(currentUser.name);
  const uRole = (currentUser.role || "").toUpperCase();
  return lots.filter(l => {
    if (uRole === "JOBBER") return normName(l.jobber) === uName;
    if (uRole === "GAJ BATTON") return normName(l.gajBatton) === uName;
    if (uRole === "WASHER") return normName(l.washer) === uName;
    if (uRole === "PRESS PACKING") return normName(l.pressPacking) === uName;
    if (uRole === "CUTTING") return normName(l.cuttingBy) === uName;
    return false;
  });
}

function renderLots() {
  const q = (document.getElementById("searchInput").value || "").trim().toLowerCase();
  const visibleLots = getVisibleLotsForUser();
  const counts = { ALL: visibleLots.length, JOBBER: 0, "GAJ BATTON": 0, WASHER: 0, "PRESS PACKING": 0, DELIVERED: 0 };
  visibleLots.forEach(l => {
    const st = getLotStage(l);
    if (counts[st] !== undefined) counts[st]++;
  });

  const tabs = [
    ["ALL", "All"],
    ["JOBBER", "Jobber"],
    ["GAJ BATTON", "Gaj Batton"],
    ["WASHER", "Washer"],
    ["PRESS PACKING", "Press Pack"],
    ["DELIVERED", "Delivered"]
  ];
  document.getElementById("stageTabs").innerHTML = tabs.map(([k, lbl]) => `
    <button class="stab ${activeStage===k?'active':''}" onclick="activeStage='${k}';renderLots()">
      ${lbl} <span class="cnt">${counts[k]}</span>
    </button>
  `).join("");

  const filtered = visibleLots.filter(l => {
    const st = getLotStage(l);
    if (activeStage !== "ALL" && st !== activeStage) return false;
    if (!q) return true;
    return [l.lotNo, l.dNo, l.fabric, l.item, l.jobber, l.gajBatton, l.washer, l.pressPacking]
      .some(v => (v || "").toLowerCase().includes(q));
  });

  const statsLabel = isAdminUser() ? "Total Lots" : "My Lots";
  document.getElementById("subStats").textContent = `${visibleLots.length} ${statsLabel} | ${counts.DELIVERED} Delivered`;

  if (!filtered.length) {
    const emptyMsg = (isAdminUser() || (currentUser && currentUser.role === "CUTTING"))
      ? "Koi lot nahi mila. Naya cutting add karne ke liye + New Cutting dabayein."
      : "Aapke naam ka koi lot abhi nahi mila.";
    document.getElementById("lotsList").innerHTML = `<div class="empty">${emptyMsg}</div>`;
    return;
  }

  document.getElementById("lotsList").innerHTML = filtered.map((l, idx) => {
    const st = getLotStage(l);
    const badgeCls = st === "JOBBER" ? "st-jobber" : st === "GAJ BATTON" ? "st-gaj" : st === "WASHER" ? "st-washer" : st === "PRESS PACKING" ? "st-press" : "st-done";
    const lotKey = l.row || idx;
    let nextBtn = "";
    if (st === "JOBBER") nextBtn = `<button class="btn btn-primary" onclick="openStageModal('${lotKey}','GAJ BATTON')">Jobber Done &rarr; Gaj Batton</button>`;
    else if (st === "GAJ BATTON") nextBtn = `<button class="btn btn-primary" onclick="openStageModal('${lotKey}','WASHER')">Gaj Ready &rarr; Washer</button>`;
    else if (st === "WASHER") nextBtn = `<button class="btn btn-primary" onclick="openStageModal('${lotKey}','PRESS PACKING')">Washer OK &rarr; Press Pack</button>`;
    else if (st === "PRESS PACKING") nextBtn = `<button class="btn btn-primary" onclick="openStageModal('${lotKey}','DELIVERED')">Mark Delivered</button>`;

    return `
      <div class="lot-card">
        <div class="lot-top">
          <div>
            <div class="lot-title">${l.lotNo || '-'} &bull; ${l.fabric} ${l.item}</div>
            <div class="lot-sub">D.No: <b>${l.dNo || '-'}</b> &bull; Date: ${l.date || '-'}</div>
          </div>
          <span class="stage-badge ${badgeCls}">${st}</span>
        </div>

        <div class="grid-info">
          <div><div class="gi-lbl">Total Pcs</div><div class="gi-val">${l.totalPcs || l.pcs || '0'}</div></div>
          <div><div class="gi-lbl">Size Ratio</div><div class="gi-val">${l.sizeRatio || '-'}</div></div>
          <div><div class="gi-lbl">${l.rate ? 'Rate' : 'Mtr / Avg'}</div><div class="gi-val">${l.rate ? '₹'+l.rate+'/pc' : (l.mtr || '-')+' ('+(l.average || '-')+')'}</div></div>
        </div>

        <div class="flow-strip">
          <span class="flow-chip ${l.jobber?'done':''}">Jobber: ${l.jobber || '-'}</span>
          <span class="flow-chip ${l.gajBatton?'done':''}">Gaj: ${l.gajBatton || '-'}</span>
          <span class="flow-chip ${l.washer?'done':''}">Wash: ${l.washer || '-'}</span>
          <span class="flow-chip ${l.pressPacking?'done':''}">Press: ${l.pressPacking || '-'}</span>
          ${l.chalan ? `<span class="flow-chip done">Chalan: ${l.chalan} (Short: ${l.shortPcs||0})</span>` : ''}
        </div>

        <div class="lot-actions">
          ${nextBtn}
          <button class="btn btn-wa" style="flex:0 0 auto;padding:10px 13px;" title="Send WhatsApp" onclick="resendStageWA('${lotKey}')">WA</button>
          <button class="btn btn-ghost" style="flex:0 0 auto;padding:10px 12px;" onclick="openWorkEntryModal('${lotKey}')">Rate &amp; Qty</button>
          ${(isAdminUser() || (currentUser && currentUser.role === "CUTTING" && st === "JOBBER")) ? `<button class="btn btn-ghost" style="flex:0 0 auto;padding:10px 12px;" onclick="editLot('${lotKey}')">Edit</button>` : ''}
        </div>
      </div>
    `;
  }).join("");
}

function findLot(lotKey) {
  return lots.find((l, i) => String(l.row || i) === String(lotKey));
}

function findPhone(name, role) {
  if (!name) return "";
  const n = name.trim().toLowerCase();
  let c = contacts.find(x => x.name.trim().toLowerCase() === n && (!role || x.role === role));
  if (!c) c = contacts.find(x => x.name.trim().toLowerCase() === n);
  return c ? c.phone : "";
}

function openWhatsApp(phone, text) {
  let digits = (phone || "").replace(/\D/g, "");
  if (digits.length === 10) digits = "91" + digits;
  const url = digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(url, "_blank");
}

function buildStageMessage(l, stage, forAdmin) {
  const lines = [
    `*EXPRESSO CLOTHING - ${stage}*`,
    `Date: ${l.date || todayStr()}`,
    `Lot No: ${l.lotNo || '-'}`,
    `D.No: ${l.dNo || '-'}`,
    `Fabric: ${l.fabric || '-'}`,
    `Item: ${l.item || '-'}`,
    `Total Pcs: ${l.totalPcs || l.pcs || '0'} Pcs`,
    `Size Ratio: ${l.sizeRatio || '-'}`
  ];
  if (forAdmin && l.rate) lines.push(`Rate: ₹${l.rate}/pc`);
  if (forAdmin && l.cuttingBy) lines.push(`Cutting By: ${l.cuttingBy}`);
  if (stage === "JOBBER" || stage === "CUTTING") lines.push(`Jobber: ${l.jobber}`);
  if (stage === "GAJ BATTON") lines.push(`Jobber Ready: ${l.jobber}\nGaj Batton: ${l.gajBatton}`);
  if (stage === "WASHER") lines.push(`Washer: ${l.washer}`);
  if (stage === "PRESS PACKING") lines.push(`Press Packing: ${l.pressPacking}`);
  return lines.join("\n");
}

function resendStageWA(lotKey) {
  const l = findLot(lotKey);
  if (!l) return;
  const st = getLotStage(l);
  const workerName = st === "JOBBER" ? l.jobber : st === "GAJ BATTON" ? l.gajBatton : st === "WASHER" ? l.washer : l.pressPacking;
  const phone = findPhone(workerName, st);
  openWhatsApp(phone, buildStageMessage(l, st));
}

function populateWorkerSelect(selectId, role, selectedVal) {
  const sel = document.getElementById(selectId);
  const filtered = contacts.filter(c => c.role === role);
  sel.innerHTML = `<option value="">-- Select ${role} --</option>` +
    filtered.map(c => `<option value="${c.name}" ${c.name===selectedVal?'selected':''}>${c.name}${c.phone?' ('+c.phone+')':''}</option>`).join("");
}

function setVal(id, v) { document.getElementById(id).value = v; }

function calcLive() {
  const mtr = parseFloat(document.getElementById("fMtr").value) || 0;
  const pcs = parseInt(document.getElementById("fPcs").value) || 0;
  const extra = parseInt(document.getElementById("fExtra").value) || 0;
  const rate = parseFloat(document.getElementById("fRate").value) || 0;
  const total = pcs + extra;
  const avg = pcs > 0 ? (mtr / pcs).toFixed(2) : "0.00";
  let txt = `Average: ${avg} | Total Pcs: ${total}`;
  if (rate > 0) txt += ` | Rate: ₹${rate}/pc`;
  document.getElementById("liveCalcText").textContent = txt;
}

function onJobberSelectChange() {
  const v = document.getElementById("fJobberSelect").value;
  if (v) document.getElementById("fJobber").value = v;
}

function openNewLotModal() {
  document.getElementById("lotModalTitle").textContent = "New Cutting Entry";
  document.getElementById("editRowNum").value = "";
  document.getElementById("fDate").value = todayStr();
  document.getElementById("fLotNo").value = "";
  document.getElementById("fDNo").value = "";
  document.getElementById("fCuttingBy").value = (currentUser && currentUser.role === "CUTTING") ? currentUser.name : "";
  document.getElementById("fFabric").value = "";
  document.getElementById("fItem").value = "";
  document.getElementById("fMtr").value = "";
  document.getElementById("fPcs").value = "";
  document.getElementById("fExtra").value = "";
  document.getElementById("fRate").value = "";
  document.getElementById("fSizeRatio").value = "";
  document.getElementById("fJobber").value = "";
  populateWorkerSelect("fJobberSelect", "JOBBER", "");
  calcLive();
  document.getElementById("lotModal").classList.add("open");
}

function editLot(lotKey) {
  const l = findLot(lotKey);
  if (!l) return;
  document.getElementById("lotModalTitle").textContent = "Edit Lot " + (l.lotNo || "");
  document.getElementById("editRowNum").value = lotKey;
  document.getElementById("fDate").value = l.date || "";
  document.getElementById("fLotNo").value = l.lotNo || "";
  document.getElementById("fDNo").value = l.dNo || "";
  document.getElementById("fCuttingBy").value = l.cuttingBy || "";
  document.getElementById("fFabric").value = l.fabric || "";
  document.getElementById("fItem").value = l.item || "";
  document.getElementById("fMtr").value = l.mtr || "";
  document.getElementById("fPcs").value = l.pcs || "";
  document.getElementById("fExtra").value = l.extra || "";
  document.getElementById("fRate").value = l.rate || "";
  document.getElementById("fSizeRatio").value = l.sizeRatio || "";
  document.getElementById("fJobber").value = l.jobber || "";
  populateWorkerSelect("fJobberSelect", "JOBBER", l.jobber || "");
  calcLive();
  document.getElementById("lotModal").classList.add("open");
}

async function saveLot(sendWa) {
  const editKey = document.getElementById("editRowNum").value;
  const pcs = parseInt(document.getElementById("fPcs").value) || 0;
  const extra = parseInt(document.getElementById("fExtra").value) || 0;
  const mtr = parseFloat(document.getElementById("fMtr").value) || 0;
  const lotObj = {
    date: document.getElementById("fDate").value.trim() || todayStr(),
    lotNo: document.getElementById("fLotNo").value.trim(),
    dNo: document.getElementById("fDNo").value.trim(),
    cuttingBy: document.getElementById("fCuttingBy").value.trim().toUpperCase(),
    fabric: document.getElementById("fFabric").value.trim().toUpperCase(),
    item: document.getElementById("fItem").value.trim().toUpperCase(),
    mtr: document.getElementById("fMtr").value.trim(),
    average: pcs > 0 ? (mtr / pcs).toFixed(2) : "0",
    pcs: String(pcs),
    extra: extra ? String(extra) : "",
    totalPcs: String(pcs + extra),
    rate: document.getElementById("fRate").value.trim(),
    sizeRatio: document.getElementById("fSizeRatio").value.trim().toUpperCase(),
    jobber: document.getElementById("fJobber").value.trim().toUpperCase()
  };

  if (!lotObj.fabric || !lotObj.item || !lotObj.jobber) {
    toast("Fabric, Item aur Jobber zaroori hai");
    return;
  }

  closeModal("lotModal");

  if (editKey) {
    const existing = findLot(editKey);
    Object.assign(existing, lotObj);
    saveLocal();
    renderLots();
    if (sheetUrl && existing.row) {
      try {
        const data = await apiCall({ action: "update", row: existing.row, updates: lotObj });
        if (data && data.lots) { lots = data.lots; saveLocal(); renderLots(); }
      } catch (e) { toast("Sheet update failed"); }
    }
    toast("Lot updated!");
  } else {
    lotObj.row = Date.now();
    lots.unshift(lotObj);
    saveLocal();
    renderLots();
    if (sheetUrl) {
      try {
        const data = await apiCall({ action: "add", lot: lotObj });
        if (data && data.lots) { lots = data.lots; saveLocal(); renderLots(); }
      } catch (e) { toast("Saved locally; Sheet sync error"); }
    }
    toast("New cutting saved!");
  }

  if (sendWa) {
    const jobberPhone = findPhone(lotObj.jobber, "JOBBER");
    openWaQueue("Cutting Entry: 2 WhatsApp Bhejein", [
      {
        label: "Admin (Sanjay Kukreja)",
        shortName: "Sanjay",
        phone: ADMIN_WA_PHONE,
        text: buildStageMessage(lotObj, "CUTTING", true)
      },
      {
        label: "Jobber (" + lotObj.jobber + ")",
        shortName: lotObj.jobber,
        phone: jobberPhone,
        text: buildStageMessage(lotObj, "JOBBER", false)
      }
    ]);
  }
}

function openStageModal(lotKey, targetStage) {
  const l = findLot(lotKey);
  if (!l) return;
  currentStageLot = l;
  currentTargetStage = targetStage;

  document.getElementById("stageLotSummary").innerHTML =
    `<b>${l.lotNo}</b> &bull; ${l.fabric} ${l.item} &bull; D.No: ${l.dNo} &bull; <b>${l.totalPcs || l.pcs} pcs</b> (${l.sizeRatio})`;

  const isDel = targetStage === "DELIVERED";
  document.getElementById("stagePickerWrap").style.display = isDel ? "none" : "block";
  document.getElementById("deliveryFieldsWrap").style.display = isDel ? "block" : "none";
  document.getElementById("stageSaveWaBtn").style.display = isDel ? "none" : "inline-flex";

  if (!isDel) {
    document.getElementById("stageModalTitle").textContent = "Send to " + targetStage;
    document.getElementById("stagePickerLabel").textContent = "Select " + targetStage + " Worker";
    populateWorkerSelect("stageWorkerSelect", targetStage, "");
    document.getElementById("stageWorkerName").value = "";
    document.getElementById("stageQuickAddBtn").onclick = () => quickAddContact(targetStage, "stageWorkerSelect", "stageWorkerName");
  } else {
    document.getElementById("stageModalTitle").textContent = "Mark Delivered";
    document.getElementById("fDelDate").value = todayStr();
    document.getElementById("fShortPcs").value = "0";
    document.getElementById("fChalan").value = "";
  }
  document.getElementById("stageModal").classList.add("open");
}

async function confirmStageMove(sendWa) {
  if (!currentStageLot) return;
  const updates = {};
  if (currentTargetStage === "DELIVERED") {
    updates.deliveryDate = document.getElementById("fDelDate").value.trim() || todayStr();
    updates.shortPcs = document.getElementById("fShortPcs").value.trim() || "0";
    updates.chalan = document.getElementById("fChalan").value.trim();
  } else {
    const wName = document.getElementById("stageWorkerName").value.trim().toUpperCase();
    if (!wName) { toast("Worker ka naam select ya type karein"); return; }
    if (currentTargetStage === "GAJ BATTON") updates.gajBatton = wName;
    if (currentTargetStage === "WASHER") updates.washer = wName;
    if (currentTargetStage === "PRESS PACKING") updates.pressPacking = wName;
  }

  Object.assign(currentStageLot, updates);
  saveLocal();
  closeModal("stageModal");
  renderLots();

  if (sheetUrl && currentStageLot.row) {
    try {
      const data = await apiCall({ action: "update", row: currentStageLot.row, updates });
      if (data && data.lots) { lots = data.lots; saveLocal(); renderLots(); }
    } catch (e) { toast("Saved locally; Sheet sync error"); }
  }
  toast("Stage updated!");

  if (sendWa && currentTargetStage !== "DELIVERED") {
    const wName = updates.gajBatton || updates.washer || updates.pressPacking;
    const phone = findPhone(wName, currentTargetStage);
    openWaQueue(currentTargetStage + ": 2 WhatsApp Bhejein", [
      {
        label: "Admin (Sanjay Kukreja)",
        shortName: "Sanjay",
        phone: ADMIN_WA_PHONE,
        text: buildStageMessage(currentStageLot, currentTargetStage, true)
      },
      {
        label: currentTargetStage + " (" + wName + ")",
        shortName: wName,
        phone: phone,
        text: buildStageMessage(currentStageLot, currentTargetStage, false)
      }
    ]);
  }
}

function renderContacts() {
  const roles = ["ALL", "JOBBER", "GAJ BATTON", "WASHER", "PRESS PACKING", "CUTTING"];
  document.getElementById("roleTabs").innerHTML = roles.map(r => `
    <button class="stab ${activeRole===r?'active':''}" onclick="activeRole='${r}';renderContacts()">${r}</button>
  `).join("");

  const list = contacts.filter(c => activeRole === "ALL" || c.role === activeRole);
  if (!list.length) {
    document.getElementById("contactsList").innerHTML = `<div class="empty">Abhi koi number save nahi hai. Upar button se add karein.</div>`;
    return;
  }
  document.getElementById("contactsList").innerHTML = list.map(c => `
    <div class="contact-card">
      <div>
        <span class="role-tag">${c.role}</span>
        <div style="font-size:15px;font-weight:700;">${c.name}</div>
        <div style="font-size:13px;color:var(--muted);">${c.phone || 'No number'}</div>
      </div>
      <div style="display:flex;gap:6px;">
        <button class="btn btn-ghost" style="padding:8px 10px;" onclick="editContact('${c.id}')">Edit</button>
        <button class="btn btn-danger" style="padding:8px 10px;" onclick="delContact('${c.id}')">Del</button>
      </div>
    </div>
  `).join("");
}

function openContactModal(presetRole) {
  document.getElementById("contactModalTitle").textContent = "Add Karigar Number";
  document.getElementById("editContactId").value = "";
  document.getElementById("cRole").value = presetRole || "JOBBER";
  document.getElementById("cName").value = "";
  document.getElementById("cPhone").value = "";
  document.getElementById("contactModal").classList.add("open");
}

function quickAddContact(role, selectId, inputId) {
  quickAddTarget = { role, selectId, inputId };
  openContactModal(role);
}

function editContact(id) {
  const c = contacts.find(x => x.id === id);
  if (!c) return;
  document.getElementById("contactModalTitle").textContent = "Edit Karigar Number";
  document.getElementById("editContactId").value = c.id;
  document.getElementById("cRole").value = c.role;
  document.getElementById("cName").value = c.name;
  document.getElementById("cPhone").value = c.phone;
  document.getElementById("contactModal").classList.add("open");
}

async function saveContact() {
  const id = document.getElementById("editContactId").value || ("c_" + Date.now());
  const role = document.getElementById("cRole").value;
  const name = document.getElementById("cName").value.trim().toUpperCase();
  const phone = document.getElementById("cPhone").value.trim();
  if (!name || !phone) { toast("Name aur Number dono likhein"); return; }

  const idx = contacts.findIndex(x => x.id === id);
  const obj = { id, role, name, phone };
  if (idx >= 0) contacts[idx] = obj;
  else contacts.push(obj);

  saveLocal();
  closeModal("contactModal");
  renderContacts();

  if (quickAddTarget) {
    populateWorkerSelect(quickAddTarget.selectId, quickAddTarget.role, name);
    document.getElementById(quickAddTarget.inputId).value = name;
    quickAddTarget = null;
  }

  if (sheetUrl) {
    try {
      const data = await apiCall({ action: "saveContact", contact: obj });
      if (data && data.contacts) { contacts = data.contacts; saveLocal(); renderContacts(); }
    } catch (e) { toast("Saved locally; Sheet sync error"); }
  }
  toast("Number saved!");
}

async function delContact(id) {
  if (!confirm("Delete this karigar number?")) return;
  contacts = contacts.filter(x => x.id !== id);
  saveLocal();
  renderContacts();
  if (sheetUrl) {
    try { await apiCall({ action: "deleteContact", id }); } catch (e) {}
  }
  toast("Deleted");
}

function closeModal(id) { document.getElementById(id).classList.remove("open"); }

// Init
const sheetInp = document.getElementById("sheetUrlInput");
if (sheetInp && sheetUrl) sheetInp.value = sheetUrl;
updateSyncUI();
applyRolePermissions();
renderLots();
if (sheetUrl) syncNow(true);
setInterval(() => {
  if (sheetUrl && !document.querySelector(".modal-bg.open")) syncNow(true);
}, 15000);

