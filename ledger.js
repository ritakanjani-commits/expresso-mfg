// ==================== KARIGAR LEDGER & PAYMENTS ====================
function getAllKarigarNames() {
  const map = new Map();
  contacts.forEach(c => {
    const n = (c.name || "").trim().toUpperCase();
    if (n) map.set(n, { name: n, role: c.role || "KARIGAR" });
  });
  workEntries.forEach(w => {
    const n = (w.karigar || "").trim().toUpperCase();
    if (n && !map.has(n)) map.set(n, { name: n, role: "KARIGAR" });
  });
  payments.forEach(p => {
    const n = (p.karigar || "").trim().toUpperCase();
    if (n && !map.has(n)) map.set(n, { name: n, role: "KARIGAR" });
  });
  return Array.from(map.values());
}

function getKarigarSummary(karigarName) {
  const kNorm = normName(karigarName);
  const wList = workEntries.filter(w => normName(w.karigar) === kNorm);
  const pList = payments.filter(p => normName(p.karigar) === kNorm);
  const totalWork = wList.reduce((s, w) => s + (Number(w.amount) || (Number(w.pcs) * Number(w.rate)) || 0), 0);
  const totalPcs = wList.reduce((s, w) => s + (Number(w.pcs) || 0), 0);
  const totalPaid = pList.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  return { wList, pList, totalWork, totalPcs, totalPaid, balance: totalWork - totalPaid };
}

