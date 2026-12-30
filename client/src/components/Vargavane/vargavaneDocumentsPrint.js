import { getCompanyLogo, DEFAULT_LOGO_PATH, getHandshakeLogo, DEFAULT_HANDSHAKE_PATH } from '../../services/organizationService';
import { getShareholderSharesCount } from '../../services/api';
import { getAbsoluteAssetUrl } from '../SugarAllotment/sugarReceiptPrint';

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

/**
 * Prints a neat, single-page A4 Portrait "ಶೇರು ವರ್ಗಾವಣೆ ಅರ್ಜಿಗೆ ಸಲ್ಲಿಸಬೇಕಾದ ದಾಖಲೆಗಳು"
 * notice & checklist sheet using Google Anek Kannada font.
 * - Common for all when `record` is null.
 * - Includes particular shareholder details card when `record` is provided.
 */
export function printVargavaneDocumentsChecklist(record = null) {
  const logoSrc = getAbsoluteAssetUrl(getCompanyLogo() || DEFAULT_LOGO_PATH);
  const handshakeSrc = getAbsoluteAssetUrl(getHandshakeLogo() || DEFAULT_HANDSHAKE_PATH);
  const now = new Date();
  const printDate = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;

  let shareholderBoxHtml = '';
  if (record) {
    const shareNo = record.share_no || record.existing_share_number || record.share_number || '—';
    const shName = record.shareholder_name || record.existing_shareholder_name || record.name || '—';
    const shPlace = record.shareholder_place || record.place || record.village_name || '—';
    const transfereeName = record.transferee_name || record.new_shareholder_name || '';
    const transfereePlace = record.transferee_place || shPlace;
    const mobile = record.transferee_mobile || record.mobile || record.mobile_no || '';
    const appId = record.receipt_no || record.transfer_id || '';
    const regDate = formatRegDate(record.reg_date || record.registration_date || record.date);
    const sharesCount = getShareholderSharesCount(record) || parseInt(record.no_of_shares || record.number_of_shares || 1, 10) || 1;
    const totalAmt = Number(record.total_amount || record.share_value || record.receipt_amount || 0);

    shareholderBoxHtml = `
      <div class="card-section">
        <div class="card-hdr">
          <span>ಶೇರುದಾರರ / ವರ್ಗಾವಣೆ ಅರ್ಜಿ ವಿವರ</span>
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
          ${transfereeName ? `
          <tr>
            <td class="sh-lbl">ಶೇರು ಪಡೆಯುವವರು<span class="sh-sub">Transferee Name</span></td>
            <td class="sh-val">${esc(transfereeName)}</td>
            <td class="sh-lbl">ಸ್ಥಳ<span class="sh-sub">Place</span></td>
            <td class="sh-val">${esc(transfereePlace)}</td>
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

  const transferorDocs = [
    { text: 'ಕಾರ್ಖಾನೆಯ ಶೇರು ಸರ್ಟಿಫಿಕೇಟ್' },
    {
      text: '500/- ರೂಪಾಯಿ ಬಾಂಡ ಪೇಪರ್ ಒಪ್ಪಿಗೆಯ ಕೋರ್ಟ ನೋಟ್ರಿ',
      sub: ['1 ಪಾರ್ಟಿ - ಬಿಟ್ಟುಕೊಡುವವರು', '2 ಪಾರ್ಟಿ - ಶ್ರೀ ಭೀ. ಸ. ಸ. ಕಾ. ನಿ. ಮರಗೂರ']
    },
    { text: 'ಆಧಾರ ಕಾರ್ಡ ಜೇರಾಕ್ಸ್' },
    { text: 'ಪೋಟೋ – 05' }
  ];

  const transfereeDocs = [
    { text: 'ಶೇರು ವರ್ಗಾವಣೆ ವಿನಂತಿ ಪತ್ರ' },
    {
      text: '500/- ರೂಪಾಯಿ ಬಾಂಡ ಪೇಪರ್ ಒಪ್ಪಿಗೆಯ ಕೋರ್ಟ ನೋಟ್ರಿ',
      sub: ['1 ಪಾರ್ಟಿ - ಶೇರು ವರ್ಗಾಯಿಸಿಕೊಳ್ಳುವವರು', '2 ಪಾರ್ಟಿ - ಶ್ರೀ ಭೀ. ಸ. ಸ. ಕಾ. ನಿ. ಮರಗೂರ']
    },
    { text: 'ಆಧಾರ ಕಾರ್ಡ್' },
    { text: 'ಪೋಟೋ – 06' },
    { text: 'ಜಮೀನ ಪಹಣಿ ಉತಾರಿ' },
    { text: 'ಗ್ರಾಮ ಲೆಕ್ಕಾಧಿಕಾರಿಗಳ ಕಾರ್ಯವ್ಯಾಪ್ತಿಯಲ್ಲಿ ಬರುವಂತಹ ಶೇರು ಪಡೆದುಕೊಳ್ಳುವವರು ಕನಿಷ್ಠ ಒಂದು ಎಕರೆ ಕಬ್ಬು ಬೆಳೆಯುವ ಬಗ್ಗೆ ಪ್ರಮಾಣ ಪತ್ರ' },
    { text: 'ನಾಮಿನಲ್ ಸದಸ್ಯತ್ವದ ಪ್ರವೇಶ ಫೀ – 570/- ತುಂಬಬೇಕು ಮತ್ತು ರಸೀದಿ ಪಡೆದುಕೊಳ್ಳಬೇಕು' }
  ];

  const renderRows = (list) => list.map((item, i) => `
    <tr>
      <td class="col-sl">${i + 1})</td>
      <td class="col-txt">
        <div>${esc(item.text)}</div>
        ${item.sub ? `<div class="sub-list">${item.sub.map(s => `<div>${esc(s)}</div>`).join('')}</div>` : ''}
      </td>
    </tr>
  `).join('');

  const html = `<!DOCTYPE html>
<html lang="kn">
<head>
  <meta charset="UTF-8" />
  <title>Vargavane_Documents_Checklist${record ? `_${esc(record.share_no || '')}` : ''}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Anek+Kannada:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>
    @page {
      size: A4 portrait;
      margin: 7mm 10mm;
    }
    * { box-sizing: border-box; }
    body {
      font-family: 'Anek Kannada', 'Noto Sans Kannada', sans-serif;
      background: #ffffff;
      color: #0f172a;
      margin: 0;
      padding: 0;
      line-height: 1.3;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page-frame {
      border: 2px solid #0f172a;
      border-radius: 6px;
      padding: 9px 12px;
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
      margin-bottom: 6px;
    }
    .hdr-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 5px 10px;
      gap: 10px;
      background: #ffffff;
    }
    .hdr-logo { width: 44px; height: 44px; object-fit: contain; flex-shrink: 0; }
    .hdr-handshake { width: 64px; height: 44px; object-fit: contain; flex-shrink: 0; }
    .hdr-center { flex: 1; text-align: center; }
    .hdr-kn {
      font-size: 16.5px;
      font-weight: 800;
      color: #000000;
      line-height: 1.18;
    }
    .hdr-en {
      font-size: 8px;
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
      padding: 2.5px 10px;
      font-size: 11px;
      font-weight: 700;
      background: #f1f5f9;
      color: #0f172a;
    }
    .hdr-dept {
      font-size: 12.5px;
      font-weight: 800;
      letter-spacing: 0.3px;
    }

    /* Title Banner */
    .doc-title-wrap {
      text-align: center;
      margin: 2px 0 6px 0;
    }
    .doc-title {
      display: inline-block;
      font-size: 15.5px;
      font-weight: 800;
      color: #000000;
      padding: 2px 14px;
      border-bottom: 2px solid #0f172a;
    }
    .doc-subtitle {
      font-size: 8px;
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
      margin-bottom: 6px;
    }
    .card-hdr {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #f1f5f9;
      border-bottom: 1.5px solid #0f172a;
      padding: 3px 10px;
      font-size: 11px;
      font-weight: 800;
      color: #0f172a;
    }
    .card-hdr-en {
      font-size: 7.5px;
      font-weight: 700;
      color: #475569;
      letter-spacing: 0.7px;
    }

    /* Shareholder Grid */
    .sh-grid { width: 100%; border-collapse: collapse; }
    .sh-grid td {
      border-top: 1px solid #cbd5e1;
      border-right: 1px solid #cbd5e1;
      padding: 3px 8px;
      vertical-align: middle;
    }
    .sh-grid tr:first-child td { border-top: none; }
    .sh-grid td:last-child { border-right: none; }
    .sh-lbl {
      font-weight: 700;
      font-size: 10px;
      color: #1e293b;
      background: #f8fafc;
      width: 23%;
      line-height: 1.12;
    }
    .sh-sub {
      display: block;
      font-size: 7px;
      font-weight: 600;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      margin-top: 1px;
    }
    .sh-val {
      font-weight: 700;
      font-size: 11px;
      color: #000000;
      width: 27%;
    }
    .sh-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 700; }

    /* Documents Table */
    .doc-table { width: 100%; border-collapse: collapse; }
    .doc-table td {
      border-top: 1px solid #cbd5e1;
      border-right: 1px solid #cbd5e1;
      padding: 3.5px 9px;
      font-size: 11.5px;
      font-weight: 600;
      color: #000000;
      vertical-align: top;
      line-height: 1.32;
    }
    .doc-table tr:first-child td { border-top: none; }
    .doc-table td:last-child { border-right: none; }
    .col-sl { width: 7%; text-align: center; font-weight: 800; font-size: 11.5px; }
    .col-txt { width: 93%; }
    .sub-list {
      margin-top: 2px;
      padding-left: 14px;
      font-size: 11px;
      font-weight: 600;
      color: #1e293b;
      line-height: 1.3;
    }

    /* Timing Banner */
    .timing-box {
      text-align: center;
      font-size: 11.5px;
      font-weight: 700;
      color: #0f172a;
      margin: 5px 0 6px 0;
      padding: 5px 10px;
      border: 1.5px dashed #334155;
      border-radius: 5px;
      background: #f8fafc;
      line-height: 1.4;
    }

    /* Bottom Footer & Contact Card */
    .footer-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
      border-top: 1.5px solid #cbd5e1;
      padding-top: 6px;
    }
    .footer-left {
      font-size: 9.5px;
      color: #475569;
      font-weight: 600;
      line-height: 1.4;
    }
    .contact-card {
      border: 1.5px solid #0f172a;
      border-radius: 5px;
      overflow: hidden;
      min-width: 205px;
    }
    .contact-hdr {
      background: #f1f5f9;
      border-bottom: 1px solid #0f172a;
      padding: 2.5px 10px;
      font-size: 10px;
      font-weight: 800;
      color: #0f172a;
    }
    .contact-body {
      padding: 4px 10px;
      font-size: 11.5px;
      font-weight: 700;
      color: #000000;
      line-height: 1.35;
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
        <div class="doc-title">ಶೇರು ವರ್ಗಾವಣೆ ಅರ್ಜಿಗೆ ಸಲ್ಲಿಸಬೇಕಾದ ದಾಖಲೆಗಳು</div>
        <div class="doc-subtitle">Required Documents Checklist for Share Vargavane Transfer</div>
      </div>

      ${shareholderBoxHtml}

      <div class="card-section">
        <div class="card-hdr">
          <span>✓ ಶೇರು ವರ್ಗಾವಣೆ ಮಾಡುವವರ ದಾಖಲೆಗಳು</span>
          <span class="card-hdr-en">TRANSFEROR DOCUMENTS</span>
        </div>
        <table class="doc-table">
          <tbody>
            ${renderRows(transferorDocs)}
          </tbody>
        </table>
      </div>

      <div class="card-section">
        <div class="card-hdr">
          <span>✓ ಶೇರು ವರ್ಗಾಯಿಸಿ ಕೊಳ್ಳುವವರ ದಾಖಲೆಗಳು</span>
          <span class="card-hdr-en">TRANSFEREE DOCUMENTS</span>
        </div>
        <table class="doc-table">
          <tbody>
            ${renderRows(transfereeDocs)}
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
