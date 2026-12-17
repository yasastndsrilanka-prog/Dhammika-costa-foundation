import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeReportFilename,
  sanitizeMemberFormFilename,
  buildMembersListCsv,
  normalizeWhatsAppPhone,
  buildWhatsAppShareMessage,
  buildWhatsAppUrl,
  buildWhatsAppDirectChatUrl,
  computePdfPageSlices,
  groupTableRowsForRowspan,
  paginateReportSections,
  classifyShareError,
} from './report-export.ts';

test('sanitizeReportFilename produces safe PDF filenames for English and Sinhala titles', () => {
  const ts = Date.UTC(2026, 10, 26);
  assert.equal(
    sanitizeReportFilename('Branch Summary Report 2026', ts),
    'DCF_Branch_Summary_Report_2026_2026-11-26.pdf'
  );
  // Pure Sinhala title falls back cleanly to DCF_Report_<date>.pdf
  assert.equal(
    sanitizeReportFilename('සාමාජික මුදල් වාර්තාව', ts),
    'DCF_Report_2026-11-26.pdf'
  );
  // Mixed Sinhala + hyphen + year avoids awkward leading dashes
  assert.equal(
    sanitizeReportFilename('මුදල් ලැබීම් වාර්තාව - 2026', ts),
    'DCF_Report_2026_2026-11-26.pdf'
  );
});

test('normalizeWhatsAppPhone handles Sri Lankan local and international numbers', () => {
  assert.equal(normalizeWhatsAppPhone('077 123 4567'), '94771234567');
  assert.equal(normalizeWhatsAppPhone('+94 71-987-6543'), '94719876543');
  assert.equal(normalizeWhatsAppPhone(''), '');
  assert.equal(normalizeWhatsAppPhone('   '), '');
});

test('buildWhatsAppDirectChatUrl opens WhatsApp without sending an unwanted text-only message', () => {
  assert.equal(buildWhatsAppDirectChatUrl(), 'https://web.whatsapp.com/');
  assert.equal(buildWhatsAppDirectChatUrl('077 123 4567'), 'https://wa.me/94771234567');
  assert.ok(!buildWhatsAppDirectChatUrl('0771234567').includes('?text='));
});

test('buildWhatsAppShareMessage and buildWhatsAppUrl create valid WhatsApp share links', () => {
  const msg = buildWhatsAppShareMessage({
    mainTitle: 'ධම්මික කොස්තා පදනම',
    subTitle: 'සාමාජික මුදල් වාර්තාව 2026',
    summaryText: 'Generated Report | Rows: 12',
    netTotal: 'Rs. 15000.00',
    filename: 'DCF_Report_2026-11-26.pdf',
  });
  assert.ok(msg.includes('*ධම්මික කොස්තා පදනම*'));
  assert.ok(msg.includes('Rs. 15000.00'));
  assert.ok(msg.includes('DCF_Report_2026-11-26.pdf'));

  const urlWithPhone = buildWhatsAppUrl(msg, '0771234567');
  assert.ok(urlWithPhone.startsWith('https://wa.me/94771234567?text='));

  const urlNoPhone = buildWhatsAppUrl(msg);
  assert.ok(urlNoPhone.startsWith('https://wa.me/?text='));
});

test('computePdfPageSlices calculates exact A4 portrait and landscape multi-page slices', () => {
  const portraitSingle = computePdfPageSlices(1588, 1200, 'portrait', 8);
  assert.equal(portraitSingle.pageWidthMm, 210);
  assert.equal(portraitSingle.pageHeightMm, 297);
  assert.equal(portraitSingle.slices.length, 1);

  const portraitMulti = computePdfPageSlices(1588, 5200, 'portrait', 8);
  assert.ok(portraitMulti.slices.length >= 2);
  const coveredPx = portraitMulti.slices.reduce((sum, s) => sum + s.sourceHeight, 0);
  assert.equal(coveredPx, 5200);

  const landscape = computePdfPageSlices(2246, 1500, 'landscape', 8);
  assert.equal(landscape.pageWidthMm, 297);
  assert.equal(landscape.pageHeightMm, 210);
  assert.equal(landscape.slices.length, 1);
});

test('groupTableRowsForRowspan keeps multi-year member rowspan blocks atomic', () => {
  // Member 1 spans 3 years (rows 0..2), Member 2 spans 2 years (rows 3..4), Total row (row 5)
  const grouped = groupTableRowsForRowspan([
    { maxRowSpan: 3 },
    { maxRowSpan: 1 },
    { maxRowSpan: 1 },
    { maxRowSpan: 2 },
    { maxRowSpan: 1 },
    { maxRowSpan: 1 },
  ]);
  assert.deepEqual(grouped, [[0, 1, 2], [3, 4], [5]]);
});