function fmtNum(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

function renderLedger() {
  const karigars = getAllKarigarNames();
  const isAdm = isAdminUser();
  const tabsEl = document.getElementById("ledgerKarigarTabs");
  const payBtn = document.getElementById("btnAddPaymentTop");

  if (payBtn) payBtn.style.display = isAdm ? "inline-flex" : "none";

  if (!isAdm && currentUser) {
    activeLedgerKarigar = currentUser.name.toUpperCase();
    tabsEl.innerHTML = `<button class="stab active">${currentUser.name} (${currentUser.role})</button>`;
    renderSingleKarigarSheet(currentUser.name.toUpperCase(), currentUser.role);
    return;
  }

  let tabsHtml = `<button class="stab ${activeLedgerKarigar === 'ALL' ? 'active' : ''}" onclick="activeLedgerKarigar='ALL';renderLedger()">ALL SUMMARY</button>`;
  tabsHtml += karigars.map(k => `
    <button class="stab ${normName(activeLedgerKarigar) === normName(k.name) ? 'active' : ''}" onclick="activeLedgerKarigar='${k.name.replace(/'/g, "\\'")}';renderLedger()">
      ${k.name}
    </button>
  `).join("");
  tabsEl.innerHTML = tabsHtml;

  if (activeLedgerKarigar === "ALL") {
    renderAllKarigarSummary(karigars);
  } else {
    const found = karigars.find(k => normName(k.name) === normName(activeLedgerKarigar));
    renderSingleKarigarSheet(activeLedgerKarigar, found ? found.role : "KARIGAR");
  }
}

function renderAllKarigarSummary(karigars) {
  const el = document.getElementById("ledgerContent");
  if (!karigars.length) {
    el.innerHTML = `<div class="empty">Abhi koi karigar nahi hai. Karigar Numbers ya Work Entry add karein.</div>`;
    return;
  }
  let grandWork = 0, grandPaid = 0;
  const cards = karigars.map(k => {
    const s = getKarigarSummary(k.name);
    grandWork += s.totalWork;
    grandPaid += s.totalPaid;
    const balCls = s.balance > 0 ? "bal-due" : "bal-clear";
    return `
      <div class="summary-card">
        <div class="summary-top">
          <div>
            <div style="font-size:15px;font-weight:800;">${k.name}</div>
            <div style="font-size:11px;color:var(--muted);">${k.role} &bull; ${s.totalPcs} Pcs</div>
          </div>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-wa" style="padding:7px 10px;font-size:12px;flex:0 0 auto;" onclick="openPaymentModal('${k.name.replace(/'/g, "\\'")}')">+ Paise Diye</button>
            <button class="btn btn-ghost" style="padding:7px 10px;font-size:12px;flex:0 0 auto;" onclick="activeLedgerKarigar='${k.name.replace(/'/g, "\\'")}';renderLedger()">Sheet &rarr;</button>
          </div>
        </div>
        <div class="summary-nums">
          <div><div style="color:var(--muted);font-size:10px;">KAAM (WORK)</div><div style="font-weight:700;">₹${fmtNum(s.totalWork)}</div></div>
          <div><div style="color:var(--muted);font-size:10px;">JAMA (PAID)</div><div style="font-weight:700;">₹${fmtNum(s.totalPaid)}</div></div>
          <div><div style="color:var(--muted);font-size:10px;">BAAKI (BAL)</div><div class="${balCls}" style="font-weight:800;">₹${fmtNum(s.balance)}</div></div>
        </div>
      </div>
    `;
  }).join("");

  const grandBal = grandWork - grandPaid;
  el.innerHTML = `
    <div class="summary-card" style="border-color:var(--accent);background:#0b1220;">
      <div class="summary-nums" style="background:transparent;padding:0;">
        <div><div style="color:var(--muted);font-size:10px;">TOTAL KAAM</div><div style="font-weight:800;font-size:15px;">₹${fmtNum(grandWork)}</div></div>
        <div><div style="color:var(--muted);font-size:10px;">TOTAL JAMA</div><div style="font-weight:800;font-size:15px;">₹${fmtNum(grandPaid)}</div></div>
        <div><div style="color:var(--muted);font-size:10px;">TOTAL BAAKI</div><div class="${grandBal > 0 ? 'bal-due' : 'bal-clear'}" style="font-weight:800;font-size:15px;">₹${fmtNum(grandBal)}</div></div>
      </div>
    </div>
    ${cards}
  `;
}

function renderSingleKarigarSheet(karigarName, role) {
  const s = getKarigarSummary(karigarName);
  const isAdm = isAdminUser();
  const el = document.getElementById("ledgerContent");

  const workRows = s.wList.length ? s.wList.map(w => `
    <tr>
      <td class="num" style="font-weight:700;">${fmtNum(w.amount || (w.pcs * w.rate))}</td>
      <td class="num">${w.pcs}</td>
      <td class="num">${fmtNum(w.rate)}</td>
      <td>
        <div style="font-weight:600;">${(w.item || '-').replace(/</g, '&lt;')}</div>
        <div style="font-size:10px;color:var(--muted);">${w.date || ''}</div>
      </td>
      ${isAdm ? `<td style="width:24px;padding:2px;"><button class="del-mini" onclick="deleteWorkEntry('${w.id}')" title="Delete">&times;</button></td>` : ''}
    </tr>
  `).join("") : `<tr><td colspan="${isAdm ? 5 : 4}" style="text-align:center;color:var(--muted);padding:16px;">Abhi koi kaam entry nahi hai</td></tr>`;

  const payRows = s.pList.length ? s.pList.map(p => `
    <tr>
      <td class="num" style="font-weight:700;">${fmtNum(p.amount)}</td>
      <td>
        <div>${(p.details || 'CASH').replace(/</g, '&lt;')}</div>
        <div style="font-size:10px;color:var(--muted);">${p.date || ''}</div>
      </td>
      ${isAdm ? `<td style="width:24px;padding:2px;"><button class="del-mini" onclick="deletePaymentEntry('${p.id}')" title="Delete">&times;</button></td>` : ''}
    </tr>
  `).join("") : `<tr><td colspan="${isAdm ? 3 : 2}" style="text-align:center;color:var(--muted);padding:16px;">Abhi koi jama entry nahi hai</td></tr>`;

  const balCls = s.balance > 0 ? "bal-due" : "bal-clear";

  el.innerHTML = `
    <div class="ledger-sheet">
      <div class="ledger-hdr">${karigarName} - ${role}</div>
      <div class="ledger-split">
        <div class="ledger-pane">
          <table class="ledger-tbl">
            <thead>
              <tr>
                <th class="num">AMOUNT</th>
                <th class="num">PCS</th>
                <th class="num">RATE</th>
                <th>ITEM - LOT NO.</th>
                ${isAdm ? '<th></th>' : ''}
              </tr>
            </thead>
            <tbody>${workRows}</tbody>
            <tfoot>
              <tr class="total-row">
                <td class="num">${fmtNum(s.totalWork)}</td>
                <td class="num">${s.totalPcs}</td>
                <td></td>
                <td>TOTAL</td>
                ${isAdm ? '<td></td>' : ''}
              </tr>
            </tfoot>
          </table>
        </div>
        <div class="ledger-pane">
          <table class="ledger-tbl">
            <thead>
              <tr>
                <th class="num">AMOUNT</th>
                <th>DETAILS</th>
                ${isAdm ? '<th></th>' : ''}
              </tr>
            </thead>
            <tbody>${payRows}</tbody>
            <tfoot>
              <tr class="total-row">
                <td class="num">${fmtNum(s.totalPaid)}</td>
                <td>TOTAL</td>
                ${isAdm ? '<td></td>' : ''}
              </tr>
            </tfoot>
          </table>
          <div class="ledger-bal-bar">
            <span style="color:var(--muted);font-size:12px;">BALANCE (BAAKI)</span>
            <span class="${balCls}">₹${fmtNum(s.balance)}</span>
          </div>
        </div>
      </div>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <button class="btn btn-wa" onclick="sendLedgerWhatsApp('${karigarName.replace(/'/g, "\\'")}')">WhatsApp Hisab Bhejein</button>
    </div>
  `;
}

function sendLedgerWhatsApp(karigarName) {
  const s = getKarigarSummary(karigarName);
  const phone = findPhone(karigarName);
  const lines = [
    `*EXPRESSO CLOTHING - HISAB (${karigarName})*`,
    `Total Pcs: ${s.totalPcs}`,
    `Total Kaam (Work): ₹${fmtNum(s.totalWork)}`,
    `Total Jama (Paid): ₹${fmtNum(s.totalPaid)}`,
    `*Baaki Balance: ₹${fmtNum(s.balance)}*`
  ];
  openWhatsApp(phone, lines.join("\n"));
}

function populateLedgerKarigarSelect(selectId, selectedVal) {
  const sel = document.getElementById(selectId);
  const list = getAllKarigarNames();
  sel.innerHTML = `<option value="">-- Select Karigar --</option>` +
    list.map(k => `<option value="${k.name}" ${normName(k.name) === normName(selectedVal) ? 'selected' : ''}>${k.name} (${k.role})</option>`).join("");
}

function onWorkKarigarSelect() {
  const v = document.getElementById("wKarigarSelect").value;
  if (v) document.getElementById("wKarigarName").value = v;
}

function onPayKarigarSelect() {
  const v = document.getElementById("pKarigarSelect").value;
  if (v) document.getElementById("pKarigarName").value = v;
}

function calcWorkLive() {
  const pcs = parseFloat(document.getElementById("wPcs").value) || 0;
  const rate = parseFloat(document.getElementById("wRate").value) || 0;
  document.getElementById("wLiveAmount").textContent = "₹" + fmtNum(pcs * rate);
}

function openWorkEntryModal(lotKey) {
  const l = lotKey !== undefined ? findLot(lotKey) : null;
  let defaultKarigar = "";
  if (currentUser && !currentUser.isAdmin) {
    defaultKarigar = currentUser.name.toUpperCase();
  } else if (l) {
    const st = getLotStage(l);
    defaultKarigar = (st === "JOBBER" ? l.jobber : st === "GAJ BATTON" ? l.gajBatton : st === "WASHER" ? l.washer : l.pressPacking) || l.jobber || "";
  } else if (activeLedgerKarigar && activeLedgerKarigar !== "ALL") {
    defaultKarigar = activeLedgerKarigar;
  }

  populateLedgerKarigarSelect("wKarigarSelect", defaultKarigar);
  document.getElementById("wKarigarName").value = defaultKarigar;
  document.getElementById("wLotNo").value = l ? (l.lotNo || "") : "";
  document.getElementById("wDNo").value = l ? (l.dNo || "") : "";
  document.getElementById("wItem").value = l ? `${l.fabric || ""} ${l.item || ""} - ${l.lotNo || ""}`.trim() : "";
  document.getElementById("wPcs").value = l ? (l.totalPcs || l.pcs || "") : "";
  document.getElementById("wRate").value = l ? (l.rate || "") : "";
  document.getElementById("wDate").value = todayStr();
  calcWorkLive();
  document.getElementById("workEntryModal").classList.add("open");
}

async function saveWorkEntry() {
  const karigar = document.getElementById("wKarigarName").value.trim().toUpperCase();
  const item = document.getElementById("wItem").value.trim().toUpperCase();
  const pcs = parseFloat(document.getElementById("wPcs").value) || 0;
  const rate = parseFloat(document.getElementById("wRate").value) || 0;
  const date = document.getElementById("wDate").value.trim() || todayStr();

  if (!karigar || !item || pcs <= 0 || rate <= 0) {
    toast("Karigar, Item, Qty aur Rate sabhi zaroori hain");
    return;
  }

  const entry = {
    id: "w_" + Date.now(),
    date,
    karigar,
    lotNo: document.getElementById("wLotNo").value.trim(),
    dNo: document.getElementById("wDNo").value.trim(),
    item,
    pcs,
    rate,
    amount: Math.round(pcs * rate * 100) / 100
  };

  workEntries.push(entry);
  saveLocal();
  closeModal("workEntryModal");
  if (document.getElementById("viewLedger").style.display !== "none") renderLedger();
  toast(`${karigar} ke ledger me ₹${fmtNum(entry.amount)} add ho gaya!`);

  if (sheetUrl) {
    try {
      const data = await apiCall({ action: "saveWorkEntry", entry });
      if (data && Array.isArray(data.workEntries)) {
        workEntries = data.workEntries;
        saveLocal();
        if (document.getElementById("viewLedger").style.display !== "none") renderLedger();
      }
    } catch (e) {}
  }
}

async function deleteWorkEntry(id) {
  if (!confirm("Is work entry ko delete karein?")) return;
  workEntries = workEntries.filter(w => w.id !== id);
  saveLocal();
  renderLedger();
  if (sheetUrl) {
    apiCall({ action: "deleteWorkEntry", id }).catch(() => {});
  }
  toast("Work entry deleted");
}

function openPaymentModal(presetKarigar) {
  const target = presetKarigar || (activeLedgerKarigar !== "ALL" ? activeLedgerKarigar : "");
  populateLedgerKarigarSelect("pKarigarSelect", target);
  document.getElementById("pKarigarName").value = target;
  document.getElementById("pAmount").value = "";
  document.getElementById("pDate").value = todayStr();
  document.getElementById("pDetails").value = target ? `CASH ${target}` : "CASH";
  document.getElementById("paymentModal").classList.add("open");
}

async function savePaymentEntry() {
  const karigar = document.getElementById("pKarigarName").value.trim().toUpperCase();
  const amount = parseFloat(document.getElementById("pAmount").value) || 0;
  const date = document.getElementById("pDate").value.trim() || todayStr();
  const details = document.getElementById("pDetails").value.trim().toUpperCase() || ("CASH " + date);

  if (!karigar || amount <= 0) {
    toast("Karigar aur Amount daalein");
    return;
  }

  const payment = {
    id: "p_" + Date.now(),
    date,
    karigar,
    amount: Math.round(amount * 100) / 100,
    details
  };

  payments.push(payment);
  saveLocal();
  closeModal("paymentModal");
  if (document.getElementById("viewLedger").style.display !== "none") renderLedger();
  toast(`₹${fmtNum(payment.amount)} ${karigar} ke account me jama ho gaye!`);

  if (sheetUrl) {
    try {
      const data = await apiCall({ action: "savePayment", payment });
      if (data && Array.isArray(data.payments)) {
        payments = data.payments;
        saveLocal();
        if (document.getElementById("viewLedger").style.display !== "none") renderLedger();
      }
    } catch (e) {}
  }
}

async function deletePaymentEntry(id) {
  if (!confirm("Is jama entry ko delete karein?")) return;
  payments = payments.filter(p => p.id !== id);
  saveLocal();
  renderLedger();
  if (sheetUrl) {
    apiCall({ action: "deletePayment", id }).catch(() => {});
  }
  toast("Payment entry deleted");
}