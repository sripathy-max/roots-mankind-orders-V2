const API_URL = 'https://script.google.com/macros/s/AKfycbzpqkdXcJygqDgCR4KhZrqoOawq5eC4dj2ONHSubaF4mjGaWj5aXsEVut5ByDbLUZ3v/exec';

let productsCache = [];
let photoVerified = false;
let photoName = '';
let submissionKey = newSubmissionKey();

function newSubmissionKey() {
  return 'SUB-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
}

function todayIST() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('panel-' + btn.dataset.tab).classList.add('active');
  });
});

function showSubmitModal(title, message, isError) {
  const modal = document.getElementById('submitModal');
  if (!modal) {
    alert(`${title}\n\n${message}`);
    return;
  }
  const card = modal.querySelector('.modal-card');
  const titleEl = document.getElementById('modalTitle');
  const msgEl = document.getElementById('modalMessage');

  if (titleEl) titleEl.textContent = title;
  if (msgEl) msgEl.textContent = message;
  if (card) {
    card.classList.toggle('is-error', Boolean(isError));
    card.classList.toggle('is-success', !isError);
  }
  modal.classList.remove('hidden');
}

function hideSubmitModal() {
  const modal = document.getElementById('submitModal');
  if (modal) modal.classList.add('hidden');
}

const modalCloseBtn = document.getElementById('modalCloseBtn');
if (modalCloseBtn) {
  modalCloseBtn.addEventListener('click', hideSubmitModal);
}

const submitModalEl = document.getElementById('submitModal');
if (submitModalEl) {
  submitModalEl.addEventListener('click', e => {
    if (e.target === submitModalEl) hideSubmitModal();
  });
}

async function loadMeta() {
  const hqSelect = document.getElementById('hqSelect');
  const productList = document.getElementById('productList');
  try {
    const res = await fetch(API_URL, { cache: 'no-store' });
    const data = await res.json();
    if (!data.ok) throw new Error(data.message || 'Failed to load metadata');

    const hqs = Array.isArray(data.hqs) ? data.hqs : [];
    hqSelect.innerHTML = '<option value="">Select HQ</option>' +
      hqs.map(hq => `<option value="${escapeHtml(hq)}">${escapeHtml(hq)}</option>`).join('');

    const dashHq = document.getElementById('dashHq');
    if (dashHq) {
      dashHq.innerHTML = '<option value="">All HQs</option>' +
        hqs.map(hq => `<option value="${escapeHtml(hq)}">${escapeHtml(hq)}</option>`).join('');
    }

    productsCache = Array.isArray(data.products) ? data.products : [];
    productList.innerHTML = productsCache.map(p => `
      <div class="product-row">
        <span class="product-name">${escapeHtml(p.name)}</span>
        <input class="product-qty" type="text" inputmode="numeric" pattern="\\d*" data-pid="${escapeHtml(p.id)}" placeholder="0" />
      </div>
    `).join('');

    productList.querySelectorAll('.product-qty').forEach(inp => {
      inp.addEventListener('input', () => {
        inp.value = inp.value.replace(/\D+/g, '');
        updateTotalQty();
      });
    });
    updateTotalQty();
  } catch (err) {
    hqSelect.innerHTML = '<option value="">Error loading HQs</option>';
    productList.innerHTML = `<div class="status error">Could not load products: ${escapeHtml(err.message)}</div>`;
  }
}

function updateTotalQty() {
  let sum = 0;
  document.querySelectorAll('.product-qty').forEach(inp => {
    if (inp.value !== '') sum += Number(inp.value);
  });
  const badge = document.getElementById('totalQtyBadge');
  if (badge) badge.textContent = 'Total: ' + sum;
}

document.getElementById('photoInput').addEventListener('change', e => {
  const file = e.target.files && e.target.files[0];
  const status = document.getElementById('photoStatus');
  if (!file) {
    photoVerified = false;
    photoName = '';
    status.textContent = 'No photo captured yet.';
    status.className = 'status muted';
    return;
  }
  photoVerified = true;
  photoName = file.name;
  e.target.value = '';
  status.textContent = 'Verified & discarded: ' + photoName;
  status.className = 'status ok';
});

