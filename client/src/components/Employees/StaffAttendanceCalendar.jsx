import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import * as XLSX from 'xlsx';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Clock,
  Sparkles,
  XCircle,
  FileSpreadsheet,
  Users,
  User,
  RefreshCw,
  Camera,
  QrCode,
  X,
  Search
} from 'lucide-react';
import { CloudDbService } from '../../services/cloudDb';

const STORAGE_KEY = 'sugar_erp_staff_attendance_v1';

const STATUS_META = {
  P: {
    code: 'P',
    labelKn: 'ಹಾಜರಿ',
    labelEn: 'Present',
    cellClass: 'bg-emerald-950/75 border-emerald-500/70 text-emerald-200 hover:bg-emerald-900/80',
    pillActive: 'bg-emerald-600 text-white border-emerald-400 shadow-sm'
  },
  L: {
    code: 'L',
    labelKn: 'ರಜೆ',
    labelEn: 'Leave',
    cellClass: 'bg-amber-950/75 border-amber-500/70 text-amber-200 hover:bg-amber-900/80',
    pillActive: 'bg-amber-600 text-white border-amber-400 shadow-sm'
  },
  EL: {
    code: 'EL',
    labelKn: 'ಗಳಿಸಿದ ರಜೆ',
    labelEn: 'EL',
    cellClass: 'bg-cyan-950/75 border-cyan-500/70 text-cyan-200 hover:bg-cyan-900/80',
    pillActive: 'bg-cyan-600 text-white border-cyan-400 shadow-sm'
  },
  A: {
    code: 'A',
    labelKn: 'ಗೈರು',
    labelEn: 'Absent',
    cellClass: 'bg-rose-950/75 border-rose-500/70 text-rose-200 hover:bg-rose-900/80',
    pillActive: 'bg-rose-600 text-white border-rose-400 shadow-sm'
  }
};

const KANNADA_MONTHS = [
  'ಜನವರಿ (Jan)', 'ಫೆಬ್ರವರಿ (Feb)', 'ಮಾರ್ಚ್ (Mar)', 'ಏಪ್ರಿಲ್ (Apr)',
  'ಮೇ (May)', 'ಜೂನ್ (Jun)', 'ಜುಲೈ (Jul)', 'ಆಗಸ್ಟ್ (Aug)',
  'ಸೆಪ್ಟೆಂಬರ್ (Sep)', 'ಅಕ್ಟೋಬರ್ (Oct)', 'ನವೆಂಬರ್ (Nov)', 'ಡಿಸೆಂಬರ್ (Dec)'
];

const WEEKDAYS_SHORT = ['ಭಾನು', 'ಸೋಮ', 'ಮಂಗಳ', 'ಬುಧ', 'ಗುರು', 'ಶುಕ್ರ', 'ಶನಿ'];

function getEmpKey(emp) {
  return String(emp?.employee_id || emp?.id || emp?.name || '').trim();
}

function getMonthKey(year, monthIndex) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

function extractEmpIdFromQr(raw) {
  if (raw === undefined || raw === null) return '';
  let text = String(raw).trim();
  if (!text) return '';
  try {
    if (text.includes('?')) {
      const urlObj = new URL(text.startsWith('http') ? text : `https://dummy.com/${text}`);
      const p = urlObj.searchParams.get('emp_attn') || urlObj.searchParams.get('emp_id') || urlObj.searchParams.get('id');
      if (p) return decodeURIComponent(p).trim();
    }
  } catch {}
  if (text.startsWith('{') && text.endsWith('}')) {
    try {
      const obj = JSON.parse(text);
      if (obj.employee_id || obj.emp_id || obj.id) {
        return String(obj.employee_id || obj.emp_id || obj.id).trim();
      }
    } catch {}
  }
  const prefixMatch = text.match(/^(?:EMP|STAFF|ID)[:\-\s]+(.*)$/i);
  if (prefixMatch && prefixMatch[1]) {
    text = prefixMatch[1].trim();
  }
  return text;
}

function playScanChime(ok = true) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = ok ? 'sine' : 'sawtooth';
    osc.frequency.setValueAtTime(ok ? 880 : 240, ctx.currentTime);
    if (ok) osc.frequency.setValueAtTime(1320, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.22, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.25);
  } catch {}
}

