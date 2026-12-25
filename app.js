const API_URL = 'https://script.google.com/macros/s/AKfycbzpqkdXcJygqDgCR4KhZrqoOawq5eC4dj2ONHSubaF4mjGaWj5aXsEVut5ByDbLUZ3v/exec';
let productsCache = [];
let hqListsCache = { HQ_Name: [], FLM_Name: [], SLM_Name: [] };
let photoVerified = false;
let photoName = '';
let submissionKey = newSubmissionKey();

const HQ_FIELD_BY_DESIGNATION = {
  MR: 'HQ_Name',
  FLM: 'FLM_Name',
  SLM: 'SLM_Name'
};

const authSessions = {
  dashboard: null,
  manager: null
};

function newSubmissionKey() {
  return 'SUB-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
}

function todayIST() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

function switchTab(target) {
  const tabName = target || 'book';
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tabName));
  document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === 'panel-' + tabName));
}

document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

document.querySelectorAll('[data-back-to]').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.backTo || 'book'));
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

function uniqueSortedList_(arr) {
  return Array.from(
    new Set((Array.isArray(arr) ? arr : []).map(v => String(v || '').trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));
}

function populateGateHqDropdown_(gateEl, designation) {
  const hqSelect = gateEl.querySelector('[data-role="hq"]');
  const hqLabel = gateEl.querySelector('[data-role="hq-label"]');
  if (!hqSelect) return;

  const key = HQ_FIELD_BY_DESIGNATION[designation];
  hqSelect.innerHTML = '';

  if (!key) {
    if (hqLabel) hqLabel.textContent = 'HQ *';
    hqSelect.disabled = true;
    hqSelect.add(new Option('Select Designation first', ''));
    return;
  }

  if (hqLabel) hqLabel.textContent = `${key} *`;
  hqSelect.disabled = false;
  hqSelect.add(new Option(`Select ${key}`, ''));

  const options = uniqueSortedList_(hqListsCache[key] || hqListsCache.HQ_Name);
  options.forEach(val => hqSelect.add(new Option(val, val)));
}

function setGateUnlocked_(tabName, unlocked, sessionData) {
  const panel = document.getElementById('panel-' + tabName);
  if (!panel) return;
  const gate = panel.querySelector('.auth-gate');
  const content = panel.querySelector('.gate-content');
  authSessions[tabName] = unlocked ? (sessionData || null) : null;
  if (gate) gate.classList.toggle('hidden', Boolean(unlocked));
  if (content) content.classList.toggle('hidden', !unlocked);
}

function initAuthGates_() {
  document.querySelectorAll('.auth-gate').forEach(gateEl => {
    const tabName = gateEl.dataset.gate;
    const desigEl = gateEl.querySelector('[data-role="designation"]');
    const hqEl = gateEl.querySelector('[data-role="hq"]');
    const codeEl = gateEl.querySelector('[data-role="code"]');
    const unlockBtn = gateEl.querySelector('[data-role="unlock"]');
    const statusEl = gateEl.querySelector('[data-role="status"]');
    if (!desigEl || !hqEl || !codeEl || !unlockBtn) return;

    desigEl.addEventListener('change', () => {
      setGateUnlocked_(tabName, false, null);
      populateGateHqDropdown_(gateEl, desigEl.value);
      if (statusEl) {
        statusEl.textContent = 'Select HQ and enter code.';
        statusEl.className = 'status muted';
      }
    });

    hqEl.addEventListener('change', () => {
      if (authSessions[tabName]) setGateUnlocked_(tabName, false, null);
    });

    codeEl.addEventListener('input', () => {
      if (authSessions[tabName]) setGateUnlocked_(tabName, false, null);
    });

    unlockBtn.addEventListener('click', async () => {
      const designation = desigEl.value.trim();
      const hq = hqEl.value.trim();
      const code = codeEl.value.trim();

      if (!designation || !hq || !code) {
        if (statusEl) {
          statusEl.textContent = 'Designation, HQ, and code are required.';
          statusEl.className = 'status error';
        }
        return;
      }

      unlockBtn.disabled = true;
      if (statusEl) {
        statusEl.textContent = 'Verifying...';
        statusEl.className = 'status muted';
      }

      try {
        const res = await fetch(API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'verifyAccess',
            tab: tabName,
            designation,
            hq,
            code
          })
        });
        const data = await res.json();
        if (!data.ok) throw new Error(data.error || data.message || 'Invalid credentials');

        setGateUnlocked_(tabName, true, { designation, hq, code, scope: data.scope || null });
        if (statusEl) {
          statusEl.textContent = 'Verified.';
          statusEl.className = 'status ok';
        }

        if (tabName === 'dashboard') {
          const dashHq = document.getElementById('dashHq');
          const dashPin = document.getElementById('dashPin');
          if (dashPin) dashPin.value = code;
          if (dashHq && designation === 'MR') dashHq.value = hq;
          const loadBtn = document.getElementById('loadDashBtn');
          if (loadBtn) loadBtn.click();
        }
      } catch (err) {
        setGateUnlocked_(tabName, false, null);
        if (statusEl) {
          statusEl.textContent = err.message || 'Verification failed.';
          statusEl.className = 'status error';
        }
      } finally {
        unlockBtn.disabled = false;
      }
    });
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
    hqListsCache = {
      HQ_Name: uniqueSortedList_((data.hqLists && data.hqLists.HQ_Name) || hqs),
      FLM_Name: uniqueSortedList_(data.hqLists && data.hqLists.FLM_Name),
      SLM_Name: uniqueSortedList_(data.hqLists && data.hqLists.SLM_Name)
    };

    hqSelect.innerHTML = '<option value="">Select HQ</option>' +
      hqs.map(hq => `<option value="${escapeHtml(hq)}">${escapeHtml(hq)}</option>`).join('');

    const dashHq = document.getElementById('dashHq');
    if (dashHq) {
      dashHq.innerHTML = '<option value="">All HQs</option>' +
        hqs.map(hq => `<option value="${escapeHtml(hq)}">${escapeHtml(hq)}</option>`).join('');
    }

    document.querySelectorAll('.auth-gate').forEach(gateEl => {
      const desig = gateEl.querySelector('[data-role="designation"]').value;
      if (desig) populateGateHqDropdown_(gateEl, desig);
    });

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
  status.textContent = 'Sent for verification: ' + photoName;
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
  const pinInput = document.getElementById('dashPin');
  const pin = (pinInput && pinInput.value.trim()) || (authSessions.dashboard && authSessions.dashboard.code) || '';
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

initAuthGates_();
loadMeta();



// const API_URL = 'https://script.google.com/macros/s/AKfycbzpqkdXcJygqDgCR4KhZrqoOawq5eC4dj2ONHSubaF4mjGaWj5aXsEVut5ByDbLUZ3v/exec';
// let productsCache = [];
// let hqListsCache = { HQ_Name: [], FLM_Name: [], SLM_Name: [] };
// let photoVerified = false;
// let photoName = '';
// let submissionKey = newSubmissionKey();

// const HQ_FIELD_BY_DESIGNATION = {
//   MR: 'HQ_Name',
//   FLM: 'FLM_Name',
//   SLM: 'SLM_Name'
// };

// const authSessions = {
//   dashboard: null,
//   manager: null
// };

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

// function uniqueSortedList_(arr) {
//   return Array.from(
//     new Set((Array.isArray(arr) ? arr : []).map(v => String(v || '').trim()).filter(Boolean))
//   ).sort((a, b) => a.localeCompare(b));
// }

// function populateGateHqDropdown_(gateEl, designation) {
//   const hqSelect = gateEl.querySelector('[data-role="hq"]');
//   const hqLabel = gateEl.querySelector('[data-role="hq-label"]');
//   if (!hqSelect) return;

//   const key = HQ_FIELD_BY_DESIGNATION[designation];
//   hqSelect.innerHTML = '';

//   if (!key) {
//     if (hqLabel) hqLabel.textContent = 'HQ *';
//     hqSelect.disabled = true;
//     hqSelect.add(new Option('Select Designation first', ''));
//     return;
//   }

//   if (hqLabel) hqLabel.textContent = `${key} *`;
//   hqSelect.disabled = false;
//   hqSelect.add(new Option(`Select ${key}`, ''));

//   const options = uniqueSortedList_(hqListsCache[key] || hqListsCache.HQ_Name);
//   options.forEach(val => hqSelect.add(new Option(val, val)));
// }

// function setGateUnlocked_(tabName, unlocked, sessionData) {
//   const panel = document.getElementById('panel-' + tabName);
//   if (!panel) return;
//   const gate = panel.querySelector('.auth-gate');
//   const content = panel.querySelector('.gate-content');
//   authSessions[tabName] = unlocked ? (sessionData || null) : null;
//   if (gate) gate.classList.toggle('hidden', Boolean(unlocked));
//   if (content) content.classList.toggle('hidden', !unlocked);
// }

// function initAuthGates_() {
//   document.querySelectorAll('.auth-gate').forEach(gateEl => {
//     const tabName = gateEl.dataset.gate;
//     const desigEl = gateEl.querySelector('[data-role="designation"]');
//     const hqEl = gateEl.querySelector('[data-role="hq"]');
//     const codeEl = gateEl.querySelector('[data-role="code"]');
//     const unlockBtn = gateEl.querySelector('[data-role="unlock"]');
//     const statusEl = gateEl.querySelector('[data-role="status"]');
//     if (!desigEl || !hqEl || !codeEl || !unlockBtn) return;

//     desigEl.addEventListener('change', () => {
//       setGateUnlocked_(tabName, false, null);
//       populateGateHqDropdown_(gateEl, desigEl.value);
//       if (statusEl) {
//         statusEl.textContent = 'Select HQ and enter code.';
//         statusEl.className = 'status muted';
//       }
//     });

//     unlockBtn.addEventListener('click', async () => {
//       const designation = desigEl.value.trim();
//       const hq = hqEl.value.trim();
//       const code = codeEl.value.trim();

//       if (!designation || !hq || !code) {
//         if (statusEl) {
//           statusEl.textContent = 'Designation, HQ, and code are required.';
//           statusEl.className = 'status error';
//         }
//         return;
//       }

//       unlockBtn.disabled = true;
//       if (statusEl) {
//         statusEl.textContent = 'Verifying...';
//         statusEl.className = 'status muted';
//       }

//       try {
//         const res = await fetch(API_URL, {
//           method: 'POST',
//           headers: { 'Content-Type': 'text/plain;charset=utf-8' },
//           body: JSON.stringify({
//             action: 'verifyAccess',
//             tab: tabName,
//             designation,
//             hq,
//             code
//           })
//         });
//         const data = await res.json();
//         if (!data.ok) throw new Error(data.error || data.message || 'Invalid credentials');

//         setGateUnlocked_(tabName, true, { designation, hq, code, scope: data.scope || null });
//         if (statusEl) {
//           statusEl.textContent = 'Verified.';
//           statusEl.className = 'status ok';
//         }

//         if (tabName === 'dashboard') {
//           const dashHq = document.getElementById('dashHq');
//           const dashPin = document.getElementById('dashPin');
//           if (dashPin) dashPin.value = code;
//           if (dashHq && designation === 'MR') dashHq.value = hq;
//           const loadBtn = document.getElementById('loadDashBtn');
//           if (loadBtn) loadBtn.click();
//         }
//       } catch (err) {
//         setGateUnlocked_(tabName, false, null);
//         if (statusEl) {
//           statusEl.textContent = err.message || 'Verification failed.';
//           statusEl.className = 'status error';
//         }
//       } finally {
//         unlockBtn.disabled = false;
//       }
//     });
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
//     hqListsCache = {
//       HQ_Name: uniqueSortedList_((data.hqLists && data.hqLists.HQ_Name) || hqs),
//       FLM_Name: uniqueSortedList_(data.hqLists && data.hqLists.FLM_Name),
//       SLM_Name: uniqueSortedList_(data.hqLists && data.hqLists.SLM_Name)
//     };

//     hqSelect.innerHTML = '<option value="">Select HQ</option>' +
//       hqs.map(hq => `<option value="${escapeHtml(hq)}">${escapeHtml(hq)}</option>`).join('');

//     const dashHq = document.getElementById('dashHq');
//     if (dashHq) {
//       dashHq.innerHTML = '<option value="">All HQs</option>' +
//         hqs.map(hq => `<option value="${escapeHtml(hq)}">${escapeHtml(hq)}</option>`).join('');
//     }

//     document.querySelectorAll('.auth-gate').forEach(gateEl => {
//       const desig = gateEl.querySelector('[data-role="designation"]').value;
//       if (desig) populateGateHqDropdown_(gateEl, desig);
//     });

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
//   const pinInput = document.getElementById('dashPin');
//   const pin = (pinInput && pinInput.value.trim()) || (authSessions.dashboard && authSessions.dashboard.code) || '';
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

// initAuthGates_();
// loadMeta();

