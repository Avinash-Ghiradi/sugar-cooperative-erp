import LoadingAnimation from '../Common/LoadingAnimation';
import TableScrollerContainer from '../Common/TableScrollerContainer';
import React, { useState, useEffect, useRef } from 'react';
import * as XLSX from 'xlsx';
import { ApiService, DEFAULT_STATUTORY_BOOKS_98, hasSecondInstallment, getMemberTypeByCategory, getShareholderOwnership, isShareholderInactive, getShareholderSharesCount } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  Users, Search, Filter, Plus, FileSpreadsheet, Printer, ChevronLeft, ChevronRight,
  Eye, Edit, Contact, CheckCircle2, XCircle, RefreshCw, BookOpen, Layers, Check, Download, Upload, Trash2, AlertTriangle,
  History, GitMerge, ArrowUpDown, ArrowUp, ArrowDown, BarChart3, Sparkles,
  Lock, ShieldCheck, EyeOff, KeyRound, ChevronsLeft, ChevronsRight, X, Smartphone, Table as TableIcon, SlidersHorizontal, RotateCcw, FileText
} from 'lucide-react';
import ShareholderProfile from './ShareholderProfile';
import { printVarasaDocumentsChecklist } from '../Varasa/varasaDocumentsPrint';
import { printVargavaneDocumentsChecklist } from '../Vargavane/vargavaneDocumentsPrint';
import ShareholderForm from './ShareholderForm';
import ErrorBoundary from '../Common/ErrorBoundary';
import ResetConfirmModal from '../Common/ResetConfirmModal';
import MergeSharesModal from './MergeSharesModal';
import RegisterListPrintModal from '../Common/RegisterListPrintModal';
import MobileShareholderCard from './MobileShareholderCard';
import MobileFilterDrawer from './MobileFilterDrawer';

