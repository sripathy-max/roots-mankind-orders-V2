/* global navigator, window, document, fetch, Option */

const API_URL = 'https://script.google.com/macros/s/AKfycbzpqkdXcJygqDgCR4KhZrqoOawq5eC4dj2ONHSubaF4mjGaWj5aXsEVut5ByDbLUZ3v/exec';

const HQ_FIELD_BY_DESIGNATION = {
  MR: 'HQ_Name',
  FLM: 'FLM_Name',
  SLM: 'SLM_Name'
};

let masterLists = {
  HQ_Name: [],
  FLM_Name: [],
  SLM_Name: []
};

let products = [];
let photoVerified = false;
let photoName = '';

const tabSessions = {
  dashboard: null,
  manager: null
};

// --- Helpers ---
function setStatus(el, message, type = 'muted') {
  if (!el) return;
  el.textContent = message;
  el.className = `status ${type}`;
}

function openModal(title, message, isError = false) {
  const modal = document.getElementById('submitModal');
  const card = document.getElementById('modalCard');
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalMessage').textContent = message;
  card.classList.toggle('error', Boolean(isError));
  modal.classList.remove('hidden');
}

function closeModal() {
  document.getElementById('submitModal').classList.add('hidden');
}

async function apiPost(payload) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    throw new Error(`Network error (${res.status})`);
  }
  return res.json();
}

function uniqueSorted(values) {
  return Array.from(
    new Set((values || []).map(v => String(v || '').trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));
}

// --- Tabs ---
function initTabs() {
  const tabs = document.querySelectorAll('.tab');
  const panels = document.querySelectorAll('.panel');

  tabs.forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      tabs.forEach(t => t.classList.toggle('active', t === btn));
      panels.forEach(p => p.classList.toggle('active', p.id === `panel-${target}`));
    });
  });
}

// --- Bootstrap (HQ_Master lists + Product Master) ---
async function loadBootstrap() {
  const hqSelect = document.getElementById('hqName');
  const formStatus = document.getElementById('formStatus');

  try {
    const url = `${API_URL}?action=bootstrap`;
    const res = await fetch(url);
    const data = await res.json();
    if (!data || !data.ok) {
      throw new Error((data && data.error) || 'Failed to load master data.');
    }

    const lists = data.hqLists || {};
    masterLists = {
      HQ_Name: uniqueSorted(lists.HQ_Name || data.hqs || []),
      FLM_Name: uniqueSorted(lists.FLM_Name || []),
      SLM_Name: uniqueSorted(lists.SLM_Name || lists.SLM_HQ_Name || [])
    };

    hqSelect.innerHTML = '<option value="">Select HQ</option>';
    masterLists.HQ_Name.forEach(hq => {
      hqSelect.add(new Option(hq, hq));
    });

    products = Array.isArray(data.products) ? data.products : [];
    renderProducts();

    // Refresh any already-open gate dropdowns if user selected designation before bootstrap finished
    document.querySelectorAll('.auth-gate').forEach(gateEl => {
      const desig = gateEl.querySelector('[data-role="designation"]').value;
      if (desig) populateHqDropdown(gateEl, desig);
    });
  } catch (err) {
    setStatus(formStatus, `Master load failed: ${err.message}`, 'error');
  }
}

function renderProducts() {
  const listEl = document.getElementById('productList');
  listEl.innerHTML = '';

  products.forEach((prod, idx) => {
    const name = typeof prod === 'string' ? prod : prod.name;
    const row = document.createElement('div');
    row.className = 'product-row';

    const label = document.createElement('label');
    label.setAttribute('for', `prod_${idx}`);
    label.textContent = name;

    const input = document.createElement('input');
    input.type = 'number';
    input.min = '0';
    input.step = '1';
    input.inputMode = 'numeric';
    input.id = `prod_${idx}`;
    input.dataset.productName = name;
    input.placeholder = '0';
    input.addEventListener('input', updateTotalBadge);

    row.appendChild(label);
    row.appendChild(input);
    listEl.appendChild(row);
  });

  updateTotalBadge();
}