export default function StaffAttendanceCalendar({
  employees = [],
  initialEmployee = null,
  showToast = () => {}
}) {
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [viewMode, setViewMode] = useState('calendar'); // 'calendar' | 'summary'
  const [selectedEmpKey, setSelectedEmpKey] = useState(() =>
    initialEmployee ? getEmpKey(initialEmployee) : (employees[0] ? getEmpKey(employees[0]) : '')
  );
  const [activeBrush, setActiveBrush] = useState('P');
  const [isSyncing, setIsSyncing] = useState(false);

  // Scanner States
  const [scanInput, setScanInput] = useState('');
  const [scanDate, setScanDate] = useState(todayStr);
  const [scanStatus, setScanStatus] = useState('P');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [availableCameras, setAvailableCameras] = useState([]);
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [recentScans, setRecentScans] = useState([]);
  const qrScannerRef = useRef(null);
  const lastScanRef = useRef({ code: '', time: 0 });

  // Store shape: { "2026-12": { "EMP-001": { "2026-12-26": { status: "P" } } } }
  const [attendanceStore, setAttendanceStore] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    if (initialEmployee) {
      setSelectedEmpKey(getEmpKey(initialEmployee));
      setViewMode('calendar');
    }
  }, [initialEmployee]);

  useEffect(() => {
    if (!selectedEmpKey && employees.length > 0) {
      setSelectedEmpKey(getEmpKey(employees[0]));
    }
  }, [employees, selectedEmpKey]);

  const monthKey = getMonthKey(year, month);

  const loadMonthFromCloud = async () => {
    if (!CloudDbService.isEnabled()) return;
    setIsSyncing(true);
    try {
      const cloudItems = await CloudDbService.getCollection('staff_attendance');
      if (Array.isArray(cloudItems) && cloudItems.length > 0) {
        setAttendanceStore(prev => {
          const next = { ...prev };
          for (const item of cloudItems) {
            if (item && item.monthKey && item.empKey && item.days) {
              if (!next[item.monthKey]) next[item.monthKey] = {};
              next[item.monthKey][item.empKey] = {
                ...(next[item.monthKey][item.empKey] || {}),
                ...item.days
              };
            }
          }
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
          return next;
        });
      }
    } catch (e) {
      console.warn('Staff attendance cloud sync failed:', e);
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    loadMonthFromCloud();
  }, [monthKey]);

  const selectedEmployee = useMemo(
    () => employees.find(e => getEmpKey(e) === selectedEmpKey) || employees[0] || null,
    [employees, selectedEmpKey]
  );

  const persistEmployeeMonth = useCallback((mKey, empKey, daysObj) => {
    setAttendanceStore(prev => {
      const next = {
        ...prev,
        [mKey]: {
          ...(prev[mKey] || {}),
          [empKey]: daysObj
        }
      };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });

    if (CloudDbService.isEnabled()) {
      const recId = `${mKey}__${empKey}`;
      CloudDbService.saveCollectionItem('staff_attendance', recId, {
        monthKey: mKey,
        empKey,
        days: daysObj,
        updated_at: new Date().toISOString()
      }).catch(() => {});
    }
  }, []);

  const handleMarkDate = useCallback((empKey, dateStr, brushStatus = activeBrush, forceSet = false) => {
    if (!empKey || !dateStr) return;
    const targetMonthKey = dateStr.slice(0, 7);
    const currentDays = attendanceStore[targetMonthKey]?.[empKey] || {};
    const nextDays = { ...currentDays };

    if (brushStatus === 'CLEAR') {
      delete nextDays[dateStr];
    } else if (!forceSet && nextDays[dateStr]?.status === brushStatus) {
      delete nextDays[dateStr];
    } else {
      nextDays[dateStr] = {
        status: brushStatus,
        updatedAt: new Date().toISOString()
      };
    }
    persistEmployeeMonth(targetMonthKey, empKey, nextDays);
  }, [activeBrush, attendanceStore, persistEmployeeMonth]);

  // Process a scanned/entered Staff QR or Employee ID
  const processScannedStaff = useCallback((rawCode) => {
    const extracted = extractEmpIdFromQr(rawCode);
    if (!extracted) {
      showToast('ದಯವಿಟ್ಟು ಮಾನ್ಯವಾದ Emp ID ನಮೂದಿಸಿ ಅಥವಾ QR ಸ್ಕ್ಯಾನ್ ಮಾಡಿ', 'warning');
      return;
    }
    const targetLower = extracted.toLowerCase();
    const matched = employees.find(e =>
      String(e.employee_id || '').trim().toLowerCase() === targetLower ||
      String(e.id || '').trim().toLowerCase() === targetLower ||
      String(e.name || '').trim().toLowerCase() === targetLower
    );

    if (!matched) {
      playScanChime(false);
      showToast(`ಸಿಬ್ಬಂದಿ ID "${extracted}" ಪತ್ತೆಯಾಗಿಲ್ಲ!`, 'error');
      return;
    }

    const eKey = getEmpKey(matched);
    const targetDate = scanDate || todayStr;
    handleMarkDate(eKey, targetDate, scanStatus, true);
    setSelectedEmpKey(eKey);

    // Sync calendar month/year to scanned date
    const [sY, sM] = targetDate.split('-').map(Number);
    if (sY && sM) {
      setYear(sY);
      setMonth(sM - 1);
    }

    playScanChime(true);
    const meta = STATUS_META[scanStatus] || STATUS_META.P;
    showToast(`${matched.name} (${matched.employee_id || eKey}) — ${targetDate}: ${meta.labelKn} (${meta.code}) ಗುರುತಿಸಲಾಗಿದೆ!`, 'success');

    setRecentScans(prev => [
      {
        empKey: eKey,
        name: matched.name,
        empId: matched.employee_id || eKey,
        department: matched.department || 'Staff',
        date: targetDate,
        status: scanStatus,
        time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      },
      ...prev.filter(x => !(x.empKey === eKey && x.date === targetDate))
    ].slice(0, 6));

    setScanInput('');
  }, [employees, handleMarkDate, scanDate, scanStatus, showToast, todayStr]);

  // Camera QR Scanner lifecycle
  const stopCamera = useCallback(async () => {
    if (qrScannerRef.current) {
      try {
        if (qrScannerRef.current.isScanning) {
          await qrScannerRef.current.stop();
        }
        await qrScannerRef.current.clear();
      } catch {}
      qrScannerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!cameraOpen) {
      stopCamera();
      return;
    }
    let cancelled = false;
    const startScanner = async () => {
      setCameraError('');
      try {
        const cams = await Html5Qrcode.getCameras();
        if (cancelled) return;
        if (!cams || cams.length === 0) {
          setCameraError('ಯಾವುದೇ ಕ್ಯಾಮೆರಾ ಲಭ್ಯವಿಲ್ಲ (No camera found)');
          return;
        }
        setAvailableCameras(cams);
        const camId = selectedCameraId || cams.find(c => /back|rear|environment/i.test(c.label))?.id || cams[0].id;
        if (!selectedCameraId) setSelectedCameraId(camId);

        const scanner = new Html5Qrcode('staff-attendance-qr-reader', {
          formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
          verbose: false
        });
        qrScannerRef.current = scanner;
        await scanner.start(
          camId,
          { fps: 10, qrbox: { width: 200, height: 200 } },
          (decodedText) => {
            const nowMs = Date.now();
            if (lastScanRef.current.code === decodedText && nowMs - lastScanRef.current.time < 2200) {
              return;
            }
            lastScanRef.current = { code: decodedText, time: nowMs };
            processScannedStaff(decodedText);
          },
          () => {}
        );
      } catch (err) {
        if (!cancelled) {
          setCameraError('ಕ್ಯಾಮೆರಾ ಆರಂಭಿಸಲು ವಿಫಲವಾಗಿದೆ: ' + (err?.message || err));
        }
      }
    };
    const timer = setTimeout(startScanner, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      stopCamera();
    };
  }, [cameraOpen, selectedCameraId, stopCamera, processScannedStaff]);

  const handleMarkAllWorkingDays = (statusCode) => {
    if (!selectedEmployee) return;
    const empKey = getEmpKey(selectedEmployee);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const nextDays = { ...(attendanceStore[monthKey]?.[empKey] || {}) };
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(year, month, d);
      if (dt.getDay() !== 0) {
        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        nextDays[dateStr] = { status: statusCode, updatedAt: new Date().toISOString() };
      }
    }
    persistEmployeeMonth(monthKey, empKey, nextDays);
    showToast(`${selectedEmployee.name} — ತಿಂಗಳ ಎಲ್ಲಾ ಕೆಲಸದ ದಿನಗಳನ್ನು ${STATUS_META[statusCode].labelKn} (${statusCode}) ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ!`, 'success');
  };

  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isSunday = new Date(year, month, d).getDay() === 0;
      cells.push({ day: d, dateStr, isSunday });
    }
    return cells;
  }, [year, month]);

  const getEmployeeCounts = (empKey) => {
    const days = attendanceStore[monthKey]?.[empKey] || {};
    const counts = { P: 0, L: 0, EL: 0, A: 0 };
    Object.values(days).forEach(entry => {
      if (entry?.status && counts[entry.status] !== undefined) counts[entry.status] += 1;
    });
    return counts;
  };

  const selectedCounts = selectedEmployee ? getEmployeeCounts(getEmpKey(selectedEmployee)) : { P: 0, L: 0, EL: 0, A: 0 };
  const selectedDaysMap = selectedEmployee ? (attendanceStore[monthKey]?.[getEmpKey(selectedEmployee)] || {}) : {};

  const handlePrevMonth = () => {
    if (month === 0) { setYear(y => y - 1); setMonth(11); }
    else setMonth(m => m - 1);
  };
  const handleNextMonth = () => {
    if (month === 11) { setYear(y => y + 1); setMonth(0); }
    else setMonth(m => m + 1);
  };

  const handleExportExcel = () => {
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const rows = employees.map((emp, idx) => {
      const eKey = getEmpKey(emp);
      const daysMap = attendanceStore[monthKey]?.[eKey] || {};
      const counts = getEmployeeCounts(eKey);
      const row = {
        'Sl No': idx + 1,
        'Emp ID': emp.employee_id || eKey,
        'Name (ಹೆಸರು)': emp.name || '',
        'Department (ವಿಭಾಗ)': emp.department || '',
        'Present (P)': counts.P,
        'Leave (L)': counts.L,
        'EL': counts.EL,
        'Absent (A)': counts.A
      };
      for (let d = 1; d <= daysInMonth; d++) {
        const dStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        row[String(d).padStart(2, '0')] = daysMap[dStr]?.status || '';
      }
      return row;
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Attendance_${monthKey}`);
    XLSX.writeFile(wb, `Staff_Attendance_${monthKey}.xlsx`);
    showToast(`Staff_Attendance_${monthKey}.xlsx ಡೌನ್‌ಲೋಡ್ ಆಗಿದೆ!`, 'success');
  };

  return (
    <div className="space-y-3">
      {/* Top Controls Bar */}
      <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3 shadow-lg flex flex-wrap items-center justify-between gap-2.5">
        {/* Month Navigation */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="p-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-slate-200 cursor-pointer"
            title="ಹಿಂದಿನ ತಿಂಗಳು"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-100 outline-none focus:border-emerald-500"
          >
            {KANNADA_MONTHS.map((mLabel, idx) => (
              <option key={mLabel} value={idx}>{mLabel}</option>
            ))}
          </select>

          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-100 font-mono outline-none focus:border-emerald-500"
          >
            {[2024, 2025, 2026, 2027, 2028].map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleNextMonth}
            className="p-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-slate-200 cursor-pointer"
            title="ಮುಂದಿನ ತಿಂಗಳು"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* View Mode Switch + Sync + Export */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-slate-900 p-0.5 rounded-xl border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                viewMode === 'calendar' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>ಕ್ಯಾಲೆಂಡರ್ & ಸ್ಕ್ಯಾನರ್</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('summary')}
              className={`px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                viewMode === 'summary' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>ಎಲ್ಲಾ ಸಿಬ್ಬಂದಿ ಸಾರಾಂಶ</span>
            </button>
          </div>

          <button
            type="button"
            onClick={loadMonthFromCloud}
            disabled={isSyncing}
            className="p-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-slate-300 cursor-pointer"
            title="Refresh from Cloud"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin text-emerald-400' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-950/70 hover:bg-emerald-900 text-emerald-300 border border-emerald-700 rounded-xl text-xs font-bold cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>ಎಕ್ಸೆಲ್ (.xlsx)</span>
          </button>
        </div>
      </div>

      {viewMode === 'calendar' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT 7 COLUMNS: COMPACT COMFORTABLE CALENDAR */}
          <div className="lg:col-span-7 bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 shadow-xl space-y-3">
            {/* Employee Picker + Brush Toolbar */}
            <div className="space-y-2.5 pb-2.5 border-b border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                  value={selectedEmpKey}
                  onChange={(e) => setSelectedEmpKey(e.target.value)}
                  className="flex-1 min-w-[200px] bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-100 outline-none focus:border-emerald-500"
                >
                  {employees.map(emp => {
                    const key = getEmpKey(emp);
                    return (
                      <option key={key} value={key}>
                        {emp.employee_id ? `${emp.employee_id} — ` : ''}{emp.name} ({emp.department || 'Staff'})
                      </option>
                    );
                  })}
                </select>

                {selectedEmployee && (
                  <button
                    type="button"
                    onClick={() => handleMarkAllWorkingDays('P')}
                    className="px-2.5 py-1.5 bg-emerald-950 hover:bg-emerald-900 border border-emerald-700 text-emerald-300 rounded-xl text-[11px] font-bold cursor-pointer"
                  >
                    ✓ ಎಲ್ಲಾ ದಿನ Present
                  </button>
                )}
              </div>

              {/* Compact Status Brush Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {Object.values(STATUS_META).map(meta => (
                  <button
                    key={meta.code}
                    type="button"
                    onClick={() => setActiveBrush(meta.code)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-all cursor-pointer ${
                      activeBrush === meta.code
                        ? meta.pillActive
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {meta.code} • {meta.labelKn}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setActiveBrush('CLEAR')}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-bold transition-all cursor-pointer ${
                    activeBrush === 'CLEAR'
                      ? 'bg-slate-700 text-white border-slate-400'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Clear
                </button>
              </div>
            </div>

            {/* Compact 4 Summary Counters */}
            <div className="grid grid-cols-4 gap-2">
              <div className="bg-emerald-950/30 border border-emerald-800/60 px-2.5 py-1.5 rounded-xl flex items-center justify-between">
                <span className="text-[10px] text-emerald-300 font-bold">Present</span>
                <span className="text-base font-black text-emerald-400 font-mono">{selectedCounts.P}</span>
              </div>
              <div className="bg-amber-950/30 border border-amber-800/60 px-2.5 py-1.5 rounded-xl flex items-center justify-between">
                <span className="text-[10px] text-amber-300 font-bold">Leave</span>
                <span className="text-base font-black text-amber-400 font-mono">{selectedCounts.L}</span>
              </div>
              <div className="bg-cyan-950/30 border border-cyan-800/60 px-2.5 py-1.5 rounded-xl flex items-center justify-between">
                <span className="text-[10px] text-cyan-300 font-bold">EL</span>
                <span className="text-base font-black text-cyan-400 font-mono">{selectedCounts.EL}</span>
              </div>
              <div className="bg-rose-950/30 border border-rose-800/60 px-2.5 py-1.5 rounded-xl flex items-center justify-between">
                <span className="text-[10px] text-rose-300 font-bold">Absent</span>
                <span className="text-base font-black text-rose-400 font-mono">{selectedCounts.A}</span>
              </div>
            </div>

            {/* Compact Weekday Header */}
            <div className="grid grid-cols-7 gap-1.5 text-center">
              {WEEKDAYS_SHORT.map((wd, idx) => (
                <div
                  key={wd}
                  className={`text-[10px] font-bold py-1 rounded-md ${
                    idx === 0 ? 'text-rose-400 bg-rose-950/20' : 'text-slate-400 bg-slate-900/60'
                  }`}
                >
                  {wd}
                </div>
              ))}
            </div>

            {/* Compact Calendar Grid (h-12 comfortable cells) */}
            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty-${idx}`} className="h-12 rounded-lg bg-slate-900/20 border border-slate-800/25" />;
                }
                const entry = selectedDaysMap[cell.dateStr];
                const meta = entry?.status ? STATUS_META[entry.status] : null;
                const isToday = cell.dateStr === todayStr;

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => selectedEmployee && handleMarkDate(getEmpKey(selectedEmployee), cell.dateStr)}
                    className={`h-12 rounded-lg border px-1.5 py-1 flex flex-col justify-between text-left transition-all cursor-pointer ${
                      meta
                        ? meta.cellClass
                        : cell.isSunday
                        ? 'bg-slate-900/40 border-rose-900/40 text-slate-400 hover:border-slate-700'
                        : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-emerald-600/60'
                    } ${isToday ? 'ring-2 ring-emerald-400/80' : ''}`}
                    title={`${cell.dateStr}${meta ? ` — ${meta.labelKn} (${meta.code})` : ''}`}
                  >
                    <div className="flex items-center justify-between w-full leading-none">
                      <span className={`text-[11px] font-mono font-bold ${cell.isSunday && !meta ? 'text-rose-400' : ''}`}>
                        {cell.day}
                      </span>
                      {isToday && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" title="Today" />}
                    </div>

                    <div className="w-full text-center leading-none">
                      {meta ? (
                        <span className="text-[11px] font-black tracking-wide">{meta.code}</span>
                      ) : (
                        <span className="text-[9px] text-slate-600">{cell.isSunday ? 'Sun' : '·'}</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT 5 COLUMNS: STAFF ATTENDANCE QR SCANNER */}
          <div className="lg:col-span-5 bg-slate-950/80 border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-950 border border-emerald-700 flex items-center justify-center text-emerald-400">
                  <QrCode className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-100">ಹಾಜರಾತಿ ಸ್ಕ್ಯಾನರ್ (Attendance Scanner)</h3>
                  <p className="text-[10px] text-slate-400">ID ಕಾರ್ಡ್ QR ಸ್ಕ್ಯಾನ್ ಮಾಡಿ ಅಥವಾ Emp ID ನಮೂದಿಸಿ</p>
                </div>
              </div>
            </div>

            {/* Date & Status for Scanner */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1">ದಿನಾಂಕ (Date)</label>
                <input
                  type="date"
                  value={scanDate}
                  onChange={(e) => setScanDate(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-100 font-mono outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1">ಸ್ಥಿತಿ (Mark As)</label>
                <select
                  value={scanStatus}
                  onChange={(e) => setScanStatus(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-100 outline-none focus:border-emerald-500"
                >
                  <option value="P">P • ಹಾಜರಿ (Present)</option>
                  <option value="L">L • ರಜೆ (Leave)</option>
                  <option value="EL">EL • ಗಳಿಸಿದ ರಜೆ (EL)</option>
                  <option value="A">A • ಗೈರು (Absent)</option>
                </select>
              </div>
            </div>

            {/* USB Scanner / Manual Emp ID Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                processScannedStaff(scanInput);
              }}
              className="flex gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  placeholder="Emp ID ನಮೂದಿಸಿ ಅಥವಾ QR ಗನ್ ಸ್ಕ್ಯಾನ್..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-emerald-500"
                />
              </div>
              <button
                type="submit"
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                ಗುರುತಿಸಿ
              </button>
            </form>

            {/* Camera QR Toggle */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setCameraOpen(v => !v)}
                className={`w-full py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                  cameraOpen
                    ? 'bg-rose-950/70 border-rose-600 text-rose-200'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-emerald-300'
                }`}
              >
                <Camera className="w-4 h-4" />
                <span>{cameraOpen ? 'ಕ್ಯಾಮೆರಾ ಮುಚ್ಚಿ (Stop Camera)' : 'ಕ್ಯಾಮೆರಾ QR ಸ್ಕ್ಯಾನರ್ ತೆರೆಯಿರಿ (Open Camera)'}</span>
              </button>
            </div>

            {/* Live Camera Viewport */}
            {cameraOpen && (
              <div className="p-2.5 bg-slate-900 border border-slate-700 rounded-xl space-y-2">
                {availableCameras.length > 1 && (
                  <select
                    value={selectedCameraId}
                    onChange={(e) => setSelectedCameraId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-300"
                  >
                    {availableCameras.map(c => (
                      <option key={c.id} value={c.id}>{c.label || `Camera ${c.id}`}</option>
                    ))}
                  </select>
                )}
                <div className="rounded-lg overflow-hidden bg-black border border-slate-800">
                  <div id="staff-attendance-qr-reader" className="w-full" />
                </div>
                {cameraError && (
                  <div className="text-[11px] text-rose-300 bg-rose-950/50 border border-rose-800 rounded-lg p-2">
                    {cameraError}
                  </div>
                )}
              </div>
            )}

            {/* Recent Scans Feed */}
            <div className="pt-1">
              <div className="text-[10px] font-bold text-slate-400 uppercase mb-1.5">
                ಇತ್ತೀಚಿನ ಸ್ಕ್ಯಾನ್‌ಗಳು (Recent Scans)
              </div>
              {recentScans.length === 0 ? (
                <div className="text-[11px] text-slate-500 bg-slate-900/50 border border-slate-800/80 rounded-xl p-3 text-center">
                  ಸ್ಕ್ಯಾನ್ ಮಾಡಿದ ಸಿಬ್ಬಂದಿಯ ಹಾಜರಾತಿ ಇಲ್ಲಿ ತೋರಿಸುತ್ತದೆ
                </div>
              ) : (
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {recentScans.map((sc, idx) => {
                    const meta = STATUS_META[sc.status] || STATUS_META.P;
                    return (
                      <div
                        key={`${sc.empKey}-${sc.date}-${idx}`}
                        className="flex items-center justify-between bg-slate-900/80 border border-slate-800 rounded-xl px-2.5 py-1.5 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-100 truncate">{sc.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{sc.empId} • {sc.date} • {sc.time}</div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-black shrink-0 ${meta.pillActive}`}>
                          {meta.code}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* ALL STAFF SUMMARY & TODAY QUICK MARK TABLE */
        <div className="bg-slate-950/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="p-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-slate-100">
                ಎಲ್ಲಾ ಸಿಬ್ಬಂದಿ ಮಾಸಿಕ ಹಾಜರಾತಿ ಸಾರಾಂಶ — {KANNADA_MONTHS[month]} {year}
              </h3>
              <p className="text-[11px] text-slate-400">
                ಇಂದಿನ ({todayStr}) ಹಾಜರಾತಿಯನ್ನು ನೇರವಾಗಿ P / L / EL / A ಒತ್ತಿ ಗುರುತಿಸಿ, ಅಥವಾ ಕ್ಯಾಲೆಂಡರ್ ತೆರೆಯಿರಿ
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 border-b border-slate-800 text-slate-400 uppercase font-semibold text-[10px]">
                <tr>
                  <th className="py-2.5 px-4">Emp ID & ಹೆಸರು</th>
                  <th className="py-2.5 px-3">ವಿಭಾಗ</th>
                  <th className="py-2.5 px-3 text-center text-emerald-400">Present (P)</th>
                  <th className="py-2.5 px-3 text-center text-amber-400">Leave (L)</th>
                  <th className="py-2.5 px-3 text-center text-cyan-400">EL</th>
                  <th className="py-2.5 px-3 text-center text-rose-400">Absent (A)</th>
                  <th className="py-2.5 px-4 text-center">ಇಂದಿನ ಗುರುತು ({todayStr})</th>
                  <th className="py-2.5 px-3 text-center">ಕ್ಯಾಲೆಂಡರ್</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-200">
                {employees.map(emp => {
                  const eKey = getEmpKey(emp);
                  const counts = getEmployeeCounts(eKey);
                  const todayStatus = attendanceStore[monthKey]?.[eKey]?.[todayStr]?.status || '';
                  return (
                    <tr key={eKey} className="hover:bg-slate-900/50">
                      <td className="py-2 px-4">
                        <div className="font-bold text-slate-100">{emp.name}</div>
                        <div className="text-[10px] font-mono text-slate-400">{emp.employee_id || eKey}</div>
                      </td>
                      <td className="py-2 px-3 text-slate-300">{emp.department || 'Staff'}</td>
                      <td className="py-2 px-3 text-center font-mono font-black text-emerald-400">{counts.P}</td>
                      <td className="py-2 px-3 text-center font-mono font-black text-amber-400">{counts.L}</td>
                      <td className="py-2 px-3 text-center font-mono font-black text-cyan-400">{counts.EL}</td>
                      <td className="py-2 px-3 text-center font-mono font-black text-rose-400">{counts.A}</td>
                      <td className="py-2 px-4">
                        <div className="flex items-center justify-center gap-1">
                          {Object.values(STATUS_META).map(meta => (
                            <button
                              key={meta.code}
                              type="button"
                              onClick={() => handleMarkDate(eKey, todayStr, meta.code)}
                              className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer transition-all ${
                                todayStatus === meta.code
                                  ? meta.pillActive
                                  : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                              }`}
                            >
                              {meta.code}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedEmpKey(eKey);
                            setViewMode('calendar');
                          }}
                          className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg text-[11px] font-bold text-emerald-300 cursor-pointer"
                        >
                          ತೆರೆಯಿರಿ
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