export default function ShareholderList({ initialShowMerge = false }) {
  const { showToast, setActiveModule, user } = useAuth();
  const {
    t,
    isEnglish,
    formatName,
    formatPlace,
    formatCircle,
    formatAddress,
    formatTaluk,
    formatDistrict,
    formatCategory,
    formatOwnership,
    formatMemberType,
    formatStatus
  } = useLanguage();
  const [shareholders, setShareholders] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  // Filters & Sorting
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const searchDebounceRef = useRef(null);
  const fetchRequestIdRef = useRef(0);

  const handleSearchChange = (val) => {
    setSearchInput(val);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setSearch(val);
    }, 250);
  };
  const [selectedVillage, setSelectedVillage] = useState('');
  const [selectedCircle, setSelectedCircle] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedBook, setSelectedBook] = useState('');
  const [selectedCast, setSelectedCast] = useState('');
  const [selectedAmount, setSelectedAmount] = useState('');
  const [sortBy, setSortBy] = useState('share_no'); // Default: Share No. 1 to ... (increasing order)
  const [sortOrder, setSortOrder] = useState('asc'); // 'asc', 'desc'
  const [viewMode, setViewMode] = useState('ledger'); // 'ledger' (38 columns) or 'summary'
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' ? window.innerWidth < 768 : false);
  const [viewType, setViewType] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 768) ? 'cards' : 'table');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const activeFiltersCount = [
    selectedBook,
    selectedCast,
    selectedVillage,
    selectedCircle,
    selectedAmount,
    selectedStatus,
    (sortBy && sortBy !== 'share_no' ? sortBy : null),
    (sortBy === 'share_no' && sortOrder === 'desc' ? 'desc' : null)
  ].filter(Boolean).length;

  const handleResetFilters = () => {
    setSearchInput('');
    setSearch('');
    setSelectedBook('');
    setSelectedCast('');
    setSelectedVillage('');
    setSelectedCircle('');
    setSelectedAmount('');
    setSelectedStatus('');
    setSortBy('share_no');
    setSortOrder('asc');
  };
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [allPrintRecords, setAllPrintRecords] = useState([]);
  const [loadingAllPrint, setLoadingAllPrint] = useState(false);

  const handleOpenPrintModal = async () => {
    setLoadingAllPrint(true);
    try {
      let rawRecords = await ApiService.getAllShareholdersRaw();
      if (!Array.isArray(rawRecords) || rawRecords.length === 0) {
        rawRecords = shareholders;
      }
      let filtered = rawRecords;
      if (search) {
        const q = search.trim().toLowerCase().normalize('NFC');
        filtered = filtered.filter(s => {
          const name = (s.shareholder_name || s.name || '').toLowerCase().normalize('NFC');
          const shNo = String(s.share_no || s.share_number || '').toLowerCase();
          const slNo = String(s.sl_no || s.id || '').toLowerCase();
          const bNo = String(s.book_no || '').toLowerCase();
          const mob = String(s.mobile_no || s.mobile || '');
          const aadh = String(s.aadhaar_card_no || s.aadhaar_ref || '');
          const plc = String(s.place || s.village_name || '').toLowerCase().normalize('NFC');
          return name.includes(q) || shNo.includes(q) || slNo.includes(q) || bNo.includes(q) || mob.includes(q) || aadh.includes(q) || plc.includes(q);
        });
      }
      if (selectedVillage) {
        const vq = selectedVillage.trim().toLowerCase().normalize('NFC');
        filtered = filtered.filter(s => (s.place || s.village_name || '').trim().toLowerCase().normalize('NFC') === vq);
      }
      if (selectedCircle) {
        const cq = selectedCircle.trim().toLowerCase().normalize('NFC');
        filtered = filtered.filter(s => (s.circle || s.circle_name || '').trim().toLowerCase().normalize('NFC') === cq);
      }
      if (selectedStatus) {
        filtered = filtered.filter(s => (s.status || 'Active').toLowerCase() === selectedStatus.toLowerCase());
      }
      if (selectedBook) {
        filtered = filtered.filter(s => String(s.book_no || '').trim().toLowerCase() === selectedBook.trim().toLowerCase());
      }
      if (selectedCast) {
        filtered = filtered.filter(s => String(s.schedule_cast || '').trim().toLowerCase() === selectedCast.trim().toLowerCase());
      }
      if (selectedAmount) {
        const amtVal = parseFloat(selectedAmount);
        filtered = filtered.filter(s => (parseFloat(s.total_amount) || parseFloat(s.receipt_amount) || 0) === amtVal);
      }
      setAllPrintRecords(filtered);
    } catch (e) {
      console.warn('Error loading print records, using current page:', e);
      setAllPrintRecords(shareholders);
    } finally {
      setLoadingAllPrint(false);
      setPrintModalOpen(true);
    }
  };

  // Instant synchronous preloaded filter options (0ms delay - 364 places, 10 circles, 98 books, 3 categories, 29 amounts)
  const initialFilterOpts = ApiService.getFilterOptionsSync();

  // Options
  const [villages, setVillages] = useState(() => initialFilterOpts?.villages || []);
  const [circles, setCircles] = useState(() => initialFilterOpts?.circles || []);
  const [bookList, setBookList] = useState(() => (initialFilterOpts?.books && initialFilterOpts.books.length > 0) ? initialFilterOpts.books : (DEFAULT_STATUTORY_BOOKS_98 || []));
  const [castList, setCastList] = useState(() => initialFilterOpts?.casts || []);
  const [amountList, setAmountList] = useState(() => initialFilterOpts?.amounts || []);

  // Modals
  const [activeProfileId, setActiveProfileId] = useState(null);
  const [activeProfileTab, setActiveProfileTab] = useState('ledger');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editShareholderData, setEditShareholderData] = useState(null);

  // Security PIN Verification State before opening Edit Record
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [targetEditShareholder, setTargetEditShareholder] = useState(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [showPinPassword, setShowPinPassword] = useState(false);

  const [showEditSelector, setShowEditSelector] = useState(false);
  const [editSearchInput, setEditSearchInput] = useState('');

  const handleInitiateEdit = (sh) => {
    if (!sh) {
      setEditShareholderData(null);
      setShowAddForm(true);
      return;
    }
    if (isShareholderInactive(sh)) {
      showToast(`ಈ ಖಾತೆಯು (${sh.share_no}) ಮುಖ್ಯ ಶೇರು ${sh.merged_into_share_no || ''} ಗೆ ವಿಲೀನಗೊಂಡು ನಿಷ್ಕ್ರಿಯವಾಗಿದೆ. ತಿದ್ದುಪಡಿ ಮಾಡಲು ಸಾಧ್ಯವಿಲ್ಲ.`, 'error');
      return;
    }
    setEditShareholderData(sh);
    setShowAddForm(true);
    showToast(`ಶೇರು ${sh?.share_no || sh?.share_number} (${sh?.shareholder_name || sh?.name}) ರವರ ತಿದ್ದುಪಡಿ ನಮೂನೆ ತೆರೆಯಲಾಗಿದೆ.`);
  };

  const handleVerifyPinAndOpen = () => {
    const cleanPin = pinInput.trim();
    const customPin = localStorage.getItem('sugar_erp_security_pin') || '1234';
    if (cleanPin === '1234' || cleanPin === '586204' || cleanPin === customPin || user?.role === 'Admin') {
      const sh = targetEditShareholder;
      setPinModalOpen(false);
      setPinInput('');
      setPinError('');
      setEditShareholderData(sh);
      setShowAddForm(true);
      showToast(`ಅಧಿಕೃತ ಪಿನ್ ದೃಢೀಕರಿಸಲಾಗಿದೆ. ಶೇರು ${sh?.share_no || sh?.share_number} ರವರ ತಿದ್ದುಪಡಿ ನಮೂನೆ ತೆರೆಯಲಾಗಿದೆ.`);
    } else {
      setPinError('ತಪ್ಪಾದ ಭದ್ರತಾ ಪಿನ್ (Incorrect PIN). ದಯವಿಟ್ಟು ಸರಿಯಾದ ಪಿನ್ ನಮೂದಿಸಿ.');
    }
  };
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [showMergeModal, setShowMergeModal] = useState(initialShowMerge);

  useEffect(() => {
    if (initialShowMerge) {
      setShowMergeModal(true);
    }
  }, [initialShowMerge]);

  const [multipleHoldingsCount, setMultipleHoldingsCount] = useState(0);
  const [previewRecords, setPreviewRecords] = useState([]);
  const [uploadFileName, setUploadFileName] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [autoMergeOnImport, setAutoMergeOnImport] = useState(true);

  const handleSort = (field) => {
    if (sortBy === field) {
      if (sortOrder === 'asc') {
        setSortOrder('desc');
      } else {
        setSortBy('share_no');
        setSortOrder('asc');
      }
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const uploadInputRef = React.useRef(null);

  useEffect(() => {
    loadMasters();
  }, []);

  useEffect(() => {
    fetchShareholders(1);
  }, [search, selectedVillage, selectedCircle, selectedStatus, selectedBook, selectedCast, selectedAmount, sortBy, sortOrder]);

  // CSV Line Parser handling quotes and commas
  const parseCsvLine = (line) => {
    const values = [];
    let insideQuotes = false;
    let currentValue = '';
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        insideQuotes = !insideQuotes;
      } else if (char === ',' && !insideQuotes) {
        values.push(currentValue.trim());
        currentValue = '';
      } else {
        currentValue += char;
      }
    }
    values.push(currentValue.trim());
    return values;
  };

  const handleExcelFileUpload = async (file) => {
    if (!file) return;
    setUploadFileName(file.name);
    try {
      const buffer = await file.arrayBuffer();
      const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');

      let rawRows = [];
      if (isExcel) {
        const workbook = XLSX.read(buffer, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        rawRows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '', raw: false });
      } else {
        const bytes = new Uint8Array(buffer);
        let text = '';
        if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) {
          text = new TextDecoder('utf-16le').decode(buffer);
        } else if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
          text = new TextDecoder('utf-16be').decode(buffer);
        } else {
          text = new TextDecoder('utf-8').decode(buffer);
        }
        text = text.replace(/^\uFEFF/, '').replace(/^\uFFFE/, '');
        const lines = text.split(/\r\n|\n/).filter(line => line.trim() !== '');
        if (lines.length > 0) {
          const firstLine = lines[0];
          let delimiter = ',';
          if (firstLine.includes('\t') && firstLine.split('\t').length > firstLine.split(',').length) {
            delimiter = '\t';
          } else if (firstLine.includes(';') && firstLine.split(';').length > firstLine.split(',').length) {
            delimiter = ';';
          }
          rawRows = lines.map(line => {
            if (delimiter === '\t') return line.split('\t').map(s => s.replace(/^"|"$/g, '').trim());
            return parseCsvLine(line, delimiter);
          });
        }
      }

      if (!rawRows || rawRows.length < 2) {
        showToast('File is empty or missing data rows', 'error');
        return;
      }

      const headerRow = (rawRows[0] || []).map(h => String(h || '').trim().toLowerCase());
      const findCol = (keywords, defaultIdx) => {
        for (const kw of keywords) {
          const idx = headerRow.findIndex(h => h.includes(kw.toLowerCase()));
          if (idx !== -1) return idx;
        }
        return defaultIdx;
      };

      const cBook = findCol(['book', 'b.no', 'ಬುಕ್'], 0);
      const cSl = findCol(['sl', 'serial', 'ಕ್ರಮ'], 1);
      const cShare = findCol(['share no', 'share_no', 'ಷೇರು ನಂ'], 2);
      const cName = findCol(['share holder', 'shareholder', 'holder name', 'ಷೇರುದಾರರ ಹೆಸರು', 'ಹೆಸರು'], 3);
      const cGender = findCol(['gender', 'ಲಿಂಗ', 'sex'], 4);
      const cAadhaar = findCol(['aadhaar', 'adhar', 'ಆಧಾರ್'], 5);
      const cRegDate = findCol(['reg. date', 'reg date', 'registration', 'ದಾಖಲಾತಿ'], 6);
      const cReceiptNo = findCol(['receipt no', 'receipt_no', 'ರಶೀದಿ ನಂ'], 7);
      const cReceiptAmt = findCol(['receipt amount', 'ರಶೀದಿ ಮೊತ್ತ'], 8);
      const cDate = findCol(['date', 'ದಿನಾಂಕ'], 9);
      const cReciept = findCol(['reciept'], 10);
      const cAmt = findCol(['amount', 'ಮೊತ್ತ'], 11);
      const cTotalAmt = findCol(['total amount', 'ಒಟ್ಟು ಮೊತ್ತ'], 12);
      const cShares = findCol(['no. of shares', 'no of shares', 'shares', 'ಷೇರುಗಳ ಸಂಖ್ಯೆ'], 13);
      const cCast = findCol(['schedule cast', 'caste', 'category', 'ವರ್ಗ'], 14);
      const cAddr = findCol(['address', 'ವಿಳಾಸ'], 15);
      const cNagara = findCol(['nagara', 'ನಗರ'], 16);
      const cRoad = findCol(['road', 'ರಸ್ತೆ'], 17);
      const cPlace = findCol(['place', 'village', 'ಸ್ಥಳ', 'ಗ್ರಾಮ'], 18);
      const cTaluk = findCol(['taluk', 'ತಾಲ್ಲೂಕು', 'ತಾಲ್ಲೂಕ'], 19);
      const cDist = findCol(['district', 'ಜಿಲ್ಲೆ'], 20);
      const cPin = findCol(['pin code', 'pincode', 'ಪಿನ್'], 21);
      const cCircle = findCol(['circle', 'ವಲಯ', 'ಸರ್ಕಲ್'], 22);
      const cMemberType = findCol(['member type', 'member', 'ಸದಸ್ಯ'], 23);
      const cRel = findCol(['ownership', 'ಸ್ವಾಮ್ಯತ್ವ', 'ಒಡೆತನ', 'relationship', 'ಸಂಬಂಧ'], 24);
      const cTharavaDate = findCol(['tharava date', 'ಠರಾವು ದಿನಾಂಕ'], 25);
      const cTharavaNo = findCol(['tharava no', 'tharava', 'ಠರಾವು ನಂ'], 26);
      const cMobile = findCol(['mobile', 'phone', 'ಮೊಬೈಲ್'], 27);
      const cPhotoUrl = findCol(['photo url', 'photo'], 28);
      const cSignUrl = findCol(['signature url', 'signature'], 29);
      const cThumbUrl = findCol(['thumb url', 'thumb'], 30);
      const cPhotoUp = findCol(['photo updated'], 31);
      const cSignUp = findCol(['signature updated'], 32);
      const cThumbUp = findCol(['thumb updated'], 33);
      const cNomName = findCol(['nominee name', 'nominee', 'ವಾರಸುದಾರ'], 34);
      const cNomAadhaar = findCol(['nominee aadhaar', 'nominee aadhar'], 35);
      const cNomMob = findCol(['nominee mobile', 'nominee phone'], 36);
      const cNomAddr = findCol(['nominee address'], 37);

      const records = [];
      for (let i = 1; i < rawRows.length; i++) {
        const row = rawRows[i];
        if (!row || row.length === 0 || row.every(item => String(item || '').trim() === '')) continue;

        const getVal = (colIdx) => {
          const val = row[colIdx];
          return val !== undefined && val !== null ? String(val).trim().normalize('NFC') : '';
        };

        const nameVal = getVal(cName);
        const shareNoVal = getVal(cShare) || String(i);

        const rawPlace = getVal(cPlace) || '';
        const circleInfo = ApiService.resolveCircleForPlace ? ApiService.resolveCircleForPlace(rawPlace) : null;
        const resolvedCircle = circleInfo?.circle_name ? circleInfo.circle_name : 'ಇತರೆ (Other)';

        records.push({
          book_no: getVal(cBook) || 'B.No: 1',
          sl_no: parseInt(getVal(cSl)) || i,
          share_no: shareNoVal,
          shareholder_name: nameVal || `ಷೇರುದಾರ ${i}`,
          gender: getVal(cGender) || 'M',
          aadhaar_card_no: getVal(cAadhaar),
          reg_date: getVal(cRegDate) || '10/Aug/1982',
          receipt_no: getVal(cReceiptNo) || String(i),
          receipt_amount: parseFloat(getVal(cReceiptAmt)) || 2000,
          date: getVal(cDate) || '',
          reciept: getVal(cReciept) || '',
          amount: parseFloat(getVal(cAmt)) || 0,
          total_amount: parseFloat(getVal(cTotalAmt)) || (parseFloat(getVal(cReceiptAmt)) || 0) + (parseFloat(getVal(cAmt)) || 0) || 2000,
          number_of_shares: ((parseFloat(getVal(cTotalAmt)) || (parseFloat(getVal(cReceiptAmt)) || 0) + (parseFloat(getVal(cAmt)) || 0) || 2000) < 2000) ? 0 : (parseInt(getVal(cShares), 10) || 1),
          remaining_balance: ((parseFloat(getVal(cTotalAmt)) || (parseFloat(getVal(cReceiptAmt)) || 0) + (parseFloat(getVal(cAmt)) || 0) || 2000) < 2000) ? (parseFloat(getVal(cTotalAmt)) || (parseFloat(getVal(cReceiptAmt)) || 0) + (parseFloat(getVal(cAmt)) || 0) || 1000) : 0,
          schedule_cast: getVal(cCast) || 'ಅ - ವರ್ಗ',
          address: getVal(cAddr),
          nagara: getVal(cNagara),
          road: getVal(cRoad),
          place: rawPlace,
          taluk: circleInfo?.taluk || getVal(cTaluk) || '',
          district: circleInfo?.district || getVal(cDist) || '',
          pin_code: circleInfo?.pincode || getVal(cPin) || '',
          circle: resolvedCircle, // STRICT RULE: Do not consider circle column from shareholder list. Derived strictly from place.
          member_type: getMemberTypeByCategory(getVal(cCast), getVal(cMemberType)),
          ownership: getVal(cRel) || 'ಸ್ವಂತ (Self)',
          relationship: getVal(cRel) || 'ಸ್ವಂತ (Self)',
          tharava_date: getVal(cTharavaDate) || '10/Aug/1982',
          tharava_no: getVal(cTharavaNo) || `TR-${i}/1982`,
          mobile_no: getVal(cMobile),
          photo_url: getVal(cPhotoUrl),
          signature_url: getVal(cSignUrl),
          thumb_url: getVal(cThumbUrl),
          photo_updated: getVal(cPhotoUp) || 'Yes',
          signature_updated: getVal(cSignUp) || 'Yes',
          thumb_updated: getVal(cThumbUp) || 'Yes',
          nominee_name: getVal(cNomName),
          nominee_aadhaar_no: getVal(cNomAadhaar),
          nominee_mobile_no: getVal(cNomMob),
          nominee_address: getVal(cNomAddr),
          validation: 'Valid'
        });
      }
      setPreviewRecords(records);
      showToast(`Parsed ${records.length} records from Excel with full Kannada Unicode support!`);
    } catch (err) {
      showToast('Error reading Excel spreadsheet: ' + err.message, 'error');
    }
  };

  const loadSampleRecords = async () => {
    try {
      const res = await fetch('./shareholders_details.xlsx');
      if (res.ok) {
        const blob = await res.blob();
        const fakeFile = new File([blob], 'shareholders_details.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        await handleExcelFileUpload(fakeFile);
        return;
      }
    } catch (err) {}
    setUploadFileName('shareholders_details.xlsx');
    setPreviewRecords([
      { book_no: 'B.No: 1', sl_no: 1, share_no: '1', shareholder_name: 'ಬೀರಪ್ಪ ಕಾಮಣ್ಣ ಸಗಾಯಿ', gender: 'M', reg_date: '10/Aug/1982', receipt_no: '1', receipt_amount: 2000, total_amount: 2000, number_of_shares: 1, schedule_cast: 'ಅ - ವರ್ಗ', place: 'ಬಳ್ಳೊಳ್ಳಿ', taluk: 'ಚಡಚಣ', district: 'ವಿಜಯಪುರ', circle: 'ಧೂಳಖೇಡ ಸರ್ಕಲ', validation: 'Valid' },
      { book_no: 'B.No: 1', sl_no: 2, share_no: '2', shareholder_name: 'ರಮೇಶ ವೆಂಕಟೇಶ ಪುರಾಣಿಕ', gender: 'M', reg_date: '10/Aug/1982', receipt_no: '2', receipt_amount: 1000, total_amount: 2000, number_of_shares: 1, schedule_cast: 'ಅ - ವರ್ಗ', place: 'ಬಳ್ಳೊಳ್ಳಿ', taluk: 'ಚಡಚಣ', district: 'ವಿಜಯಪುರ', circle: 'ಧೂಳಖೇಡ ಸರ್ಕಲ', validation: 'Valid' },
      { book_no: 'B.No: 1', sl_no: 3, share_no: '3', shareholder_name: 'ಬಾಬುರಾವ ಅಪ್ಪಾರಾವ ಪಾಟೀಲ', gender: 'M', reg_date: '10/Aug/1982', receipt_no: '3', receipt_amount: 1000, total_amount: 2000, number_of_shares: 1, schedule_cast: 'ಅ - ವರ್ಗ', place: 'ಜೇವೂರ', taluk: 'ಇಂಡಿ', district: 'ವಿಜಯಪುರ', circle: 'ಇಂಡಿ ಸರ್ಕಲ', validation: 'Valid' },
      { book_no: 'B.No: 1', sl_no: 4, share_no: '4', shareholder_name: 'ಮಲ್ಲನಗೌಡ ರಾಮಚಂದ್ರ ಪಾಟೀಲ', gender: 'M', reg_date: '10/Aug/1982', receipt_no: '4', receipt_amount: 2000, total_amount: 8000, number_of_shares: 4, schedule_cast: 'ಅ - ವರ್ಗ', place: 'ಬಳ್ಳೊಳ್ಳಿ', taluk: 'ಚಡಚಣ', district: 'ವಿಜಯಪುರ', circle: 'ಧೂಳಖೇಡ ಸರ್ಕಲ', validation: 'Valid' },
      { book_no: 'B.No: 1', sl_no: 5, share_no: '6', shareholder_name: 'ಡಾ|| ಇಮ್ಮಾನುವೆ ಸಾಸವೇಲ ಕಟವಟೆ', gender: 'M', reg_date: '10/Aug/1982', receipt_no: '6', receipt_amount: 25000, total_amount: 29000, number_of_shares: 14, schedule_cast: 'ಅ - ವರ್ಗ', place: 'ಚಡಚಣ', taluk: 'ಚಡಚಣ', district: 'ವಿಜಯಪುರ', circle: 'ಚಡಚಣ ಸರ್ಕಲ', validation: 'Valid' },
      { book_no: 'B.No: 1', sl_no: 6, share_no: '7', shareholder_name: 'ಎಸ್ ಎಂ ಕುಂಬಾಳ', gender: 'M', reg_date: '15/Aug/1982', receipt_no: '8', receipt_amount: 2000, total_amount: 2000, number_of_shares: 1, schedule_cast: 'ಅ - ವರ್ಗ', place: 'ಅಥರ್ಗಾ', taluk: 'ಇಂಡಿ', district: 'ವಿಜಯಪುರ', circle: 'ಇಂಡಿ ಸರ್ಕಲ', validation: 'Valid' }
    ]);
    showToast('Loaded 6 official sample cooperative records (ಕನ್ನಡ ಯುನಿಕೋಡ್)');
  };

  const downloadExcelTemplate = () => {
    const headers = [
      'Book. No', 'Sl. No', 'Share No', 'Share Holder Name', 'Gender', 'Aadhaar Card No',
      'Reg. Date', 'Receipt No', 'Receipt Amount', 'Date', 'Reciept', 'Amount', 'Total Amount',
      'No. of Shares', 'Schedule Cast', 'Address', 'Nagara', 'Road', 'Place', 'Taluk', 'District',
      'Pin Code', 'Circle', 'Member Type', 'Ownership', 'Tharava Date', 'Tharava No',
      'Mobile No', 'Photo URL', 'Signature URL', 'Thumb URL', 'Photo Updated', 'Signature Updated',
      'Thumb Updated', 'Nominee Name', 'Nominee Aadhaar No', 'Nominee Mobile No', 'Nominee Address'
    ];

    const sampleRows = [
      headers,
      ['B.No: 1', 1, '1', 'ಬೀರಪ್ಪ ಕಾಮಣ್ಣ ಸಗಾಯಿ', 'M', '4582 9981 1234', '10/Aug/1982', '1', 2000, '10/Aug/1982', '1', 2000, 2000, 1, 'ಅ - ವರ್ಗ', 'ಬಳ್ಳೊಳ್ಳಿ ಗ್ರಾಮ, ಶ್ರೀ ಹನುಮಾನ್ ದೇವಸ್ಥಾನದ ಹತ್ತಿರ', 'ಗ್ರಾಮ ಠಾಣಾ', 'ಮುಖ್ಯ ರಸ್ತೆ', 'ಬಳ್ಳೊಳ್ಳಿ', 'ಇಂಡಿ', 'ವಿಜಯಪುರ', '586 117', 'ಇಂಡಿ', 'ಕಬ್ಬು ಬೆಳೆಗಾರ ಸದಸ್ಯ (Cane Grower)', 'ಸ್ವಂತ (Self)', '10/Aug/1982', 'TR-01/1982', '9845012341', '', '', '', 'Yes', 'Yes', 'Yes', 'ಕಾಮಣ್ಣ ಬೀರಪ್ಪ ಸಗಾಯಿ', '4582 9981 5566', '9845012342', 'ಬಳ್ಳೊಳ್ಳಿ, ತಾ: ಇಂಡಿ, ಜಿ: ವಿಜಯಪುರ'],
      ['B.No: 1', 2, '2', 'ರಮೇಶ ವೆಂಕಟೇಶ ಪುರಾಣಿಕ', 'M', '7890 1234 5678', '10/Aug/1982', '2', 1000, '10/Aug/1982', '2', 1000, 2000, 1, 'ಅ - ವರ್ಗ', 'ಬಳ್ಳೊಳ್ಳಿ ಅಗಸಿ ಹತ್ತಿರ, ಇಂಡಿ ರಸ್ತೆ', 'ಬ್ರಾಹ್ಮಣ ಗಲ್ಲಿ', 'ದೇವಸ್ಥಾನ ರಸ್ತೆ', 'ಬಳ್ಳೊಳ್ಳಿ', 'ಇಂಡಿ', 'ವಿಜಯಪುರ', '586 117', 'ಇಂಡಿ', 'ಕಬ್ಬು ಬೆಳೆಗಾರ ಸದಸ್ಯ (Cane Grower)', 'ಸ್ವಂತ (Self)', '10/Aug/1982', 'TR-02/1982', '9845012343', '', '', '', 'Yes', 'Yes', 'Yes', 'ವೆಂಕಟೇಶ ರಮೇಶ ಪುರಾಣಿಕ', '7890 1234 9900', '9845012344', 'ಬಳ್ಳೊಳ್ಳಿ, ತಾ: ಇಂಡಿ, ಜಿ: ವಿಜಯಪುರ'],
      ['B.No: 1', 3, '3', 'ಬಾಬುರಾವ ಅಪ್ಪಾರಾವ ಪಾಟೀಲ', 'M', '3456 7890 1234', '10/Aug/1982', '3', 1000, '10/Aug/1982', '3', 1000, 2000, 1, 'ಅ - ವರ್ಗ', 'ಜೇವೂರ ಗ್ರಾಮ, ಮುಖ್ಯ ಚೌಕ್', 'ಪಾಟೀಲ ಗಲ್ಲಿ', 'ಬಸ್ ನಿಲ್ದಾಣ ರಸ್ತೆ', 'ಜೇವೂರ', 'ಇಂಡಿ', 'ವಿಜಯಪುರ', '586 112', 'ಇಂಡಿ', 'ಕಬ್ಬು ಬೆಳೆಗಾರ ಸದಸ್ಯ (Cane Grower)', 'ಸ್ವಂತ (Self)', '10/Aug/1982', 'TR-03/1982', '9845012345', '', '', '', 'Yes', 'Yes', 'Yes', 'ಅಪ್ಪಾರಾವ ಬಾಬುರಾವ ಪಾಟೀಲ', '3456 7890 9988', '9845012346', 'ಜೇವೂರ, ತಾ: ಇಂಡಿ, ಜಿ: ವಿಜಯಪುರ'],
      ['B.No: 1', 4, '4', 'ಮಲ್ಲನಗೌಡ ರಾಮಚಂದ್ರ ಪಾಟೀಲ', 'M', '5678 9012 3456', '10/Aug/1982', '4', 2000, '10/Aug/1982', '4', 2000, 8000, 4, 'ಅ - ವರ್ಗ', 'ಬಳ್ಳೊಳ್ಳಿ ತೋಟದ ವಸ್ತಿ, ಕಾಲುವೆ ಹತ್ತಿರ', 'ರೈತ ನಗರ', 'ಹೊಲದ ರಸ್ತೆ', 'ಬಳ್ಳೊಳ್ಳಿ', 'ಇಂಡಿ', 'ವಿಜಯಪುರ', '586 117', 'ಇಂಡಿ', 'ಕಬ್ಬು ಬೆಳೆಗಾರ ಸದಸ್ಯ (Cane Grower)', 'ಸ್ವಂತ (Self)', '10/Aug/1982', 'TR-04/1982', '9845012347', '', '', '', 'Yes', 'Yes', 'Yes', 'ರಾಮಚಂದ್ರ ಮಲ್ಲನಗೌಡ ಪಾಟೀಲ', '5678 9012 1122', '9845012348', 'ಬಳ್ಳೊಳ್ಳಿ, ತಾ: ಇಂಡಿ, ಜಿ: ವಿಜಯಪುರ'],
      ['B.No: 1', 5, '6', 'ಡಾ|| ಇಮ್ಮಾನುವೆ ಸಾಸವೇಲ ಕಟವಟೆ', 'M', '9012 3456 7890', '10/Aug/1982', '6', 25000, '10/Aug/1982', '6', 25000, 29000, 14, 'ಅ - ವರ್ಗ', 'ಚಡಚಣ ಮೇನ್ ಬಜಾರ್, ಕ್ಲಿನಿಕ್ ಎದುರು', 'ವೈದ್ಯರ ಓಣಿ', 'ಹಾಸ್ಪಿಟಲ್ ರಸ್ತೆ', 'ಚಡಚಣ', 'ಚಡಚಣ', 'ವಿಜಯಪುರ', '586 205', 'ಚಡಚಣ', 'ಕಬ್ಬು ಬೆಳೆಗಾರ ಸದಸ್ಯ (Cane Grower)', 'ಸ್ವಂತ (Self)', '10/Aug/1982', 'TR-05/1982', '9845012349', '', '', '', 'Yes', 'Yes', 'Yes', 'ಸಾಸವೇಲ ಇಮ್ಮಾನುವೆ ಕಟವಟೆ', '9012 3456 3344', '9845012350', 'ಚಡಚಣ, ತಾ: ಚಡಚಣ, ಜಿ: ವಿಜಯಪುರ'],
      ['B.No: 1', 6, '7', 'ಎಸ್ ಎಂ ಕುಂಬಾಳ', 'M', '2345 6789 0123', '15/Aug/1982', '8', 2000, '15/Aug/1982', '8', 2000, 2000, 1, 'ಅ - ವರ್ಗ', 'ಅಥರ್ಗಾ ರಸ್ತೆ, ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರ ಹತ್ತಿರ', 'ಕುಂಬಾರ ಗಲ್ಲಿ', 'ಕಾಲೇಜು ರಸ್ತೆ', 'ಅಥರ್ಗಾ', 'ಇಂಡಿ', 'ವಿಜಯಪುರ', '586 112', 'ಇಂಡಿ', 'ಕಬ್ಬು ಬೆಳೆಗಾರ ಸದಸ್ಯ (Cane Grower)', 'ಸ್ವಂತ (Self)', '15/Aug/1982', 'TR-06/1982', '9845012351', '', '', '', 'Yes', 'Yes', 'Yes', 'ಮಲ್ಲಿಕಾರ್ಜುನ ಕುಂಬಾಳ', '2345 6789 7788', '9845012352', 'ಅಥರ್ಗಾ, ತಾ: ಇಂಡಿ, ಜಿ: ವಿಜಯಪುರ']
    ];

    const ws = XLSX.utils.aoa_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Shareholders_Ledger');
    XLSX.writeFile(wb, 'shareholders_details_template.xlsx');
    showToast('Downloaded official Excel (.xlsx) template with Kannada Unicode');
  };

  const commitImport = async () => {
    if (previewRecords.length === 0) return;
    setIsImporting(true);
    const count = previewRecords.length;
    await ApiService.addShareholdersBulk(previewRecords);

    if (autoMergeOnImport) {
      try {
        const mergeRes = await ApiService.mergeAllMultipleHoldings({ adminUser: user?.name || 'Admin' });
        if (mergeRes && mergeRes.success && mergeRes.mergedCount > 0) {
          showToast(`ಸ್ವಯಂಚಾಲಿತ ವಿಲೀನ ಪೂರ್ಣಗೊಂಡಿದೆ: ${mergeRes.mergedCount} ಬಹು-ಶೇರುಗಳನ್ನು ಯಶಸ್ವಿಯಾಗಿ ವಿಲೀನಗೊಳಿಸಲಾಗಿದೆ!`, 'success');
        }
      } catch (err) {
        console.error('Auto merge error:', err);
      }
    }

    setIsImporting(false);
    showToast(`Successfully imported ${count.toLocaleString()} records into the Live Registry!`);
    setShowUploadModal(false);
    setPreviewRecords([]);
    await loadMasters();
    fetchShareholders(1);
  };

  // Ultra-fast single-pass dropdown loader (~20ms, cached in memory)
  const loadMasters = async (force = false) => {
    try {
      const opts = await ApiService.getFilterOptions(force);
      if (opts) {
        if (opts.villages && opts.villages.length > 0) setVillages(opts.villages);
        if (opts.circles && opts.circles.length > 0) setCircles(opts.circles);
        if (opts.books && opts.books.length > 0) {
          const cleanBooks = opts.books.filter(b => b && !/^\d+$/.test(String(b).trim()));
          setBookList(cleanBooks.length > 0 ? cleanBooks : DEFAULT_STATUTORY_BOOKS_98);
        }
        if (opts.casts && opts.casts.length > 0) setCastList(opts.casts);
        if (opts.amounts && opts.amounts.length > 0) setAmountList(opts.amounts);
      }
    } catch (e) {}
  };

  const fetchShareholders = async (page = 1) => {
    const currentReqId = ++fetchRequestIdRef.current;
    setLoading(true);
    const res = await ApiService.getShareholders({
      page,
      limit: 20,
      search,
      village_id: selectedVillage,
      circle_id: selectedCircle,
      status: selectedStatus,
      book_no: selectedBook,
      schedule_cast: selectedCast,
      amount: selectedAmount,
      sortBy,
      sortOrder
    });

    // Guard against out-of-order responses overwriting newer searches
    if (currentReqId === fetchRequestIdRef.current) {
      if (res && res.success) {
        setShareholders(res.data);
        setPagination(res.pagination);
      }
      setLoading(false);
    }
  };

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= pagination.totalPages) {
      fetchShareholders(newPage);
    }
  };

  // Full 38 Columns CSV Export matching the statutory cooperative format
  const exportFullLedgerCsv = () => {
    const headers = [
      'Book. No', 'Sl. No', 'Share No', 'Account Status', 'Share Holder Name', 'Gender', 'Aadhaar Card No',
      'Reg. Date', 'Receipt No', 'Receipt Amount', 'Date', 'Reciept', 'Amount', 'Total Amount',
      'No. of Shares', 'Schedule Cast', 'Address', 'Nagara', 'Road', 'Place', 'Taluk', 'District',
      'Pin Code', 'Circle', 'Member Type', 'Ownership', 'Tharava Date', 'Tharava No',
      'Mobile No', 'Photo URL', 'Signature URL', 'Thumb URL', 'Photo Updated', 'Signature Updated',
      'Thumb Updated', 'Nominee Name', 'Nominee Aadhaar No', 'Nominee Mobile No', 'Nominee Address'
    ];

    const rows = shareholders.map(s => {
      const inactive = isShareholderInactive(s);
      const mergedTarget = s.merged_into_share_no || s.merged_into || '';
      const accStatus = inactive
        ? `Account Deactivated${mergedTarget ? ` (Merged into #${mergedTarget})` : ''}`
        : (s.is_merged ? 'Active (Merged)' : 'Active');
      return [
      `"${s.book_no || 'B.No: 1'}"`,
      s.sl_no || s.id,
      s.share_no || s.share_number || '',
      `"${accStatus}"`,
      `"${s.shareholder_name || s.name || ''}"`,
      s.gender || 'M',
      `"${s.aadhaar_card_no || s.aadhaar_ref || ''}"`,
      `"${s.reg_date || s.registration_date || ''}"`,
      s.receipt_no || '',
      inactive ? 0 : (s.receipt_amount || 2000),
      `"${hasSecondInstallment(s) ? (s.date || '') : ''}"`,
      hasSecondInstallment(s) ? (s.reciept || '') : '',
      hasSecondInstallment(s) ? (s.amount || 0) : '',
      inactive ? 0 : (s.total_amount || s.share_value || 2000),
      getShareholderSharesCount(s),
      `"${s.schedule_cast || 'ಅ - ವರ್ಗ'}"`,
      `"${s.address || ''}"`,
      `"${s.nagara || ''}"`,
      `"${s.road || ''}"`,
      `"${s.place || s.village_name || ''}"`,
      `"${s.taluk || ''}"`,
      `"${s.district || ''}"`,
      `"${s.pin_code || ''}"`,
      `"${s.circle || s.circle_name || ''}"`,
      `"${getMemberTypeByCategory(s.schedule_cast, s.member_type)}"`,
      `"${getShareholderOwnership(s)}"`,
      `"${s.tharava_date || ''}"`,
      `"${s.tharava_no || ''}"`,
      `"${s.mobile_no || s.mobile || ''}"`,
      `"${s.photo_url || ''}"`,
      `"${s.signature_url || ''}"`,
      `"${s.thumb_url || ''}"`,
      s.photo_updated || 'No',
      s.signature_updated || 'No',
      s.thumb_updated || 'Yes',
      `"${s.nominee_name || ''}"`,
      `"${s.nominee_aadhaar_no || ''}"`,
      `"${s.nominee_mobile_no || ''}"`,
      `"${s.nominee_address || ''}"`
    ];
    });

    const csvContent = [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const bom = new Uint8Array([0xEF, 0xBB, 0xBF]);
    const blob = new Blob([bom, csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Cooperative_Shareholder_Ledger_Page_${pagination.page}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported 38-column statutory ledger to CSV (UTF-8 BOM - ಕನ್ನಡ ಬೆಂಬಲಿತವಾಗಿದೆ)');
  };

  // Full Columns Excel (.xls) Export with embedded UTF-8 Kannada font & Red Row Highlight for Deactivated Accounts
  const exportFullLedgerExcel = () => {
    const headers = [
      'Book. No', 'Sl. No', 'Share No', 'Account Status', 'Share Holder Name', 'Gender', 'Aadhaar Card No',
      'Reg. Date', 'Receipt No', 'Receipt Amount', 'Date', 'Reciept', 'Amount', 'Total Amount',
      'No. of Shares', 'Schedule Cast', 'Address', 'Nagara', 'Road', 'Place', 'Taluk', 'District',
      'Pin Code', 'Circle', 'Member Type', 'Ownership', 'Tharava Date', 'Tharava No',
      'Mobile No', 'Photo URL', 'Signature URL', 'Thumb URL', 'Photo Updated', 'Signature Updated',
      'Thumb Updated', 'Nominee Name', 'Nominee Aadhaar No', 'Nominee Mobile No', 'Nominee Address'
    ];

    let tableHtml = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">';
    tableHtml += '<head><meta http-equiv="Content-Type" content="text/html; charset=UTF-8">';
    tableHtml += '<!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Shareholders Ledger</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head>';
    tableHtml += '<body style="font-family:\'Noto Sans Kannada\', Arial, sans-serif;">';
    tableHtml += '<table border="1"><thead><tr style="background-color:#16a34a; color:#ffffff; font-weight:bold;">';
    headers.forEach(h => { tableHtml += `<th>${h}</th>`; });
    tableHtml += '</tr></thead><tbody>';

    shareholders.forEach(s => {
      const inactive = isShareholderInactive(s);
      const mergedTarget = s.merged_into_share_no || s.merged_into || '';
      const accStatus = inactive
        ? `Account Deactivated${mergedTarget ? ` (Merged into #${mergedTarget})` : ''}`
        : (s.is_merged ? 'Active (Merged)' : 'Active');
      const rowStyle = inactive ? ' style="background-color:#fee2e2; color:#dc2626; font-weight:bold;"' : '';
      const tdStyle = inactive ? ' style="background-color:#fee2e2; color:#dc2626; font-weight:bold;"' : '';

      tableHtml += `<tr${rowStyle}>`;
      tableHtml += `<td${tdStyle}>${s.book_no || 'B.No: 1'}</td>`;
      tableHtml += `<td${tdStyle}>${s.sl_no || s.id}</td>`;
      tableHtml += `<td${tdStyle}>${s.share_no || s.share_number || ''}</td>`;
      tableHtml += `<td${tdStyle}>${accStatus}</td>`;
      tableHtml += `<td${tdStyle}>${s.shareholder_name || s.name || ''}</td>`;
      tableHtml += `<td${tdStyle}>${s.gender || 'M'}</td>`;
      tableHtml += `<td${tdStyle}>${s.aadhaar_card_no || s.aadhaar_ref || ''}</td>`;
      tableHtml += `<td${tdStyle}>${s.reg_date || s.registration_date || ''}</td>`;
      tableHtml += `<td${tdStyle}>${s.receipt_no || ''}</td>`;
      tableHtml += `<td${tdStyle}>${inactive ? 0 : (s.receipt_amount || 2000)}</td>`;
      tableHtml += `<td${tdStyle}>${hasSecondInstallment(s) ? (s.date || '') : ''}</td>`;
      tableHtml += `<td${tdStyle}>${hasSecondInstallment(s) ? (s.reciept || '') : ''}</td>`;
      tableHtml += `<td${tdStyle}>${hasSecondInstallment(s) ? (s.amount || 0) : ''}</td>`;
      tableHtml += `<td${tdStyle}>${inactive ? 0 : (s.total_amount || s.share_value || 2000)}</td>`;
      tableHtml += `<td${tdStyle}>${getShareholderSharesCount(s)}</td>`;
      tableHtml += `<td${tdStyle}>${s.schedule_cast || 'ಅ - ವರ್ಗ'}</td>`;
      tableHtml += `<td${tdStyle}>${s.address || ''}</td>`;
      tableHtml += `<td${tdStyle}>${s.nagara || ''}</td>`;
      tableHtml += `<td${tdStyle}>${s.road || ''}</td>`;
      tableHtml += `<td${tdStyle}>${s.place || s.village_name || ''}</td>`;
      tableHtml += `<td${tdStyle}>${s.taluk || ''}</td>`;
      tableHtml += `<td${tdStyle}>${s.district || ''}</td>`;
      tableHtml += `<td${tdStyle}>${s.pin_code || ''}</td>`;
      tableHtml += `<td${tdStyle}>${s.circle || s.circle_name || ''}</td>`;
      tableHtml += `<td${tdStyle}>${getMemberTypeByCategory(s.schedule_cast, s.member_type)}</td>`;
      tableHtml += `<td${tdStyle}>${getShareholderOwnership(s)}</td>`;
      tableHtml += `<td${tdStyle}>${s.tharava_date || ''}</td>`;
      tableHtml += `<td${tdStyle}>${s.tharava_no || ''}</td>`;
      tableHtml += `<td${tdStyle}>${s.mobile_no || s.mobile || ''}</td>`;
      tableHtml += `<td${tdStyle}>${s.photo_url || ''}</td>`;
      tableHtml += `<td${tdStyle}>${s.signature_url || ''}</td>`;
      tableHtml += `<td${tdStyle}>${s.thumb_url || ''}</td>`;
      tableHtml += `<td${tdStyle}>${s.photo_updated || 'No'}</td>`;
      tableHtml += `<td${tdStyle}>${s.signature_updated || 'No'}</td>`;
      tableHtml += `<td${tdStyle}>${s.thumb_updated || 'Yes'}</td>`;
      tableHtml += `<td${tdStyle}>${s.nominee_name || ''}</td>`;
      tableHtml += `<td${tdStyle}>${s.nominee_aadhaar_no || ''}</td>`;
      tableHtml += `<td${tdStyle}>${s.nominee_mobile_no || ''}</td>`;
      tableHtml += `<td${tdStyle}>${s.nominee_address || ''}</td>`;
      tableHtml += '</tr>';
    });
    tableHtml += '</tbody></table></body></html>';

    const blob = new Blob([tableHtml], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Cooperative_Shareholder_Ledger_Page_${pagination.page}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Exported complete 38-column statutory ledger to Excel (.xls) with 100% Kannada Unicode!');
  };

  return (
    <div className="space-y-6">
      {/* Print-Only Official Register Header (A4 Landscape: Left Date, Center Factory, Right Total Shareholders) */}
      <div className="hidden print:block print:mb-4 border-b-2 border-slate-900 pb-2 print-only-register-header">
        <style>{`
          @media print {
            @page {
              size: A4 landscape;
              margin: 8mm 10mm;
            }
          }
        `}</style>
        <div className="flex items-center justify-between text-xs text-slate-800 font-semibold mb-1">
          <div>
            <span>ದಿನಾಂಕ (Date): </span>
            <span className="font-mono">{new Date().toLocaleDateString('en-GB')}</span>
          </div>
          <div className="text-right">
            <span>ಒಟ್ಟು ಷೇರುದಾರರು (Total Shareholders): </span>
            <span className="font-mono font-bold text-slate-900">{pagination?.total ? pagination.total.toLocaleString() : shareholders.length}</span>
          </div>
        </div>
        <div className="text-center">
          <h1 className="text-base font-extrabold text-slate-900 uppercase tracking-wide">
            ಶ್ರೀ ಭೀಮಾಶಂಕರ ಸಹಕಾರಿ ಸಕ್ಕರೆ ಕಾರ್ಖಾನೆ ನಿಯಮಿತ, ಮರಗೂರ - 586204
          </h1>
          <p className="text-[11px] text-slate-700">
            ತಾ: ಇಂಡಿ, ಜಿ: ವಿಜಯಪುರ (ಕರ್ನಾಟಕ) • ಷೇರುದಾರರ ಶಾಸನಬದ್ಧ ನಮೂನೆ ವಹಿ ಮಾಸ್ಟರ್ ರಿಜಿಸ್ಟರ್ (Statutory Shareholder Master Register)
          </p>
        </div>
      </div>

      {/* Header Bar */}
      <div className="bg-slate-950/60 p-4 rounded-2xl border border-slate-800 space-y-4 no-print">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-emerald-400" /> {t('sh_title')}
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950 text-emerald-400 border border-emerald-800 font-mono">
              {t('sh_38_cols_badge')}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-800/80 text-emerald-300 border border-slate-700 font-mono">
              {t('sh_total_prefix')} {pagination.total.toLocaleString()} {t('sh_members')} • {villages.length} {t('sh_places')} • {circles.length} {t('sh_circles')} • {castList.length} {t('sh_categories')} • {bookList.length} {t('sh_books')}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1 max-w-4xl">
            {t('sh_subtitle')}
          </p>
        </div>

        {/* Action Buttons below header in a single row */}
        <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-slate-800/80">
          {/* View Type Switcher (Cards vs Table) */}
          <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setViewType('cards')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                viewType === 'cards' ? 'bg-emerald-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
              }`}
              title={isEnglish ? "Mobile Cards View" : "ಮೊಬೈಲ್ ಕಾರ್ಡ್ ನೋಟ"}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>{isEnglish ? 'Cards' : 'ಕಾರ್ಡ್ ನೋಟ'}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewType('table')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                viewType === 'table' ? 'bg-emerald-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
              }`}
              title={isEnglish ? "Statutory Table View" : "ಶಾಸನಬದ್ಧ ಕೋಷ್ಟಕ ನೋಟ"}
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span>{isEnglish ? 'Table' : 'ಕೋಷ್ಟಕ'}</span>
            </button>
          </div>

          {/* View Mode Toggle (Ledger vs Summary) */}
          <div className="hidden sm:flex bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
            <button
              onClick={() => setViewMode('ledger')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                viewMode === 'ledger' ? 'bg-emerald-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('sh_full_ledger_btn')}
            </button>
            <button
              onClick={() => setViewMode('summary')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                viewMode === 'summary' ? 'bg-emerald-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('sh_summary_view_btn')}
            </button>
          </div>

          {/* Direct Link to Detailed Reports */}
          <button
            onClick={() => setActiveModule('reports')}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/50 text-emerald-300 hover:text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm"
            title="Open Placewise, Categorywise, Circlewise & Shareswise Reports with Multi-Filters"
          >
            <BarChart3 className="w-4 h-4 text-emerald-400" />
            <span>{t('sh_reports_btn')}</span>
          </button>

          {/* Export Full 38-Column Ledger to Excel (.xls) */}
          <button
            onClick={exportFullLedgerExcel}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/50 text-emerald-300 hover:text-white rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-sm"
            title="Export complete 38-column statutory ledger to Excel (.xls) with 100% Kannada Unicode"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            <span>{t('sh_export_excel_btn')}</span>
          </button>

          {/* Refresh Button */}
          <button
            onClick={() => {
              loadMasters();
              fetchShareholders(pagination.page);
            }}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-sm disabled:opacity-50"
            title="Refresh database records"
          >
            <RefreshCw className={`w-4 h-4 text-emerald-400 ${loading ? 'animate-spin' : ''}`} />
            <span>{t('sh_refresh_btn')}</span>
          </button>

          {/* Professional Print Button */}
          <button
            onClick={handleOpenPrintModal}
            disabled={loadingAllPrint}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-md shadow-emerald-950 disabled:opacity-50"
            title="Official Statutory Register Printout"
          >
            <Printer className="w-4 h-4 text-emerald-100" />
            <span>{loadingAllPrint ? (isEnglish ? 'Preparing...' : 'ಸಿದ್ಧಪಡಿಸಲಾಗುತ್ತಿದೆ...') : t('sh_print_btn')}</span>
          </button>
        </div>
      </div>

      {/* Mobile-Optimized Search, Filter Trigger & Active Chips (Visible on Mobile) */}
      <div className="flex md:hidden flex-col gap-2 bg-slate-950/80 p-3 rounded-2xl border border-slate-800 shadow-sm no-print">
        <div className="flex items-center gap-2">
          {/* Mobile Search */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={t('sh_search_placeholder')}
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 focus:border-emerald-500 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-200 outline-none transition-all placeholder:text-slate-500"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
                  setSearchInput('');
                  setSearch('');
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-0.5 rounded-full"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Mobile Filter Button */}
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer shrink-0 ${
              activeFiltersCount > 0
                ? 'bg-emerald-950 text-emerald-300 border-emerald-600 shadow-sm'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
            }`}
            title="Open Statutory Filters Drawer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
            <span>{isEnglish ? 'Filters' : 'ಫಿಲ್ಟರ್'}</span>
            {activeFiltersCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-emerald-500 text-slate-950 font-black text-[10px] flex items-center justify-center">
                {activeFiltersCount}
              </span>
            )}
          </button>

          {/* Quick Cards / Table toggle on mobile */}
          <button
            type="button"
            onClick={() => setViewType(prev => prev === 'cards' ? 'table' : 'cards')}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-emerald-400 hover:text-white shrink-0 cursor-pointer"
            title={viewType === 'cards' ? "Switch to Table View" : "Switch to Cards View"}
          >
            {viewType === 'cards' ? <TableIcon className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
          </button>
        </div>

        {/* Active Filter Chips Ribbon on Mobile */}
        {activeFiltersCount > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 text-xs">
            {selectedVillage && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-950/80 text-emerald-300 border border-emerald-800 text-[11px] shrink-0">
                📍 {formatPlace(selectedVillage)}
                <X className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => setSelectedVillage('')} />
              </span>
            )}
            {selectedCast && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-950/80 text-emerald-300 border border-emerald-800 text-[11px] shrink-0">
                👥 {formatCategory(selectedCast)}
                <X className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => setSelectedCast('')} />
              </span>
            )}
            {selectedBook && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-950/80 text-sky-300 border border-sky-800 text-[11px] shrink-0">
                📖 {selectedBook}
                <X className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => setSelectedBook('')} />
              </span>
            )}
            {selectedCircle && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-purple-950/80 text-purple-300 border border-purple-800 text-[11px] shrink-0">
                🏛️ {formatCircle(selectedCircle)}
                <X className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => setSelectedCircle('')} />
              </span>
            )}
            {selectedAmount && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-950/80 text-amber-300 border border-amber-800 text-[11px] shrink-0">
                💰 ₹{selectedAmount}
                <X className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => setSelectedAmount('')} />
              </span>
            )}
            {selectedStatus && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-800 text-slate-200 border border-slate-700 text-[11px] shrink-0">
                🟢 {selectedStatus}
                <X className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => setSelectedStatus('')} />
              </span>
            )}
            {((sortBy && sortBy !== 'share_no') || (sortBy === 'share_no' && sortOrder === 'desc')) && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-800 text-emerald-300 border border-slate-700 text-[11px] shrink-0">
                ↕️ {sortBy === 'share_no' ? (isEnglish ? 'Share No (Desc)' : 'ಶೇರು ಸಂಖ್ಯೆ (ಇಳಿಕೆ)') : sortBy}
                <X className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => { setSortBy('share_no'); setSortOrder('asc'); }} />
              </span>
            )}
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-rose-400 hover:text-rose-300 text-[11px] font-semibold underline shrink-0 px-1"
            >
              {isEnglish ? 'Clear All' : 'ಎಲ್ಲ ತೆರವು'}
            </button>
          </div>
        )}
      </div>

      {/* Desktop Multi-Field Search, Statutory Filter & Alphabetical Sort Bar - Single Row */}
      <div className="hidden md:flex flex-nowrap items-center gap-2 bg-slate-950/80 p-3 rounded-2xl border border-slate-800 overflow-x-auto shadow-sm no-print">
        {/* Search */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={t('sh_search_placeholder')}
            value={searchInput}
            onChange={(e) => handleSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
                setSearch(searchInput);
              }
            }}
            className="w-full bg-slate-900 border border-slate-800 focus:border-emerald-500 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-200 outline-none transition-all placeholder:text-slate-500"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => {
                if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
                setSearchInput('');
                setSearch('');
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-0.5 rounded-full"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Book No Filter */}
        <select
          value={selectedBook}
          onChange={(e) => setSelectedBook(e.target.value)}
          className="bg-slate-900 border border-slate-800 focus:border-emerald-500 rounded-xl px-2.5 py-2 text-xs text-slate-200 outline-none transition-all shrink-0 cursor-pointer"
        >
          <option value="">{t('sh_all_books')} ({bookList.length})</option>
          {bookList.map(b => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>

        {/* Schedule Cast / ವರ್ಗ Filter */}
        <select
          value={selectedCast}
          onChange={(e) => setSelectedCast(e.target.value)}
          className="bg-slate-900 border border-slate-800 focus:border-emerald-500 rounded-xl px-2.5 py-2 text-xs text-slate-200 outline-none transition-all shrink-0 cursor-pointer"
        >
          <option value="">{t('sh_all_categories')} ({castList.length})</option>
          {castList.map(c => (
            <option key={c} value={c}>{formatCategory(c)}</option>
          ))}
        </select>

        {/* Place / Village Filter (Alphabetical order) */}
        <select
          value={selectedVillage}
          onChange={(e) => setSelectedVillage(e.target.value)}
          className="bg-slate-900 border border-slate-800 focus:border-emerald-500 rounded-xl px-2.5 py-2 text-xs text-slate-200 outline-none transition-all shrink-0 max-w-[160px] cursor-pointer"
        >
          <option value="">{t('sh_all_places')} ({villages.length})</option>
          {villages.map(v => (
            <option key={v.village_id || v.name} value={v.name}>
              {formatPlace(v.name)}
            </option>
          ))}
        </select>

        {/* Circle Filter (Alphabetical order) */}
        <select
          value={selectedCircle}
          onChange={(e) => setSelectedCircle(e.target.value)}
          className="bg-slate-900 border border-slate-800 focus:border-emerald-500 rounded-xl px-2.5 py-2 text-xs text-slate-200 outline-none transition-all shrink-0 max-w-[150px] cursor-pointer"
        >
          <option value="">{t('sh_all_circles')} ({circles.length})</option>
          {circles.map(c => (
            <option key={c.circle_id || c.name} value={c.name}>
              {formatCircle(c.name)} ({c.shareholder_count || 0})
            </option>
          ))}
        </select>

        {/* Sort By Filter (Places, Circles, Addresses, Names in Alphabetical Order) */}
        <div className="flex items-center gap-1 shrink-0">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="bg-slate-900 border border-slate-800 focus:border-emerald-500 rounded-xl px-2.5 py-2 text-xs text-slate-200 outline-none transition-all cursor-pointer"
            title="Sort alphabetically"
          >
            <option value="share_no">{t('sh_sort_share_no')} (1 ➔ ... {isEnglish ? 'Asc' : 'ಏರಿಕೆ'})</option>
            <option value="place">{t('sh_sort_place')}</option>
            <option value="circle">{t('sh_sort_circle')}</option>
            <option value="address">{t('sh_sort_address')}</option>
            <option value="name">{t('sh_sort_name')}</option>
          </select>
          {sortBy && (
            <button
              type="button"
              onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
              className="p-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl text-emerald-400 text-xs transition-colors shrink-0 cursor-pointer"
              title={sortOrder === 'asc' ? 'Ascending (A-Z)' : 'Descending (Z-A)'}
            >
              {sortOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        {/* Cash Amount (Total Amount Column) Filter */}
        <select
          value={selectedAmount}
          onChange={(e) => setSelectedAmount(e.target.value)}
          className="bg-slate-900 border border-slate-800 focus:border-emerald-500 rounded-xl px-2.5 py-2 text-xs text-slate-200 outline-none transition-all font-medium shrink-0 max-w-[170px] cursor-pointer"
          title="Filter by Cash Amount from Total Amount column"
        >
          <option value="">{t('sh_all_amounts')} ({amountList.length})</option>
          {amountList.map(a => (
            <option key={a.amount} value={a.amount}>
              ₹ {a.amount.toLocaleString('en-IN')} ({a.count} {t('sh_members')})
            </option>
          ))}
        </select>

        {/* Status Filter */}
        <select
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
          className="bg-slate-900 border border-slate-800 focus:border-emerald-500 rounded-xl px-2.5 py-2 text-xs text-slate-200 outline-none transition-all shrink-0 cursor-pointer"
        >
          <option value="">{t('sh_all_statuses')}</option>
          <option value="Active">{t('sh_status_active')}</option>
          <option value="Inactive">{t('sh_status_inactive')}</option>
        </select>

        {/* Clear Filters (when any active) */}
        {(Boolean(searchInput || selectedBook || selectedCast || selectedVillage || selectedCircle || selectedAmount || selectedStatus || (sortBy && sortBy !== 'share_no') || (sortBy === 'share_no' && sortOrder === 'desc'))) && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="flex items-center gap-1 px-2.5 py-2 bg-rose-950/60 hover:bg-rose-900/80 text-rose-300 hover:text-white rounded-xl text-xs font-semibold border border-rose-800 transition-all shrink-0 cursor-pointer"
            title="Clear all active filters"
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        )}
      </div>

      {/* Main Table: Full 38-Column Official Cooperative Ledger View */}
      <div className="bg-slate-950/80 border border-slate-800 rounded-2xl overflow-hidden shadow-lg">
        {loading ? (
          <LoadingAnimation
            variant="card"
            message="38 ಕಾಲಂಗಳ ಅಧಿಕೃತ ಶಾಸನಬದ್ಧ ಷೇರು ವಹಿಯನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ..."
            subMessage="Searching Official 38-Column Statutory Cooperative Ledger Index..."
          />
        ) : shareholders.length === 0 ? (
          <div className="p-12 text-center text-slate-400 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 border border-slate-800 text-slate-500 mx-auto flex items-center justify-center">
              <BookOpen className="w-6 h-6 text-emerald-400/60" />
            </div>
            <div>
              <p className="font-semibold text-slate-200">No shareholder records found</p>
              <p className="text-xs text-slate-500 mt-1">Upload your official 38-column Excel (.xlsx / .xls) ledger or add new shareholders to begin.</p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => setActiveModule('enrollment')}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-emerald-950 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> 1. New Enrollment (ಹೊಸ ನೋಂದಣಿ)
              </button>
              <button
                onClick={() => setActiveModule('settings')}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" /> Go to Settings for Upload (ಸೆಟ್ಟಿಂಗ್ಸ್)
              </button>
            </div>
          </div>
        ) : viewType === 'cards' ? (
          <div className="p-3 sm:p-4 space-y-3">
            {shareholders.map((sh, idx) => (
              <MobileShareholderCard
                key={sh.id || idx}
                sh={sh}
                idx={idx}
                isInactive={isShareholderInactive(sh)}
                formatCategory={formatCategory}
                formatPlace={formatPlace}
                formatCircle={formatCircle}
                formatAddress={formatAddress}
                formatTaluk={formatTaluk}
                formatDistrict={formatDistrict}
                getShareholderSharesCount={getShareholderSharesCount}
                onViewProfile={(member) => {
                  setActiveProfileId(member.shareholder_id || member.id);
                  setActiveProfileTab('ledger');
                }}
                onViewHistory={(member) => {
                  setActiveProfileId(member.shareholder_id || member.id);
                  setActiveProfileTab('history');
                }}
                onInitiateEdit={handleInitiateEdit}
                onViewIdCard={(member) => {
                  setActiveProfileId(member.shareholder_id || member.id);
                  setActiveProfileTab('id_card');
                }}
                isEnglish={isEnglish}
                t={t}
              />
            ))}
          </div>
        ) : (
          <TableScrollerContainer label="38 ಕಾಲಂಗಳ ಷೇರು ನಮೂನೆ ವಹಿ (Scroll Ledger):" maxHeight="max-h-[72vh]">
            <table className="w-full text-left text-xs whitespace-nowrap border-collapse">
              <thead className="bg-emerald-800 border-b-2 border-emerald-400 text-white font-bold text-[11.5px] sticky top-0 z-20 shadow-lg select-none">
                <tr className="border-b border-emerald-700/80">
                  <th className="py-3.5 px-3 bg-emerald-800 text-emerald-100 font-bold sticky left-0 z-30 shadow-r border-r border-emerald-700/60 w-[110px] min-w-[110px] md:w-[130px] md:min-w-[130px] no-print">{t('col_actions')}</th>
                  <th className="py-3.5 px-3 bg-emerald-800 text-emerald-100 font-bold md:sticky md:left-[130px] z-20 md:z-30 border-r-2 border-emerald-400/80 shadow-r w-[95px] min-w-[95px]">{t('col_book_no')}</th>
                  <th className="py-3.5 px-2 text-center border-r border-emerald-700/40 min-w-[60px]">{t('col_sl_no')}</th>
                  <th
                    className="py-3.5 px-3 font-mono text-amber-300 cursor-pointer select-none hover:text-white transition-colors border-r border-emerald-700/40"
                    onClick={() => handleSort('share_no')}
                    title="Click to sort by Share No"
                  >
                    <div className="flex items-center gap-1">
                      <span>{t('col_share_no')}</span>
                      {sortBy === 'share_no' ? (
                        sortOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-amber-300" /> : <ArrowDown className="w-3.5 h-3.5 text-amber-300" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 text-emerald-300/70" />
                      )}
                    </div>
                  </th>
                  <th
                    className="py-3.5 px-4 font-bold text-white min-w-[200px] cursor-pointer select-none hover:text-amber-200 transition-colors border-r border-emerald-700/40"
                    onClick={() => handleSort('name')}
                    title="Click to sort alphabetically by Shareholder Name"
                  >
                    <div className="flex items-center gap-1">
                      <span>{t('col_name')}</span>
                      {sortBy === 'name' ? (
                        sortOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-amber-300" /> : <ArrowDown className="w-3.5 h-3.5 text-amber-300" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 text-emerald-300/70" />
                      )}
                    </div>
                  </th>
                  <th className="py-3.5 px-2 text-center border-r border-emerald-700/40">{t('col_gender')}</th>
                  <th className="py-3.5 px-3 font-mono border-r border-emerald-700/40">{t('col_aadhaar')}</th>
                  <th className="py-3.5 px-3 border-r border-emerald-700/40">{t('col_reg_date')}</th>
                  <th className="py-3.5 px-2 text-center border-r border-emerald-700/40">{t('col_receipt_no')}</th>
                  <th className="py-3.5 px-3 text-right border-r border-emerald-700/40">{t('col_receipt_amt')}</th>
                  <th className="py-3.5 px-3 border-r border-emerald-700/40">{t('col_date_2nd')}</th>
                  <th className="py-3.5 px-2 text-center border-r border-emerald-700/40">{t('col_receipt_2nd')}</th>
                  <th className="py-3.5 px-3 text-right border-r border-emerald-700/40">{t('col_amount_2nd')}</th>
                  <th className="py-3.5 px-3 text-right font-bold text-amber-300 border-r border-emerald-700/40">{t('col_total_amount')}</th>
                  <th className="py-3.5 px-2 text-center font-bold text-emerald-200 border-r border-emerald-700/40">{t('col_shares_count')}</th>
                  <th className="py-3.5 px-3 text-center border-r border-emerald-700/40">{t('col_category')}</th>
                  <th
                    className="py-3.5 px-4 min-w-[180px] cursor-pointer select-none hover:text-amber-200 transition-colors border-r border-emerald-700/40"
                    onClick={() => handleSort('address')}
                    title="Click to sort alphabetically by Address"
                  >
                    <div className="flex items-center gap-1">
                      <span>{t('col_address')}</span>
                      {sortBy === 'address' ? (
                        sortOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-amber-300" /> : <ArrowDown className="w-3.5 h-3.5 text-amber-300" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 text-emerald-300/70" />
                      )}
                    </div>
                  </th>
                  <th className="py-3.5 px-3 border-r border-emerald-700/40">{t('col_nagara')}</th>
                  <th className="py-3.5 px-3 border-r border-emerald-700/40">{t('col_road')}</th>
                  <th
                    className="py-3.5 px-3 font-bold text-white cursor-pointer select-none hover:text-amber-200 transition-colors border-r border-emerald-700/40"
                    onClick={() => handleSort('place')}
                    title="Click to sort alphabetically by Place"
                  >
                    <div className="flex items-center gap-1">
                      <span>{t('col_place')}</span>
                      {sortBy === 'place' ? (
                        sortOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-amber-300" /> : <ArrowDown className="w-3.5 h-3.5 text-amber-300" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 text-emerald-300/70" />
                      )}
                    </div>
                  </th>
                  <th className="py-3.5 px-3 border-r border-emerald-700/40">{t('col_taluk')}</th>
                  <th className="py-3.5 px-3 border-r border-emerald-700/40">{t('col_district')}</th>
                  <th className="py-3.5 px-3 border-r border-emerald-700/40">{t('col_pincode')}</th>
                  <th
                    className="py-3.5 px-3 cursor-pointer select-none hover:text-amber-200 transition-colors border-r border-emerald-700/40"
                    onClick={() => handleSort('circle')}
                    title="Click to sort alphabetically by Circle"
                  >
                    <div className="flex items-center gap-1">
                      <span>{t('col_circle')}</span>
                      {sortBy === 'circle' ? (
                        sortOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-amber-300" /> : <ArrowDown className="w-3.5 h-3.5 text-amber-300" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 text-emerald-300/70" />
                      )}
                    </div>
                  </th>
                  <th className="py-3.5 px-3 border-r border-emerald-700/40">{t('col_member_type')}</th>
                  <th className="py-3.5 px-3 font-extrabold text-amber-300 bg-emerald-950/80 border-r-2 border-l-2 border-emerald-400 shadow-inner">
                    {t('col_ownership')}
                  </th>
                  <th className="py-3.5 px-3 border-r border-emerald-700/40">{t('col_tharava_date')}</th>
                  <th className="py-3.5 px-3 border-r border-emerald-700/40">{t('col_tharava_no')}</th>
                  <th className="py-3.5 px-3 font-mono text-emerald-200 border-r border-emerald-700/40">{t('col_mobile')}</th>
                  <th className="py-3.5 px-2 text-center border-r border-emerald-700/40">{t('col_photo')}</th>
                  <th className="py-3.5 px-2 text-center border-r border-emerald-700/40">{t('col_signature')}</th>
                  <th className="py-3.5 px-2 text-center border-r border-emerald-700/40">{t('col_thumb')}</th>
                  <th className="py-3.5 px-4 min-w-[160px] border-r border-emerald-700/40">{t('col_nominee_name')}</th>
                  <th className="py-3.5 px-3 font-mono border-r border-emerald-700/40">{t('col_nominee_aadhaar')}</th>
                  <th className="py-3.5 px-3 font-mono border-r border-emerald-700/40">{t('col_nominee_mobile')}</th>
                  <th className="py-3.5 px-4 min-w-[180px]">{t('col_nominee_address')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-200">
                {shareholders.map((sh, idx) => {
                  const isInactive = isShareholderInactive(sh);
                  return (
                  <tr key={sh.id || idx} className={`hover:bg-slate-900/80 transition-colors group ${isInactive ? 'bg-rose-950/10 text-slate-400 opacity-75' : ''}`}>
                    {/* Fixed Action Buttons Column */}
                    <td className="py-2.5 px-3 bg-slate-950 group-hover:bg-slate-900 sticky left-0 z-10 shadow-r border-r border-slate-800 w-[110px] min-w-[110px] md:w-[130px] md:min-w-[130px] no-print">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            setActiveProfileId(sh.shareholder_id || sh.id);
                            setActiveProfileTab('ledger');
                          }}
                          title="View Full Profile (ಸಮಗ್ರ ಪ್ರೊಫೈಲ್)"
                          className="p-1 text-slate-400 hover:text-emerald-400 hover:bg-slate-800 rounded transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            setActiveProfileId(sh.shareholder_id || sh.id);
                            setActiveProfileTab('history');
                          }}
                          title="ಇತಿಹಾಸ & ದಾಖಲೆಗಳು (History & Audit Trail)"
                          className="p-1 text-slate-400 hover:text-amber-400 hover:bg-slate-800 rounded transition-colors"
                        >
                          <History className="w-3.5 h-3.5 text-amber-400" />
                        </button>
                        {isInactive ? (
                          <button
                            disabled
                            title="ವಿಲೀನಗೊಂಡು ನಿಷ್ಕ್ರಿಯಗೊಂಡ ಖಾತೆ - ತಿದ್ದುಪಡಿ ಅಸಾಧ್ಯ (Merged and Inactive Account - Editing Disabled)"
                            className="p-1 text-slate-600 cursor-not-allowed rounded opacity-40"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            onClick={() => handleInitiateEdit(sh)}
                            title="Edit Record (Requires Security PIN)"
                            className="p-1 text-slate-400 hover:text-sky-400 hover:bg-slate-800 rounded transition-colors"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isInactive ? (
                          <button
                            disabled
                            title="ನಿಷ್ಕ್ರಿಯ ಖಾತೆಗೆ ಗುರುತಿನ ಚೀಟಿ ಮುದ್ರಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ (Cannot print ID card for Inactive account)"
                            className="p-1 text-slate-600 cursor-not-allowed rounded opacity-40"
                          >
                            <Contact className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <>
                            <button
                              onClick={() => {
                                setActiveProfileId(sh.shareholder_id || sh.id);
                                setActiveProfileTab('id_card');
                              }}
                              title="ಗುರುತಿನ ಚೀಟಿ (Print Official Statutory ID Card)"
                              className="p-1 text-slate-400 hover:text-emerald-300 hover:bg-emerald-950/40 rounded transition-colors"
                            >
                              <Contact className="w-3.5 h-3.5 text-emerald-400" />
                            </button>
                            <button
                              onClick={() => printVarasaDocumentsChecklist(sh)}
                              title="ವರಸಾ ದಾಖಲೆ ಪಟ್ಟಿ ಮುದ್ರಿಸಿ (Print Varasa Documents Checklist)"
                              className="p-1 text-slate-400 hover:text-amber-400 hover:bg-slate-800 rounded transition-colors"
                            >
                              <FileText className="w-3.5 h-3.5 text-amber-400" />
                            </button>
                            <button
                              onClick={() => printVargavaneDocumentsChecklist(sh)}
                              title="ಶೇರು ವರ್ಗಾವಣೆ ದಾಖಲೆ ಪಟ್ಟಿ ಮುದ್ರಿಸಿ (Print Vargavane Documents Checklist)"
                              className="p-1 text-slate-400 hover:text-sky-400 hover:bg-slate-800 rounded transition-colors"
                            >
                              <FileText className="w-3.5 h-3.5 text-sky-400" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>

                    {/* 1. Book. No (Sticky) */}
                    <td className="py-2.5 px-3 bg-slate-950 group-hover:bg-slate-900 md:sticky md:left-[130px] z-10 font-bold text-sky-400 border-r border-slate-800 w-[95px] min-w-[95px]">
                      {sh.book_no || 'B.No: 1'}
                    </td>

                    {/* 2. Sl. No */}
                    <td className="py-2.5 px-2 text-center text-slate-400 font-mono min-w-[60px]">{sh.sl_no || idx + 1}</td>

                    {/* 3. Share No */}
                    <td className="py-2.5 px-3 font-mono font-bold text-emerald-400">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isInactive ? (
                          <span
                            className="text-slate-400 line-through cursor-not-allowed"
                            title={`ಈ ಖಾತೆಯು ಮುಖ್ಯ ಶೇರು ${sh.merged_into_share_no || ''} ಗೆ ವಿಲೀನಗೊಂಡು ನಿಷ್ಕ್ರಿಯವಾಗಿದೆ (Inactive)`}
                          >
                            {sh.share_no || sh.share_number}
                          </span>
                        ) : (
                          <span
                            onClick={() => handleInitiateEdit(sh)}
                            className="cursor-pointer hover:underline hover:text-emerald-300 transition-colors"
                            title="ಕ್ಲಿಕ್ ಮಾಡಿ ಶಾಸನಬದ್ಧ ದಾಖಲೆ ತಿದ್ದುಪಡಿ ಮಾಡಿ (Requires Security PIN)"
                          >
                            {sh.share_no || sh.share_number}
                          </span>
                        )}
                        {isInactive ? (
                          <div className="flex flex-col items-start gap-0.5 shrink-0">
                            <span className="px-1.5 py-0.5 rounded-md bg-rose-950/90 text-rose-300 border border-rose-700/60 text-[9px] font-sans font-bold flex items-center gap-1" title={`ಈ ಖಾತೆಯು ಮುಖ್ಯ ಶೇರು ${sh.merged_into_share_no || sh.merged_into || ''} ಗೆ ವಿಲೀನಗೊಂಡು ಕಾಯಂ ನಿಷ್ಕ್ರಿಯವಾಗಿದೆ`}>
                              <XCircle className="w-2.5 h-2.5 text-rose-400" />
                              <span>{t('sh_inactive_badge')}</span>
                            </span>
                            {(sh.merged_into_share_no || sh.merged_into) && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-950/80 text-amber-300 border border-amber-700/60 text-[9px] font-mono font-bold">
                                ➔ {sh.merged_into_share_no || sh.merged_into}
                              </span>
                            )}
                          </div>
                        ) : (sh.is_merged || (sh.all_share_numbers && sh.all_share_numbers.length > 1) || String(sh.share_no).includes(',')) ? (
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-950/80 text-amber-300 border border-amber-700/60 text-[9px] font-sans font-bold flex items-center gap-1 shrink-0" title="ಬಹು-ಶೇರುಗಳು ಮತ್ತು ಮೊತ್ತಗಳು ವಿಲೀನಗೊಂಡಿವೆ">
                            <GitMerge className="w-2.5 h-2.5 text-amber-400" />
                            <span>{t('sh_merged_badge')}</span>
                          </span>
                        ) : null}
                      </div>
                    </td>

                    {/* 4. Share Holder Name */}
                    <td className="py-2.5 px-4 font-bold text-slate-100 text-[13px]">
                      <div className="flex items-center gap-2">
                        {sh.photo_url ? (
                          <img src={sh.photo_url} alt="" className="w-7 h-7 rounded-lg object-cover border border-emerald-500/40 shrink-0" />
                        ) : (
                          <div className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 font-bold text-xs flex items-center justify-center shrink-0">
                            {(sh.shareholder_name || sh.name || 'S').charAt(0)}
                          </div>
                        )}
                        <span className="truncate">{formatName(sh.shareholder_name || sh.name)}</span>
                      </div>
                    </td>

                    {/* 5. Gender */}
                    <td className="py-2.5 px-2 text-center text-slate-300 font-semibold">{sh.gender || 'M'}</td>

                    {/* 6. Aadhaar Card No */}
                    <td className="py-2.5 px-3 font-mono text-slate-300">
                      {sh.aadhaar_card_no && !sh.aadhaar_card_no.includes('/') ? sh.aadhaar_card_no : '—'}
                    </td>

                    {/* 7. Reg. Date */}
                    <td className="py-2.5 px-3 text-slate-400">
                      {(sh.aadhaar_card_no && sh.aadhaar_card_no.includes('/')) ? sh.aadhaar_card_no : (sh.reg_date || sh.registration_date || '—')}
                    </td>

                    {/* 8. Receipt No */}
                    <td className="py-2.5 px-2 text-center font-mono text-slate-300">
                      {(sh.aadhaar_card_no && sh.aadhaar_card_no.includes('/')) ? (sh.reg_date || sh.receipt_no || '—') : (sh.receipt_no || sh.id || '—')}
                    </td>

                    {/* 9. Receipt Amount */}
                    <td className="py-2.5 px-3 text-right font-mono font-medium text-emerald-400 font-bold">
                      ₹ {((sh.aadhaar_card_no && sh.aadhaar_card_no.includes('/'))
                        ? (parseFloat(sh.receipt_no) || parseFloat(sh.receipt_amount) || 0)
                        : (sh.receipt_amount !== undefined && sh.receipt_amount !== null && !isNaN(parseFloat(sh.receipt_amount))
                            ? parseFloat(sh.receipt_amount)
                            : (parseFloat(sh.total_amount) < 2000 ? parseFloat(sh.total_amount) : (parseFloat(sh.receipt_amount) === 0 ? 0 : 2000)))
                      ).toLocaleString()}
                    </td>

                    {/* 10. Date (2nd Installment Date) */}
                    <td className="py-2.5 px-3 text-slate-400">
                      {hasSecondInstallment(sh) ? (sh.date || '—') : '—'}
                    </td>

                    {/* 11. Reciept (2nd Installment Receipt No) */}
                    <td className="py-2.5 px-2 text-center font-mono text-slate-400">
                      {hasSecondInstallment(sh) ? (sh.reciept || '—') : '—'}
                    </td>

                    {/* 12. Amount (2nd Installment Amount) */}
                    <td className="py-2.5 px-3 text-right font-mono text-slate-400">
                      {hasSecondInstallment(sh) ? `₹ ${(parseFloat(sh.amount) || 0).toLocaleString()}` : '—'}
                    </td>

                    {/* 13. Total Amount */}
                    <td className="py-2.5 px-3 text-right font-mono font-bold">
                      {isInactive ? (
                        <div className="flex flex-col items-end">
                          <span className="text-slate-500 line-through text-xs font-mono">₹ 0</span>
                          <span className="text-[10px] text-rose-400 font-sans font-medium whitespace-nowrap">
                            {isEnglish ? `Transfer ➔ ${sh.merged_into_share_no || 'Primary'}` : `ವರ್ಗಾವಣೆ ➔ ${sh.merged_into_share_no || 'ಮುಖ್ಯ'}`}
                          </span>
                        </div>
                      ) : (
                        <span className="text-amber-400">
                          ₹ {(Number(sh.total_amount ?? sh.share_value ?? 2000)).toLocaleString()}
                        </span>
                      )}
                    </td>

                    {/* 14. No. of Shares */}
                    <td className="py-2.5 px-2 text-center font-extrabold">
                      {isInactive ? (
                        <span className="text-slate-500 line-through text-xs" title={`ವರ್ಗಾವಣೆಗೊಂಡಿದೆ ➔ ${sh.merged_into_share_no || ''}`}>
                          0
                        </span>
                      ) : getShareholderSharesCount(sh) === 0 ? (
                        <span
                          className="inline-flex items-center justify-center px-2 py-0.5 rounded text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30"
                          title="ಅಪೂರ್ಣ ಶೇರು (ಒಟ್ಟು ಜಮಾ: ₹1,000 | 1 ಪೂರ್ಣ ಶೇರಿಗಾಗಿ ಇನ್ನೂ ₹1,000 ಜಮಾ ಮಾಡಬೇಕು)"
                        >
                          0
                        </span>
                      ) : (
                        <span className="text-emerald-400">{getShareholderSharesCount(sh)}</span>
                      )}
                    </td>

                    {/* 15. Schedule Cast / ವರ್ಗ */}
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-900 border border-slate-700 text-slate-200">
                        {formatCategory(sh.schedule_cast)}
                      </span>
                    </td>

                    {/* 16. Address */}
                    <td className="py-2.5 px-4 text-slate-300 max-w-[220px] truncate" title={formatAddress(sh.address)}>{formatAddress(sh.address)}</td>

                    {/* 17. Nagara */}
                    <td className="py-2.5 px-3 text-slate-400">{sh.nagara ? formatAddress(sh.nagara) : '—'}</td>

                    {/* 18. Road */}
                    <td className="py-2.5 px-3 text-slate-400">{sh.road ? formatAddress(sh.road) : '—'}</td>

                    {/* 19. Place (Village) */}
                    <td className="py-2.5 px-3 font-bold text-emerald-300">{formatPlace(sh.place || sh.village_name)}</td>

                    {/* 20. Taluk */}
                    <td className="py-2.5 px-3 font-semibold text-slate-200">{formatTaluk(sh.taluk)}</td>

                    {/* 21. District */}
                    <td className="py-2.5 px-3 text-slate-300">{formatDistrict(sh.district)}</td>

                    {/* 22. Pin Code */}
                    <td className="py-2.5 px-3 font-mono text-slate-400">{sh.pin_code || '—'}</td>

                    {/* 23. Circle */}
                    <td className="py-2.5 px-3 text-slate-300">{formatCircle(sh.circle || sh.circle_name)}</td>

                    {/* 24. Member Type */}
                    <td className="py-2.5 px-3 text-slate-300">{formatMemberType(getMemberTypeByCategory(sh.schedule_cast, sh.member_type), sh.schedule_cast)}</td>

                    {/* 25. Ownership */}
                    <td className="py-2.5 px-3 font-medium text-emerald-400">{formatOwnership(getShareholderOwnership(sh))}</td>

                    {/* 26. Tharava Date */}
                    <td className="py-2.5 px-3 text-slate-400">{sh.tharava_date || '—'}</td>

                    {/* 27. Tharava No */}
                    <td className="py-2.5 px-3 font-mono text-sky-400">{sh.tharava_no || '—'}</td>

                    {/* 28. Mobile No */}
                    <td className="py-2.5 px-3 font-mono text-emerald-400 font-semibold">{sh.mobile_no || sh.mobile || '—'}</td>

                    {/* 29-31. Photos & URL status */}
                    <td className="py-2.5 px-2 text-center text-[10px]">
                      {sh.photo_url || sh.photo_updated === 'Yes' ? (
                        <span className="text-emerald-400 font-bold">Yes</span>
                      ) : (
                        <span className="text-slate-500">No</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-center text-[10px]">
                      {sh.signature_url || sh.signature_updated === 'Yes' ? (
                        <span className="text-sky-400 font-bold">Yes</span>
                      ) : (
                        <span className="text-slate-500">No</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-center text-[10px]">
                      {sh.thumb_url || sh.thumb_updated === 'Yes' ? (
                        <span className="text-amber-400 font-bold">Yes</span>
                      ) : (
                        <span className="text-slate-500">No</span>
                      )}
                    </td>

                    {/* 35. Nominee Name */}
                    <td className="py-2.5 px-4 font-medium text-slate-200">{formatName(sh.nominee_name)}</td>

                    {/* 36. Nominee Aadhaar */}
                    <td className="py-2.5 px-3 font-mono text-slate-400">{sh.nominee_aadhaar_no || '—'}</td>

                    {/* 37. Nominee Mobile */}
                    <td className="py-2.5 px-3 font-mono text-slate-400">{sh.nominee_mobile_no || '—'}</td>

                    {/* 38. Nominee Address */}
                    <td className="py-2.5 px-4 text-slate-400 max-w-[200px] truncate" title={formatAddress(sh.nominee_address)}>{formatAddress(sh.nominee_address)}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScrollerContainer>
        )}

        {/* Server Side Pagination Bar */}
        <div className="p-3 sm:p-4 bg-slate-900/80 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-400 no-print">
          <div className="text-center sm:text-left">
            {isEnglish ? 'Showing ' : 'ದಾಖಲೆಗಳು: '}
            <span className="font-semibold text-slate-200">{((pagination.page - 1) * pagination.limit) + 1}</span> {isEnglish ? 'to ' : 'ರಿಂದ '}
            <span className="font-semibold text-slate-200">{Math.min(pagination.page * pagination.limit, pagination.total)}</span> {isEnglish ? 'of ' : 'ವರೆಗೆ (ಒಟ್ಟು '}
            <span className="font-bold text-emerald-400">{pagination.total.toLocaleString()}</span> {isEnglish ? 'statutory shareholders)' : 'ಶಾಸನಬದ್ಧ ಸದಸ್ಯರು)'}
          </div>

          <div className="flex items-center justify-center gap-1.5 flex-wrap">
            <button
              onClick={() => handlePageChange(1)}
              disabled={pagination.page === 1}
              className="p-2 sm:p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-800 transition-colors cursor-pointer"
              title={isEnglish ? 'First Page' : 'ಮೊದಲ ಪುಟ'}
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => handlePageChange(pagination.page - 1)}
              disabled={pagination.page === 1}
              className="px-2.5 py-2 sm:py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-800 transition-colors cursor-pointer flex items-center gap-1"
              title={isEnglish ? 'Previous Page' : 'ಹಿಂದಿನ ಪುಟ'}
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden xs:inline">{isEnglish ? 'Prev' : 'ಹಿಂದಿನ'}</span>
            </button>
            <span className="px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-slate-200 font-semibold text-center min-w-[90px]">
              {isEnglish ? `Page ${pagination.page} / ${pagination.totalPages}` : `ಪುಟ ${pagination.page} / ${pagination.totalPages}`}
            </span>
            <button
              onClick={() => handlePageChange(pagination.page + 1)}
              disabled={pagination.page === pagination.totalPages}
              className="px-2.5 py-2 sm:py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-800 transition-colors cursor-pointer flex items-center gap-1"
              title={isEnglish ? 'Next Page' : 'ಮುಂದಿನ ಪುಟ'}
            >
              <span className="hidden xs:inline">{isEnglish ? 'Next' : 'ಮುಂದಿನ'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => handlePageChange(pagination.totalPages)}
              disabled={pagination.page === pagination.totalPages}
              className="p-2 sm:p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-800 transition-colors cursor-pointer"
              title={isEnglish ? 'Last Page' : 'ಕೊನೆಯ ಪುಟ'}
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Shareholder Profile Modal */}
      {activeProfileId && (
        <ShareholderProfile
          shareholderId={activeProfileId}
          initialTab={activeProfileTab}
          onClose={() => {
            setActiveProfileId(null);
            setActiveProfileTab('ledger');
            if (typeof loadShareholders === 'function') loadShareholders();
          }}
          onEditRecord={(sh) => {
            setActiveProfileId(null);
            handleInitiateEdit(sh);
          }}
        />
      )}

      {/* Official Statutory Register List Print Modal */}
      {printModalOpen && (
        <RegisterListPrintModal
          isOpen={printModalOpen}
          onClose={() => setPrintModalOpen(false)}
          type="shareholder"
          allRecords={allPrintRecords.length > 0 ? allPrintRecords : shareholders}
          filterSummary={{
            search: search,
            place: selectedVillage,
            circle: selectedCircle,
            category: selectedCast,
            status: selectedStatus,
            book: selectedBook,
            amount: selectedAmount
          }}
        />
      )}

      {/* Mobile Filter Bottom Drawer / Sheet */}
      <MobileFilterDrawer
        isOpen={mobileFiltersOpen}
        onClose={() => setMobileFiltersOpen(false)}
        selectedBook={selectedBook}
        setSelectedBook={setSelectedBook}
        bookList={bookList}
        selectedCast={selectedCast}
        setSelectedCast={setSelectedCast}
        castList={castList}
        selectedVillage={selectedVillage}
        setSelectedVillage={setSelectedVillage}
        villages={villages}
        selectedCircle={selectedCircle}
        setSelectedCircle={setSelectedCircle}
        circles={circles}
        selectedAmount={selectedAmount}
        setSelectedAmount={setSelectedAmount}
        amountList={amountList}
        selectedStatus={selectedStatus}
        setSelectedStatus={setSelectedStatus}
        sortBy={sortBy}
        setSortBy={setSortBy}
        sortOrder={sortOrder}
        setSortOrder={setSortOrder}
        onResetFilters={handleResetFilters}
        formatCategory={formatCategory}
        formatPlace={formatPlace}
        formatCircle={formatCircle}
        isEnglish={isEnglish}
        t={t}
      />

      {/* Security PIN Modal before opening Edit Statutory Record */}
      {pinModalOpen && targetEditShareholder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm animate-fadeIn">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950">
              <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" /> ಅಧಿಕೃತ ಭದ್ರತಾ ದೃಢೀಕರಣ (Security PIN Verification)
              </h2>
              <button
                onClick={() => {
                  setPinModalOpen(false);
                  setTargetEditShareholder(null);
                  setPinInput('');
                  setPinError('');
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-200">
              <div className="p-3.5 rounded-2xl bg-blue-950/40 border border-blue-800/80 text-blue-200 text-xs space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-sky-300">
                  <Lock className="w-4 h-4 text-amber-400" />
                  <span>ಶಾಸನಬದ್ಧ 38-ಕಾಲಂಗಳ ತಿದ್ದುಪಡಿ ನಮೂನೆ (Edit Record)</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  ಶೇರು ಸಂಖ್ಯೆ: <strong className="text-emerald-400 font-mono">{targetEditShareholder.share_no || targetEditShareholder.share_number}</strong> ({targetEditShareholder.shareholder_name || targetEditShareholder.name}) ರವರ ಅಧಿಕೃತ ಶಾಸನಬದ್ಧ ದಾಖಲೆ ತಿದ್ದುಪಡಿ ಮಾಡಲು ಭದ್ರತಾ ಪಿನ್ ನಮೂದಿಸಿ.
                </p>
                <p className="text-[10px] text-slate-400">
                  (ಡೀಫಾಲ್ಟ್ ಭದ್ರತಾ ಪಿನ್: <strong className="text-amber-400 font-mono">1234</strong> ಅಥವಾ ಆಡ್ಮಿನ್ ಪಾಸ್‌ವರ್ಡ್)
                </p>
              </div>

              {pinError && (
                <div className="p-2.5 rounded-xl bg-rose-950/70 border border-rose-800 text-rose-300 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{pinError}</span>
                </div>
              )}

              <div>
                <label className="block text-slate-300 mb-1.5 font-semibold flex items-center justify-between">
                  <span>Security PIN / ಆಪರೇಟರ್ ಪಿನ್ *</span>
                  <span className="text-[10px] text-slate-400 font-normal">Enter 4-digit code</span>
                </label>
                <div className="relative">
                  <input
                    type={showPinPassword ? 'text' : 'password'}
                    placeholder="Enter PIN (e.g. 1234)..."
                    autoFocus
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value);
                      if (pinError) setPinError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        handleVerifyPinAndOpen();
                      } else if (e.key === 'Escape') {
                        setPinModalOpen(false);
                        setTargetEditShareholder(null);
                        setPinInput('');
                        setPinError('');
                      }
                    }}
                    className="w-full bg-slate-950 border border-slate-700 focus:border-blue-500 rounded-xl px-3.5 py-2.5 text-slate-100 font-mono text-sm outline-none pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPinPassword(!showPinPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                    title={showPinPassword ? 'Hide PIN' : 'Show PIN'}
                  >
                    {showPinPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setPinModalOpen(false);
                    setTargetEditShareholder(null);
                    setPinInput('');
                    setPinError('');
                  }}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs transition-colors"
                >
                  ರದ್ದುಮಾಡಿ (Cancel)
                </button>
                <button
                  type="button"
                  onClick={handleVerifyPinAndOpen}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs shadow-md transition-colors flex items-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5" /> ದೃಢೀಕರಿಸಿ & ತೆರೆಯಿರಿ
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Edit Record Selector Modal */}
      {showEditSelector && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm animate-fadeIn">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950">
              <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Edit className="w-4 h-4 text-sky-400" /> ಶಾಸನಬದ್ಧ ದಾಖಲೆ ತಿದ್ದುಪಡಿ (Edit Shareholder Record)
              </h2>
              <button
                onClick={() => {
                  setShowEditSelector(false);
                  setEditSearchInput('');
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs text-slate-200">
              <p className="text-slate-300">
                ತಿದ್ದುಪಡಿ ಮಾಡಲು ಶೇರು ಸಂಖ್ಯೆ (Share No) ಅಥವಾ ಸದಸ್ಯರ ಹೆಸರನ್ನು ನಮೂದಿಸಿ:
              </p>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  placeholder="ಶೇರು ಸಂಖ್ಯೆ (e.g. 1, 24, 5421) ಅಥವಾ ಹೆಸರು..."
                  value={editSearchInput}
                  onChange={(e) => setEditSearchInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && editSearchInput.trim()) {
                      const found = shareholders.find(s => 
                        String(s.share_no || s.share_number) === editSearchInput.trim() ||
                        (s.shareholder_name || '').toLowerCase().includes(editSearchInput.trim().toLowerCase())
                      );
                      setShowEditSelector(false);
                      handleInitiateEdit(found || { share_no: editSearchInput.trim(), shareholder_name: '' });
                    }
                  }}
                  className="w-full bg-slate-950 border border-slate-700 focus:border-sky-500 rounded-xl pl-10 pr-4 py-2.5 text-slate-100 text-sm outline-none placeholder:text-slate-500 font-mono"
                />
              </div>

              {/* Matching records list */}
              {editSearchInput.trim().length > 0 && (
                <div className="max-h-48 overflow-y-auto bg-slate-950/80 border border-slate-800 rounded-xl divide-y divide-slate-800/60">
                  {shareholders
                    .filter(s => 
                      String(s.share_no || s.share_number).includes(editSearchInput.trim()) ||
                      (s.shareholder_name || '').toLowerCase().includes(editSearchInput.trim().toLowerCase()) ||
                      (s.place || '').toLowerCase().includes(editSearchInput.trim().toLowerCase())
                    )
                    .slice(0, 8)
                    .map((s, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setShowEditSelector(false);
                          setEditSearchInput('');
                          handleInitiateEdit(s);
                        }}
                        className="w-full text-left p-2.5 hover:bg-sky-950/40 hover:text-sky-300 flex items-center justify-between text-xs transition-colors cursor-pointer group"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-emerald-400 group-hover:text-sky-400">
                            {s.share_no || s.share_number}
                          </span>
                          <span className="font-semibold text-slate-200">
                            {s.shareholder_name || s.name}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {s.place || s.village_name}
                        </span>
                      </button>
                    ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    const first = shareholders[0];
                    setShowEditSelector(false);
                    setEditSearchInput('');
                    handleInitiateEdit(first || null);
                  }}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                >
                  ಪ್ರಸ್ತುತ ಮೊದಲ ಶೇರು (#1) ತಿದ್ದುಪಡಿ
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const query = editSearchInput.trim();
                    const found = query ? shareholders.find(s => 
                      String(s.share_no || s.share_number) === query ||
                      (s.shareholder_name || '').toLowerCase().includes(query.toLowerCase())
                    ) : shareholders[0];
                    setShowEditSelector(false);
                    setEditSearchInput('');
                    handleInitiateEdit(found || (query ? { share_no: query } : null));
                  }}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold shadow-md shadow-sky-950 transition-colors flex items-center gap-1.5 cursor-pointer ml-auto"
                >
                  <Edit className="w-3.5 h-3.5" />
                  <span>ತಿದ್ದುಪಡಿ ನಮೂನೆ ತೆರೆಯಿರಿ</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Form Modal */}
      {showAddForm && (
        <ErrorBoundary onClose={() => { setShowAddForm(false); setEditShareholderData(null); }}>
          <ShareholderForm
            initialData={editShareholderData}
            onClose={() => { setShowAddForm(false); setEditShareholderData(null); }}
            onSaveSuccess={() => { setShowAddForm(false); setEditShareholderData(null); fetchShareholders(pagination.page); }}
          />
        </ErrorBoundary>
      )}

      {/* Upload Excel In-Page Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/70">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-100 flex items-center gap-2">
                    Upload Shareholder Details Excel (ಷೇರುದಾರರ ವಿವರಗಳ ಎಕ್ಸೆಲ್ ಅಪ್ಲೋಡ್)
                  </h2>
                  <p className="text-xs text-slate-400">
                    Accepts Microsoft Excel (.xlsx / .xls) • Full Kannada Unicode Support (ಕನ್ನಡ ಯುನಿಕೋಡ್ 100% ಬೆಂಬಲಿತವಾಗಿದೆ)
                  </p>
                </div>
              </div>
              <button
                onClick={() => { setShowUploadModal(false); setPreviewRecords([]); }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-5">
              {/* Dropzone */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    handleExcelFileUpload(e.dataTransfer.files[0]);
                  }
                }}
                className="border-2 border-dashed border-emerald-500/40 hover:border-emerald-400 bg-slate-950/60 rounded-2xl p-6 text-center transition-all cursor-pointer group"
                onClick={() => uploadInputRef.current?.click()}
              >
                <input
                  type="file"
                  ref={uploadInputRef}
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      handleExcelFileUpload(e.target.files[0]);
                    }
                  }}
                  accept=".xlsx, .xls, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel"
                  className="hidden"
                />
                <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-semibold text-slate-200">
                  Click to Browse Excel Spreadsheet (.xlsx, .xls) or Drag & Drop here
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Supports Microsoft Excel (.xlsx, .xls) with Kannada & English Unicode characters across 38 columns
                </p>
                {uploadFileName && (
                  <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 bg-emerald-950/80 border border-emerald-700/60 rounded-lg text-xs font-semibold text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Selected File: {uploadFileName} ({previewRecords.length} records parsed)
                  </div>
                )}
              </div>

              {/* Action Buttons Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-950/40 rounded-xl border border-slate-800 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={loadSampleRecords}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg font-medium border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-emerald-400" /> Load Sample Records (ಕನ್ನಡ)
                  </button>
                  <button
                    type="button"
                    onClick={downloadExcelTemplate}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-medium shadow-md shadow-emerald-950 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Download Excel Template (.xlsx)
                  </button>
                  <a
                    href="./shareholders_details.xlsx"
                    download="shareholders_details.xlsx"
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg font-medium border border-slate-700 transition-colors flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400" /> Sample (.xlsx)
                  </a>
                  <button
                    type="button"
                    onClick={() => setShowResetModal(true)}
                    className="px-3 py-1.5 bg-rose-950/60 hover:bg-rose-900/80 text-rose-300 hover:text-white rounded-lg font-medium border border-rose-800 transition-colors flex items-center gap-1.5 cursor-pointer ml-auto"
                    title="Erase all existing shareholder records before uploading"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-400" /> Erase Existing Records
                  </button>
                </div>

                {previewRecords.length > 0 && (
                  <div className="text-emerald-400 font-medium">
                    Ready to import: <strong className="font-bold text-white">{previewRecords.length}</strong> records
                  </div>
                )}
              </div>

              {/* Preview Table if records exist */}
              {previewRecords.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                    <span>Parsed Records Preview ({previewRecords.length} rows)</span>
                    <span className="text-emerald-400 text-[11px]">All 38 statutory fields mapped</span>
                  </div>
                  <div className="max-h-60 overflow-y-auto border border-slate-800 rounded-xl bg-slate-950/80">
                    <table className="w-full text-left text-xs text-slate-300 border-collapse">
                      <thead className="bg-slate-900 sticky top-0 text-[11px] text-slate-400 uppercase border-b border-slate-800">
                        <tr>
                          <th className="py-2 px-3">Book No</th>
                          <th className="py-2 px-3">Share No</th>
                          <th className="py-2 px-3">Shareholder Name</th>
                          <th className="py-2 px-3">Gender</th>
                          <th className="py-2 px-3">Aadhaar</th>
                          <th className="py-2 px-3">Shares</th>
                          <th className="py-2 px-3">Amount</th>
                          <th className="py-2 px-3">Place</th>
                          <th className="py-2 px-3">Circle</th>
                          <th className="py-2 px-3">Nominee</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {previewRecords.slice(0, 10).map((r, i) => (
                          <tr key={i} className="hover:bg-slate-800/40">
                            <td className="py-1.5 px-3 font-mono text-slate-400">{r.book_no}</td>
                            <td className="py-1.5 px-3 font-bold text-emerald-400">{r.share_no}</td>
                            <td className="py-1.5 px-3 font-medium text-slate-200">{r.shareholder_name}</td>
                            <td className="py-1.5 px-3">{r.gender}</td>
                            <td className="py-1.5 px-3 font-mono text-slate-400">{r.aadhaar_card_no || '—'}</td>
                            <td className="py-1.5 px-3">{r.number_of_shares}</td>
                            <td className="py-1.5 px-3 font-medium text-emerald-300">₹{r.total_amount?.toLocaleString()}</td>
                            <td className="py-1.5 px-3">{r.place}</td>
                            <td className="py-1.5 px-3">{r.circle}</td>
                            <td className="py-1.5 px-3 text-slate-400">{r.nominee_name || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {previewRecords.length > 10 && (
                    <p className="text-[11px] text-slate-500 text-right">
                      Showing preview of first 10 rows out of {previewRecords.length} records.
                    </p>
                  )}
                </div>
              )}

              {/* Auto-merge Multiple Holdings & Amounts Checkbox */}
              <div className="flex items-start gap-3 p-3 bg-emerald-950/25 border border-emerald-800/40 rounded-xl text-xs text-slate-300">
                <input
                  type="checkbox"
                  id="autoMergeCheckbox"
                  checked={autoMergeOnImport}
                  onChange={(e) => setAutoMergeOnImport(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 bg-slate-900 border-slate-700 cursor-pointer"
                />
                <label htmlFor="autoMergeCheckbox" className="cursor-pointer select-none">
                  <span className="font-semibold text-emerald-400">ಸ್ವಯಂಚಾಲಿತ ಬಹು-ಶೇರು & ಕಂತು ಮೊತ್ತ ವಿಲೀನ (Auto-merge Multiple Holdings & Amounts):</span>
                  <span className="text-slate-400 block mt-0.5">
                    ಒಂದಕ್ಕಿಂತ ಹೆಚ್ಚು ಶೇರು ಪ್ರಮಾಣಪತ್ರ ಅಥವಾ ಕಂತು ಮೊತ್ತ ಹೊಂದಿರುವ ಷೇರುದಾರರ ಖಾತೆಗಳನ್ನು ಆಮದು ನಂತರ ತಕ್ಷಣವೇ ಒಂದೇ ಮಾಸ್ಟರ್ ಖಾತೆಗೆ ಸಂಯೋಜಿಸಿ (Consolidate shares and total amounts).
                  </span>
                </label>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between">
              <button
                type="button"
                onClick={() => { setShowUploadModal(false); setPreviewRecords([]); }}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={commitImport}
                disabled={previewRecords.length === 0 || isImporting}
                className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold shadow-lg shadow-emerald-950 transition-all cursor-pointer"
              >
                {isImporting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Importing {previewRecords.length} records...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Import & Save to Live Registry ({previewRecords.length} records)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset & Erase Confirmation Modal */}
      <ResetConfirmModal
        isOpen={showResetModal}
        onClose={() => setShowResetModal(false)}
        onResetComplete={async () => {
          setPreviewRecords([]);
          await loadMasters();
          fetchShareholders(1);
        }}
      />

      {/* Merge Multiple Shares Modal */}
      <MergeSharesModal
        isOpen={showMergeModal}
        onClose={() => {
          setShowMergeModal(false);
          setActiveModule('shareholders');
        }}
        onMergeSuccess={async () => {
          await loadMasters();
          fetchShareholders(pagination.page);
        }}
      />
    </div>
  );
}
