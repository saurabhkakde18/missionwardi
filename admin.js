(() => {
  'use strict';

  const SUPABASE_URL = 'https://odcmuipgodugmmewvopp.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_b1t9f1SsuHDZArXfOA5SmQ_DRFbqHwO';
  const SUPABASE_PHOTO_BUCKET = 'passport-photos';
  const SUPABASE_PAYMENT_BUCKET = 'payment-screenshots';

  const supabaseClient =
    window.supabase?.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY) ?? null;

  const loginSection = document.getElementById('login-section');
  const dashboardSection = document.getElementById('dashboard-section');
  const loginForm = document.getElementById('login-form');
  const emailInput = document.getElementById('admin-email');
  const passwordInput = document.getElementById('admin-password');
  const togglePasswordBtn = document.getElementById('toggle-password-btn');
  const loginErrorEl = document.getElementById('login-error');
  const loginBtn = document.getElementById('login-btn');
  const logoutBtn = document.getElementById('logout-btn');

  const totalCountEl = document.getElementById('total-count');
  const verifiedCountEl = document.getElementById('verified-count');
  const pendingCountEl = document.getElementById('pending-count');
  const searchInput = document.getElementById('search-input');
  const refreshBtn = document.getElementById('refresh-btn');
  const exportCsvBtn = document.getElementById('export-csv-btn');
  const dashboardErrorEl = document.getElementById('dashboard-error');
  const loadingStateEl = document.getElementById('loading-state');
  const emptyStateEl = document.getElementById('empty-state');
  const adminTable = document.getElementById('admin-table');
  const adminTbody = document.getElementById('admin-tbody');

  const imageDialog = document.getElementById('image-dialog');
  const imageDialogTitle = document.getElementById('image-dialog-title');
  const modalImage = document.getElementById('modal-image');
  const closeImageDialogBtn = document.getElementById('close-image-dialog');

  let allRows = [];

  const formatDateDisplay = (isoDate) => {
    if (!isoDate || !isoDate.includes('-')) return isoDate || '';
    const [y, m, d] = isoDate.split('-');
    return `${d}-${m}-${y}`;
  };

  const showError = (el, msg) => {
    el.textContent = msg;
    el.hidden = false;
  };

  const clearError = (el) => {
    el.textContent = '';
    el.hidden = true;
  };

  // Password visibility toggle
  togglePasswordBtn.addEventListener('click', () => {
    const isHidden = passwordInput.type === 'password';
    passwordInput.type = isHidden ? 'text' : 'password';
    togglePasswordBtn.setAttribute('aria-pressed', String(isHidden));
    togglePasswordBtn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
    togglePasswordBtn.textContent = isHidden ? 'Hide' : 'Show';
  });

  // View private bucket image via signed URL
  const openBucketImage = async (bucket, path, title) => {
    if (!supabaseClient || !path) return;
    clearError(dashboardErrorEl);

    const { data, error } = await supabaseClient.storage
      .from(bucket)
      .createSignedUrl(path, 3600);

    if (error || !data?.signedUrl) {
      showError(dashboardErrorEl, `इमेज लोड करता आली नाही: ${error?.message || 'Unknown error'}`);
      return;
    }

    imageDialogTitle.textContent = title;
    modalImage.src = data.signedUrl;
    imageDialog.showModal();
  };

  closeImageDialogBtn.addEventListener('click', () => imageDialog.close());
  imageDialog.addEventListener('click', (e) => {
    if (e.target === imageDialog) imageDialog.close();
  });

  // Update verification status
  const updateStatus = async (rowId, newStatus) => {
    clearError(dashboardErrorEl);
    const { error } = await supabaseClient
      .from('registrations')
      .update({ status: newStatus })
      .eq('id', rowId);

    if (error) {
      showError(dashboardErrorEl, `स्थिती अपडेट अयशस्वी: ${error.message}`);
      return;
    }

    allRows = allRows.map((r) => (r.id === rowId ? { ...r, status: newStatus } : r));
    renderTable();
  };

  // Fetch private bucket image as embedded data URL for self-contained form download
  const fetchBucketDataUrl = async (bucket, path) => {
    if (!supabaseClient || !path) return '';
    const { data, error } = await supabaseClient.storage
      .from(bucket)
      .createSignedUrl(path, 3600);
    if (error || !data?.signedUrl) return '';
    const resp = await fetch(data.signedUrl);
    if (!resp.ok) return '';
    const blob = await resp.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    });
  };

  const escapeHtml = (str) =>
    String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const downloadCandidateForm = async (row, btn) => {
    clearError(dashboardErrorEl);
    const origText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '...';

    try {
      const [photoDataUrl, paymentDataUrl] = await Promise.all([
        fetchBucketDataUrl(SUPABASE_PHOTO_BUCKET, row.photo_path),
        fetchBucketDataUrl(SUPABASE_PAYMENT_BUCKET, row.payment_screenshot_path),
      ]);

      const statusLabel =
        row.status === 'verified' ? 'Verified' : row.status === 'rejected' ? 'Rejected' : 'Pending';
      const submittedAt = row.created_at
        ? new Date(row.created_at).toLocaleString('mr-IN', { dateStyle: 'medium', timeStyle: 'short' })
        : '';

      const html = `<!DOCTYPE html>
<html lang="mr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Mission Wardi Form - ${escapeHtml(row.registration_code)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f1f5f9; color: #1e293b; margin: 0; padding: 20px; }
    .sheet { max-width: 720px; margin: 0 auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 10px; padding: 24px; }
    h1 { margin: 0 0 4px; font-size: 20px; color: #14366e; }
    .sub { margin: 0 0 16px; color: #475569; font-size: 14px; }
    .grid { display: grid; grid-template-columns: 1fr auto; gap: 20px; align-items: start; border-top: 1px solid #e2e8f0; padding-top: 16px; }
    .row { margin-bottom: 10px; }
    .lbl { font-size: 12px; color: #64748b; font-weight: 600; }
    .val { font-size: 15px; font-weight: 500; }
    .badge { display: inline-block; background: #dcfce7; color: #166534; padding: 2px 10px; border-radius: 999px; font-weight: 700; font-size: 13px; }
    .media { display: flex; flex-direction: column; gap: 14px; align-items: center; }
    .media figure { margin: 0; text-align: center; }
    .media img { width: 125px; height: 150px; object-fit: cover; border: 1px solid #cbd5e1; border-radius: 6px; }
    .media figcaption { font-size: 12px; color: #475569; margin-top: 4px; }
    .note { margin-top: 16px; padding: 12px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; color: #1e3a8a; font-size: 13px; }
    @media (max-width: 560px) { .grid { grid-template-columns: 1fr; } .media { flex-direction: row; justify-content: flex-start; } }
  </style>
</head>
<body>
  <div class="sheet">
    <h1>मिशन वर्दी आयोजित महाडेमो पोलीस भरती 2026-27</h1>
    <p class="sub">नोंदणी क्रमांक: <strong>${escapeHtml(row.registration_code)}</strong></p>
    <div class="grid">
      <div>
        <div class="row"><div class="lbl">उमेदवाराचे पूर्ण नाव</div><div class="val">${escapeHtml(row.full_name)}</div></div>
        <div class="row"><div class="lbl">पत्ता</div><div class="val">${escapeHtml(row.address)}</div></div>
        <div class="row"><div class="lbl">मोबाईल क्रमांक</div><div class="val">${escapeHtml(row.mobile)}</div></div>
        <div class="row"><div class="lbl">जन्मतारीख</div><div class="val">${escapeHtml(formatDateDisplay(row.dob))}</div></div>
        <div class="row"><div class="lbl">नोंदणी वेळ</div><div class="val">${escapeHtml(submittedAt)}</div></div>
        <div class="row"><div class="lbl">नोंदणी शुल्क</div><div class="val">₹150/- (${row.payment_screenshot_path ? 'Paid • स्क्रीनशॉट प्राप्त' : '—'})</div></div>
        <div class="row"><div class="lbl">स्थिती (Status)</div><div class="val"><span class="badge">${escapeHtml(statusLabel)}</span></div></div>
      </div>
      <div class="media">
        ${photoDataUrl ? `<figure><img src="${photoDataUrl}" alt="Passport Photo"><figcaption>पासपोर्ट फोटो</figcaption></figure>` : ''}
        ${paymentDataUrl ? `<figure><img src="${paymentDataUrl}" alt="Payment Slip"><figcaption>₹150 पेमेंट स्क्रीनशॉट</figcaption></figure>` : ''}
      </div>
    </div>
    <div class="note"><strong>पावती टीप (Receipt Note):</strong> तुमचे ₹150/- रेजिस्ट्रेशन शुल्क, पेमेंट स्क्रीनशॉट आणि पासपोर्ट फोटो यशस्वीरित्या प्राप्त झाले असून तुमची नोंदणी ${escapeHtml(statusLabel)} आहे. कृपया ही पावती प्रिंट किंवा सेव्ह करून महाडेमो पोलीस भरतीच्या दिवशी सोबत आणा.</div>
  </div>
</body>
</html>`;

      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Mission-Wardi-${row.registration_code}.html`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showError(dashboardErrorEl, 'फॉर्म डाउनलोड करताना अडचण आली.');
    } finally {
      btn.disabled = false;
      btn.textContent = origText;
    }
  };

  // Delete registration + storage files
  const deleteRegistration = async (row) => {
    const confirmed = window.confirm(
      `"${row.full_name}" (${row.registration_code}) यांची नोंदणी कायमची डिलीट करायची का?`
    );
    if (!confirmed) return;

    clearError(dashboardErrorEl);

    const { error: deleteError } = await supabaseClient
      .from('registrations')
      .delete()
      .eq('id', row.id);

    if (deleteError) {
      showError(dashboardErrorEl, `नोंदणी डिलीट अयशस्वी: ${deleteError.message}`);
      return;
    }

    if (row.photo_path) {
      await supabaseClient.storage.from(SUPABASE_PHOTO_BUCKET).remove([row.photo_path]);
    }
    if (row.payment_screenshot_path) {
      await supabaseClient.storage
        .from(SUPABASE_PAYMENT_BUCKET)
        .remove([row.payment_screenshot_path]);
    }

    allRows = allRows.filter((r) => r.id !== row.id);
    renderTable();
  };

  const renderTable = () => {
    const query = searchInput.value.trim().toLowerCase();
    const filtered = query
      ? allRows.filter((r) =>
          [r.registration_code, r.full_name, r.mobile, r.address]
            .filter(Boolean)
            .some((v) => v.toLowerCase().includes(query))
        )
      : allRows;

    totalCountEl.textContent = String(allRows.length);
    verifiedCountEl.textContent = String(allRows.filter((r) => r.status === 'verified').length);
    pendingCountEl.textContent = String(
      allRows.filter((r) => !r.status || r.status === 'pending').length
    );

    adminTbody.textContent = '';

    if (filtered.length === 0) {
      adminTable.hidden = true;
      emptyStateEl.hidden = false;
      return;
    }

    adminTable.hidden = false;
    emptyStateEl.hidden = true;

    filtered.forEach((row, idx) => {
      const tr = document.createElement('tr');

      const textCells = [
        String(idx + 1),
        row.registration_code,
        row.full_name,
        row.mobile,
        formatDateDisplay(row.dob),
        row.address,
      ];

      textCells.forEach((val) => {
        const td = document.createElement('td');
        td.textContent = val;
        tr.appendChild(td);
      });

      // Photo & Payment buttons cell
      const mediaTd = document.createElement('td');
      mediaTd.className = 'cell-actions';

      const photoBtn = document.createElement('button');
      photoBtn.type = 'button';
      photoBtn.className = 'btn-link btn-xs';
      photoBtn.textContent = 'Photo';
      photoBtn.addEventListener('click', () =>
        openBucketImage(SUPABASE_PHOTO_BUCKET, row.photo_path, `${row.full_name} — पासपोर्ट फोटो`)
      );
      mediaTd.appendChild(photoBtn);

      if (row.payment_screenshot_path) {
        const feeBtn = document.createElement('button');
        feeBtn.type = 'button';
        feeBtn.className = 'btn-link btn-xs';
        feeBtn.textContent = '₹150 Slip';
        feeBtn.addEventListener('click', () =>
          openBucketImage(
            SUPABASE_PAYMENT_BUCKET,
            row.payment_screenshot_path,
            `${row.full_name} — ₹150 पेमेंट स्क्रीनशॉट`
          )
        );
        mediaTd.appendChild(feeBtn);
      }
      tr.appendChild(mediaTd);

      // Status select cell
      const statusTd = document.createElement('td');
      const select = document.createElement('select');
      select.className = `status-select status-${row.status || 'pending'}`;
      select.setAttribute('aria-label', `${row.full_name} status`);
      [
        { value: 'pending', label: 'Pending' },
        { value: 'verified', label: 'Verified' },
        { value: 'rejected', label: 'Rejected' },
      ].forEach((opt) => {
        const option = document.createElement('option');
        option.value = opt.value;
        option.textContent = opt.label;
        option.selected = (row.status || 'pending') === opt.value;
        select.appendChild(option);
      });
      select.addEventListener('change', () => updateStatus(row.id, select.value));
      statusTd.appendChild(select);
      tr.appendChild(statusTd);

      // Actions cell (Download Form + Delete)
      const actionTd = document.createElement('td');
      actionTd.className = 'cell-actions';

      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.className = 'btn-link btn-xs';
      dlBtn.textContent = 'Download';
      dlBtn.addEventListener('click', () => downloadCandidateForm(row, dlBtn));
      actionTd.appendChild(dlBtn);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-text-danger';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => deleteRegistration(row));
      actionTd.appendChild(delBtn);
      tr.appendChild(actionTd);

      adminTbody.appendChild(tr);
    });
  };

  const fetchRegistrations = async () => {
    if (!supabaseClient) return;
    clearError(dashboardErrorEl);
    loadingStateEl.hidden = false;
    adminTable.hidden = true;
    emptyStateEl.hidden = true;

    const { data, error } = await supabaseClient
      .from('registrations')
      .select('*')
      .order('created_at', { ascending: false });

    loadingStateEl.hidden = true;

    if (error) {
      showError(dashboardErrorEl, `डेटा लोड अयशस्वी: ${error.message}`);
      return;
    }

    allRows = data || [];
    renderTable();
  };

  const setAuthenticatedView = (isAuthenticated) => {
    loginSection.hidden = isAuthenticated;
    dashboardSection.hidden = !isAuthenticated;
    logoutBtn.hidden = !isAuthenticated;
    if (isAuthenticated) {
      fetchRegistrations();
    }
  };

  // Auth state & login handler
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError(loginErrorEl);

    if (!supabaseClient) {
      showError(loginErrorEl, 'Supabase कनेक्शन लोड झाले नाही.');
      return;
    }

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    // Reset masked type before auth so password managers can recognize the credential
    if (passwordInput.type !== 'password') {
      passwordInput.type = 'password';
      togglePasswordBtn.setAttribute('aria-pressed', 'false');
      togglePasswordBtn.setAttribute('aria-label', 'Show password');
      togglePasswordBtn.textContent = 'Show';
    }

    if (!email || !password) {
      showError(loginErrorEl, 'कृपया ईमेल आणि पासवर्ड दोन्ही प्रविष्ट करा.');
      return;
    }

    loginBtn.disabled = true;
    loginBtn.textContent = 'Signing in...';

    const { error } = await supabaseClient.auth.signInWithPassword({ email, password });

    loginBtn.disabled = false;
    loginBtn.textContent = 'Sign In';

    if (error) {
      showError(loginErrorEl, `लॉगिन अयशस्वी: ${error.message}`);
      return;
    }

    loginForm.reset();
    setAuthenticatedView(true);
  });

  logoutBtn.addEventListener('click', async () => {
    if (!supabaseClient) return;
    await supabaseClient.auth.signOut();
    allRows = [];
    setAuthenticatedView(false);
  });

  searchInput.addEventListener('input', renderTable);
  refreshBtn.addEventListener('click', fetchRegistrations);

  exportCsvBtn.addEventListener('click', () => {
    if (!allRows.length) return;
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Registration ID',
      'Full Name',
      'Mobile',
      'DOB',
      'Address',
      'Status',
      'Photo Path',
      'Payment Screenshot Path',
      'Created At',
    ];
    const rows = allRows.map((r) => [
      r.registration_code,
      r.full_name,
      r.mobile,
      formatDateDisplay(r.dob),
      r.address,
      r.status || 'pending',
      r.photo_path,
      r.payment_screenshot_path || '',
      r.created_at,
    ]);

    const csvContent =
      '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mission-wardi-supabase-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  });

  // Check existing session on load
  (async () => {
    if (!supabaseClient) return;
    const { data } = await supabaseClient.auth.getSession();
    setAuthenticatedView(Boolean(data?.session));
  })();
})();
