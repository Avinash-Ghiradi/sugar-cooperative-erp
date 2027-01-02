/**
 * Daily Shareholders Modules Excel Backup Script
 * Exports all 4 modules under ಶೇರುದಾರರು (Shareholders) from Supabase Cloud DB
 * into dated subfolders as .xlsx files:
 *   1. ಹೊಸ ನೋಂದಣಿ (ನಮೂನೆ 15) - enrollments
 *   2. ವಾರಸಾ (ಬದಲಾವಣೆ ವಹಿ) - varasa
 *   3. ಶೇರು ವರ್ಗಾವಣೆ - vargavane
 *   4. ಬಹು-ಶೇರು ವಿಲೀನ - merge_requests
 */

const fs = require('fs');
const path = require('path');
const XLSX = require(path.join(__dirname, '..', 'client', 'node_modules', 'xlsx'));

const SUPABASE_URL = 'https://lrzzmcmiamufpruywucy.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxyenptY21pYW11ZnBydXl3dWN5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI1MDkwNTIsImV4cCI6MjEwODA4NTA1Mn0.EyUfa0VR3OoQj4BopOwya1q60mBNd5ubHbCe7tAWgFo';

// Base backup folder on this PC (each day gets its own YYYY-MM-DD subfolder)
const BASE_BACKUP_DIR = path.join(process.env.USERPROFILE || 'C:\\Users\\New', 'Documents', 'Sugar_ERP_Daily_Excel_Backup');

function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateValue(val) {
  if (val === null || val === undefined || val === '') return '';
  const clean = String(val).trim();
  // Convert Excel serial numbers (e.g., 46281 -> 25/11/2026)
  const num = Number(clean);
  if (!isNaN(num) && num > 1000 && num < 70000 && !clean.includes('/') && !clean.includes('-')) {
    const jsDate = new Date(Math.round((num - 25569) * 86400 * 1000));
    if (!isNaN(jsDate.getTime())) {
      return `${String(jsDate.getUTCDate()).padStart(2, '0')}/${String(jsDate.getUTCMonth() + 1).padStart(2, '0')}/${jsDate.getUTCFullYear()}`;
    }
  }
  // Convert YYYY-MM-DD or ISO timestamp
  const isoMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  return clean;
}

function sanitizeCellValue(key, val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') {
    if (val.startsWith('data:image/') || val.length > 5000) {
      return '[Image/Binary Data]';
    }
    const lowerKey = key.toLowerCase();
    if (lowerKey.includes('date') || lowerKey === 'dod') {
      return formatDateValue(val);
    }
    return val;
  }
  if (typeof val === 'number') {
    const lowerKey = key.toLowerCase();
    if ((lowerKey.includes('date') || lowerKey === 'dod') && val > 1000 && val < 70000) {
      return formatDateValue(val);
    }
    return val;
  }
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (Array.isArray(val) || typeof val === 'object') {
    const str = JSON.stringify(val);
    return str.length > 3000 ? '[Complex Object]' : str;
  }
  return String(val);
}

const SHAREHOLDER_SELECT_COLS = [
  'id', 'book_no', 'sl_no', 'share_no', 'shareholder_name', 'gender',
  'aadhaar_card_no', 'reg_date', 'receipt_no', 'receipt_amount', 'date',
  'reciept', 'amount', 'total_amount', 'remaining_balance', 'new_shares_count',
  'number_of_shares', 'schedule_cast', 'address', 'place', 'taluk',
  'district', 'pin_code', 'circle', 'member_type', 'relationship',
  'tharava_date', 'tharava_no', 'mobile_no', 'nominee_name',
  'nominee_aadhaar_no', 'nominee_mobile_no', 'nominee_address',
  'status', 'created_at', 'updated_at'
].join(',');