function getProductQuantities() {
  const items = [];
  let total = 0;

  document.querySelectorAll('#productList input[type="number"]').forEach(input => {
    const qty = Math.max(0, parseInt(input.value, 10) || 0);
    if (qty > 0) {
      items.push({ product: input.dataset.productName, qty });
      total += qty;
    }
  });

  return { items, total };
}

function updateTotalBadge() {
  const { total } = getProductQuantities();
  const badge = document.getElementById('totalBadge');
  if (badge) badge.textContent = `Total: ${total}`;
}

// --- Open Order Booking ---
function initOrderForm() {
  const photoInput = document.getElementById('photoInput');
  const photoStatus = document.getElementById('photoStatus');
  const wsfaInput = document.getElementById('wsfaCode');
  const form = document.getElementById('orderForm');
  const submitBtn = document.getElementById('submitBtn');
  const formStatus = document.getElementById('formStatus');

  wsfaInput.addEventListener('input', () => {
    wsfaInput.value = wsfaInput.value.replace(/\D+/g, '');
  });

  photoInput.addEventListener('change', e => {
    const file = e.target.files && e.target.files[0];
    if (!file) {
      photoVerified = false;
      photoName = '';
      setStatus(photoStatus, 'No photo captured yet.', 'muted');
      return;
    }
    photoVerified = true;
    photoName = file.name;
    e.target.value = '';
    setStatus(photoStatus, `Sent for verification: ${photoName}`, 'ok');
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();

    const hqName = document.getElementById('hqName').value.trim();
    const hqSecretCode = document.getElementById('hqSecretCode').value.trim();
    const wsfaCode = wsfaInput.value.trim();
    const { items, total } = getProductQuantities();

    if (!hqName || !hqSecretCode || !wsfaCode) {
      setStatus(formStatus, 'Please fill HQ Name, HQ Secret Code, and Dr WSFA Code.', 'error');
      return;
    }
    if (total <= 0) {
      setStatus(formStatus, 'Enter quantity for at least one product.', 'error');
      return;
    }
    if (!photoVerified) {
      setStatus(formStatus, 'Please capture or select an order photo first.', 'error');
      return;
    }

    submitBtn.disabled = true;
    setStatus(formStatus, 'Submitting order...', 'muted');

    try {
      const data = await apiPost({
        action: 'submitOrder',
        hqName,
        hqSecretCode,
        wsfaCode,
        items,
        totalUnits: total,
        photoVerified: true,
        photoName
      });

      if (!data || !data.ok) {
        throw new Error((data && data.error) || 'Order submission failed.');
      }

      form.reset();
      photoVerified = false;
      photoName = '';
      updateTotalBadge();
      setStatus(photoStatus, 'No photo captured yet.', 'muted');
      setStatus(formStatus, 'Order submitted successfully.', 'ok');
      openModal('Order Submitted', `WSFA ${wsfaCode} (${total} units) recorded for ${hqName}.`);
    } catch (err) {
      setStatus(formStatus, err.message, 'error');
      openModal('Submission Failed', err.message, true);
    } finally {
      submitBtn.disabled = false;
    }
  });
}

// --- Shared Auth Gates (Dashboard & Manager) ---
function populateHqDropdown(gateEl, designation) {
  const hqSelect = gateEl.querySelector('[data-role="hq"]');
  const hqLabel = gateEl.querySelector('[data-role="hq-label"]');
  const fieldKey = HQ_FIELD_BY_DESIGNATION[designation];

  hqSelect.innerHTML = '';
  if (!fieldKey) {
    hqLabel.textContent = 'HQ *';
    hqSelect.disabled = true;
    hqSelect.add(new Option('Select Designation first', ''));
    return;
  }

  hqLabel.textContent = `${fieldKey} *`;
  hqSelect.disabled = false;
  hqSelect.add(new Option(`Select ${fieldKey}`, ''));

  const values = masterLists[fieldKey] || [];
  values.forEach(val => hqSelect.add(new Option(val, val)));
}