document.getElementById('orderForm').addEventListener('submit', async e => {
  e.preventDefault();
  const msg = document.getElementById('formMessage');
  const submitBtn = document.getElementById('submitBtn');

  const hqName = document.getElementById('hqSelect').value.trim();
  const secretCode = document.getElementById('secretCode').value.trim();
  const wsfaCode = document.getElementById('wsfaCode').value.trim();

  if (!hqName) {
    setStatus(msg, 'Please select an HQ.', true);
    showSubmitModal('Submission Failed', 'Please select an HQ.', true);
    return;
  }
  if (!secretCode) {
    setStatus(msg, 'Please enter the HQ secret code.', true);
    showSubmitModal('Submission Failed', 'Please enter the HQ secret code.', true);
    return;
  }
  if (!/^\d+$/.test(wsfaCode)) {
    setStatus(msg, 'Dr WSFA code must be numbers only.', true);
    showSubmitModal('Submission Failed', 'Dr WSFA code must be numbers only.', true);
    return;
  }
  if (!photoVerified) {
    setStatus(msg, 'Please capture/verify the order photo first.', true);
    showSubmitModal('Submission Failed', 'Please capture/verify the order photo first.', true);
    return;
  }

  const quantities = {};
  document.querySelectorAll('.product-qty').forEach(inp => {
    quantities[inp.dataset.pid] = inp.value.trim();
  });

  submitBtn.disabled = true;
  setStatus(msg, 'Submitting order...', false);

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'submitOrder',
        hqName,
        secretCode,
        wsfaCode,
        quantities,
        photoVerified: true,
        photoName,
        submissionKey
      })
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.message || 'Submission failed');

    const successText = `Booked ${data.bookingId} (${data.hqName} • WSFA ${data.wsfaCode})`;
    setStatus(msg, successText, false);
    showSubmitModal('Order Submitted', successText, false);

    // Reset order-specific fields and rotate submissionKey only after confirmed save
    document.getElementById('wsfaCode').value = '';
    document.querySelectorAll('.product-qty').forEach(inp => (inp.value = ''));
    updateTotalQty();
    photoVerified = false;
    photoName = '';
    document.getElementById('photoStatus').textContent = 'No photo captured yet.';
    document.getElementById('photoStatus').className = 'status muted';
    submissionKey = newSubmissionKey();
  } catch (err) {
    const errText = err && err.message ? err.message : 'Submission failed';
    setStatus(msg, errText, true);
    showSubmitModal(
      'Submission Failed',
      `${errText}\nYour form entries are kept—check connection and tap Submit again.`,
      true
    );
  } finally {
    submitBtn.disabled = false;
  }
});

document.getElementById('dashDate').value = todayIST();

document.getElementById('loadDashBtn').addEventListener('click', async () => {
  const errEl = document.getElementById('dashError');
  errEl.textContent = '';
  const pin = document.getElementById('dashPin').value.trim();
  const date = document.getElementById('dashDate').value;
  const hq = document.getElementById('dashHq').value;

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'dashboard', pin, date, hq })
    });
    const data = await res.json();
    if (!data.authorized) throw new Error(data.message || 'Unauthorized');

    const hqFilterEl = document.getElementById('dashHq');
    const prev = hqFilterEl.value;
    hqFilterEl.innerHTML = '<option value="">All HQs</option>' +
      (data.hqs || []).map(h => `<option value="${escapeHtml(h)}">${escapeHtml(h)}</option>`).join('');
    hqFilterEl.value = prev;

    document.getElementById('kpiBookings').textContent = data.kpis.totalBookings;
    document.getElementById('kpiQty').textContent = data.kpis.totalQty;
    document.getElementById('kpiWsfa').textContent = data.kpis.activeBookers;

    document.getElementById('hqTable').innerHTML = `
      <table>
        <thead><tr><th>HQ</th><th>Orders</th><th>Qty</th></tr></thead>
        <tbody>${(data.hqLeaderboard || []).map(r =>
          `<tr><td>${escapeHtml(r.hq)}</td><td>${r.bookings}</td><td>${r.qty}</td></tr>`
        ).join('') || '<tr><td colspan="3">No orders for this date.</td></tr>'}</tbody>
      </table>
    `;

    document.getElementById('waSummary').textContent = data.whatsappSummary || '';
    document.getElementById('dashContent').classList.remove('hidden');
  } catch (err) {
    errEl.textContent = err.message;
  }
});

document.getElementById('copyWaBtn').addEventListener('click', async () => {
  const txt = document.getElementById('waSummary').textContent;
  try {
    await navigator.clipboard.writeText(txt);
    document.getElementById('copyWaBtn').textContent = 'Copied!';
    setTimeout(() => (document.getElementById('copyWaBtn').textContent = 'Copy Summary'), 1500);
  } catch (_) {}
});

function setStatus(el, text, isError) {
  el.textContent = text;
  el.className = 'status ' + (isError ? 'error' : 'ok');
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

loadMeta();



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

//     productsCache = data.products || [];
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
//   document.getElementById('totalQtyBadge').textContent = 'Total: ' + sum;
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
//   status.textContent = 'Verified & discarded: ' + photoName;
//   status.className = 'status ok';
// });

// document.getElementById('orderForm').addEventListener('submit', async e => {
//   e.preventDefault();
//   const msg = document.getElementById('formMessage');
//   const submitBtn = document.getElementById('submitBtn');

//   const hqName = document.getElementById('hqSelect').value.trim();
//   const secretCode = document.getElementById('secretCode').value.trim();
//   const wsfaCode = document.getElementById('wsfaCode').value.trim();

//   if (!hqName) return setStatus(msg, 'Please select an HQ.', true);
//   if (!secretCode) return setStatus(msg, 'Please enter the HQ secret code.', true);
//   if (!/^\d+$/.test(wsfaCode)) return setStatus(msg, 'Dr WSFA code must be numbers only.', true);
//   if (!photoVerified) return setStatus(msg, 'Please capture/verify the order photo first.', true);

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

//     setStatus(msg, `Booked ${data.bookingId} (${data.hqName} • WSFA ${data.wsfaCode})`, false);
//     document.getElementById('wsfaCode').value = '';
//     document.querySelectorAll('.product-qty').forEach(inp => (inp.value = ''));
//     updateTotalQty();
//     photoVerified = false;
//     photoName = '';
//     document.getElementById('photoStatus').textContent = 'No photo captured yet.';
//     document.getElementById('photoStatus').className = 'status muted';
//     submissionKey = newSubmissionKey();
//   } catch (err) {
//     setStatus(msg, err.message, true);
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
