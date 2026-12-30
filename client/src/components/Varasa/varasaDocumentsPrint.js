import { getCompanyLogo, DEFAULT_LOGO_PATH, getHandshakeLogo, DEFAULT_HANDSHAKE_PATH } from '../../services/organizationService';
import { getShareholderSharesCount } from '../../services/api';
import { getAbsoluteAssetUrl } from '../SugarAllotment/sugarReceiptPrint';

function printInPlace(html) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  let printed = false;
  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 500);
  };

  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    try {
      const win = iframe.contentWindow;
      if (!win) return;
      win.onafterprint = cleanup;
      win.focus();
      win.print();
      // Fallback cleanup if onafterprint does not fire
      setTimeout(cleanup, 120000);
    } catch (e) {
      console.error('In-place print failed:', e);
      cleanup();
    }
  };

  const win = iframe.contentWindow;
  if (win?.document?.fonts?.ready) {
    win.document.fonts.ready
      .then(() => setTimeout(triggerPrint, 350))
      .catch(() => setTimeout(triggerPrint, 600));
  } else {
    iframe.onload = () => setTimeout(triggerPrint, 450);
    setTimeout(triggerPrint, 1000);
  }
}

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatRegDate(val) {
  if (!val || val === '—' || val === '-') return '—';
  const clean = String(val).trim();
  const num = Number(clean);
  if (!isNaN(num) && num > 1000 && num < 70000 && !clean.includes('/') && !clean.includes('-')) {
    const d = new Date(Math.round((num - 25569) * 86400 * 1000));
    if (!isNaN(d.getTime())) {
      return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
    }
  }
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return clean;
}

/**
 * Prints a neat, executive A4 Portrait "ಶೇರು ವರಸಾ ಅರ್ಜಿಗೆ ಸಲ್ಲಿಸಬೇಕಾದ ದಾಖಲೆಗಳು"
 * notice & checklist sheet using Google Anek Kannada font.
 * - Common for all when `record` is null.
 * - Includes particular shareholder/applicant details card when `record` is provided.
 */
