/**
 * CODX FEU Diliman - Free Live Event Check-In Mirror (Google Apps Script Web App)
 *
 * SETUP INSTRUCTIONS:
 * 1. Create a Google Sheet and rename Sheet 1 to: Raw_Checkins
 *    (Row 1 headers will be created automatically if empty:
 *     Timestamp | Student ID | Full Name | Course | Section | Role | Scanned By | Event ID)
 *
 * 2. Open Extensions -> Apps Script, replace Code.gs with this file,
 *    and set SHARED_SECRET below to match the secret in /admin (or leave empty if not used).
 *
 * 3. Click Deploy -> New deployment -> Select type: Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 *    Copy the Web App URL and paste it into /admin -> Event Check-In -> Google Sheets Mirror.
 *
 * 4. RECOMMENDED SECOND TAB FOR CLEAN DEDUPLICATED ROSTER:
 *    Create a second sheet tab named: Clean_Roster
 *    Put these formulas in Clean_Roster:
 *      Row 1 (Headers): Student ID | Full Name | Course | Section | Role | First Check-In
 *      Cell A2:
 *        =SORT(UNIQUE(FILTER(Raw_Checkins!B2:E, Raw_Checkins!B2:B <> "")), 2, TRUE)
 *      Cell E2 (Role lookup per unique Student ID):
 *        =ARRAYFORMULA(IF(A2:A="","",XLOOKUP(A2:A, Raw_Checkins!B2:B, Raw_Checkins!F2:F, "Attendee")))
 *      Cell F2 (Earliest check-in timestamp):
 *        =ARRAYFORMULA(IF(A2:A="","",XLOOKUP(A2:A, Raw_Checkins!B2:B, Raw_Checkins!A2:A, "")))
 */

var RAW_SHEET_NAME = 'Raw_Checkins';
var SHARED_SECRET = ''; // Optional: set a passphrase matching your CODX /admin Google Sheets Secret field

function ensureHeaderRow(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow([
      'Timestamp',
      'Student ID',
      'Full Name',
      'Course',
      'Section',
      'Role',
      'Scanned By',
      'Event ID'
    ]);
    sheet.getRange(1, 1, 1, 8).setFontWeight('bold');
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    // Wait up to 10s so concurrent scans from multiple officers never collide on row append
    lock.waitLock(10000);

    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var payload = JSON.parse(rawBody);

    if (SHARED_SECRET && String(payload.secret || '') !== SHARED_SECRET) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: false, error: 'Invalid shared secret.' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(RAW_SHEET_NAME) || ss.insertSheet(RAW_SHEET_NAME);
    ensureHeaderRow(sheet);

    var rowsToAppend = [];
    if (payload.mode === 'batch' && Array.isArray(payload.rows)) {
      for (var i = 0; i < payload.rows.length; i++) {
        var r = payload.rows[i];
        rowsToAppend.push([
          r.timestamp || new Date().toISOString(),
          String(r.studentId || ''),
          String(r.fullName || ''),
          String(r.course || ''),
          String(r.section || ''),
          String(r.role || 'Attendee / Non-Member'),
          String(r.scannedBy || 'CODXADMIN'),
          String(r.eventId || payload.eventId || '')
        ]);
      }
    } else if (payload.studentId) {
      rowsToAppend.push([
        payload.timestamp || new Date().toISOString(),
        String(payload.studentId || ''),
        String(payload.fullName || ''),
        String(payload.course || ''),
        String(payload.section || ''),
        String(payload.role || 'Attendee / Non-Member'),
        String(payload.scannedBy || 'CODXADMIN'),
        String(payload.eventId || '')
      ]);
    }

    if (rowsToAppend.length > 0) {
      var startRow = sheet.getLastRow() + 1;
      sheet.getRange(startRow, 1, rowsToAppend.length, 8).setValues(rowsToAppend);
    }

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, appended: rowsToAppend.length }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, service: 'CODX Check-In Webhook' }))
    .setMimeType(ContentService.MimeType.JSON);
}