test('paginateReportSections never splits rowspan blocks, repeats headers, and emits zero blank pages', () => {
  // Max page height 300px, report header 100px => 200px left on Page 1.
  // Table 0: thead 60px + 3 atomic multi-year groups (each 90px) + total row (40px)
  // Page 1: header(100) + thead(60) + group0(90) = 250 <= 300. Next group(90) -> 340 > 300 => moves whole group1 to Page 2!
  // Page 2: thead(60) + group1(90) + group2(90) + total(40) = 280 <= 300.
  // Block 1 (grand total box, 50px): 280 + 16(margin) + 50 = 346 > 300 => moves cleanly to Page 3.
  const pages = paginateReportSections(
    [
      {
        kind: 'table',
        sectionIndex: 0,
        theadHeightPx: 60,
        marginBottomPx: 16,
        rowGroups: [
          { rowIndices: [0, 1, 2], heightPx: 90 },
          { rowIndices: [3, 4, 5], heightPx: 90 },
          { rowIndices: [6, 7, 8], heightPx: 90 },
          { rowIndices: [9], heightPx: 40 },
        ],
      },
      {
        kind: 'block',
        sectionIndex: 1,
        heightPx: 50,
        marginBottomPx: 0,
      },
    ],
    300,
    100
  );

  assert.equal(pages.length, 3);
  // Page 1 has report header + intact 3-row block [0,1,2]
  assert.equal(pages[0].includeReportHeader, true);
  assert.equal(pages[0].items.length, 1);
  assert.equal(pages[0].items[0].kind, 'table');
  if (pages[0].items[0].kind === 'table') {
    assert.deepEqual(pages[0].items[0].rowIndices, [0, 1, 2]);
    assert.equal(pages[0].items[0].isContinuation, false);
  }

  // Page 2 repeats header (isContinuation: true) and holds intact blocks [3,4,5], [6,7,8], [9]
  assert.equal(pages[1].includeReportHeader, false);
  assert.equal(pages[1].items.length, 1);
  if (pages[1].items[0].kind === 'table') {
    assert.deepEqual(pages[1].items[0].rowIndices, [3, 4, 5, 6, 7, 8, 9]);
    assert.equal(pages[1].items[0].isContinuation, true);
  }

  // Page 3 holds grand total block, and zero blank trailing pages follow
  assert.equal(pages[2].items.length, 1);
  assert.equal(pages[2].items[0].kind, 'block');
  assert.ok(pages.every((p) => p.items.length > 0));
});

test('paginateReportSections never orphans a table header at the bottom of a page', () => {
  // Page 1 has header(200) + table0(80) = 280 out of 320 => only 40px left.
  // Table 1 needs thead(50) + firstRow(30) = 80px => must start cleanly on Page 2!
  const pages = paginateReportSections(
    [
      {
        kind: 'table',
        sectionIndex: 0,
        theadHeightPx: 40,
        marginBottomPx: 10,
        rowGroups: [{ rowIndices: [0], heightPx: 40 }],
      },
      {
        kind: 'table',
        sectionIndex: 1,
        theadHeightPx: 50,
        marginBottomPx: 0,
        rowGroups: [{ rowIndices: [0], heightPx: 30 }],
      },
    ],
    320,
    200
  );

  assert.equal(pages.length, 2);
  assert.equal(pages[0].items.length, 1);
  assert.equal(pages[1].items.length, 1);
  if (pages[1].items[0].kind === 'table') {
    assert.equal(pages[1].items[0].sectionIndex, 1);
    assert.equal(pages[1].items[0].isContinuation, false);
  }
});