async function fetchWithTimeout(url, options = {}, timeoutMs = 20000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchAllShareholders() {
  const headers = {
    'apikey': SUPABASE_ANON_KEY,
    'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
    'Prefer': 'count=exact'
  };

  const headRes = await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/shareholders?select=id&limit=1`, { headers }, 15000);
  if (!headRes.ok) {
    throw new Error(`HTTP ${headRes.status} counting shareholders: ${await headRes.text()}`);
  }
  let total = 0;
  const cr = headRes.headers.get('content-range');
  if (cr && cr.includes('/')) {
    total = parseInt(cr.split('/')[1], 10) || 0;
  }
  if (total === 0) return [];

  const batchSize = 1000;
  const offsets = [];
  for (let offset = 0; offset < total; offset += batchSize) {
    offsets.push(offset);
  }

  const resultsByIdx = new Array(offsets.length);
  const concurrency = 4;
  let nextIdx = 0;

  async function worker() {
    while (nextIdx < offsets.length) {
      const idx = nextIdx++;
      const offset = offsets[idx];
      const to = Math.min(offset + batchSize - 1, total - 1);
      let chunk = null;
      for (let attempt = 1; attempt <= 3 && !chunk; attempt++) {
        try {
          const res = await fetchWithTimeout(
            `${SUPABASE_URL}/rest/v1/shareholders?select=${SHAREHOLDER_SELECT_COLS}&order=id.asc`,
            { headers: { ...headers, 'Range': `${offset}-${to}` } },
            20000
          );
          if (res.ok) {
            const parsed = await res.json();
            if (Array.isArray(parsed)) chunk = parsed;
          } else {
            const errTxt = await res.text().catch(() => '');
            console.warn(`Shareholders batch ${offset}-${to} HTTP ${res.status}: ${errTxt}`);
          }
        } catch (e) {
          if (attempt < 3) await new Promise(r => setTimeout(r, 800));
        }
      }
      resultsByIdx[idx] = chunk || [];
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, offsets.length) }, () => worker()));
  return resultsByIdx.flat();
}

async function fetchCollection(moduleName) {
  const pageSize = 1000;
  let offset = 0;
  let allRows = [];

  while (true) {
    const url = `${SUPABASE_URL}/rest/v1/audit_logs?module=eq.${encodeURIComponent(moduleName)}&order=id.desc&limit=${pageSize}&offset=${offset}`;
    const res = await fetchWithTimeout(url, {
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json'
      }
    }, 20000);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching ${moduleName}: ${await res.text()}`);
    }
    const batch = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    allRows = allRows.concat(batch);
    if (batch.length < pageSize) break;
    offset += pageSize;
  }

  // Deduplicate exactly like CloudDbService.getCollection
  const seen = new Set();
  const seenBizKeys = new Set();
  const unique = [];

  for (const r of allRows) {
    const item = r.new_value;
    if (!item || typeof item !== 'object') continue;
    const key = String(r.record_id || item.enrollment_id || item.transfer_id || item.request_id || item.id || item.record_id || '').trim();

    let bizKey = null;
    if (moduleName === 'varasa') {
      const sh = String(item.share_no || item.existing_share_number || '').trim().replace(/^#/, '');
      const m = (item.varasa_member || item.heir_name || '').trim().toLowerCase().normalize('NFC');
      if (sh && m) bizKey = `SH_${sh}_${m}`;
    } else if (moduleName === 'vargavane') {
      const sh = String(item.share_no || '').trim().replace(/^#/, '');
      const m = (item.transferee_name || '').trim().toLowerCase().normalize('NFC');
      if (sh && m) bizKey = `SH_${sh}_${m}`;
    }

    if (bizKey && seenBizKeys.has(bizKey)) continue;
    if (key && !seen.has(key)) {
      seen.add(key);
      if (bizKey) seenBizKeys.add(bizKey);
      unique.push({
        ...item,
        record_id: r.record_id || item.record_id || key,
        updated_at: item.updated_at || r.timestamp || ''
      });
    }
  }

  return unique;
}

function writeExcelFile(records, filePath, sheetName, priorityColumns = []) {
  // Collect all unique keys across records
  const keySet = new Set(priorityColumns);
  for (const rec of records) {
    for (const k of Object.keys(rec)) {
      // Skip internal/heavy base64 fields
      if (k.startsWith('_') || k.endsWith('_base64') || k === 'photo' || k === 'thumb' || k === 'signature') continue;
      keySet.add(k);
    }
  }
  const headers = Array.from(keySet);

  const rows = records.map((rec, idx) => {
    const row = { 'Sl No (ಕ್ರ.ಸಂ.)': idx + 1 };
    for (const h of headers) {
      row[h] = sanitizeCellValue(h, rec[h]);
    }
    return row;
  });

  if (rows.length === 0) {
    rows.push({ 'Sl No (ಕ್ರ.ಸಂ.)': 'No records found' });
  }

  const ws = XLSX.utils.json_to_sheet(rows);
  // Auto-fit column widths (capped at 45 chars)
  const allCols = Object.keys(rows[0]);
  ws['!cols'] = allCols.map(col => {
    let maxLen = col.length;
    for (const r of rows) {
      const valLen = String(r[col] ?? '').length;
      if (valLen > maxLen) maxLen = valLen;
    }
    return { wch: Math.min(Math.max(maxLen + 3, 12), 45) };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filePath);
}

async function main() {
  const today = getTodayStr();
  const targetDir = path.join(BASE_BACKUP_DIR, today);
  fs.mkdirSync(targetDir, { recursive: true });

  const modules = [
    {
      moduleName: 'enrollments',
      fileName: `1_Hosa_Nondani_Enrollments_${today}.xlsx`,
      sheetName: 'New Enrollments',
      priorityCols: ['enrollment_id', 'date', 'full_name', 'place', 'taluk', 'district', 'category', 'number_of_shares', 'share_amount', 'admission_fee', 'total_amount', 'receipt_no', 'share_no', 'tharava_no', 'tharava_date', 'approval_status', 'mobile', 'aadhaar_no']
    },
    {
      moduleName: 'varasa',
      fileName: `2_Varasa_Transfers_${today}.xlsx`,
      sheetName: 'Varasa Register',
      priorityCols: ['transfer_id', 'share_no', 'shareholder_name', 'shareholder_place', 'date_of_death', 'varasa_member', 'heir_relationship', 'heir_place', 'heir_taluk', 'heir_mobile', 'heir_aadhaar', 'no_of_shares', 'category', 'receipt_no', 'fees', 'tharava_no', 'tharava_date', 'status']
    },
    {
      moduleName: 'vargavane',
      fileName: `3_Sheru_Vargavane_${today}.xlsx`,
      sheetName: 'Share Transfer',
      priorityCols: ['transfer_id', 'share_no', 'transferor_name', 'transferor_place', 'transferor_taluk', 'transferee_name', 'transferee_relationship', 'transferee_place', 'transferee_taluk', 'transferee_mobile', 'no_of_shares', 'category', 'receipt_no', 'fees', 'tharava_no', 'tharava_date', 'status']
    },
    {
      moduleName: 'merge_requests',
      fileName: `4_Bahu_Sheru_Vilina_Merges_${today}.xlsx`,
      sheetName: 'Multi-Share Merge',
      priorityCols: ['request_id', 'primary_share_no', 'primary_name', 'merged_share_numbers', 'total_shares_after_merge', 'place', 'taluk', 'mobile', 'status', 'tharava_no', 'tharava_date']
    }
  ];

  console.log(`[${new Date().toISOString()}] Exporting Shareholders modules for ${today} -> ${targetDir}`);

  // Export the 4 fast modules first so they always complete in < 3 seconds
  for (const mod of modules) {
    try {
      const records = await fetchCollection(mod.moduleName);
      const outPath = path.join(targetDir, mod.fileName);
      writeExcelFile(records, outPath, mod.sheetName, mod.priorityCols);
      console.log(`  [OK] ${mod.fileName} (${records.length} records)`);
    } catch (err) {
      console.error(`  [ERR] ${mod.fileName}:`, err.message);
    }
  }

  // Export All Shareholders Master List (lightweight columns without base64 images)
  try {
    const allShareholdersRaw = await fetchAllShareholders();
    const allShareholders = allShareholdersRaw.map(s => {
      const stLower = String(s.status || '').toLowerCase();
      const isDeactivated = Boolean(s.is_merged_secondary || s.merged_into || s.is_disabled || stLower === 'inactive' || stLower === 'merged' || stLower.includes('ನಿಷ್ಕ್ರಿಯ'));
      const target = s.merged_into_share_no || s.merged_into || '';
      return {
        ...s,
        account_status: isDeactivated
          ? `Account Deactivated${target ? ` (Merged into ${target})` : ''}`
          : (s.is_merged ? 'Active (Merged)' : (s.status || 'Active'))
      };
    });
    const masterFile = `0_All_Shareholders_Master_${today}.xlsx`;
    const masterCols = ['share_no', 'account_status', 'book_no', 'sl_no', 'shareholder_name', 'place', 'taluk', 'circle', 'schedule_cast', 'number_of_shares', 'share_amount', 'admission_fee', 'total_amount', 'receipt_no', 'date', 'tharava_no', 'tharava_date', 'status', 'merged_into_share_no', 'mobile', 'aadhaar_no', 'ownership'];
    writeExcelFile(allShareholders, path.join(targetDir, masterFile), 'All Shareholders', masterCols);
    console.log(`  [OK] ${masterFile} (${allShareholders.length} records)`);
  } catch (err) {
    console.error(`  [ERR] 0_All_Shareholders_Master:`, err.message);
  }
  console.log('Done!');
}

main().catch(err => {
  console.error('Export failed:', err);
  process.exit(1);
});