export function printVarasaDocumentsChecklist(record = null) {
  const logoSrc = getAbsoluteAssetUrl(getCompanyLogo() || DEFAULT_LOGO_PATH);
  const handshakeSrc = getAbsoluteAssetUrl(getHandshakeLogo() || DEFAULT_HANDSHAKE_PATH);
  const now = new Date();
  const printDate = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;

  let shareholderBoxHtml = '';
  if (record) {
    const shareNo = record.share_no || record.existing_share_number || record.share_number || '—';
    const shName = record.shareholder_name || record.existing_shareholder_name || record.name || '—';
    const shPlace = record.shareholder_place || record.place || record.village_name || '—';
    const heirName = record.varasa_member || record.heir_name || '';
    const heirRel = record.heir_relationship || record.relationship || '';
    const heirPlace = record.heir_place || shPlace;
    const heirTaluk = record.heir_taluk || record.taluk || 'ಚಡಚಣ';
    const mobile = record.heir_mobile || record.mobile || record.mobile_no || '';
    const appId = record.receipt_no || record.transfer_id || '';
    const regDate = formatRegDate(record.reg_date || record.registration_date || record.date);
    const sharesCount = getShareholderSharesCount(record) || parseInt(record.no_of_shares || record.number_of_shares || 1, 10) || 1;
    const totalAmt = Number(record.total_amount || record.share_value || record.receipt_amount || 0);

    shareholderBoxHtml = `
      <div class="card-section">
        <div class="card-hdr">
          <span>ಶೇರುದಾರರ / ವಾರಸಾ ಅರ್ಜಿ ವಿವರ</span>
          <span class="card-hdr-en">SHAREHOLDER DETAILS</span>
        </div>
        <table class="sh-grid">
          <tr>
            <td class="sh-lbl">ಷೇರು ಸಂಖ್ಯೆ<span class="sh-sub">Share No</span></td>
            <td class="sh-val sh-mono">${esc(shareNo)}</td>
            <td class="sh-lbl">ನೋಂದಣಿ ದಿನಾಂಕ<span class="sh-sub">Reg. Date</span></td>
            <td class="sh-val sh-mono">${esc(regDate)}</td>
          </tr>
          <tr>
            <td class="sh-lbl">ಮೂಲ ಶೇರುದಾರರು<span class="sh-sub">Shareholder Name</span></td>
            <td class="sh-val">${esc(shName)}</td>
            <td class="sh-lbl">ಮೂಲ ಸ್ಥಳ<span class="sh-sub">Village / Place</span></td>
            <td class="sh-val">${esc(shPlace)}</td>
          </tr>
          <tr>
            <td class="sh-lbl">ಷೇರುಗಳ ಸಂಖ್ಯೆ<span class="sh-sub">No. of Shares</span></td>
            <td class="sh-val sh-mono">${esc(sharesCount)}</td>
            <td class="sh-lbl">ಒಟ್ಟು ಮೊತ್ತ<span class="sh-sub">Total Amount</span></td>
            <td class="sh-val sh-mono">₹ ${totalAmt.toLocaleString('en-IN')}</td>
          </tr>
          ${heirName ? `
          <tr>
            <td class="sh-lbl">ವಾರಸುದಾರರ ಹೆಸರು<span class="sh-sub">Applicant / Heir</span></td>
            <td class="sh-val">${esc(heirName)}${heirRel ? ` (${esc(heirRel)})` : ''}</td>
            <td class="sh-lbl">ಸ್ಥಳ & ತಾಲೂಕು<span class="sh-sub">Place & Taluk</span></td>
            <td class="sh-val">${esc(heirPlace)}, ತಾ॥ ${esc(heirTaluk)}</td>
          </tr>
          ` : ''}
          ${(mobile || appId) ? `
          <tr>
            <td class="sh-lbl">ರಶೀದಿ / ಅರ್ಜಿ ನಂ<span class="sh-sub">Receipt / App No</span></td>
            <td class="sh-val sh-mono">${esc(appId || '—')}</td>
            <td class="sh-lbl">ಮೊಬೈಲ್ ಸಂಖ್ಯೆ<span class="sh-sub">Mobile No</span></td>
            <td class="sh-val sh-mono">${esc(mobile || '—')}</td>
          </tr>
          ` : ''}
        </table>
      </div>
    `;
  }

  const docs = [
    'ಮರಣ ಪ್ರಮಾಣ ಪತ್ರ',
    'ಉತ್ತರ ಜೀವತ ಪ್ರಮಾಣ ಪತ್ರ',
    'ಉತ್ತರ ಜೀವತದಲ್ಲಿ ಇರುವ ಎಲ್ಲರ ಆಧಾರ ಕಾರ್ಡ ಜಿರಾಕ್ಸ ಪ್ರತಿ ಮತ್ತು ಪ್ರತಿಯೊಬ್ಬರ ಪಾಸ್-ಪೊರ್ಟ ಪೋಟೋ ಹಾಗೂ ಎಲ್ಲರೂ ಕಛೇರಿಯ ಸಮಕ್ಷಮದಲ್ಲಿ ಅರ್ಜಿ ಮೇಲೆ ಸಹಿ ಮಾಡತಕ್ಕದು',
    'ವಾರಸಾ ಮಾಡಿಕೊಳ್ಳುವವರ ಪೋಟೋ – 06',
    'ಜಮೀನ ಪಾಣಿ ಉತಾರಿ',
    'ನಾಮಿನಲ್ ಸದಸ್ಯತ್ವದ ಪ್ರವೇಶ ಫೀ – 570 /- ತುಂಬಬೇಕು ಮತ್ತು ರಸೀದಿ ಪಡೆದುಕೊಳ್ಳಬೇಕು'
  ];

  const html = `<!DOCTYPE html>
<html lang="kn">
<head>
  <meta charset="UTF-8" />
  <title>Varasa_Documents_Checklist${record ? `_${esc(record.share_no || '')}` : ''}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Anek+Kannada:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>
    @page {
      size: A4 portrait;
      margin: 8mm 10mm;
    }
    * { box-sizing: border-box; }
    body {
      font-family: 'Anek Kannada', 'Noto Sans Kannada', sans-serif;
      background: #ffffff;
      color: #0f172a;
      margin: 0;
      padding: 0;
      line-height: 1.35;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page-frame {
      border: 2px solid #0f172a;
      border-radius: 6px;
      padding: 10px 14px;
      page-break-inside: avoid;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    /* Official Dual-Emblem Statutory Header */
    .hdr-box {
      border: 1.5px solid #0f172a;
      border-radius: 5px;
      overflow: hidden;
      margin-bottom: 8px;
    }
    .hdr-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 10px;
      gap: 10px;
      background: #ffffff;
    }
    .hdr-logo { width: 48px; height: 48px; object-fit: contain; flex-shrink: 0; }
    .hdr-handshake { width: 68px; height: 46px; object-fit: contain; flex-shrink: 0; }
    .hdr-center { flex: 1; text-align: center; }
    .hdr-kn {
      font-size: 17.5px;
      font-weight: 800;
      color: #000000;
      line-height: 1.2;
    }
    .hdr-en {
      font-size: 8.5px;
      font-weight: 700;
      color: #334155;
      letter-spacing: 0.9px;
      margin-top: 1px;
    }
    .hdr-sub {
      border-top: 1.5px solid #0f172a;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 3px 10px;
      font-size: 11.5px;
      font-weight: 700;
      background: #f1f5f9;
      color: #0f172a;
    }
    .hdr-dept {
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.3px;
    }

    /* Title Banner */
    .doc-title-wrap {
      text-align: center;
      margin: 2px 0 8px 0;
    }
    .doc-title {
      display: inline-block;
      font-size: 16.5px;
      font-weight: 800;
      color: #000000;
      padding: 2px 14px;
      border-bottom: 2px solid #0f172a;
    }
    .doc-subtitle {
      font-size: 8.5px;
      font-weight: 700;
      color: #64748b;
      letter-spacing: 1px;
      margin-top: 2px;
      text-transform: uppercase;
    }

    /* Shared Card Section */
    .card-section {
      border: 1.5px solid #0f172a;
      border-radius: 5px;
      overflow: hidden;
      margin-bottom: 8px;
    }
    .card-hdr {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #f1f5f9;
      border-bottom: 1.5px solid #0f172a;
      padding: 4px 10px;
      font-size: 11px;
      font-weight: 800;
      color: #0f172a;
    }
    .card-hdr-en {
      font-size: 8px;
      font-weight: 700;
      color: #475569;
      letter-spacing: 0.7px;
    }

    /* Shareholder Grid */
    .sh-grid { width: 100%; border-collapse: collapse; }
    .sh-grid td {
      border-top: 1px solid #cbd5e1;
      border-right: 1px solid #cbd5e1;
      padding: 3.5px 8px;
      vertical-align: middle;
    }
    .sh-grid tr:first-child td { border-top: none; }
    .sh-grid td:last-child { border-right: none; }
    .sh-lbl {
      font-weight: 700;
      font-size: 10.5px;
      color: #1e293b;
      background: #f8fafc;
      width: 23%;
      line-height: 1.15;
    }
    .sh-sub {
      display: block;
      font-size: 7.5px;
      font-weight: 600;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      margin-top: 1px;
    }
    .sh-val {
      font-weight: 700;
      font-size: 11.5px;
      color: #000000;
      width: 27%;
    }
    .sh-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 700; }

    /* Documents Checklist Table */
    .doc-table { width: 100%; border-collapse: collapse; }
    .doc-table th {
      background: #f8fafc;
      border-bottom: 1.5px solid #0f172a;
      border-right: 1px solid #cbd5e1;
      padding: 4px 8px;
      font-size: 10.5px;
      font-weight: 800;
      color: #0f172a;
      text-align: center;
    }
    .doc-table th:last-child { border-right: none; }
    .doc-table td {
      border-top: 1px solid #cbd5e1;
      border-right: 1px solid #cbd5e1;
      padding: 5.5px 10px;
      font-size: 12.5px;
      font-weight: 600;
      color: #000000;
      vertical-align: middle;
      line-height: 1.38;
    }
    .doc-table tr:first-child td { border-top: none; }
    .doc-table td:last-child { border-right: none; }
    .col-sl { width: 8%; text-align: center; font-weight: 800; font-size: 12.5px; }
    .col-txt { width: 92%; }

    /* Timing Banner */
    .timing-box {
      text-align: center;
      font-size: 12px;
      font-weight: 700;
      color: #0f172a;
      margin: 6px 0 8px 0;
      padding: 6px 10px;
      border: 1.5px dashed #334155;
      border-radius: 5px;
      background: #f8fafc;
      line-height: 1.45;
    }

    /* Bottom Footer & Contact Card */
    .footer-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
      border-top: 1.5px solid #cbd5e1;
      padding-top: 8px;
    }
    .footer-left {
      font-size: 10px;
      color: #475569;
      font-weight: 600;
      line-height: 1.45;
    }
    .contact-card {
      border: 1.5px solid #0f172a;
      border-radius: 5px;
      overflow: hidden;
      min-width: 215px;
    }
    .contact-hdr {
      background: #f1f5f9;
      border-bottom: 1px solid #0f172a;
      padding: 3px 10px;
      font-size: 10.5px;
      font-weight: 800;
      color: #0f172a;
    }
    .contact-body {
      padding: 5px 10px;
      font-size: 12px;
      font-weight: 700;
      color: #000000;
      line-height: 1.4;
    }
  </style>
</head>
<body>
  <div class="page-frame">
    <div>
      <div class="hdr-box">
        <div class="hdr-top">
          <img src="${logoSrc}" class="hdr-logo" onerror="this.style.display='none'" />
          <div class="hdr-center">
            <div class="hdr-kn">ಶ್ರೀ ಭೀಮಾಶಂಕರ ಸಹಕಾರಿ ಸಕ್ಕರೆ ಕಾರ್ಖಾನೆ ನಿ, ಮರಗೂರ</div>
            <div class="hdr-en">SRI BHIMASHANKAR SAHAKARI SAKKARE KARKHANE NIYAMIT MARGUR</div>
          </div>
          <img src="${handshakeSrc}" class="hdr-handshake" onerror="this.style.display='none'" />
        </div>
        <div class="hdr-sub">
          <span>ತಾಲೂಕ|| ಚಡಚಣ</span>
          <span class="hdr-dept">ಶೇರು ವಿಭಾಗ</span>
          <span>ಜಿಲ್ಲಾ|| ವಿಜಯಪುರ</span>
        </div>
      </div>

      <div class="doc-title-wrap">
        <div class="doc-title">ಶೇರು ವರಸಾ ಅರ್ಜಿಗೆ ಸಲ್ಲಿಸಬೇಕಾದ ದಾಖಲೆಗಳು</div>
        <div class="doc-subtitle">Required Documents Checklist for Share Varasa Transfer</div>
      </div>

      ${shareholderBoxHtml}

      <div class="card-section">
        <div class="card-hdr">
          <span>ಅಗತ್ಯ ದಾಖಲೆಗಳ ಪಟ್ಟಿ (Documents Checklist)</span>
          <span class="card-hdr-en">MANDATORY ENCLOSURES</span>
        </div>
        <table class="doc-table">
          <thead>
            <tr>
              <th style="width:8%;">ಕ್ರ.ಸಂ.</th>
              <th style="width:92%;text-align:left;">ದಾಖಲೆಯ ವಿವರ (Document Description)</th>
            </tr>
          </thead>
          <tbody>
            ${docs.map((txt, i) => `
              <tr>
                <td class="col-sl">${i + 1})</td>
                <td class="col-txt">${esc(txt)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="timing-box">
        <div>ಕಛೇರಿ ಹಾಗೂ ದೂರವಾಣಿ ಕರೆಗಳಿಗೆ ಸಂಪರ್ಕಿಸುವ ಸಮಯ: ಮುಂಜಾನೆ 10:30 ರಿಂದ ಸಾಯಂಕಾಲ 5:00 ವರೆಗೆ</div>
        <div>(ಸರ್ಕಾರಿ ಮತ್ತು ಕಾರ್ಖಾನೆಯ ರಜೆ ದಿನಗಳನ್ನು ಹೊರತುಪಡಿಸಿ)</div>
      </div>
    </div>

    <div class="footer-row">
      <div class="footer-left">
        <div>ಸೂಚನೆ: ಎಲ್ಲಾ ದಾಖಲೆಗಳೊಂದಿಗೆ ಮೂಲ ಶೇರು ಪತ್ರ / ರಶೀದಿ ತರತಕ್ಕದ್ದು.</div>
        ${record ? `<div>ಶೇರು ನಂ: ${esc(record.share_no || record.existing_share_number || '—')} • ಮುದ್ರಣ: ${esc(printDate)}</div>` : `<div>ಮುದ್ರಣ ದಿನಾಂಕ: ${esc(printDate)}</div>`}
      </div>
      <div class="contact-card">
        <div class="contact-hdr">ಹೆಚ್ಚಿನ ಮಾಹಿತಿಗೆ ಸಂಪರ್ಕಿಸಿ (Contact)</div>
        <div class="contact-body">
          <div>ಶೇರು ವಿಭಾಗ ಅಧಿಕಾರಿ</div>
          <div>ಶ್ರೀ ಎಮ್. ಎನ್. ಪೊದ್ದಾರ</div>
          <div>ಮೊ ನಂ :- +916362267344</div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;

  printInPlace(html);
}
