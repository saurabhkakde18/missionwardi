(() => {
  'use strict';

  const STORAGE_KEY = 'mission_wardi_registrations_v1';
  const MAX_FILE_BYTES = 100 * 1024 * 1024; // 100 MB (matches original Google Form)

  const SUPABASE_URL = 'https://odcmuipgodugmmewvopp.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_b1t9f1SsuHDZArXfOA5SmQ_DRFbqHwO';
  const SUPABASE_PHOTO_BUCKET = 'passport-photos';
  const SUPABASE_PAYMENT_BUCKET = 'payment-screenshots';

  const supabaseClient =
    window.supabase?.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY) ?? null;

  const form = document.getElementById('registration-form');
  const fullNameInput = document.getElementById('full-name');
  const addressInput = document.getElementById('address');
  const mobileInput = document.getElementById('mobile');
  const dobInput = document.getElementById('dob');
  const photoInput = document.getElementById('passport-photo');
  const paymentInput = document.getElementById('payment-screenshot');
  const submitBtn = document.getElementById('submit-btn');
  const submitErrorEl = document.getElementById('submit-error');

  const confirmationSection = document.getElementById('confirmation-section');
  const receiptIdEl = document.getElementById('receipt-id');
  const receiptNameEl = document.getElementById('receipt-name');
  const receiptAddressEl = document.getElementById('receipt-address');
  const receiptMobileEl = document.getElementById('receipt-mobile');
  const receiptDobEl = document.getElementById('receipt-dob');
  const receiptTimeEl = document.getElementById('receipt-time');
  const receiptStatusEl = document.getElementById('receipt-status');
  const receiptPhotoEl = document.getElementById('receipt-photo');
  const receiptPaymentPhotoEl = document.getElementById('receipt-payment-photo');
  const downloadReceiptBtn = document.getElementById('download-receipt-btn');
  const printReceiptBtn = document.getElementById('print-receipt-btn');
  const newRegistrationBtn = document.getElementById('new-registration-btn');

  let currentReceiptData = null;

  const openRecordsBtn = document.getElementById('open-records-btn');
  const recordsCountEl = document.getElementById('records-count');
  const recordsDialog = document.getElementById('records-dialog');
  const closeRecordsBtn = document.getElementById('close-records-btn');
  const recordsTable = document.getElementById('records-table');
  const recordsTbody = document.getElementById('records-tbody');
  const recordsEmpty = document.getElementById('records-empty');
  const exportCsvBtn = document.getElementById('export-csv-btn');
  const clearRecordsBtn = document.getElementById('clear-records-btn');

  // Restrict DOB max to today
  const todayIso = new Date().toISOString().split('T')[0];
  dobInput.setAttribute('max', todayIso);

  // --- Accessible Error Linking & Live Region Announcement ---
  const linkError = (el, shown) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
    else el.removeAttribute('aria-describedby');
  };

  const announcer = document.createElement('div');
  announcer.setAttribute('aria-live', 'polite');
  announcer.classList.add('visually-hidden');
  document.body.append(announcer);
  let announceTimer;
  let announcedField;

  const spokenText = (node) => {
    const copy = node.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
    copy.querySelectorAll('[role="img"][aria-label]').forEach((n) => {
      n.replaceWith(`${n.getAttribute('aria-label')}: `);
    });
    return copy.textContent.replace(/\s+/g, ' ').trim();
  };

  const announceError = (el) => {
    const error = document.getElementById(el.dataset.error);
    if (!error) return;
    const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
    clearTimeout(announceTimer);
    announcer.textContent = '';
    announcedField = el;
    announceTimer = setTimeout(() => {
      announcer.textContent = label + spokenText(error);
    }, 500);
  };

  const flagged = new WeakSet();
  const announced = new WeakSet();

  const syncAria = (el, announce = false) => {
    if (!el.matches?.('input, select, textarea')) return;
    const supportsUserInvalid = CSS.supports('selector(:user-invalid)');
    const invalid = supportsUserInvalid
      ? el.matches(':user-invalid')
      : el.classList.contains('user-invalid-fallback');

    if (invalid) {
      if (announce && !announced.has(el)) {
        announceError(el);
        announced.add(el);
      }
      el.setAttribute('aria-invalid', 'true');
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
      el.setAttribute('aria-invalid', 'false');
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
      if (announcedField === el) {
        clearTimeout(announceTimer);
        announcer.textContent = '';
      }
    }
  };

  // Fallback for browsers without :user-invalid
  const UserInvalidFallback = (() => {
    const dirtyState = new WeakMap();

    const updateState = (input) => {
      const isValid = input.validity.valid;
      input.classList.toggle('user-invalid-fallback', !isValid);
      input.classList.toggle('user-valid-fallback', isValid);
      syncAria(input, !isValid);
    };

    const handleEvent = (event) => {
      const input = event.target;
      if (event.type === 'reset') {
        const controls = input.elements || [];
        for (const control of controls) {
          dirtyState.delete(control);
          control.classList.remove('user-invalid-fallback', 'user-valid-fallback');
          if (control.matches?.('input, select, textarea')) {
            control.setAttribute('aria-invalid', 'false');
            linkError(control, false);
          }
        }
        return;
      }

      if (!input.checkValidity) return;

      if (event.type === 'invalid') {
        dirtyState.set(input, { hasInteracted: true, hasBlurred: true });
        updateState(input);
        return;
      }

      if (event.type === 'input' || event.type === 'change') {
        const state = dirtyState.get(input) || { hasInteracted: false, hasBlurred: false };
        state.hasInteracted = true;
        dirtyState.set(input, state);
        if (state.hasBlurred) updateState(input);
      } else if (event.type === 'blur') {
        const state = dirtyState.get(input) || { hasInteracted: false, hasBlurred: false };
        state.hasBlurred = true;
        dirtyState.set(input, state);
        if (state.hasInteracted) updateState(input);
      }
    };

    const init = (root) => {
      if (CSS.supports('selector(:user-invalid)')) return;
      root.addEventListener('blur', handleEvent, true);
      root.addEventListener('input', handleEvent);
      root.addEventListener('change', handleEvent);
      root.addEventListener('invalid', handleEvent, true);
      root.addEventListener('reset', handleEvent, true);
    };

    return { init };
  })();

  UserInvalidFallback.init(form);
  form.querySelectorAll('input, textarea').forEach((el) => syncAria(el));

  form.addEventListener('blur', (e) => syncAria(e.target, true), true);
  form.addEventListener('input', (e) => {
    if (e.target.hasAttribute('aria-invalid')) syncAria(e.target);
  });
  form.addEventListener('change', (e) => syncAria(e.target, true), true);
  form.addEventListener(
    'invalid',
    (e) => {
      announced.add(e.target);
      syncAria(e.target);
    },
    true
  );

  // --- Field-Specific Validation & Helpers ---
  mobileInput.addEventListener('input', () => {
    const digitsOnly = mobileInput.value.replace(/\D/g, '').slice(0, 10);
    if (mobileInput.value !== digitsOnly) {
      mobileInput.value = digitsOnly;
    }
    mobileInput.setCustomValidity('');
  });

  const formatBytes = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const setupImageUploader = ({ input, previewBox, previewImg, fileNameEl, fileSizeEl, removeBtn }) => {
    let dataUrl = '';

    const clear = () => {
      input.value = '';
      input.setCustomValidity('');
      dataUrl = '';
      previewImg.removeAttribute('src');
      fileNameEl.textContent = '';
      fileSizeEl.textContent = '';
      previewBox.hidden = true;
    };

    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) {
        clear();
        syncAria(input, true);
        return;
      }

      if (!file.type.startsWith('image/')) {
        input.setCustomValidity('कृपया फक्त इमेज फाइल (JPG, PNG, WEBP) निवडा.');
        clear();
        syncAria(input, true);
        return;
      }

      if (file.size > MAX_FILE_BYTES) {
        input.setCustomValidity('फाइलचा आकार 100 MB पेक्षा कमी असावा.');
        clear();
        syncAria(input, true);
        return;
      }

      input.setCustomValidity('');
      const reader = new FileReader();
      reader.onload = () => {
        dataUrl = typeof reader.result === 'string' ? reader.result : '';
        previewImg.src = dataUrl;
        fileNameEl.textContent = file.name;
        fileSizeEl.textContent = formatBytes(file.size);
        previewBox.hidden = false;
        syncAria(input);
      };
      reader.readAsDataURL(file);
    });

    removeBtn.addEventListener('click', () => {
      clear();
      syncAria(input);
      input.focus();
    });

    return {
      clear,
      getDataUrl: () => dataUrl,
    };
  };

  const photoUploader = setupImageUploader({
    input: photoInput,
    previewBox: document.getElementById('photo-preview-box'),
    previewImg: document.getElementById('photo-preview-img'),
    fileNameEl: document.getElementById('photo-file-name'),
    fileSizeEl: document.getElementById('photo-file-size'),
    removeBtn: document.getElementById('remove-photo-btn'),
  });

  const paymentUploader = setupImageUploader({
    input: paymentInput,
    previewBox: document.getElementById('payment-preview-box'),
    previewImg: document.getElementById('payment-preview-img'),
    fileNameEl: document.getElementById('payment-file-name'),
    fileSizeEl: document.getElementById('payment-file-size'),
    removeBtn: document.getElementById('remove-payment-btn'),
  });

  form.addEventListener('reset', () => {
    photoUploader.clear();
    paymentUploader.clear();
    setTimeout(() => {
      [...form.elements].forEach((el) => {
        if (el.setCustomValidity) el.setCustomValidity('');
        syncAria(el);
      });
    });
  });

  // --- Local Storage & Records Management ---
  const loadRecords = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  };

  const saveRecords = (records) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch {
      // Ignore quota errors if storage is full
    }
    updateRecordsCount();
  };

  const updateRecordsCount = () => {
    recordsCountEl.textContent = String(loadRecords().length);
  };

  const formatDateDisplay = (isoDate) => {
    if (!isoDate || !isoDate.includes('-')) return isoDate;
    const [y, m, d] = isoDate.split('-');
    return `${d}-${m}-${y}`;
  };

  const generateRegistrationId = () => {
    const num = Math.floor(1000 + Math.random() * 9000);
    return `MW-2026-${num}`;
  };

  // --- Form Submission ---
  const showSubmitError = (message) => {
    submitErrorEl.textContent = message;
    submitErrorEl.hidden = false;
  };

  const clearSubmitError = () => {
    submitErrorEl.textContent = '';
    submitErrorEl.hidden = true;
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearSubmitError();

    if (!form.checkValidity()) {
      const firstInvalid = form.querySelector(':invalid');
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    const photoFile = photoInput.files?.[0];
    if (!photoFile) {
      photoInput.focus();
      return;
    }

    const paymentFile = paymentInput.files?.[0];
    if (!paymentFile) {
      paymentInput.focus();
      return;
    }

    if (!supabaseClient) {
      showSubmitError('Supabase कनेक्शन लोड झाले नाही. कृपया पेज रिफ्रेश करून पुन्हा प्रयत्न करा.');
      return;
    }

    submitBtn.disabled = true;
    const originalBtnText = submitBtn.textContent;
    submitBtn.textContent = 'नोंदणी होत आहे...';

    const registrationCode = generateRegistrationId();
    const safeExt = (name) =>
      name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';

    const stamp = Date.now();
    const photoPath = `${registrationCode}-${stamp}.${safeExt(photoFile.name)}`;
    const paymentPath = `${registrationCode}-fee-${stamp}.${safeExt(paymentFile.name)}`;

    try {
      const [{ error: photoUploadError }, { error: paymentUploadError }] = await Promise.all([
        supabaseClient.storage
          .from(SUPABASE_PHOTO_BUCKET)
          .upload(photoPath, photoFile, {
            contentType: photoFile.type || 'image/jpeg',
            upsert: false,
          }),
        supabaseClient.storage
          .from(SUPABASE_PAYMENT_BUCKET)
          .upload(paymentPath, paymentFile, {
            contentType: paymentFile.type || 'image/jpeg',
            upsert: false,
          }),
      ]);

      if (photoUploadError) {
        throw new Error(`फोटो अपलोड अयशस्वी: ${photoUploadError.message}`);
      }
      if (paymentUploadError) {
        throw new Error(`पेमेंट स्क्रीनशॉट अपलोड अयशस्वी: ${paymentUploadError.message}`);
      }

      const isPaidAndUploaded = Boolean(photoPath && paymentPath);
      const payload = {
        registration_code: registrationCode,
        full_name: fullNameInput.value.trim(),
        address: addressInput.value.trim(),
        mobile: mobileInput.value.trim(),
        dob: dobInput.value,
        photo_path: photoPath,
        payment_screenshot_path: paymentPath,
        status: isPaidAndUploaded ? 'verified' : 'pending',
      };

      const { error: insertError } = await supabaseClient
        .from('registrations')
        .insert(payload);

      if (insertError) {
        throw new Error(`डेटा सेव्ह अयशस्वी: ${insertError.message}`);
      }

      const record = {
        id: registrationCode,
        fullName: payload.full_name,
        address: payload.address,
        mobile: payload.mobile,
        dob: payload.dob,
        photoName: photoFile.name,
        photoPath,
        paymentPath,
        status: payload.status,
        submittedAt: new Date().toLocaleString('mr-IN', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }),
      };

      const records = loadRecords();
      records.push(record);
      saveRecords(records);

      // Populate Confirmation Receipt
      const photoDataUrl = photoUploader.getDataUrl();
      const paymentDataUrl = paymentUploader.getDataUrl();
      currentReceiptData = {
        ...record,
        dobFormatted: formatDateDisplay(record.dob),
        photoDataUrl,
        paymentDataUrl,
      };

      receiptIdEl.textContent = record.id;
      receiptNameEl.textContent = record.fullName;
      receiptAddressEl.textContent = record.address;
      receiptMobileEl.textContent = record.mobile;
      receiptDobEl.textContent = currentReceiptData.dobFormatted;
      receiptTimeEl.textContent = record.submittedAt;
      if (receiptStatusEl) {
        receiptStatusEl.textContent = record.status === 'verified' ? 'Verified' : 'Pending';
      }
      receiptPhotoEl.src = photoDataUrl;
      if (receiptPaymentPhotoEl) {
        receiptPaymentPhotoEl.src = paymentDataUrl;
      }

      form.hidden = true;
      confirmationSection.hidden = false;
      confirmationSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      showSubmitError(
        err instanceof Error
          ? err.message
          : 'नोंदणी करताना तांत्रिक अडचण आली. कृपया पुन्हा प्रयत्न करा.'
      );
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalBtnText;
    }
  });

  const escapeHtml = (str) =>
    String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  downloadReceiptBtn?.addEventListener('click', async () => {
    if (!currentReceiptData) return;
    const d = currentReceiptData;
    const statusLabel = d.status === 'verified' ? 'Verified' : 'Pending';

    if (typeof window.html2pdf !== 'function') {
      window.print();
      return;
    }

    const origText = downloadReceiptBtn.textContent;
    downloadReceiptBtn.disabled = true;
    downloadReceiptBtn.textContent = 'PDF तयार होत आहे...';

    const container = document.createElement('div');
    container.style.cssText =
      'width: 720px; background: #ffffff; color: #1e293b; padding: 24px; font-family: "Noto Sans Devanagari", system-ui, sans-serif; border: 1px solid #cbd5e1; border-radius: 8px;';
    container.innerHTML = `
      <div style="border-bottom: 2px solid #14366e; padding-bottom: 12px; margin-bottom: 16px;">
        <div style="font-size: 12px; font-weight: 700; color: #14366e; margin-bottom: 4px;">MISSION WARDI • पोलीस भरती २०२६-२७</div>
        <h1 style="margin: 0 0 4px; font-size: 20px; color: #14366e;">मिशन वर्दी आयोजित महाडेमो पोलीस भरती 2026-27</h1>
        <div style="font-size: 14px; color: #475569;">नोंदणी क्रमांक: <strong>${escapeHtml(d.id)}</strong></div>
      </div>
      <div style="display: flex; justify-content: space-between; gap: 20px; align-items: flex-start;">
        <div style="flex: 1;">
          <div style="margin-bottom: 10px;"><div style="font-size: 12px; color: #64748b; font-weight: 600;">उमेदवाराचे पूर्ण नाव</div><div style="font-size: 15px; font-weight: 500;">${escapeHtml(d.fullName)}</div></div>
          <div style="margin-bottom: 10px;"><div style="font-size: 12px; color: #64748b; font-weight: 600;">पत्ता</div><div style="font-size: 15px; font-weight: 500;">${escapeHtml(d.address)}</div></div>
          <div style="margin-bottom: 10px;"><div style="font-size: 12px; color: #64748b; font-weight: 600;">मोबाईल क्रमांक</div><div style="font-size: 15px; font-weight: 500;">${escapeHtml(d.mobile)}</div></div>
          <div style="margin-bottom: 10px;"><div style="font-size: 12px; color: #64748b; font-weight: 600;">जन्मतारीख</div><div style="font-size: 15px; font-weight: 500;">${escapeHtml(d.dobFormatted)}</div></div>
          <div style="margin-bottom: 10px;"><div style="font-size: 12px; color: #64748b; font-weight: 600;">नोंदणी वेळ</div><div style="font-size: 15px; font-weight: 500;">${escapeHtml(d.submittedAt)}</div></div>
          <div style="margin-bottom: 10px;"><div style="font-size: 12px; color: #64748b; font-weight: 600;">नोंदणी शुल्क</div><div style="font-size: 15px; font-weight: 500;">₹150/- (Paid • स्क्रीनशॉट प्राप्त)</div></div>
          <div><div style="font-size: 12px; color: #64748b; font-weight: 600;">स्थिती (Status)</div><span style="display: inline-block; background: #dcfce7; color: #166534; padding: 2px 10px; border-radius: 999px; font-weight: 700; font-size: 13px;">${escapeHtml(statusLabel)}</span></div>
        </div>
        <div style="display: flex; flex-direction: column; gap: 14px; align-items: center;">
          <div style="text-align: center;">
            <img src="${d.photoDataUrl}" alt="Passport Photo" style="width: 120px; height: 145px; object-fit: cover; border: 1px solid #cbd5e1; border-radius: 6px; display: block;">
            <div style="font-size: 12px; color: #475569; margin-top: 4px;">पासपोर्ट फोटो</div>
          </div>
          <div style="text-align: center;">
            <img src="${d.paymentDataUrl}" alt="Payment Slip" style="width: 120px; height: 145px; object-fit: cover; border: 1px solid #cbd5e1; border-radius: 6px; display: block;">
            <div style="font-size: 12px; color: #475569; margin-top: 4px;">₹150 पेमेंट स्क्रीनशॉट</div>
          </div>
        </div>
      </div>
      <div style="margin-top: 16px; padding: 12px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; color: #1e3a8a; font-size: 13px; line-height: 1.5;">
        <strong>पावती टीप (Receipt Note):</strong> तुमचे ₹150/- रेजिस्ट्रेशन शुल्क, पेमेंट स्क्रीनशॉट आणि पासपोर्ट फोटो यशस्वीरित्या प्राप्त झाले असून तुमची नोंदणी <strong>${escapeHtml(statusLabel)}</strong> झाली आहे. कृपया ही पावती प्रिंट किंवा सेव्ह करून महाडेमो पोलीस भरतीच्या दिवशी सोबत आणा.
      </div>
    `;

    try {
      await window
        .html2pdf()
        .set({
          margin: 10,
          filename: `Mission-Wardi-${d.id}.pdf`,
          image: { type: 'jpeg', quality: 0.96 },
          html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        })
        .from(container)
        .save();
    } catch {
      window.print();
    } finally {
      downloadReceiptBtn.disabled = false;
      downloadReceiptBtn.textContent = origText;
    }
  });

  printReceiptBtn.addEventListener('click', () => {
    window.print();
  });

  newRegistrationBtn.addEventListener('click', () => {
    form.reset();
    currentReceiptData = null;
    confirmationSection.hidden = true;
    form.hidden = false;
    fullNameInput.focus();
  });

  // --- Records Dialog & CSV Export ---
  const renderRecordsTable = () => {
    const records = loadRecords();
    recordsTbody.textContent = '';

    if (records.length === 0) {
      recordsTable.hidden = true;
      recordsEmpty.hidden = false;
      exportCsvBtn.disabled = true;
      clearRecordsBtn.disabled = true;
      return;
    }

    recordsTable.hidden = false;
    recordsEmpty.hidden = true;
    exportCsvBtn.disabled = false;
    clearRecordsBtn.disabled = false;

    records.forEach((rec, index) => {
      const tr = document.createElement('tr');
      const cells = [
        String(index + 1),
        rec.id,
        rec.fullName,
        rec.mobile,
        formatDateDisplay(rec.dob),
        rec.address,
      ];
      cells.forEach((text) => {
        const td = document.createElement('td');
        td.textContent = text;
        tr.appendChild(td);
      });
      recordsTbody.appendChild(tr);
    });
  };

  openRecordsBtn.addEventListener('click', () => {
    renderRecordsTable();
    recordsDialog.showModal();
  });

  closeRecordsBtn.addEventListener('click', () => {
    recordsDialog.close();
  });

  recordsDialog.addEventListener('click', (e) => {
    if (e.target === recordsDialog) recordsDialog.close();
  });

  exportCsvBtn.addEventListener('click', () => {
    const records = loadRecords();
    if (!records.length) return;

    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = ['Registration ID', 'Full Name', 'Mobile', 'DOB', 'Address', 'Photo File', 'Submitted At'];
    const rows = records.map((r) => [
      r.id,
      r.fullName,
      r.mobile,
      formatDateDisplay(r.dob),
      r.address,
      r.photoName,
      r.submittedAt,
    ]);

    const csvContent =
      '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mission-wardi-registrations-${todayIso}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  });

  clearRecordsBtn.addEventListener('click', () => {
    saveRecords([]);
    renderRecordsTable();
  });

  updateRecordsCount();

  // Instant visual preview of the post-submission receipt via ?preview=receipt
  if (new URLSearchParams(window.location.search).get('preview') === 'receipt') {
    const samplePhotoSvg =
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="220" height="270" viewBox="0 0 220 270"><rect width="220" height="270" fill="#e2e8f0"/><circle cx="110" cy="95" r="42" fill="#94a3b8"/><path d="M40 245c0-42 31-72 70-72s70 30 70 72" fill="#94a3b8"/><text x="110" y="260" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#334155">Sample Passport Photo</text></svg>'
      );
    const sampleSlipSvg =
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="220" height="270" viewBox="0 0 220 270"><rect width="220" height="270" fill="#ecfdf5"/><rect x="16" y="18" width="188" height="234" rx="10" fill="#ffffff" stroke="#86efac" stroke-width="2"/><circle cx="110" cy="76" r="24" fill="#16a34a"/><path d="M98 76l8 8 16-16" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/><text x="110" y="128" text-anchor="middle" font-family="sans-serif" font-size="18" font-weight="bold" fill="#166534">Paid ₹150</text><text x="110" y="156" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#475569">UPI Transaction Verified</text><text x="110" y="220" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#64748b">Sample Payment Slip</text></svg>'
      );

    currentReceiptData = {
      id: 'MW-2026-4821',
      fullName: 'नमुना उमेदवार (Sample Candidate)',
      address: 'मु. पो. जालना, ता. जालना, जि. जालना - 431203',
      mobile: '9876543210',
      dob: '2003-05-15',
      dobFormatted: '15-05-2003',
      status: 'verified',
      submittedAt: new Date().toLocaleString('mr-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
      photoDataUrl: samplePhotoSvg,
      paymentDataUrl: sampleSlipSvg,
    };

    receiptIdEl.textContent = currentReceiptData.id;
    receiptNameEl.textContent = currentReceiptData.fullName;
    receiptAddressEl.textContent = currentReceiptData.address;
    receiptMobileEl.textContent = currentReceiptData.mobile;
    receiptDobEl.textContent = currentReceiptData.dobFormatted;
    receiptTimeEl.textContent = currentReceiptData.submittedAt;
    if (receiptStatusEl) receiptStatusEl.textContent = 'Verified';
    receiptPhotoEl.src = currentReceiptData.photoDataUrl;
    if (receiptPaymentPhotoEl) receiptPaymentPhotoEl.src = currentReceiptData.paymentDataUrl;

    form.hidden = true;
    confirmationSection.hidden = false;
  }
})();
