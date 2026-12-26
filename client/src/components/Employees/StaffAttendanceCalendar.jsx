import React, { useState, useEffect, useMemo } from 'react';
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
  Printer,
  Users,
  User,
  RefreshCw
} from 'lucide-react';
import { CloudDbService } from '../../services/cloudDb';

const STORAGE_KEY = 'sugar_erp_staff_attendance_v1';

const STATUS_META = {
  P: {
    code: 'P',
    labelKn: 'ಹಾಜರಿ',
    labelEn: 'Present',
    badgeClass: 'bg-emerald-950/80 text-emerald-300 border-emerald-600/70',
    cellClass: 'bg-emerald-950/70 border-emerald-500/70 text-emerald-200 hover:bg-emerald-900/80',
    pillActive: 'bg-emerald-600 text-white border-emerald-400 shadow-md shadow-emerald-950'
  },
  L: {
    code: 'L',
    labelKn: 'ರಜೆ',
    labelEn: 'Leave',
    badgeClass: 'bg-amber-950/80 text-amber-300 border-amber-600/70',
    cellClass: 'bg-amber-950/70 border-amber-500/70 text-amber-200 hover:bg-amber-900/80',
    pillActive: 'bg-amber-600 text-white border-amber-400 shadow-md shadow-amber-950'
  },
  EL: {
    code: 'EL',
    labelKn: 'ಗಳಿಸಿದ ರಜೆ',
    labelEn: 'EL',
    badgeClass: 'bg-cyan-950/80 text-cyan-300 border-cyan-600/70',
    cellClass: 'bg-cyan-950/70 border-cyan-500/70 text-cyan-200 hover:bg-cyan-900/80',
    pillActive: 'bg-cyan-600 text-white border-cyan-400 shadow-md shadow-cyan-950'
  },
  A: {
    code: 'A',
    labelKn: 'ಗೈರು',
    labelEn: 'Absent',
    badgeClass: 'bg-rose-950/80 text-rose-300 border-rose-600/70',
    cellClass: 'bg-rose-950/70 border-rose-500/70 text-rose-200 hover:bg-rose-900/80',
    pillActive: 'bg-rose-600 text-white border-rose-400 shadow-md shadow-rose-950'
  }
};

const KANNADA_MONTHS = [
  'ಜನವರಿ (Jan)', 'ಫೆಬ್ರವರಿ (Feb)', 'ಮಾರ್ಚ್ (Mar)', 'ಏಪ್ರಿಲ್ (Apr)',
  'ಮೇ (May)', 'ಜೂನ್ (Jun)', 'ಜುಲೈ (Jul)', 'ಆಗಸ್ಟ್ (Aug)',
  'ಸೆಪ್ಟೆಂಬರ್ (Sep)', 'ಅಕ್ಟೋಬರ್ (Oct)', 'ನವೆಂಬರ್ (Nov)', 'ಡಿಸೆಂಬರ್ (Dec)'
];

const WEEKDAYS = ['ಭಾನು (Sun)', 'ಸೋಮ (Mon)', 'ಮಂಗಳ (Tue)', 'ಬುಧ (Wed)', 'ಗುರು (Thu)', 'ಶುಕ್ರ (Fri)', 'ಶನಿ (Sat)'];

function getEmpKey(emp) {
  return String(emp?.employee_id || emp?.id || emp?.name || '').trim();
}

function getMonthKey(year, monthIndex) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

