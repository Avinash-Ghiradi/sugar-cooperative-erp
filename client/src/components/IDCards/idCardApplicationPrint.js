import { getCompanyLogo, DEFAULT_LOGO_PATH, getHandshakeLogo, DEFAULT_HANDSHAKE_PATH } from '../../services/organizationService';
import { getAbsoluteAssetUrl } from '../SugarAllotment/sugarReceiptPrint';

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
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
 * Prints the single-page A4 Portrait ID Card Application Form
 * "-:: ಸದಸ್ಯರು ಗುರುತಿನ ಚೀಟಿ ಪಡೆಯಲು ತುಂಬುವ ಅರ್ಜಿ ನಮೂನೆ ::-"
 * with Left Hand Thumb Impression (ಎಡಗೈ ಹೆಬ್ಬೆಟ್ಟಿನ ಗುರುತು) box.
 * - Common / blank form when `record` is null.
 * - Pre-filled when `record` is provided.
 */
export function printIdCardApplicationForm(record = null) {
  const logoSrc = getAbsoluteAssetUrl(getCompanyLogo() || DEFAULT_LOGO_PATH);
  const handshakeSrc = getAbsoluteAssetUrl(getHandshakeLogo() || DEFAULT_HANDSHAKE_PATH);

  const shareNo = record ? (record.share_no || record.share_number || '') : '';
  const name = record ? (record.shareholder_name || record.name || '') : '';
  const place = record ? (record.shareholder_place || record.place || record.village_name || '') : '';
  const taluk = record ? (record.taluk || 'ಚಡಚಣ') : '';
  const district = record ? (record.district || 'ವಿಜಯಪುರ') : '';
  const mobile = record ? (record.mobile || record.mobile_no || '') : '';
  const aadhaar = record ? (record.aadhaar_no || record.aadhar_no || '') : '';
  const category = record ? String(record.schedule_cast || record.category || '').replace(/ವರ್ಗ/g, '').trim() : '';
  const photo = record ? (record.photo_url || record.photo || '') : '';

  const dateLine = record
    ? (() => {
        const now = new Date();
        return `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
      })()
    : '____ / ____ / 20____';

  const html = `<!DOCTYPE html>
<html lang="kn">
<head>
  <meta charset="UTF-8" />
  <title>ID_Card_Application_Form${shareNo ? `_${esc(shareNo)}` : '_Common'}</title>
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
      color: #000000;
      margin: 0;
      padding: 0;
      line-height: 1.32;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page-frame {
      border: 2px solid #000000;
      padding: 12px 16px;
      page-break-inside: avoid;
    }

    /* Official Header */
    .hdr-box {
      border: 1.5px solid #000000;
      margin-bottom: 8px;
    }
    .hdr-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 12px;
      gap: 10px;
    }
    .hdr-logo { width: 52px; height: 52px; object-fit: contain; flex-shrink: 0; }
    .hdr-handshake { width: 68px; height: 48px; object-fit: contain; flex-shrink: 0; }
    .hdr-center { flex: 1; text-align: center; }
    .hdr-kn { font-size: 18px; font-weight: 800; line-height: 1.2; }
    .hdr-en { font-size: 8.5px; font-weight: 700; letter-spacing: 0.8px; color: #1e293b; margin-top: 1px; }
    .hdr-dept { font-size: 14px; font-weight: 800; margin-top: 2px; }
    .hdr-sub {
      border-top: 1.5px solid #000000;
      display: flex;
      justify-content: space-between;
      padding: 3px 12px;
      font-size: 11.5px;
      font-weight: 700;
      background: #f8fafc;
    }

    .top-date {
      font-size: 11.5px;
      font-weight: 700;
      margin: 4px 0 6px 0;
    }

    /* Double-bordered Title */
    .title-wrap { text-align: center; margin: 4px 0 10px 0; }
    .title-outer { display: inline-block; border: 2px solid #000000; padding: 2px; background: #ffffff; }
    .title-inner { border: 1px solid #000000; padding: 3px 22px; font-size: 15px; font-weight: 800; }

    /* Main Form Table */
    table { width: 100%; border-collapse: collapse; }
    .form-table {
      border: 1.5px solid #000000;
      margin-bottom: 8px;
      font-size: 12px;
    }
    .form-table td {
      border: 1px solid #000000;
      padding: 5px 8px;
      vertical-align: middle;
    }
    .col-sl { width: 32px; text-align: center; font-weight: 800; }
    .col-lbl { width: 185px; font-weight: 700; }
    .photo-cell {
      width: 110px;
      text-align: center;
      vertical-align: middle;
      background: #f8fafc;
    }
    .photo-box {
      width: 86px;
      height: 106px;
      border: 1.2px solid #000000;
      border-radius: 4px;
      margin: 0 auto;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-size: 10px;
      font-weight: 700;
      line-height: 1.25;
      overflow: hidden;
    }
    .photo-box img { width: 100%; height: 100%; object-fit: cover; }
    .addr-lines div { margin-bottom: 3px; }
    .addr-lines div:last-child { margin-bottom: 0; }

    /* Instruction Strip */
    .instr-box {
      border: 1.2px solid #000000;
      background: #f8fafc;
      padding: 5px 10px;
      font-size: 11px;
      font-weight: 700;
      text-align: center;
      margin-bottom: 8px;
      line-height: 1.35;
    }

    /* Govt ID Table */
    .id-table {
      border: 1.5px solid #000000;
      margin-bottom: 8px;
      font-size: 11.5px;
    }
    .id-table th {
      border: 1px solid #000000;
      background: #f1f5f9;
      padding: 4px 6px;
      font-weight: 800;
      text-align: center;
    }
    .id-table td {
      border: 1px solid #000000;
      padding: 4.5px 7px;
      vertical-align: middle;
    }
    .id-sl { width: 34px; text-align: center; font-weight: 700; }
    .id-en { text-align: center; font-family: Georgia, serif; font-size: 10.5px; }

    .decl {
      font-size: 11.5px;
      font-weight: 600;
      margin-bottom: 10px;
      text-align: justify;
    }

    /* Bottom Row: Place/Date + Left Hand Thumb Impression + Signature */
    .sig-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      margin-bottom: 10px;
      font-size: 12px;
      font-weight: 700;
    }
    .place-col { line-height: 1.5; }
    .thumb-col {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
    }
    .thumb-box {
      width: 95px;
      height: 54px;
      border: 1.5px solid #000000;
      border-radius: 3px;
      background: #ffffff;
    }
    .thumb-lbl {
      font-size: 10.5px;
      font-weight: 700;
      text-align: center;
    }
    .sig-col {
      text-align: center;
      min-width: 120px;
      padding-top: 32px;
    }

    /* Footer Notes */
    .notes-box {
      border-top: 1.2px solid #000000;
      padding-top: 6px;
      font-size: 10.5px;
      line-height: 1.45;
    }
    .notes-title { font-weight: 800; text-decoration: underline; margin-bottom: 2px; }
    .notes-list { padding-left: 14px; }
  </style>
</head>
<body>
  <div class="page-frame">
    <div class="hdr-box">
      <div class="hdr-top">
        <img src="${logoSrc}" class="hdr-logo" onerror="this.style.display='none'" />
        <div class="hdr-center">
          <div class="hdr-kn">ಶ್ರೀ ಭೀಮಾಶಂಕರ ಸಹಕಾರಿ ಸಕ್ಕರೆ ಕಾರ್ಖಾನೆ ನಿ, ಮರಗೂರ</div>
          <div class="hdr-en">SRI BHIMASHANKAR SAHAKARI SAKKARE KARKHANE NIYAMIT MARGUR</div>
          <div class="hdr-dept">ಶೇರು ವಿಭಾಗ</div>
        </div>
        <img src="${handshakeSrc}" class="hdr-handshake" onerror="this.style.display='none'" />
      </div>
      <div class="hdr-sub">
        <span>ತಾಲೂಕಾ|| ಚಡಚಣ</span>
        <span>ಜಿಲ್ಲಾ|| ವಿಜಯಪುರ</span>
      </div>
    </div>

    <div class="top-date">ದಿನಾಂಕ:- ${esc(dateLine)}</div>

    <div class="title-wrap">
      <div class="title-outer">
        <div class="title-inner">-:: ಸದಸ್ಯರು ಗುರುತಿನ ಚೀಟಿ ಪಡೆಯಲು ತುಂಬುವ ಅರ್ಜಿ ನಮೂನೆ ::-</div>
      </div>
    </div>

    <table class="form-table">
      <tbody>
        <tr>
          <td class="col-sl">1</td>
          <td class="col-lbl">ಸದಸ್ಯತ್ವ “${category ? esc(category) : '_____'}” ವರ್ಗ</td>
          <td style="width:115px;font-weight:700;">ಶೇರು ಖಾತೆ ನಂ:</td>
          <td style="font-weight:800;font-family:ui-monospace,monospace;font-size:13px;">${esc(shareNo)}</td>
          <td rowspan="3" class="photo-cell">
            <div class="photo-box">
              ${photo
                ? `<img src="${esc(photo)}" alt="Member Photo" />`
                : `<div>ಸದಸ್ಯರ</div><div>ಭಾವಚಿತ್ರ</div><div>ಲಗತ್ತಿಸುವದು</div>`}
            </div>
          </td>
        </tr>
        <tr>
          <td class="col-sl">2</td>
          <td class="col-lbl">ಸದಸ್ಯರ ಪೂರ್ಣ ಹೆಸರು :</td>
          <td colspan="2" style="font-weight:800;font-size:13px;">${esc(name)}</td>
        </tr>
        <tr>
          <td class="col-sl" style="vertical-align:top;">3</td>
          <td class="col-lbl" style="vertical-align:top;">ಖಾಯಂ ವಿಳಾಸ :</td>
          <td colspan="2" class="addr-lines">
            <div>ಮುಕ್ಕಾಂ :- <strong>${esc(place)}</strong> &amp; ಪೋಷ್ಟ :- </div>
            <div>PIN CODE:- </div>
            <div>ತಾಲೂಕ: <strong>${esc(taluk)}</strong> &nbsp; ಜಿಲ್ಲಾ: <strong>${esc(district)}</strong></div>
            <div>ಮೊಬೈಲ್ ನಂಬರ: <strong style="font-family:ui-monospace,monospace;">${esc(mobile)}</strong></div>
          </td>
        </tr>
        <tr>
          <td class="col-sl">4</td>
          <td class="col-lbl">ಲಿಂಗ : <u style="font-weight:800;">ಗಂಡು/ಹೆಣ್ಣು</u></td>
          <td colspan="2">ಜನ್ಮ ದಿನಾಂಕ : _____ / _____ / _________</td>
          <td>ವಯಸ್ಸು : _________</td>
        </tr>
        <tr>
          <td class="col-sl">5</td>
          <td class="col-lbl">ಗುರುತಿನ ಚೀಟಿ ಮಾಡಲು ಕಾರಣ:</td>
          <td colspan="3"></td>
        </tr>
        <tr>
          <td class="col-sl">6</td>
          <td colspan="4" style="font-weight:700;">ಮೂಲ ಶೇರ ಸರ್ಟಿಫಿಕೇಟ ಝರಾಕ್ಸ್ ಪ್ರತಿ ಕಡ್ಡಾಯವಾಗಿ ಲಗತ್ತಿಸುವದು.</td>
        </tr>
      </tbody>
    </table>

    <div class="instr-box">
      ಸದಸ್ಯರು ತಮ್ಮ ಹೆಸರಿನ ಹಾಗು ವಿಳಾಸಕ್ಕೆ ಸಂಬಂಧಿಸಿದ ಫೋಟೋ ಸಹಿತ ಇರುವ ಈ ಕೆಳಕಾಣಿಸಿದ ಸರ್ಕಾರಿ ಗುರುತಿನ ದಾಖಲೆಗಳ ಪೈಕಿ ಒಂದನ್ನಾದರೂ ಪೂರೈಸತಕ್ಕದ್ದು.
    </div>

    <table class="id-table">
      <thead>
        <tr>
          <th class="id-sl">ಅ.<br/>ಸಂ.</th>
          <th>ಲಗತ್ತಿಸುವ ಸರ್ಕಾರಿ ದಾಖಲೆಗಳ ವಿವರ</th>
          <th style="width:155px;">ಕಾರ್ಡ ಸಂಖ್ಯೆ</th>
          <th style="width:155px;">ದಾಖಲೆ ವಿತರಿಸಿದ ಅಧಿಕಾರಿ ವಿವರ</th>
          <th style="width:105px;">ಮತಕ್ಷೇತ್ರದ ಸ್ಥಳ</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="id-sl">1)</td>
          <td>ಚುನಾವಣಾಧಿಕಾರಿಗಳ ಗುರುತಿನ ಚೀಟಿ</td>
          <td></td>
          <td class="id-en">Electoral Register Officer</td>
          <td></td>
        </tr>
        <tr>
          <td class="id-sl">2)</td>
          <td style="font-weight:700;">ಆಧಾರ ಕಾರ್ಡ</td>
          <td style="text-align:center;font-family:ui-monospace,monospace;font-weight:700;">${esc(aadhaar)}</td>
          <td class="id-en">Govt. of India</td>
          <td class="id-en">Govt. of India</td>
        </tr>
        <tr>
          <td class="id-sl">3)</td>
          <td>ಪಡಿತರ ಚೀಟಿ (ರೇಶನ್ ಕಾರ್ಡ)</td>
          <td></td>
          <td></td>
          <td></td>
        </tr>
        <tr>
          <td class="id-sl">4)</td>
          <td>ಆದಾಯ ತೆರಿಗೆ ಇಲಾಖೆಯ ಪ್ಯಾನ್ ಕಾರ್ಡ</td>
          <td></td>
          <td></td>
          <td></td>
        </tr>
        <tr>
          <td class="id-sl">5)</td>
          <td>ಪಾಸ್‌ಪೋರ್ಟ</td>
          <td></td>
          <td></td>
          <td></td>
        </tr>
        <tr>
          <td class="id-sl">6)</td>
          <td>ವಾಹನ ಚಾಲನಾ ಪರವಾನಿಗೆ ಪತ್ರ</td>
          <td></td>
          <td></td>
          <td></td>
        </tr>
      </tbody>
    </table>

    <div class="decl">
      ಮೇಲ್ಕಾಣಿಸಿದ ಮಾಹಿತಿಗಳು ಹಾಗು ದಾಖಲೆಗಳು ಸತ್ಯ ಮತ್ತು ನೈಜವಾಗಿವೆ ಎಂದು ಈ ಮೂಲಕ ಪ್ರಮಾಣೀಕರಿಸುತ್ತೇನೆ.
    </div>

    <div class="sig-row">
      <div class="place-col">
        <div>ಸ್ಥಳ:- ಮರಗೂರ.</div>
        <div>ದಿನಾಂಕ: ${esc(dateLine)}</div>
      </div>
      <div class="thumb-col">
        <div class="thumb-box"></div>
        <div class="thumb-lbl">ಎಡಗೈ ಹೆಬ್ಬೆಟ್ಟಿನ ಗುರುತು</div>
      </div>
      <div class="sig-col">
        <div>ಸದಸ್ಯರ ಸಹಿ</div>
      </div>
    </div>

    <div class="notes-box">
      <div class="notes-title">ಸೂಚನೆ:-</div>
      <div class="notes-list">
        <div>1) ಹೆಸರು ಮತ್ತು ವಿಳಾಸದ ಸಮಂಜಸ ದಾಖಲೆಗಳ ಝರಾಕ್ಸ್ ಪ್ರತಿಗಳನ್ನು ಹಾಜರಪಡಿಸಬೇಕು.</div>
        <div>2) ಸದಸ್ಯರು ಹೆಬ್ಬೆಟ್ಟಿನ ಸಹಿ ಇದ್ದವರಿಗೆ ಕಾರ್ಖಾನೆಯ ಒಬ್ಬ ಸದಸ್ಯರಿಂದ ದೃಢೀಕರಣ ಪಡೆಯತಕ್ಕದ್ದು. ಅವರ ಹೆಸರು ಖಾತೆ ನಮೂದಿಸತಕ್ಕದ್ದು.</div>
      </div>
    </div>
  </div>
</body>
</html>`;

  printInPlace(html);
}
