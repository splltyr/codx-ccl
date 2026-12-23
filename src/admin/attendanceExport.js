// Officer-only attendance formatting & export helpers (/admin -> Event Check-In).
// ExcelJS is dynamically imported ONLY inside createAttendanceWorkbookBuffer so zero ExcelJS bytes
// load on public routes or during initial /admin mount.

const MANILA_TIME_ZONE = 'Asia/Manila';

const manilaTimeFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: MANILA_TIME_ZONE,
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h12'
});

const manilaDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: MANILA_TIME_ZONE,
  month: 'short',
  day: 'numeric',
  year: 'numeric'
});

const manilaYmdFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: MANILA_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

export function parseTimestampToDate(rawTs) {
  if (!rawTs) return null;
  if (rawTs instanceof Date) {
    return Number.isNaN(rawTs.getTime()) ? null : rawTs;
  }
  if (typeof rawTs === 'object') {
    if (typeof rawTs.toDate === 'function') {
      const d = rawTs.toDate();
      return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null;
    }
    if (typeof rawTs.seconds === 'number') {
      const ms = rawTs.seconds * 1000 + Math.round((rawTs.nanoseconds || 0) / 1e6);
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }
  if (typeof rawTs === 'number' || typeof rawTs === 'string') {
    const d = new Date(rawTs);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function formatManilaTimestamp(rawTs, isPending = false) {
  if (isPending && !rawTs) {
    return { time: 'Pending sync', date: 'Pending sync', ymd: '', valid: false };
  }
  const d = parseTimestampToDate(rawTs);
  if (!d) {
    return { time: 'Pending sync', date: 'Pending sync', ymd: '', valid: false };
  }
  const rawTime = manilaTimeFormatter.format(d);
  // Convert "12:10:59 PM" or narrow-space "12:10:59\u202fPM" -> "12:10:59pm"
  const cleanTime = rawTime.replace(/[\s\u202f]+(am|pm)$/i, (_, meridiem) => meridiem.toLowerCase());
  return {
    time: cleanTime,
    date: manilaDateFormatter.format(d),
    ymd: manilaYmdFormatter.format(d),
    valid: true
  };
}

export function formatCheckInMethod(source) {
  const s = String(source || '').trim().toLowerCase();
  if (s === 'manual') return 'Manual Entry';
  if (s === 'qr' || !s) return 'QR Scan';
  return String(source).trim();
}

export function neutralizeFormulaCell(val) {
  const s = String(val == null ? '' : val);
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export function sanitizeFilenameSlug(raw) {
  const cleaned = String(raw || 'event')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'event';
}

export function buildExportFilename(eventInfo, count, ext) {
  const slug = sanitizeFilenameSlug(eventInfo?.id || eventInfo?.title || 'event');
  const todayYmd = manilaYmdFormatter.format(new Date());
  return `CODX_${slug}_${todayYmd}_${count}-attendees.${ext}`;
}

export function normalizeAttendeeStatus(row) {
  const s = String(row?.status || '').trim().toLowerCase();
  if (s === 'archived') return 'archived';
  if (s === 'checked_out') return 'checked_out';
  return 'checked_in';
}

export function isCheckedOutRow(row) {
  return normalizeAttendeeStatus(row) === 'checked_out';
}

export function isArchivedRow(row) {
  return normalizeAttendeeStatus(row) === 'archived';
}

export const ATTENDANCE_HEADERS = [
  '#',
  'Student ID',
  'Full Name',
  'Course',
  'Section',
  'Affiliation',
  'Method',
  'Checked In At',
  'Checked In Date',
  'Checked Out At',
  'Checked Out Date',
  'Status',
  'Scanned By'
];

// Main roster exports include BOTH 'checked_in' and 'checked_out' attendees (excluding only 'archived').
export function buildExportRows(checkIns = []) {
  return checkIns
    .filter((row) => !isArchivedRow(row))
    .map((row, idx) => {
      const rawInTs = row?.checkedInAt || row?.scannedAt || row?.clientCheckedInAt || row?.clientScannedAt || null;
      const inTs = formatManilaTimestamp(rawInTs, Boolean(row?.hasPendingWrites && !rawInTs));
      const checkedOut = isCheckedOutRow(row);
      const rawOutTs = checkedOut ? (row?.checkedOutAt || row?.checkedOutAtIso || null) : null;
      const outTs = checkedOut && rawOutTs ? formatManilaTimestamp(rawOutTs, false) : null;
      const studentIdStr = String(row?.studentId ?? row?.id ?? '').trim();

      return {
        index: idx + 1,
        studentId: neutralizeFormulaCell(studentIdStr),
        fullName: neutralizeFormulaCell(row?.name ? String(row.name).trim() : 'Walk-in'),
        course: neutralizeFormulaCell(row?.course || ''),
        section: neutralizeFormulaCell(row?.section || ''),
        affiliation: neutralizeFormulaCell(row?.role || 'Attendee / Non-Member'),
        method: formatCheckInMethod(row?.source),
        checkedInAt: inTs.time,
        checkedInDate: inTs.date,
        checkedOutAt: outTs && outTs.valid ? outTs.time : '',
        checkedOutDate: outTs && outTs.valid ? outTs.date : '',
        statusLabel: checkedOut ? 'Checked Out' : 'Checked In',
        isCheckedOut: checkedOut,
        scannedBy: neutralizeFormulaCell(row?.scannedBy || 'CODXADMIN')
      };
    });
}

export function buildCsvContent(checkIns = []) {
  const esc = (val) => {
    const safe = neutralizeFormulaCell(val);
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const rows = buildExportRows(checkIns);
  const lines = [
    ATTENDANCE_HEADERS.map(esc).join(','),
    ...rows.map((r) =>
      [
        r.index,
        esc(r.studentId),
        esc(r.fullName),
        esc(r.course),
        esc(r.section),
        esc(r.affiliation),
        esc(r.method),
        esc(r.checkedInAt),
        esc(r.checkedInDate),
        esc(r.checkedOutAt),
        esc(r.checkedOutDate),
        esc(r.statusLabel),
        esc(r.scannedBy)
      ].join(',')
    )
  ];

  // UTF-8 BOM ensures Excel renders Filipino characters cleanly; no sep=, so Google Sheets stays clean
  return `\uFEFF${lines.join('\r\n')}`;
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 150);
}

export function exportAttendanceCsv(checkIns = [], eventInfo = {}) {
  const rosterOnly = checkIns.filter((r) => !isArchivedRow(r));
  const csv = buildCsvContent(rosterOnly);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const filename = buildExportFilename(eventInfo, rosterOnly.length, 'csv');
  triggerBlobDownload(blob, filename);
  return filename;
}

function computeSummaryBreakdown(rows) {
  const byCourse = new Map();
  const bySection = new Map();
  const byAffiliation = new Map();
  let qrCount = 0;
  let manualCount = 0;
  let stillInCount = 0;
  let checkedOutCount = 0;

  for (const r of rows) {
    if (r.isCheckedOut) checkedOutCount += 1;
    else stillInCount += 1;

    if (r.method === 'Manual Entry') manualCount += 1;
    else qrCount += 1;

    const cKey = r.course || 'Unspecified';
    byCourse.set(cKey, (byCourse.get(cKey) || 0) + 1);

    const sKey = r.section || 'Unspecified';
    bySection.set(sKey, (bySection.get(sKey) || 0) + 1);

    const aKey = r.affiliation || 'Attendee / Non-Member';
    byAffiliation.set(aKey, (byAffiliation.get(aKey) || 0) + 1);
  }

  const sortEntriesDesc = (map) =>
    Array.from(map.entries()).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));

  return {
    stillInCount,
    checkedOutCount,
    qrCount,
    manualCount,
    courses: sortEntriesDesc(byCourse),
    sections: sortEntriesDesc(bySection),
    affiliations: sortEntriesDesc(byAffiliation)
  };
}

export async function createAttendanceWorkbookBuffer(checkIns = [], eventInfo = {}) {
  const ExcelJSModule = await import('exceljs');
  const ExcelJS = ExcelJSModule.default || ExcelJSModule;
  const WorkbookCtor = ExcelJS.Workbook || ExcelJSModule.Workbook;
  const workbook = new WorkbookCtor();

  workbook.creator = 'CODX FEU Diliman';
  workbook.created = new Date();

  const rows = buildExportRows(checkIns);
  const summary = computeSummaryBreakdown(rows);
  const exportedTs = formatManilaTimestamp(new Date());

  // --- SHEET 1: Attendance (Row 1 strictly headers; checked-out rows highlighted in soft emerald) ---
  const ws1 = workbook.addWorksheet('Attendance', {
    views: [{ state: 'frozen', ySplit: 1 }]
  });

  const headerRow = ws1.addRow(ATTENDANCE_HEADERS);
  headerRow.height = 26;
  headerRow.eachCell((cell, colNumber) => {
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF3B0764' } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: [1, 2, 8, 9, 10, 11, 12].includes(colNumber) ? 'center' : 'left'
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF4C1D95' } },
      bottom: { style: 'thin', color: { argb: 'FF4C1D95' } },
      left: { style: 'thin', color: { argb: 'FF4C1D95' } },
      right: { style: 'thin', color: { argb: 'FF4C1D95' } }
    };
  });

  rows.forEach((r, idx) => {
    const excelRow = ws1.addRow([
      r.index,
      String(r.studentId),
      r.fullName,
      r.course,
      r.section,
      r.affiliation,
      r.method,
      r.checkedInAt,
      r.checkedInDate,
      r.checkedOutAt,
      r.checkedOutDate,
      r.statusLabel,
      r.scannedBy
    ]);
    excelRow.height = 21;
    const isAlt = idx % 2 === 1;
    // Highlight checked-out attendees directly in Attendance sheet with soft emerald tint
    const rowFillColor = r.isCheckedOut
      ? 'FFDCFCE7'
      : isAlt
        ? 'FFF5F3FF'
        : 'FFFFFFFF';

    excelRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const isHighlightCol = r.isCheckedOut && [10, 11, 12].includes(colNumber);
      cell.font = {
        name: 'Calibri',
        size: 11,
        bold: isHighlightCol,
        color: { argb: isHighlightCol ? 'FF166534' : 'FF0F172A' }
      };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowFillColor } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: [1, 8, 9, 10, 11, 12].includes(colNumber) ? 'center' : 'left',
        wrapText: false
      };
      cell.border = {
        top: { style: 'thin', color: { argb: r.isCheckedOut ? 'FF86EFAC' : 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: r.isCheckedOut ? 'FF86EFAC' : 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: r.isCheckedOut ? 'FF86EFAC' : 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: r.isCheckedOut ? 'FF86EFAC' : 'FFE2E8F0' } }
      };
      // Force text format on Student ID so leading zeros stay intact
      if (colNumber === 2) {
        cell.value = String(r.studentId);
        cell.numFmt = '@';
      }
    });
  });

  // Auto-fit column widths across A..M with sensible min/max caps
  const minWidths = [6, 15, 22, 12, 11, 22, 14, 15, 16, 16, 17, 14, 13];
  const maxWidths = [8, 22, 42, 22, 18, 30, 18, 18, 18, 18, 18, 16, 20];
  const colValues = [
    (r) => String(r.index),
    (r) => String(r.studentId),
    (r) => String(r.fullName),
    (r) => String(r.course),
    (r) => String(r.section),
    (r) => String(r.affiliation),
    (r) => String(r.method),
    (r) => String(r.checkedInAt),
    (r) => String(r.checkedInDate),
    (r) => String(r.checkedOutAt),
    (r) => String(r.checkedOutDate),
    (r) => String(r.statusLabel),
    (r) => String(r.scannedBy)
  ];
  ATTENDANCE_HEADERS.forEach((h, i) => {
    let maxLen = h.length;
    for (const r of rows) {
      const len = colValues[i](r).length;
      if (len > maxLen) maxLen = len;
    }
    ws1.getColumn(i + 1).width = Math.min(maxWidths[i], Math.max(minWidths[i], maxLen + 4));
  });

  ws1.autoFilter = 'A1:M1';

  // --- SHEET 2: Summary ---
  const ws2 = workbook.addWorksheet('Summary');

  const titleBanner = ws2.addRow(['CODX FEU DILIMAN - EVENT ATTENDANCE SUMMARY', '', '']);
  titleBanner.height = 28;
  ws2.mergeCells('A1:C1');
  const titleCell = titleBanner.getCell(1);
  titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF3B0764' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

  const overviewRows = [
    ['Event Title', eventInfo?.title || 'CODX Event'],
    ['Event ID', eventInfo?.id || 'N/A'],
    ['Schedule', eventInfo?.dateLabel || 'TBA'],
    ['Venue', eventInfo?.venue || 'FEU Diliman Campus'],
    ['Exported At (Asia/Manila)', `${exportedTs.time}, ${exportedTs.date}`],
    ['Total Attendees', rows.length],
    ['Still Checked In', summary.stillInCount],
    ['Checked Out', summary.checkedOutCount],
    ['QR Scan Count', summary.qrCount],
    ['Manual Entry Count', summary.manualCount]
  ];

  overviewRows.forEach(([label, val], idx) => {
    const r = ws2.addRow([label, val]);
    r.height = 20;
    const fillArgb = idx % 2 === 1 ? 'FFF5F3FF' : 'FFFFFFFF';
    [1, 2].forEach((c) => {
      const cell = r.getCell(c);
      cell.font = { name: 'Calibri', size: 11, bold: c === 1, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fillArgb } };
      cell.alignment = { vertical: 'middle', horizontal: c === 2 && typeof val === 'number' ? 'right' : 'left' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
      };
    });
  });

  const addBreakdownSection = (title, cols, entries, includePercent = false) => {
    ws2.addRow([]);
    const hdr = ws2.addRow(cols);
    hdr.height = 24;
    hdr.eachCell((cell, colNum) => {
      cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF3B0764' } };
      cell.alignment = { vertical: 'middle', horizontal: colNum === 1 ? 'left' : 'right' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF4C1D95' } },
        bottom: { style: 'thin', color: { argb: 'FF4C1D95' } },
        left: { style: 'thin', color: { argb: 'FF4C1D95' } },
        right: { style: 'thin', color: { argb: 'FF4C1D95' } }
      };
    });

    if (entries.length === 0) {
      const empty = ws2.addRow([`No ${title.toLowerCase()} records`, 0, ...(includePercent ? ['0.0%'] : [])]);
      empty.height = 20;
      return;
    }

    const total = Math.max(rows.length, 1);
    entries.forEach(([key, count], idx) => {
      const pctStr = `${((count / total) * 100).toFixed(1)}%`;
      const line = includePercent ? [key, count, pctStr] : [key, count];
      const dataRow = ws2.addRow(line);
      dataRow.height = 20;
      const fillArgb = idx % 2 === 1 ? 'FFF5F3FF' : 'FFFFFFFF';
      dataRow.eachCell((cell, colNum) => {
        cell.font = { name: 'Calibri', size: 11, color: { argb: 'FF0F172A' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fillArgb } };
        cell.alignment = { vertical: 'middle', horizontal: colNum === 1 ? 'left' : 'right' };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
        };
      });
    });
  };

  addBreakdownSection('Course', ['By Course', 'Count', 'Share'], summary.courses, true);
  addBreakdownSection('Section', ['By Section', 'Count'], summary.sections, false);
  addBreakdownSection('Affiliation', ['By Affiliation', 'Count'], summary.affiliations, false);

  ws2.getColumn(1).width = 36;
  ws2.getColumn(2).width = 32;
  ws2.getColumn(3).width = 14;

  const buffer = await workbook.xlsx.writeBuffer();
  return {
    buffer,
    filename: buildExportFilename(eventInfo, rows.length, 'xlsx'),
    rowCount: rows.length,
    stillInCount: summary.stillInCount,
    checkedOutCount: summary.checkedOutCount
  };
}

export async function exportAttendanceXlsx(checkIns = [], eventInfo = {}) {
  const { buffer, filename } = await createAttendanceWorkbookBuffer(checkIns, eventInfo);
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  triggerBlobDownload(blob, filename);
  return filename;
}