test('paginateReportSections keeps section banners attached to their following table and never leaves Page 1 blank', () => {
  // Simulates Detailed + All Types: Report header (110px) + Banner (keepWithNext, 36px) + 12 group tables (each thead 45px + 3 rows of 30px = 135px) + Grand Total box (44px)
  const sections: Parameters<typeof paginateReportSections>[0] = [
    { kind: 'block', sectionIndex: 0, heightPx: 36, marginBottomPx: 8, keepWithNext: true },
  ];
  for (let i = 1; i <= 12; i++) {
    sections.push({
      kind: 'table',
      sectionIndex: i,
      theadHeightPx: 45,
      marginBottomPx: 14,
      rowGroups: [
        { rowIndices: [0], heightPx: 30 },
        { rowIndices: [1], heightPx: 30 },
        { rowIndices: [2], heightPx: 30 },
      ],
    });
  }
  sections.push({ kind: 'block', sectionIndex: 13, heightPx: 44, marginBottomPx: 0 });

  const pages = paginateReportSections(sections, 500, 110);
  // Page 1 MUST contain the report header, the banner (section 0), AND at least the first table (section 1)
  assert.equal(pages[0].includeReportHeader, true);
  assert.ok(pages[0].items.length >= 2, 'Page 1 must not be blank or orphan the banner');
  assert.equal(pages[0].items[0].sectionIndex, 0);
  assert.equal(pages[0].items[1].sectionIndex, 1);
  // Every page has content and total pages stays compact (around 4 pages for 12 tables)
  assert.ok(pages.every((p) => p.items.length > 0));
  assert.ok(pages.length >= 3 && pages.length <= 6);
});

test('paginateReportSections moves a keepWithNext banner to the next page when its following table cannot fit on the current page', () => {
  // Page 1: header (100px) + Table 0 (thead 40 + 2 rows 80 + margin 14 = 134) => 234px used out of 300px (66px left).
  // Next is Banner (keepWithNext: true, 36px + 8 margin = 44px) + Table 1 (thead 45 + first row 30 = 75px) => chain needs 119px > 66px.
  // Banner MUST move together with Table 1 to Page 2 rather than sitting orphaned at the bottom of Page 1!
  const pages = paginateReportSections(
    [
      {
        kind: 'table',
        sectionIndex: 0,
        theadHeightPx: 40,
        marginBottomPx: 14,
        rowGroups: [
          { rowIndices: [0], heightPx: 40 },
          { rowIndices: [1], heightPx: 40 },
        ],
      },
      { kind: 'block', sectionIndex: 1, heightPx: 36, marginBottomPx: 8, keepWithNext: true },
      {
        kind: 'table',
        sectionIndex: 2,
        theadHeightPx: 45,
        marginBottomPx: 0,
        rowGroups: [{ rowIndices: [0], heightPx: 30 }],
      },
    ],
    300,
    100
  );

  assert.equal(pages.length, 2);
  assert.equal(pages[0].items.length, 1);
  assert.equal(pages[0].items[0].sectionIndex, 0);
  assert.equal(pages[1].items.length, 2);
  assert.equal(pages[1].items[0].sectionIndex, 1);
  assert.equal(pages[1].items[1].sectionIndex, 2);
});

test('classifyShareError distinguishes user cancellation from expired mobile gesture', () => {
  const abortErr = Object.assign(new Error('Share canceled'), { name: 'AbortError' });
  const gestureErr = Object.assign(new Error('Must be handling a user gesture'), {
    name: 'NotAllowedError',
  });
  const otherErr = new Error('Unknown share failure');

  assert.equal(classifyShareError(abortErr), 'cancelled');
  assert.equal(classifyShareError(gestureErr), 'needs-gesture');
  assert.equal(classifyShareError(otherErr), 'failed');
});

test('sanitizeMemberFormFilename and buildMembersListCsv produce clean member downloads', () => {
  const ts = Date.UTC(2026, 10, 26);
  assert.equal(
    sanitizeMemberFormFilename('DCF001', 'Kamal Perera', ts),
    'DCF_Member_DCF001_Kamal_Perera_2026-11-26.pdf'
  );
  assert.equal(
    sanitizeMemberFormFilename('E010', 'සමන්', ts),
    'DCF_Member_E010_2026-11-26.pdf'
  );

  const csv = buildMembersListCsv(
    [
      {
        mNo: 'DCF001',
        name: 'Kamal "Test" Perera',
        memberType: 'Permanent',
        nic: '901234567V',
        phone: '0771234567',
        dob: '1990-01-01',
        address: 'Colombo 07',
        branchName: 'Colombo Central',
        groupName: 'Group A',
        status: 'Active',
        regDate: '2026-01-15',
      },
    ],
    { filterSummary: 'Branch: Colombo Central', generatedAt: '2026-11-26 10:00' }
  );
  assert.ok(csv.startsWith('\uFEFF"ධම්මික කොස්තා පදනම"'));
  assert.ok(csv.includes('"Members Directory List"'));
  assert.ok(csv.includes('"Filters: Branch: Colombo Central"'));
  assert.ok(csv.includes('"Kamal ""Test"" Perera"'));
});

