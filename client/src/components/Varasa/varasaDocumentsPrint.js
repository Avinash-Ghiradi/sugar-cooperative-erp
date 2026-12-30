import { openPrintDialog } from '../SugarAllotment/sugarReceiptPrint';

/**
 * Prints the exact A4 Portrait "ಶೇರು ವರಸಾ ಅರ್ಜಿಗೆ ಸಲ್ಲಿಸಬೇಕಾದ ದಾಖಲೆಗಳು"
 * notice sheet matching the official factory template.
 */
export function printVarasaDocumentsChecklist() {
  const html = `<!DOCTYPE html>
<html lang="kn">
<head>
  <meta charset="UTF-8" />
  <title>Varasa_Documents_Checklist</title>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Kannada:wght@400;600;700;800&display=swap" rel="stylesheet">
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 18mm;
    }
    * { box-sizing: border-box; }
    body {
      font-family: 'Noto Sans Kannada', 'Anek Kannada', sans-serif;
      background: #ffffff;
      color: #000000;
      margin: 0;
      padding: 12px 16px;
      line-height: 1.55;
    }
    .hdr-wrap {
      text-align: center;
      border-bottom: 1.5px solid #000;
      padding-bottom: 6px;
      margin-bottom: 24px;
    }
    .hdr-kn {
      font-size: 23px;
      font-weight: 800;
      letter-spacing: 0.2px;
      margin: 0;
    }
    .hdr-en {
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.5px;
      margin: 3px 0 6px 0;
    }
    .hdr-sub {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      font-size: 15px;
      font-weight: 700;
      padding: 0 4px;
    }
    .hdr-dept {
      font-size: 18px;
      font-weight: 800;
    }
    .doc-title {
      text-align: center;
      font-size: 22px;
      font-weight: 800;
      margin: 26px 0 38px 0;
    }
    .list-wrap {
      margin: 0 auto;
      padding-left: 14px;
      max-width: 94%;
      font-size: 17px;
      font-weight: 600;
    }
    .list-item {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      margin-bottom: 18px;
      line-height: 1.7;
    }
    .item-num {
      min-width: 24px;
      font-weight: 700;
    }
    .item-txt {
      flex: 1;
    }
    .timing-box {
      text-align: center;
      font-size: 16px;
      font-weight: 700;
      margin: 72px 0 68px 0;
      line-height: 1.85;
    }
    .contact-wrap {
      display: flex;
      justify-content: flex-end;
      padding-right: 16px;
      margin-top: 24px;
    }
    .contact-box {
      text-align: left;
      font-size: 16px;
      font-weight: 700;
      line-height: 1.85;
    }
  </style>
</head>
<body>
  <div class="hdr-wrap">
    <div class="hdr-kn">ಶ್ರೀ ಭೀಮಾಶಂಕರ ಸಹಕಾರಿ ಸಕ್ಕರೆ ಕಾರ್ಖಾನೆ ನಿ, ಮರಗೂರ</div>
    <div class="hdr-en">SRI BHIMASHANKAR SAHAKARI SAKKARE KARKHANE NIYAMIT MARGUR</div>
    <div class="hdr-sub">
      <span>ತಾಲೂಕ|| ಚಡಚಣ</span>
      <span class="hdr-dept">ಶೇರು ವಿಭಾಗ</span>
      <span>ಜಿಲ್ಲಾ|| ವಿಜಯಪುರ</span>
    </div>
  </div>

  <div class="doc-title">ಶೇರು ವರಸಾ ಅರ್ಜಿಗೆ ಸಲ್ಲಿಸಬೇಕಾದ ದಾಖಲೆಗಳು</div>

  <div class="list-wrap">
    <div class="list-item">
      <span class="item-num">1)</span>
      <span class="item-txt">ಮರಣ ಪ್ರಮಾಣ ಪತ್ರ</span>
    </div>
    <div class="list-item">
      <span class="item-num">2)</span>
      <span class="item-txt">ಉತ್ತರ ಜೀವತ ಪ್ರಮಾಣ ಪತ್ರ</span>
    </div>
    <div class="list-item">
      <span class="item-num">3)</span>
      <span class="item-txt">ಉತ್ತರ ಜೀವತದಲ್ಲಿ ಇರುವ ಎಲ್ಲರ ಆಧಾರ ಕಾರ್ಡ ಜಿರಾಕ್ಸ ಪತ್ರ, 1 - ಪೋಟೋ ಹಾಗೂ ಎಲ್ಲರೂ ಕಛೇರಿಯ ಸಮಕ್ಷಮದಲ್ಲಿ ಅರ್ಜಿ ಮೇಲೆ ಸಹಿ ಮಾಡತಕ್ಕದು</span>
    </div>
    <div class="list-item">
      <span class="item-num">4)</span>
      <span class="item-txt">ವಾರಸಾ ಮಾಡಿಕೊಳ್ಳುವವರ ಪೋಟೋ – 06</span>
    </div>
    <div class="list-item">
      <span class="item-num">5)</span>
      <span class="item-txt">ಜಮೀನ ಪಾಣಿ ಉತಾರಿ</span>
    </div>
    <div class="list-item">
      <span class="item-num">6)</span>
      <span class="item-txt">ನಾಮಿನಲ್ ಸದಸ್ಯತ್ವದ ಪ್ರವೇಶ ಫೀ – 570 /- ತುಂಬಬೇಕು ಮತ್ತು ರಸೀದಿ ಪಡೆದುಕೊಳ್ಳಬೇಕು</span>
    </div>
  </div>

  <div class="timing-box">
    <div>ದೂರವಾಣಿಗೆ ಸಂಪರ್ಕಿಸುವ ಸಮಯ ಮುಂಜಾನೆ 10:30 ರಿಂದ ಸಾಯಂಕಾಲ 5 ವರಗೆ</div>
    <div>ಮತ್ತು ರಜೆ ದಿನಗಳನ್ನು ಹೊರತು ಪಡಿಸಿ</div>
  </div>

  <div class="contact-wrap">
    <div class="contact-box">
      <div>ಹೆಚ್ಚಿನ ಮಾಹಿತಿಗೆ ಸಂಪರ್ಕಿಸಿ</div>
      <div>ಶೇರು ವಿಭಾಗ ಅಧಿಕಾರಿ</div>
      <div>ಶ್ರೀ ಎಮ್. ಎನ್. ಪೊದ್ದಾರ</div>
      <div>ಮೊ ನಂ :- +916362267344</div>
    </div>
  </div>
</body>
</html>`;

  openPrintDialog(html);
}
