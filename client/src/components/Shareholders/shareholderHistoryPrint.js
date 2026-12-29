import { getCompanyLogo, DEFAULT_LOGO_PATH } from '../../services/organizationService';
import { getShareholderSharesCount } from '../../services/api';
import { openPrintDialog, COOP_HANDSHAKE_BASE64, getAbsoluteAssetUrl } from '../SugarAllotment/sugarReceiptPrint';

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatDateDisplay(val) {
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
 * Opens an official A4 black-on-white Shareholder History Report print window.
 */
export function printShareholderHistoryReport(sh = {}, history = {}) {
  const logoSrc = getAbsoluteAssetUrl(getCompanyLogo() || DEFAULT_LOGO_PATH);
  const handshakeSrc = COOP_HANDSHAKE_BASE64;
  const now = new Date();
  const printDate = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;

  const shareNo = sh.share_no || sh.share_number || sh.id || '—';
  const name = sh.shareholder_name || sh.name || sh.full_name || '—';
  const place = sh.place || sh.village_name || '—';
  const taluk = sh.taluk || 'ಚಡಚಣ';
  const category = sh.schedule_cast || sh.category || 'ಅ - ವರ್ಗ';
  const sharesCount = getShareholderSharesCount(sh);
  const totalAmount = Number(sh.total_amount || sh.receipt_amount || 0);
  const timeline = Array.isArray(history?.timeline) ? history.timeline : [];
  const transactions = Array.isArray(history?.transactions) ? history.transactions : [];
  const allotments = Array.isArray(history?.sugarAllotments) ? history.sugarAllotments : [];

  const timelineRowsHtml = timeline.length === 0
    ? `<tr><td colspan="5" style="text-align:center;padding:14px;color:#555;">ಯಾವುದೇ ಇತಿಹಾಸ ದಾಖಲೆಗಳು ಲಭ್ಯವಿಲ್ಲ (No history events found)</td></tr>`
    : timeline.map((evt, idx) => {
        const extraTags = [];
        if (evt.details) {
          if (evt.details.deceased_holder) extraTags.push(`ಮೂಲ ಶೇರುದಾರರು: <b>${esc(evt.details.deceased_holder)}</b>`);
          if (evt.details.heir_name) extraTags.push(`ವಾರಸುದಾರರು: <b>${esc(evt.details.heir_name)}</b>`);
          if (evt.details.transferor) extraTags.push(`ವರ್ಗಾವಣೆದಾರರು: <b>${esc(evt.details.transferor)}</b>`);
          if (evt.details.transferee) extraTags.push(`ಪಡೆದವರು: <b>${esc(evt.details.transferee)}</b>`);
          if (evt.details.relationship) extraTags.push(`ಸಂಬಂಧ: ${esc(evt.details.relationship)}`);
          if (evt.details.combined_share_no_str) extraTags.push(`ವಿಲೀನ ಷೇರುಗಳು: #${esc(evt.details.combined_share_no_str)}`);
          if (evt.details.merged_into_share_no) extraTags.push(`ವಿಲೀನಗೊಂಡ ಖಾತೆ: #${esc(evt.details.merged_into_share_no)}`);
          if (evt.details.tharava_no) extraTags.push(`ಠರಾವು ನಂ: ${esc(evt.details.tharava_no)}`);
          if (evt.details.receipt_no) extraTags.push(`ರಶೀದಿ ನಂ: ${esc(evt.details.receipt_no)}`);
          if (evt.details.total_amount) extraTags.push(`ಮೊತ್ತ: ₹${Number(evt.details.total_amount).toLocaleString('en-IN')}`);
        }
        return `
          <tr>
            <td style="text-align:center;font-family:monospace;">${idx + 1}</td>
            <td style="text-align:center;font-family:monospace;white-space:nowrap;">${esc(formatDateDisplay(evt.date))}</td>
            <td style="font-weight:700;">${esc(evt.title || evt.type || 'Event')}</td>
            <td>
              <div>${esc(evt.description || '—')}</div>
              ${extraTags.length > 0 ? `<div style="margin-top:3px;font-size:10px;color:#222;">${extraTags.join(' • ')}</div>` : ''}
            </td>
            <td style="text-align:center;font-size:10.5px;">${esc(evt.performed_by || 'System')}</td>
          </tr>
        `;
      }).join('');

  const txSectionHtml = transactions.length === 0 ? '' : `
    <div class="sec-title">3. ಹಣಕಾಸು ವಹಿವಾಟುಗಳ ವಿವರ (Financial Transactions — ${transactions.length})</div>
    <table>
      <thead>
        <tr>
          <th style="width:6%;">ಕ್ರ.ಸಂ.</th>
          <th style="width:14%;">ದಿನಾಂಕ</th>
          <th style="width:18%;">ವಹಿವಾಟು ಪ್ರಕಾರ</th>
          <th style="width:16%;">ರಶೀದಿ / Ref ನಂ</th>
          <th style="width:14%;">ಪಾವತಿ ವಿಧಾನ</th>
          <th style="width:14%;text-align:right;">ಮೊತ್ತ (₹)</th>
          <th style="width:18%;">ಷರಾ (Remarks)</th>
        </tr>
      </thead>
      <tbody>
        ${transactions.map((t, i) => `
          <tr>
            <td style="text-align:center;font-family:monospace;">${i + 1}</td>
            <td style="text-align:center;font-family:monospace;">${esc(formatDateDisplay(t.date || t.created_at))}</td>
            <td style="font-weight:700;">${esc(t.type || 'Payment')} (${esc(t.tx_kind || 'Credit')})</td>
            <td style="text-align:center;font-family:monospace;">${esc(t.reference_no || t.receipt_no || '—')}</td>
            <td style="text-align:center;">${esc(t.payment_mode || 'Cash')}</td>
            <td style="text-align:right;font-family:monospace;font-weight:700;">₹ ${Number(t.amount || 0).toLocaleString('en-IN')}</td>
            <td>${esc(t.remarks || '—')}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;

  const sugarSectionHtml = allotments.length === 0 ? '' : `
    <div class="sec-title">4. ಸಕ್ಕರೆ ವಿತರಣೆ ಇತಿಹಾಸ (Sugar Allotment History — ${allotments.length})</div>
    <table>
      <thead>
        <tr>
          <th style="width:6%;">ಕ್ರ.ಸಂ.</th>
          <th style="width:14%;">ಹಂಗಾಮು</th>
          <th style="width:14%;">ದಿನಾಂಕ</th>
          <th style="width:18%;">ರಶೀದಿ ನಂ</th>
          <th style="width:14%;text-align:right;">ಸಕ್ಕರೆ (ಕಿ.ಗ್ರಾಂ)</th>
          <th style="width:14%;text-align:right;">ಮೊತ್ತ (₹)</th>
          <th style="width:20%;">ವಿತರಣೆ ಕೌಂಟರ್</th>
        </tr>
      </thead>
      <tbody>
        ${allotments.map((a, i) => `
          <tr>
            <td style="text-align:center;font-family:monospace;">${i + 1}</td>
            <td style="text-align:center;font-family:monospace;">${esc(a.season || '2026-27')}</td>
            <td style="text-align:center;font-family:monospace;">${esc(formatDateDisplay(a.allotment_date || a.date || a.created_at))}</td>
            <td style="text-align:center;font-family:monospace;">${esc(a.receipt_no || '—')}</td>
            <td style="text-align:right;font-family:monospace;font-weight:700;">${esc(a.sugar_allotted_kg || 0)} kg</td>
            <td style="text-align:right;font-family:monospace;font-weight:700;">₹ ${Number(a.total_amount || 0).toLocaleString('en-IN')}</td>
            <td>${esc(a.weighman_name || a.counter_no || 'ಕೌಂಟರ್')}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;

  const html = `<!DOCTYPE html>
<html lang="kn">
<head>
  <meta charset="UTF-8" />
  <title>Shareholder_History_${esc(shareNo)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Anek+Kannada:wght@400;600;700;800&display=swap" rel="stylesheet">
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Anek Kannada', 'Noto Sans Kannada', sans-serif;
      background: #ffffff;
      color: #000000;
      margin: 0;
      padding: 0;
      font-size: 11px;
      line-height: 1.4;
    }
    .hdr-box {
      border: 2px solid #000;
      margin-bottom: 10px;
    }
    .hdr-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 12px;
      gap: 10px;
    }
    .hdr-logo { width: 62px; height: 62px; object-fit: contain; }
    .hdr-center { flex: 1; text-align: center; }
    .hdr-kn { font-size: 19px; font-weight: 800; margin: 0; }
    .hdr-en { font-size: 9.5px; font-weight: 700; letter-spacing: 1px; margin: 2px 0; }
    .hdr-title { font-size: 14px; font-weight: 800; margin-top: 4px; border-top: 1.5px solid #000; padding-top: 3px; }
    .hdr-sub {
      border-top: 1.5px solid #000;
      display: flex;
      justify-content: space-between;
      padding: 3px 12px;
      font-size: 11px;
      font-weight: 700;
    }
    .meta-bar {
      display: flex;
      justify-content: space-between;
      font-size: 10.5px;
      margin-bottom: 8px;
      padding: 4px 8px;
      border: 1px solid #000;
      background: #f8fafc;
    }
    .sec-title {
      font-size: 12px;
      font-weight: 800;
      background: #e2e8f0;
      border: 1px solid #000;
      border-bottom: none;
      padding: 4px 8px;
      margin-top: 10px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #000;
      margin-bottom: 6px;
    }
    th, td {
      border: 1px solid #000;
      padding: 4px 6px;
      vertical-align: top;
      text-align: left;
    }
    th {
      background: #f1f5f9;
      font-weight: 800;
      text-align: center;
      font-size: 10.5px;
    }
    .info-grid {
      width: 100%;
      border-collapse: collapse;
      border: 1px solid #000;
    }
    .info-grid td {
      border: 1px solid #000;
      padding: 4px 7px;
      font-size: 11px;
    }
    .info-lbl { font-weight: 700; background: #f8fafc; width: 18%; }
    .info-val { font-weight: 700; width: 32%; }
    .sigs {
      margin-top: 32px;
      display: flex;
      justify-content: space-between;
      text-align: center;
      font-size: 10.5px;
      font-weight: 700;
      padding: 0 10px;
    }
    .sig-box {
      width: 22%;
      border-top: 1px solid #000;
      padding-top: 4px;
    }
  </style>
</head>
<body>
  <div class="hdr-box">
    <div class="hdr-top">
      <img src="${logoSrc}" class="hdr-logo" onerror="this.style.display='none'" />
      <div class="hdr-center">
        <div class="hdr-kn">ಶ್ರೀ ಭೀಮಾಶಂಕರ ಸಹಕಾರಿ ಸಕ್ಕರೆ ಕಾರ್ಖಾನೆ ನಿ, ಮರಗೂರ</div>
        <div class="hdr-en">SRI BHIMASHANKAR SAHAKARI SAKKARE KARKHANE NIYAMIT MARGUR</div>
        <div class="hdr-title">ಶೇರುದಾರರ ಸಮಗ್ರ ಇತಿಹಾಸ ವರದಿ (SHAREHOLDER HISTORY REPORT)</div>
      </div>
      <img src="${handshakeSrc}" class="hdr-logo" onerror="this.style.display='none'" />
    </div>
    <div class="hdr-sub">
      <span>ತಾಲೂಕು|| ಚಡಚಣ</span>
      <span>ಶೇರು ವಿಭಾಗ — ಜೀವನಚಕ್ರ ಮತ್ತು ವರ್ಗಾವಣೆ ದಾಖಲೆ</span>
      <span>ಜಿಲ್ಲಾ|| ವಿಜಯಪುರ</span>
    </div>
  </div>

  <div class="meta-bar">
    <span><strong>ಷೇರು ಸಂಖ್ಯೆ:</strong> #${esc(shareNo)}</span>
    <span><strong>ಒಟ್ಟು ಘಟನೆಗಳು (Events):</strong> ${timeline.length}</span>
    <span><strong>ಮುದ್ರಣ ದಿನಾಂಕ:</strong> ${esc(printDate)}</span>
  </div>

  <div class="sec-title">1. ಶೇರುದಾರರ ಮೂಲ ವಿವರ (Shareholder Master Details)</div>
  <table class="info-grid">
    <tr>
      <td class="info-lbl">ಷೇರು ನಂ (Share No)</td>
      <td class="info-val">#${esc(shareNo)} (${esc(sh.book_no || 'B.No: 1')})</td>
      <td class="info-lbl">ವರ್ಗ (Category)</td>
      <td class="info-val">${esc(category)}</td>
    </tr>
    <tr>
      <td class="info-lbl">ಶೇರುದಾರರ ಹೆಸರು</td>
      <td class="info-val">${esc(name)}</td>
      <td class="info-lbl">ಸ್ಥಳ & ತಾಲೂಕು</td>
      <td class="info-val">${esc(place)}, ತಾ॥ ${esc(taluk)}</td>
    </tr>
    <tr>
      <td class="info-lbl">ಒಟ್ಟು ಷೇರುಗಳು</td>
      <td class="info-val">${sharesCount} ಷೇರುಗಳು</td>
      <td class="info-lbl">ಒಟ್ಟು ಬಂಡವಾಳ</td>
      <td class="info-val">₹ ${totalAmount.toLocaleString('en-IN')}</td>
    </tr>
    <tr>
      <td class="info-lbl">ನೋಂದಣಿ ದಿನಾಂಕ</td>
      <td class="info-val">${esc(formatDateDisplay(sh.reg_date || sh.registration_date || sh.date))}</td>
      <td class="info-lbl">ಠರಾವು / ಸ್ಥಿತಿ</td>
      <td class="info-val">${esc(sh.tharava_no || '—')} • ${esc(sh.status || 'Active')}</td>
    </tr>
  </table>

  <div class="sec-title">2. ಸಮಗ್ರ ಇತಿಹಾಸ ಮತ್ತು ವರ್ಗಾವಣೆ ದಾಖಲೆ (Lifecycle History & Audit Trail)</div>
  <table>
    <thead>
      <tr>
        <th style="width:6%;">ಕ್ರ.ಸಂ.</th>
        <th style="width:14%;">ದಿನಾಂಕ</th>
        <th style="width:22%;">ಘಟನೆ (Event)</th>
        <th style="width:42%;">ವಿವರಣೆ ಮತ್ತು ದಾಖಲೆ ವಿವರ (Details)</th>
        <th style="width:16%;">ನಿರ್ವಹಿಸಿದವರು</th>
      </tr>
    </thead>
    <tbody>
      ${timelineRowsHtml}
    </tbody>
  </table>

  ${txSectionHtml}
  ${sugarSectionHtml}

  <div class="sigs">
    <div class="sig-box">ತಯಾರಿಸಿದವರು<br><span style="font-weight:400;font-size:9px;">(Prepared by / Clerk)</span></div>
    <div class="sig-box">ಶೇರು ಶಾಖಾಧಿಕಾರಿ<br><span style="font-weight:400;font-size:9px;">(Share Section Officer)</span></div>
    <div class="sig-box">ಮುಖ್ಯ ಲೆಕ್ಕಾಧಿಕಾರಿ<br><span style="font-weight:400;font-size:9px;">(Chief Accounts Officer)</span></div>
    <div class="sig-box">ವ್ಯವಸ್ಥಾಪಕ ನಿರ್ದೇಶಕರು<br><span style="font-weight:400;font-size:9px;">(Managing Director)</span></div>
  </div>
</body>
</html>`;

  openPrintDialog(html);
}