export default function StaffAttendanceCalendar({
  employees = [],
  initialEmployee = null,
  showToast = () => {}
}) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth()); // 0-11
  const [viewMode, setViewMode] = useState(initialEmployee ? 'calendar' : 'calendar'); // 'calendar' | 'summary'
  const [selectedEmpKey, setSelectedEmpKey] = useState(() =>
    initialEmployee ? getEmpKey(initialEmployee) : (employees[0] ? getEmpKey(employees[0]) : '')
  );
  const [activeBrush, setActiveBrush] = useState('P'); // 'P' | 'L' | 'EL' | 'A' | 'CLEAR'
  const [isSyncing, setIsSyncing] = useState(false);

  // Store shape: { "2026-12": { "EMP-001": { "2026-12-26": { status: "P", note: "" } } } }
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

  // Load month data from CloudDbService
  const loadMonthFromCloud = async (targetMonthKey = monthKey) => {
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
    loadMonthFromCloud(monthKey);
  }, [monthKey]);

  const selectedEmployee = useMemo(
    () => employees.find(e => getEmpKey(e) === selectedEmpKey) || employees[0] || null,
    [employees, selectedEmpKey]
  );

  // Save single employee's month days locally & to CloudDB
  const persistEmployeeMonth = (mKey, empKey, daysObj) => {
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
  };

  // Mark a single date for an employee
  const handleMarkDate = (empKey, dateStr, brushStatus = activeBrush) => {
    if (!empKey) return;
    const currentDays = attendanceStore[monthKey]?.[empKey] || {};
    const nextDays = { ...currentDays };

    if (brushStatus === 'CLEAR') {
      delete nextDays[dateStr];
    } else if (nextDays[dateStr]?.status === brushStatus) {
      // Toggle off if clicking the same status again
      delete nextDays[dateStr];
    } else {
      nextDays[dateStr] = {
        status: brushStatus,
        updatedAt: new Date().toISOString()
      };
    }
    persistEmployeeMonth(monthKey, empKey, nextDays);
  };

  // Mark all working days (Mon-Sat) in current month for selected employee
  const handleMarkAllWorkingDays = (statusCode) => {
    if (!selectedEmployee) return;
    const empKey = getEmpKey(selectedEmployee);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const nextDays = { ...(attendanceStore[monthKey]?.[empKey] || {}) };
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(year, month, d);
      if (dt.getDay() !== 0) { // Skip Sundays
        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        nextDays[dateStr] = { status: statusCode, updatedAt: new Date().toISOString() };
      }
    }
    persistEmployeeMonth(monthKey, empKey, nextDays);
    showToast(`${selectedEmployee.name} — ತಿಂಗಳ ಎಲ್ಲಾ ಕೆಲಸದ ದಿನಗಳನ್ನು ${STATUS_META[statusCode].labelKn} (${statusCode}) ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ!`, 'success');
  };

  // Calendar grid cells for current month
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

  // Helper to compute monthly counts for any employee
  const getEmployeeCounts = (empKey) => {
    const days = attendanceStore[monthKey]?.[empKey] || {};
    const counts = { P: 0, L: 0, EL: 0, A: 0 };
    Object.values(days).forEach(entry => {
      if (entry?.status && counts[entry.status] !== undefined) {
        counts[entry.status] += 1;
      }
    });
    return counts;
  };

  const selectedCounts = selectedEmployee ? getEmployeeCounts(getEmpKey(selectedEmployee)) : { P: 0, L: 0, EL: 0, A: 0 };
  const selectedDaysMap = selectedEmployee ? (attendanceStore[monthKey]?.[getEmpKey(selectedEmployee)] || {}) : {};

  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const handlePrevMonth = () => {
    if (month === 0) { setYear(y => y - 1); setMonth(11); }
    else setMonth(m => m - 1);
  };
  const handleNextMonth = () => {
    if (month === 11) { setYear(y => y + 1); setMonth(0); }
    else setMonth(m => m + 1);
  };

  // Export Monthly Attendance Excel (.xlsx)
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
    <div className="space-y-4">
      {/* Top Controls Bar */}
      <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 shadow-lg flex flex-wrap items-center justify-between gap-3">
        {/* Month Navigation */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="p-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-slate-200 cursor-pointer"
            title="ಹಿಂದಿನ ತಿಂಗಳು"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-100 outline-none focus:border-emerald-500"
          >
            {KANNADA_MONTHS.map((mLabel, idx) => (
              <option key={mLabel} value={idx}>{mLabel}</option>
            ))}
          </select>

          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-100 font-mono outline-none focus:border-emerald-500"
          >
            {[2024, 2025, 2026, 2027, 2028].map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleNextMonth}
            className="p-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-slate-200 cursor-pointer"
            title="ಮುಂದಿನ ತಿಂಗಳು"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* View Mode Switch + Sync + Export */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                viewMode === 'calendar' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>ಕ್ಯಾಲೆಂಡರ್ (Calendar)</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('summary')}
              className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                viewMode === 'summary' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>ಎಲ್ಲಾ ಸಿಬ್ಬಂದಿ ಸಾರಾಂಶ (All Staff)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => loadMonthFromCloud(monthKey)}
            disabled={isSyncing}
            className="p-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-slate-300 cursor-pointer"
            title="Refresh from Cloud"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin text-emerald-400' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-3 py-2 bg-emerald-950/70 hover:bg-emerald-900 text-emerald-300 border border-emerald-700 rounded-xl text-xs font-bold cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>ಎಕ್ಸೆಲ್ (.xlsx)</span>
          </button>
        </div>
      </div>

      {viewMode === 'calendar' ? (
        <div className="space-y-4">
          {/* Employee Picker + Status Brush Selector */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 shadow-lg flex flex-col lg:flex-row gap-4 items-stretch lg:items-center justify-between">
            <div className="flex-1 min-w-[240px]">
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                ಸಿಬ್ಬಂದಿ ಆಯ್ಕೆ ಮಾಡಿ (Select Employee / Staff)
              </label>
              <select
                value={selectedEmpKey}
                onChange={(e) => setSelectedEmpKey(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-100 outline-none focus:border-emerald-500"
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
            </div>

            {/* Brush Toolbar: Present, Leave, EL, Absent */}
            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                ದಿನದ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ ಗುರುತಿಸಿ (Select Status & Click Day):
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {Object.values(STATUS_META).map(meta => (
                  <button
                    key={meta.code}
                    type="button"
                    onClick={() => setActiveBrush(meta.code)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      activeBrush === meta.code
                        ? meta.pillActive
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {meta.code} • {meta.labelKn} ({meta.labelEn})
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setActiveBrush('CLEAR')}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    activeBrush === 'CLEAR'
                      ? 'bg-slate-700 text-white border-slate-400'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  ತೆರವು (Clear)
                </button>
              </div>
            </div>
          </div>

          {/* 4 Monthly Counter Cards for Selected Employee */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-emerald-950/30 border border-emerald-800/60 p-3 rounded-2xl flex items-center justify-between">
              <div>
                <div className="text-[11px] text-emerald-300 font-semibold">ಹಾಜರಿ (Present)</div>
                <div className="text-2xl font-black text-emerald-400 font-mono">{selectedCounts.P}</div>
              </div>
              <CheckCircle2 className="w-7 h-7 text-emerald-500/60" />
            </div>

            <div className="bg-amber-950/30 border border-amber-800/60 p-3 rounded-2xl flex items-center justify-between">
              <div>
                <div className="text-[11px] text-amber-300 font-semibold">ರಜೆ (Leave)</div>
                <div className="text-2xl font-black text-amber-400 font-mono">{selectedCounts.L}</div>
              </div>
              <Clock className="w-7 h-7 text-amber-500/60" />
            </div>

            <div className="bg-cyan-950/30 border border-cyan-800/60 p-3 rounded-2xl flex items-center justify-between">
              <div>
                <div className="text-[11px] text-cyan-300 font-semibold">ಗಳಿಸಿದ ರಜೆ (EL)</div>
                <div className="text-2xl font-black text-cyan-400 font-mono">{selectedCounts.EL}</div>
              </div>
              <Sparkles className="w-7 h-7 text-cyan-500/60" />
            </div>

            <div className="bg-rose-950/30 border border-rose-800/60 p-3 rounded-2xl flex items-center justify-between">
              <div>
                <div className="text-[11px] text-rose-300 font-semibold">ಗೈರು (Absent)</div>
                <div className="text-2xl font-black text-rose-400 font-mono">{selectedCounts.A}</div>
              </div>
              <XCircle className="w-7 h-7 text-rose-500/60" />
            </div>
          </div>

          {/* Monthly Calendar Grid */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-400" />
                <span className="text-sm font-bold text-slate-100">
                  {selectedEmployee ? `${selectedEmployee.name} — ${KANNADA_MONTHS[month]} ${year}` : 'No Staff Selected'}
                </span>
              </div>
              {selectedEmployee && (
                <button
                  type="button"
                  onClick={() => handleMarkAllWorkingDays('P')}
                  className="px-3 py-1.5 bg-emerald-950 hover:bg-emerald-900 border border-emerald-700 text-emerald-300 rounded-xl text-[11px] font-bold cursor-pointer"
                >
                  ✓ ಎಲ್ಲಾ ಕೆಲಸದ ದಿನಗಳನ್ನು ಹಾಜರಿ (Present) ಗುರುತಿಸಿ
                </button>
              )}
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 gap-2 text-center">
              {WEEKDAYS.map((wd, idx) => (
                <div
                  key={wd}
                  className={`text-[11px] font-bold py-1.5 rounded-lg ${
                    idx === 0 ? 'text-rose-400 bg-rose-950/20' : 'text-slate-400 bg-slate-900/60'
                  }`}
                >
                  {wd}
                </div>
              ))}
            </div>

            {/* Calendar Days */}
            <div className="grid grid-cols-7 gap-2">
              {calendarCells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty-${idx}`} className="h-20 rounded-xl bg-slate-900/20 border border-slate-800/30" />;
                }
                const entry = selectedDaysMap[cell.dateStr];
                const meta = entry?.status ? STATUS_META[entry.status] : null;
                const isToday = cell.dateStr === todayStr;

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => selectedEmployee && handleMarkDate(getEmpKey(selectedEmployee), cell.dateStr)}
                    className={`h-20 rounded-xl border p-2 flex flex-col justify-between text-left transition-all cursor-pointer ${
                      meta
                        ? meta.cellClass
                        : cell.isSunday
                        ? 'bg-slate-900/40 border-rose-900/40 text-slate-400 hover:border-slate-700'
                        : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-emerald-600/60'
                    } ${isToday ? 'ring-2 ring-emerald-400/70' : ''}`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className={`text-xs font-mono font-bold ${cell.isSunday && !meta ? 'text-rose-400' : ''}`}>
                        {cell.day}
                      </span>
                      {isToday && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                          ಇಂದು
                        </span>
                      )}
                    </div>

                    {meta ? (
                      <div className="w-full text-center">
                        <div className="text-sm font-black tracking-wide">{meta.code}</div>
                        <div className="text-[10px] font-semibold truncate">{meta.labelKn}</div>
                      </div>
                    ) : (
                      <div className="text-[10px] text-slate-600 text-center">
                        {cell.isSunday ? 'ರಜೆ (Sun)' : '—'}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* ALL STAFF SUMMARY & TODAY QUICK MARK TABLE */
        <div className="bg-slate-950/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-100">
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
                  <th className="py-3 px-4">Emp ID & ಹೆಸರು</th>
                  <th className="py-3 px-3">ವಿಭಾಗ</th>
                  <th className="py-3 px-3 text-center text-emerald-400">Present (P)</th>
                  <th className="py-3 px-3 text-center text-amber-400">Leave (L)</th>
                  <th className="py-3 px-3 text-center text-cyan-400">EL</th>
                  <th className="py-3 px-3 text-center text-rose-400">Absent (A)</th>
                  <th className="py-3 px-4 text-center">ಇಂದಿನ ಗುರುತು ({todayStr})</th>
                  <th className="py-3 px-3 text-center">ಕ್ಯಾಲೆಂಡರ್</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-200">
                {employees.map(emp => {
                  const eKey = getEmpKey(emp);
                  const counts = getEmployeeCounts(eKey);
                  const todayStatus = attendanceStore[monthKey]?.[eKey]?.[todayStr]?.status || '';
                  return (
                    <tr key={eKey} className="hover:bg-slate-900/50">
                      <td className="py-2.5 px-4">
                        <div className="font-bold text-slate-100">{emp.name}</div>
                        <div className="text-[10px] font-mono text-slate-400">{emp.employee_id || eKey}</div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-300">{emp.department || 'Staff'}</td>
                      <td className="py-2.5 px-3 text-center font-mono font-black text-emerald-400">{counts.P}</td>
                      <td className="py-2.5 px-3 text-center font-mono font-black text-amber-400">{counts.L}</td>
                      <td className="py-2.5 px-3 text-center font-mono font-black text-cyan-400">{counts.EL}</td>
                      <td className="py-2.5 px-3 text-center font-mono font-black text-rose-400">{counts.A}</td>
                      <td className="py-2.5 px-4">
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
                      <td className="py-2.5 px-3 text-center">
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
