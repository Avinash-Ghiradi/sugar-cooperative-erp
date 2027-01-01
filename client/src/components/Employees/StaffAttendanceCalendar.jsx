import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import * as XLSX from 'xlsx';
import {
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Users,
  User,
  RefreshCw,
  Camera,
  QrCode,
  Search,
  IndianRupee,
  Save,
  CalendarDays,
  Plus,
  Trash2
} from 'lucide-react';
import { CloudDbService } from '../../services/cloudDb';
import { RealtimeSyncService } from '../../services/realtimeSync';
import { detectKarnatakaHoliday, getMonthHolidays } from '../../services/karnatakaHolidays';

const STORAGE_KEY = 'sugar_erp_staff_attendance_v1';
const HOLIDAY_STORAGE_KEY = 'sugar_erp_staff_holidays_v1';
const SALARY_STORAGE_KEY = 'sugar_erp_staff_salaries_v1';
const PAYROLL_ARCHIVE_KEY = 'sugar_erp_staff_salary_records_v1';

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
  },
  H: {
    code: 'H',
    labelKn: 'ಸರ್ಕಾರಿ ರಜೆ',
    labelEn: 'Holiday',
    cellClass: 'bg-violet-950/75 border-violet-500/70 text-violet-200 hover:bg-violet-900/80',
    pillActive: 'bg-violet-600 text-white border-violet-400 shadow-sm'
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
  initialViewMode = 'calendar',
  autoOpenScanner = false,
  showToast = () => {}
}) {
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [viewMode, setViewMode] = useState(initialViewMode || 'calendar'); // 'calendar' | 'summary' | 'salary'
  const [selectedEmpKey, setSelectedEmpKey] = useState(() =>
    initialEmployee ? getEmpKey(initialEmployee) : (employees[0] ? getEmpKey(employees[0]) : '')
  );
  const [activeBrush, setActiveBrush] = useState('P');
  const [isSyncing, setIsSyncing] = useState(false);

  // Karnataka Govt Holiday Settings & Custom Holidays
  const [include2nd4thSat, setInclude2nd4thSat] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(HOLIDAY_STORAGE_KEY) || '{}');
      return saved.include2nd4thSat !== undefined ? Boolean(saved.include2nd4thSat) : true;
    } catch { return true; }
  });
  const [customHolidays, setCustomHolidays] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(HOLIDAY_STORAGE_KEY) || '{}');
      return saved.customHolidays || {};
    } catch { return {}; }
  });
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayName, setNewHolidayName] = useState('');

  // Employee Base Monthly Salaries map: { empKey: number }
  const [salaryOverrides, setSalaryOverrides] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(SALARY_STORAGE_KEY) || '{}');
    } catch { return {}; }
  });

  // Scanner States
  const [scanInput, setScanInput] = useState('');
  const [scanDate, setScanDate] = useState(todayStr);
  const [scanStatus, setScanStatus] = useState('P');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [availableCameras, setAvailableCameras] = useState([]);
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [recentScans, setRecentScans] = useState([]);
  const [lastScanBanner, setLastScanBanner] = useState(null);
  const scanBannerTimerRef = useRef(null);
  const qrScannerRef = useRef(null);
  const lastScanRef = useRef({ code: '', time: 0 });

  // Attendance Store: { "2026-12": { "EMP-001": { "2026-12-26": { status: "P" } } } }
  const [attendanceStore, setAttendanceStore] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
  });

  useEffect(() => {
    if (initialEmployee) {
      setSelectedEmpKey(getEmpKey(initialEmployee));
      setViewMode(initialViewMode || 'calendar');
    }
  }, [initialEmployee, initialViewMode]);

  useEffect(() => {
    if (initialViewMode) {
      setViewMode(initialViewMode);
    }
  }, [initialViewMode]);

  const scannerBoxRef = useRef(null);
  useEffect(() => {
    if (autoOpenScanner) {
      setViewMode('calendar');
      setCameraOpen(true);
      setTimeout(() => {
        scannerBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
    }
  }, [autoOpenScanner]);

  useEffect(() => {
    if (!selectedEmpKey && employees.length > 0) {
      setSelectedEmpKey(getEmpKey(employees[0]));
    }
  }, [employees, selectedEmpKey]);

  const monthKey = getMonthKey(year, month);
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  // Auto-detected Karnataka Govt Holidays + Sundays + optional 2nd/4th Saturdays for current month
  const detectedMonthHolidays = useMemo(() => {
    return getMonthHolidays(year, month, { include2nd4thSat, customHolidays });
  }, [year, month, include2nd4thSat, customHolidays]);

  const holidayDateMap = useMemo(() => {
    const map = {};
    for (const h of detectedMonthHolidays) {
      map[h.dateStr] = h;
    }
    return map;
  }, [detectedMonthHolidays]);

  const persistHolidaysConfig = (nextIncludeSat, nextCustom) => {
    const payload = {
      include2nd4thSat: nextIncludeSat,
      customHolidays: nextCustom,
      updated_at: new Date().toISOString()
    };
    try { localStorage.setItem(HOLIDAY_STORAGE_KEY, JSON.stringify(payload)); } catch {}
    if (CloudDbService.isEnabled()) {
      CloudDbService.saveCollectionItem('staff_holidays', 'karnataka_holidays_config', payload).catch(() => {});
    }
  };

  const handleSaveMonthHolidaysForAll = () => {
    persistHolidaysConfig(include2nd4thSat, customHolidays);
    if (CloudDbService.isEnabled()) {
      CloudDbService.saveCollectionItem('staff_holidays', `month_${monthKey}`, {
        monthKey,
        holidays: detectedMonthHolidays,
        saved_at: new Date().toISOString()
      }).catch(() => {});
    }
    showToast(`${KANNADA_MONTHS[month]} ${year} — ${detectedMonthHolidays.length} ಕರ್ನಾಟಕ ಸರ್ಕಾರಿ ರಜೆಗಳು ಉಳಿಸಲ್ಪಟ್ಟಿವೆ!`, 'success');
  };

  const handleAddCustomHoliday = (e) => {
    e.preventDefault();
    if (!newHolidayDate || !newHolidayName.trim()) {
      showToast('ದಿನಾಂಕ ಮತ್ತು ರಜೆಯ ಹೆಸರು ನಮೂದಿಸಿ', 'warning');
      return;
    }
    const nextCustom = { ...customHolidays, [newHolidayDate]: newHolidayName.trim() };
    setCustomHolidays(nextCustom);
    persistHolidaysConfig(include2nd4thSat, nextCustom);
    setNewHolidayDate('');
    setNewHolidayName('');
    showToast('ಹೆಚ್ಚುವರಿ ರಜೆ ದಿನಾಂಕವನ್ನು ಉಳಿಸಲಾಗಿದೆ!', 'success');
  };

  const handleDeleteCustomHoliday = (dateStr) => {
    const nextCustom = { ...customHolidays };
    delete nextCustom[dateStr];
    setCustomHolidays(nextCustom);
    persistHolidaysConfig(include2nd4thSat, nextCustom);
  };

  const loadFromCloud = useCallback(async (silent = false) => {
    if (!CloudDbService.isEnabled()) return;
    if (!silent) setIsSyncing(true);
    try {
      const [cloudAtt, cloudHol, cloudSal] = await Promise.all([
        CloudDbService.getCollection('staff_attendance').catch(() => null),
        CloudDbService.getCollection('staff_holidays').catch(() => null),
        CloudDbService.getCollection('staff_salaries').catch(() => null)
      ]);

      if (Array.isArray(cloudAtt) && cloudAtt.length > 0) {
        setAttendanceStore(prev => {
          const next = { ...prev };
          for (const item of cloudAtt) {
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

      if (Array.isArray(cloudHol)) {
        const cfg = cloudHol.find(h => h.record_id === 'karnataka_holidays_config' || h.id === 'karnataka_holidays_config');
        if (cfg) {
          if (cfg.include2nd4thSat !== undefined) setInclude2nd4thSat(Boolean(cfg.include2nd4thSat));
          if (cfg.customHolidays) setCustomHolidays(cfg.customHolidays);
          try { localStorage.setItem(HOLIDAY_STORAGE_KEY, JSON.stringify(cfg)); } catch {}
        }
      }

      if (Array.isArray(cloudSal) && cloudSal.length > 0) {
        setSalaryOverrides(prev => {
          const next = { ...prev };
          for (const s of cloudSal) {
            if (s && s.empKey && s.monthlySalary !== undefined) {
              next[s.empKey] = Number(s.monthlySalary) || 0;
            }
          }
          try { localStorage.setItem(SALARY_STORAGE_KEY, JSON.stringify(next)); } catch {}
          return next;
        });
      }
    } catch (e) {
      if (!silent) console.warn('Staff attendance cloud sync failed:', e);
    } finally {
      if (!silent) setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    loadFromCloud(false);

    const pollInterval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        loadFromCloud(true);
      }
    }, 4000);

    const onFocusOrVisible = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        loadFromCloud(true);
      }
    };

    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    const unsubRealtime = RealtimeSyncService.subscribe('staff_attendance', () => {
      loadFromCloud(true);
    });

    return () => {
      clearInterval(pollInterval);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      if (typeof unsubRealtime === 'function') unsubRealtime();
    };
  }, [monthKey, loadFromCloud]);

  const selectedEmployee = useMemo(
    () => employees.find(e => getEmpKey(e) === selectedEmpKey) || employees[0] || null,
    [employees, selectedEmpKey]
  );

  const getEmployeeMonthlySalary = useCallback((emp) => {
    const eKey = getEmpKey(emp);
    if (salaryOverrides[eKey] !== undefined && salaryOverrides[eKey] !== '') {
      return Math.max(0, Number(salaryOverrides[eKey]) || 0);
    }
    const raw = emp?.monthly_salary || emp?.salary_grade || 0;
    const parsed = parseFloat(String(raw).replace(/[^0-9.]/g, ''));
    return isNaN(parsed) ? 0 : parsed;
  }, [salaryOverrides]);

  const handleUpdateEmployeeSalary = (emp, val) => {
    const eKey = getEmpKey(emp);
    const num = Math.max(0, Number(val) || 0);
    setSalaryOverrides(prev => {
      const next = { ...prev, [eKey]: num };
      try { localStorage.setItem(SALARY_STORAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
    if (CloudDbService.isEnabled()) {
      CloudDbService.saveCollectionItem('staff_salaries', eKey, {
        empKey: eKey,
        name: emp.name || '',
        monthlySalary: num,
        updated_at: new Date().toISOString()
      }).catch(() => {});
    }
  };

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
      }).then(() => {
        RealtimeSyncService.notify('staff_attendance', 'UPDATE', { mKey, empKey });
      }).catch(() => {});
    } else {
      RealtimeSyncService.notify('staff_attendance', 'UPDATE', { mKey, empKey });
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
      try { navigator.vibrate?.([180]); } catch {}
      if (scanBannerTimerRef.current) clearTimeout(scanBannerTimerRef.current);
      setLastScanBanner({
        ok: false,
        title: 'ಸಿಬ್ಬಂದಿ ID ಪತ್ತೆಯಾಗಿಲ್ಲ!',
        subtitle: `ಕೋಡ್: "${extracted}"`,
        time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      });
      scanBannerTimerRef.current = setTimeout(() => setLastScanBanner(null), 4000);
      showToast(`ಸಿಬ್ಬಂದಿ ID "${extracted}" ಪತ್ತೆಯಾಗಿಲ್ಲ!`, 'error');
      return;
    }

    const eKey = getEmpKey(matched);
    const targetDate = scanDate || todayStr;
    handleMarkDate(eKey, targetDate, scanStatus, true);
    setSelectedEmpKey(eKey);

    const [sY, sM] = targetDate.split('-').map(Number);
    if (sY && sM) {
      setYear(sY);
      setMonth(sM - 1);
    }

    playScanChime(true);
    try { navigator.vibrate?.([90, 40, 90]); } catch {}
    const meta = STATUS_META[scanStatus] || STATUS_META.P;
    const scanTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    if (scanBannerTimerRef.current) clearTimeout(scanBannerTimerRef.current);
    setLastScanBanner({
      ok: true,
      name: matched.name,
      empId: matched.employee_id || eKey,
      department: matched.department || 'Staff',
      photo: matched.photo_url || matched.photo || '',
      date: targetDate,
      statusLabel: `${meta.code} - ${meta.labelKn}`,
      time: scanTime
    });
    scanBannerTimerRef.current = setTimeout(() => setLastScanBanner(null), 5000);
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
    const nextDays = { ...(attendanceStore[monthKey]?.[empKey] || {}) };
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const holiday = detectKarnatakaHoliday(dateStr, { include2nd4thSat, customHolidays });
      if (!holiday) {
        nextDays[dateStr] = { status: statusCode, updatedAt: new Date().toISOString() };
      } else {
        nextDays[dateStr] = { status: 'H', holidayName: holiday.name, updatedAt: new Date().toISOString() };
      }
    }
    persistEmployeeMonth(monthKey, empKey, nextDays);
    showToast(`${selectedEmployee.name} — ಸರ್ಕಾರಿ ರಜೆಗಳನ್ನು ಬಿಟ್ಟು ಎಲ್ಲಾ ಕೆಲಸದ ದಿನಗಳನ್ನು ${STATUS_META[statusCode].labelKn} (${statusCode}) ಗುರುತಿಸಲಾಗಿದೆ!`, 'success');
  };

  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const cells = [];
    for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isSunday = new Date(year, month, d).getDay() === 0;
      const autoHoliday = holidayDateMap[dateStr] || null;
      cells.push({ day: d, dateStr, isSunday, autoHoliday });
    }
    return cells;
  }, [year, month, daysInMonth, holidayDateMap]);

  // Compute monthly counts + day-by-day continuous salary calculation for any employee
  const getEmployeeMonthlyStats = useCallback((emp) => {
    const empKey = getEmpKey(emp);
    const daysMap = attendanceStore[monthKey]?.[empKey] || {};
    const counts = { P: 0, L: 0, EL: 0, A: 0, H: 0 };

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const explicit = daysMap[dateStr]?.status;
      if (explicit && counts[explicit] !== undefined) {
        counts[explicit] += 1;
      } else if (holidayDateMap[dateStr] && dateStr <= todayStr) {
        // Auto-detected Govt Holidays / Sundays count day-by-day up to today
        counts.H += 1;
      }
    }

    const monthlySalary = getEmployeeMonthlySalary(emp);
    const perDaySalary = daysInMonth > 0 ? (monthlySalary / daysInMonth) : 0;
    const paidLeaves = Math.min(counts.L, 2); // Max 2 paid leaves allotted per month
    const unpaidLeaves = Math.max(0, counts.L - 2);
    const paidDays = Math.min(daysInMonth, counts.P + paidLeaves + counts.EL + counts.H);
    const earnedGross = Math.min(monthlySalary, Math.round(paidDays * perDaySalary));
    const deduction = Math.round((counts.A + unpaidLeaves) * perDaySalary);
    const pfDeduction = Math.round(earnedGross * 0.12); // 12% PF deduction on earned salary
    const netSalary = Math.max(0, earnedGross - pfDeduction);

    return {
      ...counts,
      paidLeaves,
      unpaidLeaves,
      daysInMonth,
      paidDays,
      payableDays: paidDays,
      monthlySalary,
      perDaySalary,
      deduction,
      earnedGross,
      pfDeduction,
      netSalary
    };
  }, [attendanceStore, daysInMonth, getEmployeeMonthlySalary, holidayDateMap, monthKey, todayStr, year]);

  const selectedStats = selectedEmployee
    ? getEmployeeMonthlyStats(selectedEmployee)
    : { P: 0, L: 0, EL: 0, A: 0, H: 0, monthlySalary: 0, deduction: 0, pfDeduction: 0, netSalary: 0 };
  const selectedDaysMap = selectedEmployee ? (attendanceStore[monthKey]?.[getEmpKey(selectedEmployee)] || {}) : {};

  // Total payroll across all employees
  const totalPayrollSummary = useMemo(() => {
    let totalGross = 0;
    let totalEarned = 0;
    let totalPf = 0;
    let totalNet = 0;
    for (const emp of employees) {
      const st = getEmployeeMonthlyStats(emp);
      totalGross += st.monthlySalary;
      totalEarned += st.earnedGross;
      totalPf += st.pfDeduction;
      totalNet += st.netSalary;
    }
    return { totalGross, totalEarned, totalPf, totalNet };
  }, [employees, getEmployeeMonthlyStats]);

  // Save monthly salary calculation archive to localStorage + Cloud DB
  const handleSaveMonthlyPayroll = () => {
    const payrollRows = employees.map(emp => {
      const eKey = getEmpKey(emp);
      const st = getEmployeeMonthlyStats(emp);
      return {
        empKey: eKey,
        employee_id: emp.employee_id || eKey,
        name: emp.name || '',
        department: emp.department || 'Staff',
        ...st
      };
    });

    const record = {
      monthKey,
      monthLabel: `${KANNADA_MONTHS[month]} ${year}`,
      holidaysCount: detectedMonthHolidays.length,
      holidays: detectedMonthHolidays,
      payroll: payrollRows,
      totals: totalPayrollSummary,
      saved_at: new Date().toISOString()
    };

    try {
      const archive = JSON.parse(localStorage.getItem(PAYROLL_ARCHIVE_KEY) || '{}');
      archive[monthKey] = record;
      localStorage.setItem(PAYROLL_ARCHIVE_KEY, JSON.stringify(archive));
    } catch {}

    if (CloudDbService.isEnabled()) {
      CloudDbService.saveCollectionItem('staff_salary_records', `payroll_${monthKey}`, record).catch(() => {});
    }
    handleSaveMonthHolidaysForAll();
    showToast(`${KANNADA_MONTHS[month]} ${year} ವೇತನ & ರಜೆ ಡೇಟಾವನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಉಳಿಸಲಾಗಿದೆ! (ಒಟ್ಟು ನಿವ್ವಳ ವೇತನ: ₹${totalPayrollSummary.totalNet.toLocaleString('en-IN')})`, 'success');
  };

  const handlePrevMonth = () => {
    if (month === 0) { setYear(y => y - 1); setMonth(11); }
    else setMonth(m => m - 1);
  };
  const handleNextMonth = () => {
    if (month === 11) { setYear(y => y + 1); setMonth(0); }
    else setMonth(m => m + 1);
  };

  const handleExportExcel = () => {
    const rows = employees.map((emp, idx) => {
      const eKey = getEmpKey(emp);
      const daysMap = attendanceStore[monthKey]?.[eKey] || {};
      const st = getEmployeeMonthlyStats(emp);
      const row = {
        'Sl No': idx + 1,
        'Emp ID': emp.employee_id || eKey,
        'Name (ಹೆಸರು)': emp.name || '',
        'Department (ವಿಭಾಗ)': emp.department || '',
        'Monthly Salary (₹)': st.monthlySalary,
        'Present (P)': st.P,
        'Leave (L)': st.L,
        'EL': st.EL,
        'Govt Holidays (H)': st.H,
        'Absent (A)': st.A,
        'Payable Days (P+L+EL+H)': st.payableDays,
        'Earned Gross Salary (₹)': st.earnedGross,
        'PF 12% Deduction (₹)': st.pfDeduction,
        'Net Payable Salary (₹)': st.netSalary
      };
      for (let d = 1; d <= daysInMonth; d++) {
        const dStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const explicit = daysMap[dStr]?.status;
        row[String(d).padStart(2, '0')] = explicit || (holidayDateMap[dStr] ? 'H' : '');
      }
      return row;
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Salary_${monthKey}`);
    XLSX.writeFile(wb, `Staff_Attendance_Salary_${monthKey}.xlsx`);
    showToast(`Staff_Attendance_Salary_${monthKey}.xlsx ಡೌನ್‌ಲೋಡ್ ಆಗಿದೆ!`, 'success');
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
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
          <div className="grid grid-cols-3 sm:flex bg-slate-900 p-1 rounded-xl border border-slate-800 text-[11px] sm:text-xs gap-1 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-2 sm:px-2.5 py-1.5 rounded-lg font-bold flex items-center justify-center gap-1 cursor-pointer transition-all ${
                viewMode === 'calendar' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">ಕ್ಯಾಲೆಂಡರ್</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('summary')}
              className={`px-2 sm:px-2.5 py-1.5 rounded-lg font-bold flex items-center justify-center gap-1 cursor-pointer transition-all ${
                viewMode === 'summary' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">ಎಲ್ಲಾ ಸಿಬ್ಬಂದಿ</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('salary')}
              className={`px-2 sm:px-2.5 py-1.5 rounded-lg font-bold flex items-center justify-center gap-1 cursor-pointer transition-all ${
                viewMode === 'salary' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <IndianRupee className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">ವೇತನ (Salary)</span>
            </button>
          </div>

          <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => loadFromCloud(false)}
            disabled={isSyncing}
            className="p-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-slate-300 cursor-pointer"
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
      </div>

      {viewMode === 'calendar' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT 7 COLUMNS: COMPACT COMFORTABLE CALENDAR + KARNATAKA HOLIDAYS */}
          <div className="lg:col-span-7 space-y-3">
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 shadow-xl space-y-3">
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
                      ✓ ಎಲ್ಲಾ ಕೆಲಸದ ದಿನ Present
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

              {/* Compact 5 Summary Counters + Net Salary Preview */}
              <div className="grid grid-cols-5 gap-1.5">
                <div className="bg-emerald-950/30 border border-emerald-800/60 px-2 py-1.5 rounded-xl flex items-center justify-between">
                  <span className="text-[10px] text-emerald-300 font-bold">P</span>
                  <span className="text-sm font-black text-emerald-400 font-mono">{selectedStats.P}</span>
                </div>
                <div className="bg-amber-950/30 border border-amber-800/60 px-2 py-1.5 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-amber-300 font-bold block leading-none">L (Paid)</span>
                    <span className="text-[9px] text-emerald-300 font-mono leading-none">{selectedStats.paidLeaves || 0}/2</span>
                  </div>
                  <span className="text-sm font-black text-amber-400 font-mono">{selectedStats.L}</span>
                </div>
                <div className="bg-cyan-950/30 border border-cyan-800/60 px-2 py-1.5 rounded-xl flex items-center justify-between">
                  <span className="text-[10px] text-cyan-300 font-bold">EL</span>
                  <span className="text-sm font-black text-cyan-400 font-mono">{selectedStats.EL}</span>
                </div>
                <div className="bg-violet-950/30 border border-violet-800/60 px-2 py-1.5 rounded-xl flex items-center justify-between">
                  <span className="text-[10px] text-violet-300 font-bold">H</span>
                  <span className="text-sm font-black text-violet-400 font-mono">{selectedStats.H}</span>
                </div>
                <div className="bg-rose-950/30 border border-rose-800/60 px-2 py-1.5 rounded-xl flex items-center justify-between">
                  <span className="text-[10px] text-rose-300 font-bold">A</span>
                  <span className="text-sm font-black text-rose-400 font-mono">{selectedStats.A}</span>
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

              {/* Compact Calendar Grid (h-12 comfortable cells with Auto Karnataka Holidays & Paid Leave Badge) */}
              <div className="grid grid-cols-7 gap-1.5">
                {(() => {
                  let leaveSeq = 0;
                  return calendarCells.map((cell, idx) => {
                    if (!cell) {
                      return <div key={`empty-${idx}`} className="h-12 rounded-lg bg-slate-900/20 border border-slate-800/25" />;
                    }
                    const explicitEntry = selectedDaysMap[cell.dateStr];
                    const effectiveCode = explicitEntry?.status || (cell.autoHoliday ? 'H' : null);
                    const meta = effectiveCode ? STATUS_META[effectiveCode] : null;
                    const isToday = cell.dateStr === todayStr;

                    let isPaidLeave = false;
                    let isUnpaidLeave = false;
                    if (effectiveCode === 'L') {
                      leaveSeq += 1;
                      if (leaveSeq <= 2) isPaidLeave = true;
                      else isUnpaidLeave = true;
                    }

                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        onClick={() => selectedEmployee && handleMarkDate(getEmpKey(selectedEmployee), cell.dateStr)}
                        className={`h-12 rounded-lg border px-1.5 py-1 flex flex-col justify-between text-left transition-all cursor-pointer ${
                          isUnpaidLeave
                            ? 'bg-rose-950/60 border-amber-500/70 text-rose-200 hover:bg-rose-900/70'
                            : meta
                            ? meta.cellClass
                            : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-emerald-600/60'
                        } ${isToday ? 'ring-2 ring-emerald-400/80' : ''}`}
                        title={`${cell.dateStr}${cell.autoHoliday ? ` • ${cell.autoHoliday.name}` : ''}${
                          isPaidLeave ? ' [Paid Leave Applied ✓]' : isUnpaidLeave ? ' [Unpaid Leave — >2]' : meta ? ` [${meta.labelKn}]` : ''
                        }`}
                      >
                        <div className="flex items-center justify-between w-full leading-none">
                          <span className={`text-[11px] font-mono font-bold ${cell.isSunday ? 'text-rose-300' : ''}`}>
                            {cell.day}
                          </span>
                          {isToday && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" title="Today" />}
                        </div>

                        <div className="w-full text-center leading-none">
                          {effectiveCode === 'L' ? (
                            <span className="text-[10px] font-black tracking-tight">
                              L·{isPaidLeave ? <span className="text-emerald-300">Paid</span> : <span className="text-rose-300">Unp</span>}
                            </span>
                          ) : meta ? (
                            <span className="text-[11px] font-black tracking-wide">{meta.code}</span>
                          ) : (
                            <span className="text-[9px] text-slate-600">·</span>
                          )}
                        </div>
                      </button>
                    );
                  });
                })()}
              </div>
            </div>

            {/* KARNATAKA GOVT AUTO-DETECTED HOLIDAYS PANEL */}
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 shadow-lg space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                <div className="flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-violet-400" />
                  <span className="text-xs font-bold text-slate-100">
                    ಕರ್ನಾಟಕ ಸರ್ಕಾರಿ ರಜೆಗಳು — {KANNADA_MONTHS[month]} {year} ({detectedMonthHolidays.length})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={include2nd4thSat}
                      onChange={(e) => {
                        setInclude2nd4thSat(e.target.checked);
                        persistHolidaysConfig(e.target.checked, customHolidays);
                      }}
                      className="accent-violet-500"
                    />
                    <span>2ನೇ & 4ನೇ ಶನಿವಾರ</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleSaveMonthHolidaysForAll}
                    className="px-2.5 py-1 bg-violet-950 hover:bg-violet-900 border border-violet-600 text-violet-200 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Save className="w-3 h-3" />
                    <span>ರಜೆ ಉಳಿಸಿ</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {detectedMonthHolidays.map(h => (
                  <span
                    key={h.dateStr}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-violet-950/50 border border-violet-800/60 text-[10px] text-violet-200"
                  >
                    <strong className="font-mono">{String(h.day).padStart(2, '0')}</strong>
                    <span>{h.name}</span>
                    {h.type === 'custom' && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomHoliday(h.dateStr)}
                        className="text-rose-400 hover:text-rose-200 ml-0.5 cursor-pointer"
                        title="ತೆಗೆದುಹಾಕಿ"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </span>
                ))}
              </div>

              {/* Add Custom Factory Holiday */}
              <form onSubmit={handleAddCustomHoliday} className="flex flex-wrap gap-1.5 pt-1">
                <input
                  type="date"
                  value={newHolidayDate}
                  onChange={(e) => setNewHolidayDate(e.target.value)}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-200 font-mono"
                />
                <input
                  type="text"
                  value={newHolidayName}
                  onChange={(e) => setNewHolidayName(e.target.value)}
                  placeholder="ಹೆಚ್ಚುವರಿ ರಜೆ ಹೆಸರು (Custom Holiday)..."
                  className="flex-1 min-w-[140px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-[11px] text-slate-200"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>ಸೇರಿಸಿ</span>
                </button>
              </form>
            </div>
          </div>

          {/* RIGHT 5 COLUMNS: STAFF ATTENDANCE QR SCANNER + SELECTED SALARY PREVIEW */}
          <div className="lg:col-span-5 space-y-3">
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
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
              <div ref={scannerBoxRef}>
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

              {lastScanBanner && (
                <div
                  className={`p-3 rounded-xl border-2 shadow-lg animate-pulse transition-all ${
                    lastScanBanner.ok
                      ? 'bg-emerald-600/25 border-emerald-400 text-emerald-100'
                      : 'bg-rose-600/25 border-rose-400 text-rose-100'
                  }`}
                >
                  {lastScanBanner.ok ? (
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-emerald-500 text-white flex items-center justify-center text-lg font-black shrink-0 shadow">
                        ✓
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                          ✓ ಸ್ಕ್ಯಾನ್ ಯಶಸ್ವಿ! (SCANNED) • {lastScanBanner.time}
                        </div>
                        <div className="text-sm font-black text-white truncate">
                          {lastScanBanner.name} ({lastScanBanner.empId})
                        </div>
                        <div className="text-[11px] text-emerald-200 font-semibold">
                          {lastScanBanner.date} • {lastScanBanner.statusLabel}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-rose-500 text-white flex items-center justify-center text-lg font-black shrink-0 shadow">
                        ✕
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-black text-rose-200">{lastScanBanner.title}</div>
                        <div className="text-[11px] text-rose-300">{lastScanBanner.subtitle} • {lastScanBanner.time}</div>
                      </div>
                    </div>
                  )}
                </div>
              )}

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
                  <div className="text-[11px] text-slate-500 bg-slate-900/50 border border-slate-800/80 rounded-xl p-2.5 text-center">
                    ಸ್ಕ್ಯಾನ್ ಮಾಡಿದ ಸಿಬ್ಬಂದಿಯ ಹಾಜರಾತಿ ಇಲ್ಲಿ ತೋರಿಸುತ್ತದೆ
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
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

            {/* Selected Employee Quick Salary Card */}
            {selectedEmployee && (
              <div className="bg-slate-950/80 border border-emerald-800/50 rounded-2xl p-3.5 shadow-lg space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <IndianRupee className="w-3.5 h-3.5" />
                    <span>ವೇತನ ಅಂದಾಜು ({selectedEmployee.name})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setViewMode('salary')}
                    className="text-[10px] text-emerald-400 hover:underline font-bold cursor-pointer"
                  >
                    ಪೂರ್ಣ ವೇತನ ಪಟ್ಟಿ →
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-2">
                    <div className="text-[10px] text-slate-400">ವೇತನ ದಿನಗಳು</div>
                    <div className="text-xs font-black text-slate-100 font-mono">{selectedStats.paidDays || 0} / {selectedStats.daysInMonth || daysInMonth}</div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-2">
                    <div className="text-[10px] text-cyan-300">ಗಳಿಸಿದ ವೇತನ</div>
                    <div className="text-xs font-black text-cyan-300 font-mono">₹{(selectedStats.earnedGross || 0).toLocaleString('en-IN')}</div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-2">
                    <div className="text-[10px] text-amber-300">PF (12%)</div>
                    <div className="text-xs font-black text-amber-400 font-mono">-₹{(selectedStats.pfDeduction || 0).toLocaleString('en-IN')}</div>
                  </div>
                  <div className="bg-emerald-950/50 border border-emerald-700/70 rounded-xl p-2">
                    <div className="text-[10px] text-emerald-300">ನಿವ್ವಳ ವೇತನ</div>
                    <div className="text-xs font-black text-emerald-300 font-mono">₹{selectedStats.netSalary.toLocaleString('en-IN')}</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : viewMode === 'summary' ? (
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
                  <th className="py-2.5 px-2.5 text-center text-emerald-400">Present (P)</th>
                  <th className="py-2.5 px-2.5 text-center text-amber-400">Leave (L)</th>
                  <th className="py-2.5 px-2.5 text-center text-cyan-400">EL</th>
                  <th className="py-2.5 px-2.5 text-center text-violet-400">Holidays (H)</th>
                  <th className="py-2.5 px-2.5 text-center text-rose-400">Absent (A)</th>
                  <th className="py-2.5 px-4 text-center">ಇಂದಿನ ಗುರುತು ({todayStr})</th>
                  <th className="py-2.5 px-3 text-center">ಕ್ಯಾಲೆಂಡರ್</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-200">
                {employees.map(emp => {
                  const eKey = getEmpKey(emp);
                  const st = getEmployeeMonthlyStats(emp);
                  const todayStatus = attendanceStore[monthKey]?.[eKey]?.[todayStr]?.status || '';
                  return (
                    <tr key={eKey} className="hover:bg-slate-900/50">
                      <td className="py-2 px-4">
                        <div className="font-bold text-slate-100">{emp.name}</div>
                        <div className="text-[10px] font-mono text-slate-400">{emp.employee_id || eKey}</div>
                      </td>
                      <td className="py-2 px-3 text-slate-300">{emp.department || 'Staff'}</td>
                      <td className="py-2 px-2.5 text-center font-mono font-black text-emerald-400">{st.P}</td>
                      <td className="py-2 px-2.5 text-center font-mono font-black text-amber-400">{st.L}</td>
                      <td className="py-2 px-2.5 text-center font-mono font-black text-cyan-400">{st.EL}</td>
                      <td className="py-2 px-2.5 text-center font-mono font-black text-violet-400">{st.H}</td>
                      <td className="py-2 px-2.5 text-center font-mono font-black text-rose-400">{st.A}</td>
                      <td className="py-2 px-4">
                        <div className="flex items-center justify-center gap-1">
                          {['P', 'L', 'EL', 'A'].map(code => {
                            const meta = STATUS_META[code];
                            return (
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
                            );
                          })}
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
      ) : (
        /* SALARY CALCULATION TAB (ವೇತನ ಲೆಕ್ಕಾಚಾರ) */
        <div className="bg-slate-950/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <IndianRupee className="w-4 h-4 text-emerald-400" />
                <span>ಮಾಸಿಕ ವೇತನ ಲೆಕ್ಕಾಚಾರ (Salary Calculation) — {KANNADA_MONTHS[month]} {year}</span>
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                ದಿನದಿಂದ ದಿನಕ್ಕೆ ನಿರಂತರ ವೇತನ (Day-by-Day): ತಿಂಗಳಿಗೆ <strong className="text-amber-300">2 ವೇತನ ಸಹಿತ ರಜೆ (2 Paid Leaves)</strong> ಮಾತ್ರ • ವೇತನ ದಿನಗಳು = (P + ಗರಿಷ್ಠ 2 L + EL + H) − 12% PF
              </p>
            </div>

            <button
              type="button"
              onClick={handleSaveMonthlyPayroll}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-emerald-950 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>ವೇತನ & ರಜೆ ಡೇಟಾ ಉಳಿಸಿ (Save Payroll)</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900 border-b border-slate-800 text-slate-400 uppercase font-semibold text-[10px]">
                <tr>
                  <th className="py-2.5 px-4">Emp ID & ಹೆಸರು</th>
                  <th className="py-2.5 px-3">ಮಾಸಿಕ ವೇತನ (₹)</th>
                  <th className="py-2.5 px-2 text-center text-emerald-400">P</th>
                  <th className="py-2.5 px-2 text-center text-amber-400">L (2 Paid)</th>
                  <th className="py-2.5 px-2 text-center text-cyan-400">EL</th>
                  <th className="py-2.5 px-2 text-center text-violet-400">H</th>
                  <th className="py-2.5 px-2 text-center text-rose-400">A (ಗೈರು)</th>
                  <th className="py-2.5 px-3 text-center">ವೇತನ ದಿನಗಳು (P+L+EL+H)</th>
                  <th className="py-2.5 px-3 text-right text-cyan-300">ಗಳಿಸಿದ ವೇತನ (₹)</th>
                  <th className="py-2.5 px-3 text-right text-amber-300">PF 12% (₹)</th>
                  <th className="py-2.5 px-4 text-right text-emerald-300">ನಿವ್ವಳ ವೇತನ (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-200">
                {employees.map(emp => {
                  const eKey = getEmpKey(emp);
                  const st = getEmployeeMonthlyStats(emp);
                  return (
                    <tr key={eKey} className="hover:bg-slate-900/50">
                      <td className="py-2 px-4">
                        <div className="font-bold text-slate-100">{emp.name}</div>
                        <div className="text-[10px] font-mono text-slate-400">{emp.employee_id || eKey} • {emp.department || 'Staff'}</div>
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={st.monthlySalary || ''}
                          onChange={(e) => handleUpdateEmployeeSalary(emp, e.target.value)}
                          placeholder="0"
                          className="w-24 bg-slate-900 border border-slate-700 focus:border-emerald-500 rounded-lg px-2 py-1 text-xs font-mono font-bold text-slate-100 outline-none"
                        />
                      </td>
                      <td className="py-2 px-2 text-center font-mono font-bold text-emerald-400">{st.P}</td>
                      <td className="py-2 px-2 text-center font-mono font-bold text-amber-400">
                        {st.L}
                        {st.paidLeaves > 0 && (
                          <span className="block text-[9px] text-emerald-400 font-semibold">{st.paidLeaves} Paid</span>
                        )}
                        {st.unpaidLeaves > 0 && (
                          <span className="block text-[9px] text-rose-400 font-normal">({st.unpaidLeaves} unpaid)</span>
                        )}
                      </td>
                      <td className="py-2 px-2 text-center font-mono font-bold text-cyan-400">{st.EL}</td>
                      <td className="py-2 px-2 text-center font-mono font-bold text-violet-400">{st.H}</td>
                      <td className="py-2 px-2 text-center font-mono font-bold text-rose-400">{st.A}</td>
                      <td className="py-2 px-3 text-center font-mono font-bold text-slate-200">
                        {st.payableDays} / {st.daysInMonth}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-cyan-300 font-bold">
                        ₹{st.earnedGross.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-amber-300">
                        {st.pfDeduction > 0 ? `-₹${st.pfDeduction.toLocaleString('en-IN')}` : '₹0'}
                      </td>
                      <td className="py-2 px-4 text-right font-mono font-black text-emerald-300 text-sm">
                        ₹{st.netSalary.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-slate-900 border-t-2 border-slate-700 font-bold text-xs">
                <tr>
                  <td className="py-3 px-4 text-slate-200">ಒಟ್ಟು ವೇತನ (GRAND TOTAL — {employees.length} ಸಿಬ್ಬಂದಿ)</td>
                  <td className="py-3 px-3 font-mono text-slate-100">₹{totalPayrollSummary.totalGross.toLocaleString('en-IN')}</td>
                  <td colSpan="6" className="py-3 px-3"></td>
                  <td className="py-3 px-3 text-right font-mono text-cyan-300">₹{totalPayrollSummary.totalEarned.toLocaleString('en-IN')}</td>
                  <td className="py-3 px-3 text-right font-mono text-amber-300">-₹{totalPayrollSummary.totalPf.toLocaleString('en-IN')}</td>
                  <td className="py-3 px-4 text-right font-mono font-black text-emerald-400 text-sm">
                    ₹{totalPayrollSummary.totalNet.toLocaleString('en-IN')}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
