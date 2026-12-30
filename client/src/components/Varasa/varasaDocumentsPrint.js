import { getCompanyLogo, DEFAULT_LOGO_PATH } from '../../services/organizationService';
import { getShareholderSharesCount } from '../../services/api';
import { openPrintDialog, COOP_HANDSHAKE_BASE64, getAbsoluteAssetUrl } from '../SugarAllotment/sugarReceiptPrint';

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
 * Prints a neat, official A4 Portrait "ಶೇರು ವರಸಾ ಅರ್ಜಿಗೆ ಸಲ್ಲಿಸಬೇಕಾದ ದಾಖಲೆಗಳು"
 * notice & checklist sheet.
 * - Common for all when `record` is null.
 * - Includes particular shareholder/applicant details box when `record` is provided.
 */
export function printVarasaDocumentsChecklist(record = null) {
  const logoSrc = getAbsoluteAssetUrl(getCompanyLogo() || DEFAULT_LOGO_PATH);
  const handshakeSrc = COOP_HANDSHAKE_BASE64;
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
      <div class="sh-box">
        <div class="sh-box-title">ಶೇರುದಾರರ / ವಾರಸಾ ಅರ್ಜಿ ವಿವರ (Shareholder Details)</div>
        <table class="sh-grid">
          <tr>
            <td class="sh-lbl">ಷೇರು ಸಂಖ್ಯೆ (Share No)</td>
            <td class="sh-val">#${esc(shareNo)}</td>
            <td class="sh-lbl">ನೋಂದಣಿ ದಿನಾಂಕ (Reg. Date)</td>
            <td class="sh-val">${esc(regDate)}</td>
          </tr>
          <tr>
            <td class="sh-lbl">ಮೂಲ ಶೇರುದಾರರು</td>
            <td class="sh-val">${esc(shName)}</td>
            <td class="sh-lbl">ಮೂಲ ಸ್ಥಳ (Village)</td>
            <td class="sh-val">${esc(shPlace)}</td>
          </tr>
          <tr>
            <td class="sh-lbl">ಷೇರುಗಳ ಸಂಖ್ಯೆ (Shares)</td>
            <td class="sh-val">${esc(sharesCount)}</td>
            <td class="sh-lbl">ಒಟ್ಟು ಮೊತ್ತ (Amount)</td>
            <td class="sh-val">₹ ${totalAmt.toLocaleString('en-IN')}</td>
          </tr>
          ${heirName ? `
          <tr>
            <td class="sh-lbl">ವಾರಸುದಾರರ ಹೆಸರು</td>
            <td class="sh-val">${esc(heirName)}${heirRel ? ` (${esc(heirRel)})` : ''}</td>
            <td class="sh-lbl">ಸ್ಥಳ & ತಾಲೂಕು</td>
            <td class="sh-val">${esc(heirPlace)}, ತಾ॥ ${esc(heirTaluk)}</td>
          </tr>
          ` : ''}
          ${(mobile || appId) ? `
          <tr>
            <td class="sh-lbl">ರಶೀದಿ / ಅರ್ಜಿ ನಂ</td>
            <td class="sh-val">${esc(appId || '—')}</td>
            <td class="sh-lbl">ಮೊಬೈಲ್ ಸಂಖ್ಯೆ</td>
            <td class="sh-val">${esc(mobile || '—')}</td>
          </tr>
          ` : ''}
        </table>
      </div>
    `;
  }

  const html = `<!DOCTYPE html>
<html lang="kn">
<head>
  <meta charset="UTF-8" />
  <title>Varasa_Documents_Checklist${record ? `_${esc(record.share_no || '')}` : ''}</title>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Kannada:wght@400;600;700;800&display=swap" rel="stylesheet">
  <style>
    @page {
      size: A4 portrait;
      margin: 12mm 14mm;
    }
    * { box-sizing: border-box; }
    body {
      font-family: 'Noto Sans Kannada', 'Anek Kannada', sans-serif;
      background: #ffffff;
      color: #000000;
      margin: 0;
      padding: 0;
      line-height: 1.5;
    }
    .page-frame {
      border: 2px solid #000;
      padding: 14px 18px 18px 18px;
      min-height: 266mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    /* Official Dual-Emblem Statutory Header */
    .hdr-box {
      border: 2px solid #000;
      margin-bottom: 14px;
    }
    .hdr-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 12px;
      gap: 10px;
    }
    .hdr-logo { width: 64px; height: 64px; object-fit: contain; }
    .hdr-center { flex: 1; text-align: center; }
    .hdr-kn { font-size: 20px; font-weight: 800; line-height: 1.25; }
    .hdr-en { font-size: 10px; font-weight: 700; letter-spacing: 1px; margin-top: 2px; }
    .hdr-sub {
      border-top: 1.5px solid #000;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 4px 14px;
      font-size: 13px;
      font-weight: 800;
      background: #f8fafc;
    }
    .hdr-dept { font-size: 15px; font-weight: 800; }

    /* Document Title Banner */
    .doc-title-wrap {
      text-align: center;
      margin: 10px 0 16px 0;
    }
    .doc-title {
      display: inline-block;
      font-size: 19px;
      font-weight: 800;
      border-bottom: 2px solid #000;
      padding-bottom: 4px;
    }

    /* Optional Shareholder Box */
    .sh-box {
      border: 1.5px solid #000;
      margin-bottom: 16px;
    }
    .sh-box-title {
      background: #e2e8f0;
      border-bottom: 1.5px solid #000;
      padding: 4px 10px;
      font-size: 12px;
      font-weight: 800;
    }
    .sh-grid {
      width: 100%;
      border-collapse: collapse;
    }
    .sh-grid td {
      border: 1px solid #000;
      padding: 5px 8px;
      font-size: 12px;
    }
    .sh-lbl { font-weight: 700; background: #f8fafc; width: 22%; }
    .sh-val { font-weight: 800; width: 28%; }

    /* Checklist Box */
    .checklist-card {
      border: 1.5px solid #000;
      padding: 16px 18px;
      background: #ffffff;
    }
    .list-item {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 9px 0;
      border-bottom: 1px dashed #cbd5e1;
      font-size: 15.5px;
      font-weight: 600;
      line-height: 1.65;
    }
    .list-item:last-child {
      border-bottom: none;
      padding-bottom: 2px;
    }
    .chk-box {
      width: 16px;
      height: 16px;
      border: 1.8px solid #000;
      margin-top: 4px;
      flex-shrink: 0;
    }
    .item-num {
      min-width: 24px;
      font-weight: 800;
    }
    .item-txt { flex: 1; }

    /* Timing Note */
    .timing-box {
      text-align: center;
      font-size: 14.5px;
      font-weight: 700;
      margin: 22px 0 18px 0;
      padding: 10px 14px;
      border: 1.5px dashed #000;
      background: #f8fafc;
      line-height: 1.75;
    }

    /* Footer Contact Box */
    .footer-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      margin-top: 12px;
      padding-top: 10px;
    }
    .footer-note {
      font-size: 11px;
      color: #334155;
      font-weight: 600;
    }
    .contact-box {
      border: 1.5px solid #000;
      padding: 8px 14px;
      background: #f8fafc;
      text-align: left;
      font-size: 14px;
      font-weight: 700;
      line-height: 1.7;
      min-width: 235px;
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
          <img src="${handshakeSrc}" class="hdr-logo" onerror="this.style.display='none'" />
        </div>
        <div class="hdr-sub">
          <span>ತಾಲೂಕ|| ಚಡಚಣ</span>
          <span class="hdr-dept">ಶೇರು ವಿಭಾಗ</span>
          <span>ಜಿಲ್ಲಾ|| ವಿಜಯಪುರ</span>
        </div>
      </div>

      <div class="doc-title-wrap">
        <div class="doc-title">ಶೇರು ವರಸಾ ಅರ್ಜಿಗೆ ಸಲ್ಲಿಸಬೇಕಾದ ದಾಖಲೆಗಳು</div>
      </div>

      ${shareholderBoxHtml}

      <div class="checklist-card">
        <div class="list-item">
          <div class="chk-box"></div>
          <span class="item-num">1)</span>
          <span class="item-txt">ಮರಣ ಪ್ರಮಾಣ ಪತ್ರ</span>
        </div>
        <div class="list-item">
          <div class="chk-box"></div>
          <span class="item-num">2)</span>
          <span class="item-txt">ಉತ್ತರ ಜೀವತ ಪ್ರಮಾಣ ಪತ್ರ</span>
        </div>
        <div class="list-item">
          <div class="chk-box"></div>
          <span class="item-num">3)</span>
          <span class="item-txt">ಉತ್ತರ ಜೀವತದಲ್ಲಿ ಇರುವ ಎಲ್ಲರ ಆಧಾರ ಕಾರ್ಡ ಜಿರಾಕ್ಸ ಪತ್ರ, 1 - ಪೋಟೋ ಹಾಗೂ ಎಲ್ಲರೂ ಕಛೇರಿಯ ಸಮಕ್ಷಮದಲ್ಲಿ ಅರ್ಜಿ ಮೇಲೆ ಸಹಿ ಮಾಡತಕ್ಕದು</span>
        </div>
        <div class="list-item">
          <div class="chk-box"></div>
          <span class="item-num">4)</span>
          <span class="item-txt">ವಾರಸಾ ಮಾಡಿಕೊಳ್ಳುವವರ ಪೋಟೋ – 06</span>
        </div>
        <div class="list-item">
          <div class="chk-box"></div>
          <span class="item-num">5)</span>
          <span class="item-txt">ಜಮೀನ ಪಾಣಿ ಉತಾರಿ</span>
        </div>
        <div class="list-item">
          <div class="chk-box"></div>
          <span class="item-num">6)</span>
          <span class="item-txt">ನಾಮಿನಲ್ ಸದಸ್ಯತ್ವದ ಪ್ರವೇಶ ಫೀ – 570 /- ತುಂಬಬೇಕು ಮತ್ತು ರಸೀದಿ ಪಡೆದುಕೊಳ್ಳಬೇಕು</span>
        </div>
      </div>

      <div class="timing-box">
        <div>ದೂರವಾಣಿಗೆ ಸಂಪರ್ಕಿಸುವ ಸಮಯ ಮುಂಜಾನೆ 10:30 ರಿಂದ ಸಾಯಂಕಾಲ 5 ವರಗೆ</div>
        <div>ಮತ್ತು ರಜೆ ದಿನಗಳನ್ನು ಹೊರತು ಪಡಿಸಿ</div>
      </div>
    </div>

    <div class="footer-row">
      <div class="footer-note">
        ${record ? `ಶೇರು ನಂ: #${esc(record.share_no || record.existing_share_number || '—')} • ` : ''}ದಿನಾಂಕ: ${esc(printDate)}
      </div>
      <div class="contact-box">
        <div>ಹೆಚ್ಚಿನ ಮಾಹಿತಿಗೆ ಸಂಪರ್ಕಿಸಿ</div>
        <div>ಶೇರು ವಿಭಾಗ ಅಧಿಕಾರಿ</div>
        <div>ಶ್ರೀ ಎಮ್. ಎನ್. ಪೊದ್ದಾರ</div>
        <div>ಮೊ ನಂ :- +916362267344</div>
      </div>
    </div>
  </div>
</body>
</html>`;

  openPrintDialog(html);
}