function setGateUnlocked(tabName, isUnlocked, sessionObj = null) {
  const panel = document.getElementById(`panel-${tabName}`);
  if (!panel) return;
  const gate = panel.querySelector('.auth-gate');
  const content = panel.querySelector('.gate-content');
  tabSessions[tabName] = isUnlocked ? sessionObj : null;
  gate.classList.toggle('hidden', isUnlocked);
  content.classList.toggle('hidden', !isUnlocked);
}

function initAuthGates() {
  document.querySelectorAll('.auth-gate').forEach(gateEl => {
    const tabName = gateEl.dataset.gate;
    const desigEl = gateEl.querySelector('[data-role="designation"]');
    const hqEl = gateEl.querySelector('[data-role="hq"]');
    const codeEl = gateEl.querySelector('[data-role="code"]');
    const unlockBtn = gateEl.querySelector('[data-role="unlock"]');
    const statusEl = gateEl.querySelector('[data-role="status"]');

    desigEl.addEventListener('change', () => {
      setGateUnlocked(tabName, false);
      populateHqDropdown(gateEl, desigEl.value);
      setStatus(statusEl, 'Select HQ and enter code.', 'muted');
    });

    hqEl.addEventListener('change', () => {
      if (tabSessions[tabName]) setGateUnlocked(tabName, false);
    });

    codeEl.addEventListener('input', () => {
      if (tabSessions[tabName]) setGateUnlocked(tabName, false);
    });

    unlockBtn.addEventListener('click', async () => {
      const designation = desigEl.value.trim();
      const hq

// const API_URL = 'https://script.google.com/macros/s/AKfycbzpqkdXcJygqDgCR4KhZrqoOawq5eC4dj2ONHSubaF4mjGaWj5aXsEVut5ByDbLUZ3v/exec';
// let productsCache = [];
// let photoVerified = false;
// let photoName = '';
// let submissionKey = newSubmissionKey();

// function newSubmissionKey() {
//   return 'SUB-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
// }

// function todayIST() {
//   return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
// }

// document.querySelectorAll('.tab').forEach(btn => {
//   btn.addEventListener('click', () => {
//     document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
//     document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
//     btn.classList.add('active');
//     document.getElementById('panel-' + btn.dataset.tab).classList.add('active');
//   });
// });

// function showSubmitModal(title, message, isError) {
//   const modal = document.getElementById('submitModal');
//   if (!modal) {
//     alert(`${title}\n\n${message}`);
//     return;
//   }
//   const card = modal.querySelector('.modal-card');
//   const titleEl = document.getElementById('modalTitle');
//   const msgEl = document.getElementById('modalMessage');

//   if (titleEl) titleEl.textContent = title;
//   if (msgEl) msgEl.textContent = message;
//   if (card) {
//     card.classList.toggle('is-error', Boolean(isError));
//     card.classList.toggle('is-success', !isError);
//   }
//   modal.classList.remove('hidden');
// }

// function hideSubmitModal() {
//   const modal = document.getElementById('submitModal');
//   if (modal) modal.classList.add('hidden');
// }

// const modalCloseBtn = document.getElementById('modalCloseBtn');
// if (modalCloseBtn) {
//   modalCloseBtn.addEventListener('click', hideSubmitModal);
// }

// const submitModalEl = document.getElementById('submitModal');
// if (submitModalEl) {
//   submitModalEl.addEventListener('click', e => {
//     if (e.target === submitModalEl) hideSubmitModal();
//   });
// }

// async function loadMeta() {
//   const hqSelect = document.getElementById('hqSelect');
//   const productList = document.getElementById('productList');
//   try {
//     const res = await fetch(API_URL, { cache: 'no-store' });
//     const data = await res.json();
//     if (!data.ok) throw new Error(data.message || 'Failed to load metadata');

//     const hqs = Array.isArray(data.hqs) ? data.hqs : [];
//     hqSelect.innerHTML = '<option value="">Select HQ</option>' +
//       hqs.map(hq => `<option value="${escapeHtml(hq)}">${escapeHtml(hq)}</option>`).join('');

//     const dashHq = document.getElementById('dashHq');
//     if (dashHq) {
//       dashHq.innerHTML = '<option value="">All HQs</option>' +
//         hqs.map(hq => `<option value="${escapeHtml(hq)}">${escapeHtml(hq)}</option>`).join('');
//     }

//     productsCache = Array.isArray(data.products) ? data.products : [];
//     productList.innerHTML = productsCache.map(p => `
//       <div class="product-row">
//         <span class="product-name">${escapeHtml(p.name)}</span>
//         <input class="product-qty" type="text" inputmode="numeric" pattern="\\d*" data-pid="${escapeHtml(p.id)}" placeholder="0" />
//       </div>
//     `).join('');

//     productList.querySelectorAll('.product-qty').forEach(inp => {
//       inp.addEventListener('input', () => {
//         inp.value = inp.value.replace(/\D+/g, '');
//         updateTotalQty();
//       });
//     });
//     updateTotalQty();
//   } catch (err) {
//     hqSelect.innerHTML = '<option value="">Error loading HQs</option>';
//     productList.innerHTML = `<div class="status error">Could not load products: ${escapeHtml(err.message)}</div>`;
//   }
// }

// function updateTotalQty() {
//   let sum = 0;
//   document.querySelectorAll('.product-qty').forEach(inp => {
//     if (inp.value !== '') sum += Number(inp.value);
//   });
//   const badge = document.getElementById('totalQtyBadge');
//   if (badge) badge.textContent = 'Total: ' + sum;
// }

// document.getElementById('photoInput').addEventListener('change', e => {
//   const file = e.target.files && e.target.files[0];
//   const status = document.getElementById('photoStatus');
//   if (!file) {
//     photoVerified = false;
//     photoName = '';
//     status.textContent = 'No photo captured yet.';
//     status.className = 'status muted';
//     return;
//   }
//   photoVerified = true;
//   photoName = file.name;
//   e.target.value = '';
//   status.textContent = 'Photo sent for verifification : ' + photoName;
//   status.className = 'status ok';
// });

// document.getElementById('orderForm').addEventListener('submit', async e => {
//   e.preventDefault();
//   const msg = document.getElementById('formMessage');
//   const submitBtn = document.getElementById('submitBtn');

//   const hqName = document.getElementById('hqSelect').value.trim();
//   const secretCode = document.getElementById('secretCode').value.trim();
//   const wsfaCode = document.getElementById('wsfaCode').value.trim();

//   if (!hqName) {
//     setStatus(msg, 'Please select an HQ.', true);
//     showSubmitModal('Submission Failed', 'Please select an HQ.', true);
//     return;
//   }
//   if (!secretCode) {
//     setStatus(msg, 'Please enter the HQ secret code.', true);
//     showSubmitModal('Submission Failed', 'Please enter the HQ secret code.', true);
//     return;
//   }
//   if (!/^\d+$/.test(wsfaCode)) {
//     setStatus(msg, 'Dr WSFA code must be numbers only.', true);
//     showSubmitModal('Submission Failed', 'Dr WSFA code must be numbers only.', true);
//     return;
//   }
//   if (!photoVerified) {
//     setStatus(msg, 'Please capture/verify the order photo first.', true);
//     showSubmitModal('Submission Failed', 'Please capture/verify the order photo first.', true);
//     return;
//   }

//   const quantities = {};
//   document.querySelectorAll('.product-qty').forEach(inp => {
//     quantities[inp.dataset.pid] = inp.value.trim();
//   });

//   submitBtn.disabled = true;
//   setStatus(msg, 'Submitting order...', false);

//   try {
//     const res = await fetch(API_URL, {
//       method: 'POST',
//       headers: { 'Content-Type': 'text/plain;charset=utf-8' },
//       body: JSON.stringify({
//         action: 'submitOrder',
//         hqName,
//         secretCode,
//         wsfaCode,
//         quantities,
//         photoVerified: true,
//         photoName,
//         submissionKey
//       })
//     });
//     const data = await res.json();
//     if (!data.success) throw new Error(data.message || 'Submission failed');

//     const successText = `Booked ${data.bookingId} (${data.hqName} • WSFA ${data.wsfaCode})`;
//     setStatus(msg, successText, false);
//     showSubmitModal('Order Submitted', successText, false);

//     // Reset order-specific fields and rotate submissionKey only after confirmed save
//     document.getElementById('wsfaCode').value = '';
//     document.querySelectorAll('.product-qty').forEach(inp => (inp.value = ''));
//     updateTotalQty();
//     photoVerified = false;
//     photoName = '';
//     document.getElementById('photoStatus').textContent = 'No photo captured yet.';
//     document.getElementById('photoStatus').className = 'status muted';
//     submissionKey = newSubmissionKey();
//   } catch (err) {
//     const errText = err && err.message ? err.message : 'Submission failed';
//     setStatus(msg, errText, true);
//     showSubmitModal(
//       'Submission Failed',
//       `${errText}\nYour form entries are kept—check connection and tap Submit again.`,
//       true
//     );
//   } finally {
//     submitBtn.disabled = false;
//   }
// });

// document.getElementById('dashDate').value = todayIST();

// document.getElementById('loadDashBtn').addEventListener('click', async () => {
//   const errEl = document.getElementById('dashError');
//   errEl.textContent = '';
//   const pin = document.getElementById('dashPin').value.trim();
//   const date = document.getElementById('dashDate').value;
//   const hq = document.getElementById('dashHq').value;

//   try {
//     const res = await fetch(API_URL, {
//       method: 'POST',
//       headers: { 'Content-Type': 'text/plain;charset=utf-8' },
//       body: JSON.stringify({ action: 'dashboard', pin, date, hq })
//     });
//     const data = await res.json();
//     if (!data.authorized) throw new Error(data.message || 'Unauthorized');

//     const hqFilterEl = document.getElementById('dashHq');
//     const prev = hqFilterEl.value;
//     hqFilterEl.innerHTML = '<option value="">All HQs</option>' +
//       (data.hqs || []).map(h => `<option value="${escapeHtml(h)}">${escapeHtml(h)}</option>`).join('');
//     hqFilterEl.value = prev;

//     document.getElementById('kpiBookings').textContent = data.kpis.totalBookings;
//     document.getElementById('kpiQty').textContent = data.kpis.totalQty;
//     document.getElementById('kpiWsfa').textContent = data.kpis.activeBookers;

//     document.getElementById('hqTable').innerHTML = `
//       <table>
//         <thead><tr><th>HQ</th><th>Orders</th><th>Qty</th></tr></thead>
//         <tbody>${(data.hqLeaderboard || []).map(r =>
//           `<tr><td>${escapeHtml(r.hq)}</td><td>${r.bookings}</td><td>${r.qty}</td></tr>`
//         ).join('') || '<tr><td colspan="3">No orders for this date.</td></tr>'}</tbody>
//       </table>
//     `;

//     document.getElementById('waSummary').textContent = data.whatsappSummary || '';
//     document.getElementById('dashContent').classList.remove('hidden');
//   } catch (err) {
//     errEl.textContent = err.message;
//   }
// });

// document.getElementById('copyWaBtn').addEventListener('click', async () => {
//   const txt = document.getElementById('waSummary').textContent;
//   try {
//     await navigator.clipboard.writeText(txt);
//     document.getElementById('copyWaBtn').textContent = 'Copied!';
//     setTimeout(() => (document.getElementById('copyWaBtn').textContent = 'Copy Summary'), 1500);
//   } catch (_) {}
// });

// function setStatus(el, text, isError) {
//   el.textContent = text;
//   el.className = 'status ' + (isError ? 'error' : 'ok');
// }

// function escapeHtml(str) {
//   return String(str).replace(/[&<>"']/g, m => ({
//     '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
//   }[m]));
// }

// if ('serviceWorker' in navigator) {
//   window.addEventListener('load', () => {
//     navigator.serviceWorker.register('./sw.js').catch(() => {});
//   });
// }

// loadMeta();
