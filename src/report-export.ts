export type ReportOrientation = 'portrait' | 'landscape';

export interface PdfSlice {
  sourceY: number;
  sourceHeight: number;
  destHeightMm: number;
}

export interface PdfLayoutPlan {
  pageWidthMm: number;
  pageHeightMm: number;
  contentWidthMm: number;
  contentHeightMm: number;
  marginMm: number;
  slices: PdfSlice[];
}

export interface ReportExportOptions {
  element: HTMLElement;
  orientation: ReportOrientation;
  mainTitle: string;
  subTitle: string;
  summaryText?: string;
  netTotal?: string;
}

export interface PreparedReportPdf {
  file: File;
  blob: Blob;
  filename: string;
  pageCount: number;
}

export interface RowSpanInput {
  maxRowSpan: number;
}

export interface MeasuredRowGroup {
  rowIndices: number[];
  heightPx: number;
}

export type PaginatableSection =
  | {
      kind: 'block';
      sectionIndex: number;
      heightPx: number;
      marginBottomPx: number;
      keepWithNext?: boolean;
    }
  | {
      kind: 'table';
      sectionIndex: number;
      theadHeightPx: number;
      rowGroups: MeasuredRowGroup[];
      marginBottomPx: number;
    };

export type PageRenderItem =
  | {
      kind: 'block';
      sectionIndex: number;
    }
  | {
      kind: 'table';
      sectionIndex: number;
      rowIndices: number[];
      isContinuation: boolean;
    };

export interface PagePlan {
  includeReportHeader: boolean;
  items: PageRenderItem[];
}

export type NativePdfShareStatus = 'shared' | 'cancelled' | 'needs-gesture' | 'unsupported';

export function sanitizeReportFilename(title: string, timestamp = Date.now()): string {
  const datePart = new Date(timestamp).toISOString().slice(0, 10);
  const asciiSlug = (title || '')
    .replace(/[^\w\s-]/g, ' ')
    .replace(/[-_\s]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const base =
    asciiSlug.length === 0
      ? 'DCF_Report'
      : /^\d+$/.test(asciiSlug)
        ? `DCF_Report_${asciiSlug}`
        : `DCF_${asciiSlug}`;
  return `${base}_${datePart}.pdf`;
}

export function sanitizeMemberFormFilename(
  mNo: string,
  name: string,
  timestamp = Date.now()
): string {
  const datePart = new Date(timestamp).toISOString().slice(0, 10);
  const cleanPart = (val: string, maxLen: number) =>
    String(val || '')
      .replace(/[^\w\s-]/g, ' ')
      .replace(/[-_\s]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, maxLen);
  const noSlug = cleanPart(mNo, 20);
  const nameSlug = cleanPart(name, 30);
  const parts = ['DCF_Member', noSlug, nameSlug].filter(Boolean);
  return `${parts.join('_')}_${datePart}.pdf`;
}

export interface MembersListExportItem {
  mNo?: string | null;
  name?: string | null;
  memberType?: string | null;
  nic?: string | null;
  phone?: string | null;
  dob?: string | null;
  address?: string | null;
  branchName?: string | null;
  groupName?: string | null;
  status?: string | null;
  regDate?: string | null;
}

export function buildMembersListCsv(
  members: MembersListExportItem[],
  meta: { filterSummary?: string; generatedAt?: string } = {}
): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines: string[] = [
    esc('ධම්මික කොස්තා පදනම'),
    esc('Members Directory List'),
  ];
  if (meta.filterSummary) {
    lines.push(esc(`Filters: ${meta.filterSummary}`));
  }
  lines.push(esc(`Generated Date: ${meta.generatedAt || new Date().toLocaleString()}`));
  lines.push('');
  lines.push(
    [
      'Member No',
      'Name',
      'Type',
      'NIC',
      'Phone',
      'DOB',
      'Address',
      'Branch',
      'Group',
      'Status',
      'Registered Date',
    ].join(',')
  );
  for (const m of members || []) {
    lines.push(
      [
        esc(m.mNo || '-'),
        esc(m.name || '-'),
        esc(m.memberType || 'Permanent'),
        esc(m.nic || '-'),
        esc(m.phone || '-'),
        esc(m.dob || '-'),
        esc(m.address || '-'),
        esc(m.branchName || '-'),
        esc(m.groupName || '-'),
        esc(m.status || 'Active'),
        esc(m.regDate || '-'),
      ].join(',')
    );
  }
  return `\uFEFF${lines.join('\n')}`;
}

export function normalizeWhatsAppPhone(rawPhone?: string): string {
  if (!rawPhone) return '';
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  // Convert Sri Lankan local mobile numbers (e.g. 0771234567 -> 94771234567)
  if (digits.length === 10 && digits.startsWith('0')) {
    return `94${digits.slice(1)}`;
  }
  return digits;
}

export function buildWhatsAppShareMessage(opts: {
  mainTitle: string;
  subTitle: string;
  summaryText?: string;
  netTotal?: string;
  filename: string;
}): string {
  const lines = [
    `*${opts.mainTitle || 'ධම්මික කොස්තා පදනම'}*`,
    opts.subTitle ? opts.subTitle.trim() : 'Generated Financial Report',
  ];
  if (opts.netTotal && opts.netTotal.trim()) {
    lines.push(`මුළු එකතුව: ${opts.netTotal.trim()}`);
  }
  if (opts.summaryText && opts.summaryText.trim()) {
    lines.push(opts.summaryText.trim());
  }
  lines.push(`PDF: ${opts.filename}`);
  return lines.join('\n');
}

export function buildWhatsAppUrl(message: string, phoneNumber?: string): string {
  const normalizedPhone = normalizeWhatsAppPhone(phoneNumber);
  const encodedText = encodeURIComponent(message);
  if (normalizedPhone) {
    return `https://wa.me/${normalizedPhone}?text=${encodedText}`;
  }
  return `https://wa.me/?text=${encodedText}`;
}

/**
 * Opens WhatsApp directly to a chat or WhatsApp Web WITHOUT injecting an unwanted text-only message.
 */
export function buildWhatsAppDirectChatUrl(phoneNumber?: string): string {
  const normalizedPhone = normalizeWhatsAppPhone(phoneNumber);
  if (normalizedPhone) {
    return `https://wa.me/${normalizedPhone}`;
  }
  return 'https://web.whatsapp.com/';
}

export function computePdfPageSlices(
  canvasWidth: number,
  canvasHeight: number,
  orientation: ReportOrientation,
  marginMm = 8
): PdfLayoutPlan {
  const pageWidthMm = orientation === 'landscape' ? 297 : 210;
  const pageHeightMm = orientation === 'landscape' ? 210 : 297;
  const contentWidthMm = pageWidthMm - marginMm * 2;
  const contentHeightMm = pageHeightMm - marginMm * 2;

  if (canvasWidth <= 0 || canvasHeight <= 0) {
    return {
      pageWidthMm,
      pageHeightMm,
      contentWidthMm,
      contentHeightMm,
      marginMm,
      slices: [],
    };
  }

  const pxPerMm = canvasWidth / contentWidthMm;
  const maxSliceHeightPx = Math.max(1, Math.floor(contentHeightMm * pxPerMm));
  const slices: PdfSlice[] = [];

  let offsetY = 0;
  while (offsetY < canvasHeight) {
    const remaining = canvasHeight - offsetY;
    const sourceHeight = Math.min(maxSliceHeightPx, remaining);
    const destHeightMm = sourceHeight / pxPerMm;
    slices.push({
      sourceY: offsetY,
      sourceHeight,
      destHeightMm,
    });
    offsetY += sourceHeight;
  }

  return {
    pageWidthMm,
    pageHeightMm,
    contentWidthMm,
    contentHeightMm,
    marginMm,
    slices,
  };
}

/**
 * Groups table body rows into atomic unbreakable units so multi-year rowspan blocks
 * (e.g. a member spanning 3 financial years) are never split across PDF pages.
 */
export function groupTableRowsForRowspan(rows: RowSpanInput[]): number[][] {
  const groups: number[][] = [];
  let i = 0;
  while (i < rows.length) {
    const group: number[] = [i];
    let remaining = Math.max(1, Math.floor(rows[i].maxRowSpan || 1)) - 1;
    i += 1;
    while (remaining > 0 && i < rows.length) {
      group.push(i);
      const nextSpan = Math.max(1, Math.floor(rows[i].maxRowSpan || 1)) - 1;
      remaining = Math.max(remaining - 1, nextSpan);
      i += 1;
    }
    groups.push(group);
  }
  return groups;
}

/**
 * Computes exact DOM page breaks across report blocks and tables so:
 * - No table row or multi-year rowspan member block is ever sliced in half
 * - Table headers (<thead>) repeat cleanly on every continued page
 * - Table headers and section banners (keepWithNext) are never orphaned at the bottom of a page
 * - Page 1 never renders blank with only the report heading
 * - Trailing blank pages are never created
 */
export function paginateReportSections(
  sections: PaginatableSection[],
  maxPageHeightPx: number,
  reportHeaderHeightPx: number
): PagePlan[] {
  const safeMaxHeight = Math.max(120, maxPageHeightPx);
  const pages: PagePlan[] = [];

  let currentPage: PagePlan = {
    includeReportHeader: true,
    items: [],
  };
  let usedHeight = Math.max(0, reportHeaderHeightPx);

  const pushCurrentAndStartNext = () => {
    if (currentPage.items.length > 0 || currentPage.includeReportHeader) {
      pages.push(currentPage);
    }
    currentPage = {
      includeReportHeader: false,
      items: [],
    };
    usedHeight = 0;
  };

  // Lookahead helper: computes total height of a keepWithNext chain plus the minimum first slice of the following section
  const computeKeepChainMinHeight = (startIdx: number): number => {
    let total = 0;
    let idx = startIdx;
    while (idx < sections.length) {
      const s = sections[idx];
      if (s.kind === 'block') {
        const h = Math.max(0, s.heightPx);
        if (h > 0) {
          total += h + (s.keepWithNext ? Math.max(0, s.marginBottomPx) : 0);
        }
        if (!s.keepWithNext) {
          break;
        }
        idx += 1;
      } else {
        if (s.rowGroups.length > 0) {
          total += Math.max(0, s.theadHeightPx) + Math.max(0, s.rowGroups[0].heightPx);
        }
        break;
      }
    }
    return total;
  };

  for (let sIdx = 0; sIdx < sections.length; sIdx += 1) {
    const section = sections[sIdx];

    if (section.kind === 'block') {
      const h = Math.max(0, section.heightPx);
      if (h === 0) continue;

      const requiredHeight = section.keepWithNext ? computeKeepChainMinHeight(sIdx) : h;
      const canBreak =
        currentPage.items.length > 0 ||
        (usedHeight > 0 && requiredHeight <= safeMaxHeight);

      if (canBreak && usedHeight > 0 && usedHeight + requiredHeight > safeMaxHeight) {
        pushCurrentAndStartNext();
      }
      currentPage.items.push({
        kind: 'block',
        sectionIndex: section.sectionIndex,
      });
      usedHeight += h + Math.max(0, section.marginBottomPx);
      continue;
    }

    // Table section
    if (section.rowGroups.length === 0) {
      continue;
    }

    const theadH = Math.max(0, section.theadHeightPx);
    const firstGroupH = Math.max(0, section.rowGroups[0].heightPx);
    const minTableStartH = theadH + firstGroupH;

    // Avoid stranding table header at the bottom of a page without its first atomic row group
    // Never push away from Page 1 if no items have been placed yet and the table start exceeds a full page
    const canBreakBeforeTable =
      currentPage.items.length > 0 ||
      (usedHeight > 0 && minTableStartH <= safeMaxHeight);

    if (canBreakBeforeTable && usedHeight > 0 && usedHeight + minTableStartH > safeMaxHeight) {
      pushCurrentAndStartNext();
    }

    let currentFragment: Extract<PageRenderItem, { kind: 'table' }> = {
      kind: 'table',
      sectionIndex: section.sectionIndex,
      rowIndices: [],
      isContinuation: false,
    };
    let fragmentHasStarted = false;

    for (const group of section.rowGroups) {
      const groupH = Math.max(0, group.heightPx);

      if (!fragmentHasStarted) {
        usedHeight += theadH;
        fragmentHasStarted = true;
      }

      if (currentFragment.rowIndices.length > 0 && usedHeight + groupH > safeMaxHeight) {
        // Close current table fragment cleanly on this page and continue on the next page with repeated <thead>
        currentPage.items.push(currentFragment);
        pushCurrentAndStartNext();

        currentFragment = {
          kind: 'table',
          sectionIndex: section.sectionIndex,
          rowIndices: [],
          isContinuation: true,
        };
        usedHeight = theadH;
      }

      currentFragment.rowIndices.push(...group.rowIndices);
      usedHeight += groupH;
    }

    if (currentFragment.rowIndices.length > 0) {
      currentPage.items.push(currentFragment);
      usedHeight += Math.max(0, section.marginBottomPx);
    }
  }

  // Only push the final page if it actually contains content (never append a blank trailing page)
  if (currentPage.items.length > 0 || (pages.length === 0 && currentPage.includeReportHeader)) {
    pages.push(currentPage);
  }

  return pages.filter((p) => p.items.length > 0 || p.includeReportHeader);
}

export function classifyShareError(err: unknown): 'cancelled' | 'needs-gesture' | 'failed' {
  const name =
    err && typeof err === 'object' && 'name' in err
      ? String((err as { name?: unknown }).name || '')
      : '';
  const message =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message || '')
      : '';

  if (name === 'AbortError') {
    return 'cancelled';
  }
  if (name === 'NotAllowedError' || /user gesture|activation|not allowed/i.test(message)) {
    return 'needs-gesture';
  }
  return 'failed';
}

let preloadStarted = false;

export function preloadPdfEngines(): void {
  if (preloadStarted) return;
  preloadStarted = true;
  Promise.all([import('html2canvas'), import('jspdf')]).catch(() => {
    preloadStarted = false;
  });
}

function getElementOuterHeight(el: HTMLElement): { height: number; marginBottom: number } {
  const rect = el.getBoundingClientRect();
  const style = window.getComputedStyle(el);
  const marginTop = parseFloat(style.marginTop) || 0;
  const marginBottom = parseFloat(style.marginBottom) || 0;
  return {
    height: rect.height + marginTop,
    marginBottom,
  };
}

function getRowMaxSpan(row: HTMLTableRowElement): number {
  let maxSpan = 1;
  const cells = Array.from(row.cells);
  for (const cell of cells) {
    const span = cell.rowSpan || parseInt(cell.getAttribute('rowspan') || '1', 10) || 1;
    if (span > maxSpan) maxSpan = span;
  }
  return maxSpan;
}

export async function generateReportPdfBlob(
  sourceElement: HTMLElement,
  orientation: ReportOrientation,
  options?: { tableWrapperSelector?: string }
): Promise<{ blob: Blob; pageCount: number }> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ]);

  const marginMm = 8;
  const pageWidthMm = orientation === 'landscape' ? 297 : 210;
  const pageHeightMm = orientation === 'landscape' ? 210 : 297;
  const contentWidthMm = pageWidthMm - marginMm * 2;
  const contentHeightMm = pageHeightMm - marginMm * 2;

  // Render at crisp A4 logical pixel width matching screen matrix tables
  const contentWidthPx = orientation === 'landscape' ? 1123 : 794;
  const pxPerMm = contentWidthPx / contentWidthMm;
  // Leave a 16px safety buffer so subpixel borders never overflow the bottom margin
  const maxPageHeightPx = Math.floor(contentHeightMm * pxPerMm) - 16;

  const host = document.createElement('div');
  host.id = 'dcf-pdf-render-host';
  host.style.position = 'fixed';
  host.style.left = '-20000px';
  host.style.top = '0';
  host.style.width = `${contentWidthPx}px`;
  host.style.background = '#ffffff';
  host.style.zIndex = '-1';
  host.style.pointerEvents = 'none';

  // 1. Mount an offscreen clone to measure exact rendered heights after uniform number fitting
  const measureRoot = sourceElement.cloneNode(true) as HTMLElement;
  measureRoot.style.width = `${contentWidthPx}px`;
  measureRoot.style.maxWidth = `${contentWidthPx}px`;
  measureRoot.style.margin = '0';
  measureRoot.style.padding = '0';
  measureRoot.style.boxShadow = 'none';
  measureRoot.style.borderRadius = '0';
  measureRoot.style.background = '#ffffff';
  measureRoot.style.animation = 'none';
  measureRoot.style.transform = 'none';

  // Remove any min-width constraints on non-matrix tables (e.g. expense tables with min-w-[750px])
  measureRoot.querySelectorAll('table').forEach((tbl) => {
    tbl.style.minWidth = '0';
    tbl.style.width = '100%';
  });

  // Force desktop 2-column form grids inside PDF export even when triggered on small mobile viewports
  measureRoot.querySelectorAll('.info-grid').forEach((el) => {
    const hEl = el as HTMLElement;
    hEl.style.display = 'grid';
    hEl.style.gridTemplateColumns = '140px 10px 1fr';
  });
  measureRoot.querySelectorAll('.info-grid-short').forEach((el) => {
    const hEl = el as HTMLElement;
    hEl.style.display = 'grid';
    hEl.style.gridTemplateColumns = '85px 10px 1fr';
  });
  measureRoot.querySelectorAll('.grid').forEach((el) => {
    const hEl = el as HTMLElement;
    if (hEl.classList.contains('sm:grid-cols-2') || hEl.classList.contains('grid-cols-2')) {
      hEl.style.display = 'grid';
      hEl.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
    }
  });

  // Hide print-only spacer rows if present inside sourceElement
  measureRoot.querySelectorAll('.print-margin-thead, .print-margin-tfoot').forEach((el) => {
    (el as HTMLElement).style.display = 'none';
  });

  host.appendChild(measureRoot);
  document.body.appendChild(host);

  try {
    const fitFn = (window as unknown as { fitTableNumbers?: (el: HTMLElement) => void })
      .fitTableNumbers;
    if (typeof fitFn === 'function') {
      fitFn(measureRoot);
    }

    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const headingEl = measureRoot.querySelector('.print-heading') as HTMLElement | null;
    const metaEl = measureRoot.querySelector('.print-meta-row') as HTMLElement | null;
    const wrapperSel = options?.tableWrapperSelector || '#preview-table-wrapper';
    const tableWrapper = measureRoot.querySelector(wrapperSel) as HTMLElement | null;
    const resolvedFontFamily = window.getComputedStyle(measureRoot).fontFamily;

    // Standalone single/fixed document fallback (e.g. Member Application Form #member-form-print-area)
    if (!tableWrapper) {
      measureRoot.style.padding = '24px 32px';
      measureRoot.style.border = 'none';
      const standaloneCanvas = await html2canvas(measureRoot, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        windowWidth: contentWidthPx,
        onclone: (clonedDoc) => {
          const clonedHost = clonedDoc.getElementById('dcf-pdf-render-host');
          if (clonedHost && clonedDoc.body) {
            Array.from(clonedDoc.body.children).forEach((child) => {
              if (child !== clonedHost) child.remove();
            });
            clonedHost.style.left = '0';
            clonedHost.style.position = 'static';
          }
        },
      });
      const pdf = new jsPDF({ orientation, unit: 'mm', format: 'a4', compress: true });
      const rawHeightMm = (standaloneCanvas.height / standaloneCanvas.width) * contentWidthMm;
      if (rawHeightMm <= contentHeightMm * 1.15) {
        let drawW = contentWidthMm;
        let drawH = rawHeightMm;
        if (drawH > contentHeightMm) {
          const ratio = contentHeightMm / drawH;
          drawH = contentHeightMm;
          drawW = contentWidthMm * ratio;
        }
        const drawX = marginMm + (contentWidthMm - drawW) / 2;
        pdf.addImage(standaloneCanvas.toDataURL('image/jpeg', 0.95), 'JPEG', drawX, marginMm, drawW, drawH, undefined, 'FAST');
        return { blob: pdf.output('blob'), pageCount: 1 };
      }
      const layout = computePdfPageSlices(standaloneCanvas.width, standaloneCanvas.height, orientation, marginMm);
      const scratch = document.createElement('canvas');
      const sctx = scratch.getContext('2d');
      layout.slices.forEach((slice, sIdx) => {
        if (sIdx > 0) pdf.addPage('a4', orientation);
        scratch.width = standaloneCanvas.width;
        scratch.height = slice.sourceHeight;
        if (sctx) {
          sctx.fillStyle = '#ffffff';
          sctx.fillRect(0, 0, scratch.width, scratch.height);
          sctx.drawImage(standaloneCanvas, 0, slice.sourceY, standaloneCanvas.width, slice.sourceHeight, 0, 0, scratch.width, slice.sourceHeight);
        }
        pdf.addImage(scratch.toDataURL('image/jpeg', 0.95), 'JPEG', marginMm, marginMm, contentWidthMm, slice.destHeightMm, undefined, 'FAST');
      });
      return { blob: pdf.output('blob'), pageCount: Math.max(1, layout.slices.length) };
    }

    let headerHeightPx = 0;
    if (headingEl) {
      const m = getElementOuterHeight(headingEl);
      headerHeightPx += m.height + m.marginBottom;
    }
    if (metaEl) {
      const m = getElementOuterHeight(metaEl);
      headerHeightPx += m.height + m.marginBottom;
    }

    interface CollectedNode {
      el: HTMLElement;
      keepWithNext: boolean;
    }

    const collectPaginatableNodes = (container: HTMLElement): CollectedNode[] => {
      const result: CollectedNode[] = [];
      const rawChildren = Array.from(container.children).filter(
        (node): node is HTMLElement => node instanceof HTMLElement
      );

      rawChildren.forEach((el, idx) => {
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return;
        const rect = el.getBoundingClientRect();
        if (rect.height <= 0.5 && rect.width <= 0.5) return;

        if (el.tagName === 'TABLE') {
          result.push({ el, keepWithNext: false });
          return;
        }

        if (el.querySelector('table')) {
          const nested = collectPaginatableNodes(el);
          result.push(...nested);
          return;
        }

        const nextSibling = rawChildren.slice(idx + 1).find((sib) => {
          const s = window.getComputedStyle(sib);
          return s.display !== 'none' && s.visibility !== 'hidden';
        });
        const looksLikeHeading =
          el.dataset.keepWithNext === 'true' ||
          (rect.height <= 120 &&
            nextSibling !== undefined &&
            (nextSibling.tagName === 'TABLE' ||
              Boolean(nextSibling.querySelector('table')) ||
              nextSibling.dataset.keepWithNext === 'true'));

        result.push({ el, keepWithNext: looksLikeHeading });
      });

      return result;
    };

    const collectedNodes = tableWrapper ? collectPaginatableNodes(tableWrapper) : [];
    const childElements: HTMLElement[] = collectedNodes.map((n) => n.el);

    const sections: PaginatableSection[] = [];

    collectedNodes.forEach((node, sectionIndex) => {
      const el = node.el;
      const isDataTable =
        el.tagName === 'TABLE' &&
        !el.classList.contains('grand-total-box') &&
        Boolean(el.querySelector('tbody'));

      if (!isDataTable) {
        const metrics = getElementOuterHeight(el);
        sections.push({
          kind: 'block',
          sectionIndex,
          heightPx: metrics.height,
          marginBottomPx: Math.min(metrics.marginBottom, 18),
          keepWithNext: node.keepWithNext,
        });
        return;
      }

      const tableEl = el as HTMLTableElement;
      const thead = tableEl.tHead;
      const tbody = tableEl.tBodies[0];
      const rows = tbody ? Array.from(tbody.rows) : [];

      if (rows.length === 0) {
        return;
      }

      const theadHeightPx = thead ? thead.getBoundingClientRect().height + 4 : 4;
      const rowSpans: RowSpanInput[] = rows.map((tr) => ({
        maxRowSpan: getRowMaxSpan(tr),
      }));
      const groupedIndices = groupTableRowsForRowspan(rowSpans);
      const rowGroups: MeasuredRowGroup[] = groupedIndices.map((indices) => {
        const heightPx = indices.reduce((sum, idx) => {
          const r = rows[idx];
          return sum + (r ? r.getBoundingClientRect().height : 0);
        }, 0);
        return { rowIndices: indices, heightPx };
      });

      const computed = window.getComputedStyle(tableEl);
      const marginBottomPx = Math.min(parseFloat(computed.marginBottom) || 14, 18);

      sections.push({
        kind: 'table',
        sectionIndex,
        theadHeightPx,
        rowGroups,
        marginBottomPx,
      });
    });

    const pagePlans = paginateReportSections(sections, maxPageHeightPx, headerHeightPx);

    // 2. Build paginated A4 page containers in memory, then remove measureRoot before rendering
    const buildPageContainer = (plan: PagePlan): HTMLDivElement => {
      const pageContainer = document.createElement('div');
      pageContainer.className = 'dcf-pdf-page';
      pageContainer.style.width = `${contentWidthPx}px`;
      pageContainer.style.background = '#ffffff';
      pageContainer.style.padding = '0';
      pageContainer.style.margin = '0';
      pageContainer.style.boxSizing = 'border-box';

      if (plan.includeReportHeader) {
        if (headingEl) {
          pageContainer.appendChild(headingEl.cloneNode(true));
        }
        if (metaEl) {
          pageContainer.appendChild(metaEl.cloneNode(true));
        }
      }

      plan.items.forEach((item, itemIdx) => {
        const isLastOnPage = itemIdx === plan.items.length - 1;
        const sourceChild = childElements[item.sectionIndex];
        if (!sourceChild) return;

        if (item.kind === 'block') {
          const clonedBlock = sourceChild.cloneNode(true) as HTMLElement;
          if (itemIdx === 0 && !plan.includeReportHeader) {
            clonedBlock.style.marginTop = '0';
          }
          if (isLastOnPage) {
            clonedBlock.style.marginBottom = '0';
          }
          pageContainer.appendChild(clonedBlock);
          return;
        }

        // Build clean table fragment with cloned <colgroup> and <thead>
        const origTable = sourceChild as HTMLTableElement;
        const fragTable = origTable.cloneNode(false) as HTMLTableElement;
        fragTable.style.width = '100%';
        fragTable.style.minWidth = '0';
        fragTable.style.marginTop = itemIdx === 0 && !plan.includeReportHeader ? '0' : '';
        fragTable.style.marginBottom = isLastOnPage ? '0' : '14px';

        const colgroup = origTable.querySelector('colgroup');
        if (colgroup) {
          fragTable.appendChild(colgroup.cloneNode(true));
        }
        if (origTable.tHead) {
          const clonedHead = origTable.tHead.cloneNode(true) as HTMLTableSectionElement;
          clonedHead.classList.remove('sticky', 'top-0', 'shadow-sm');
          fragTable.appendChild(clonedHead);
        }

        const origTbody = origTable.tBodies[0];
        const fragTbody = document.createElement('tbody');
        if (origTbody) {
          fragTbody.className = origTbody.className;
          const origRows = Array.from(origTbody.rows);
          for (const rIdx of item.rowIndices) {
            if (origRows[rIdx]) {
              fragTbody.appendChild(origRows[rIdx].cloneNode(true));
            }
          }
        }
        fragTable.appendChild(fragTbody);
        pageContainer.appendChild(fragTable);
      });

      return pageContainer;
    };

    const allPageContainers = pagePlans.map((plan) => buildPageContainer(plan));

    // Remove measurement DOM before calling html2canvas so the document clone stays ultra-light
    host.removeChild(measureRoot);

    const pdf = new jsPDF({
      orientation,
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pageStage = document.createElement('div');
    pageStage.style.width = `${contentWidthPx}px`;
    pageStage.style.background = '#ffffff';
    pageStage.style.color = '#111827';
    pageStage.style.fontFamily = resolvedFontFamily;
    pageStage.style.display = 'flex';
    pageStage.style.flexDirection = 'column';
    pageStage.style.gap = '24px';
    host.appendChild(pageStage);

    const scratchCanvas = document.createElement('canvas');
    const scratchCtx = scratchCanvas.getContext('2d');

    // Render in batches of 4 paginated pages so html2canvas runs once for typical reports while staying safe on mobile GPU limits
    const BATCH_SIZE = 4;
    let renderedPages = 0;

    for (let start = 0; start < allPageContainers.length; start += BATCH_SIZE) {
      const batch = allPageContainers.slice(start, start + BATCH_SIZE);
      pageStage.innerHTML = '';
      batch.forEach((pEl) => pageStage.appendChild(pEl));

      const stageRect = pageStage.getBoundingClientRect();
      const pageBounds = batch.map((pEl) => {
        const r = pEl.getBoundingClientRect();
        return {
          top: Math.max(0, r.top - stageRect.top),
          height: r.height,
        };
      });

      const batchCanvas = await html2canvas(pageStage, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        windowWidth: contentWidthPx,
        onclone: (clonedDoc) => {
          // Prune unrelated app DOM nodes in html2canvas clone for 5x faster multi-page rendering
          const clonedHost = clonedDoc.getElementById('dcf-pdf-render-host');
          if (clonedHost && clonedDoc.body) {
            Array.from(clonedDoc.body.children).forEach((child) => {
              if (child !== clonedHost) {
                child.remove();
              }
            });
            clonedHost.style.left = '0';
            clonedHost.style.position = 'static';
          }
        },
      });

      if (batchCanvas.width <= 0 || batchCanvas.height <= 0 || stageRect.height <= 0) {
        continue;
      }

      const scaleY = batchCanvas.height / stageRect.height;

      for (const bounds of pageBounds) {
        const sy = Math.max(0, Math.floor(bounds.top * scaleY));
        const sh = Math.min(batchCanvas.height - sy, Math.ceil(bounds.height * scaleY));
        if (sh <= 2) continue;

        const rawHeightMm = (sh / batchCanvas.width) * contentWidthMm;

        // If a single rendered page slightly exceeds A4 height (<= 6%), gently scale to fit;
        // if it significantly exceeds A4 height, slice cleanly across full-width A4 pages so it NEVER shrinks into a thin needle.
        if (rawHeightMm > contentHeightMm * 1.06) {
          const sliceLayout = computePdfPageSlices(batchCanvas.width, sh, orientation, marginMm);
          for (const slice of sliceLayout.slices) {
            if (renderedPages > 0) {
              pdf.addPage('a4', orientation);
            }
            scratchCanvas.width = batchCanvas.width;
            scratchCanvas.height = slice.sourceHeight;
            if (scratchCtx) {
              scratchCtx.fillStyle = '#ffffff';
              scratchCtx.fillRect(0, 0, scratchCanvas.width, scratchCanvas.height);
              scratchCtx.drawImage(
                batchCanvas,
                0,
                sy + slice.sourceY,
                batchCanvas.width,
                slice.sourceHeight,
                0,
                0,
                batchCanvas.width,
                slice.sourceHeight
              );
            }
            const imgData = scratchCanvas.toDataURL('image/jpeg', 0.95);
            pdf.addImage(
              imgData,
              'JPEG',
              marginMm,
              marginMm,
              contentWidthMm,
              slice.destHeightMm,
              undefined,
              'FAST'
            );
            renderedPages += 1;
          }
          continue;
        }

        if (renderedPages > 0) {
          pdf.addPage('a4', orientation);
        }

        scratchCanvas.width = batchCanvas.width;
        scratchCanvas.height = sh;
        if (scratchCtx) {
          scratchCtx.fillStyle = '#ffffff';
          scratchCtx.fillRect(0, 0, scratchCanvas.width, scratchCanvas.height);
          scratchCtx.drawImage(
            batchCanvas,
            0,
            sy,
            batchCanvas.width,
            sh,
            0,
            0,
            batchCanvas.width,
            sh
          );
        }

        let drawWidthMm = contentWidthMm;
        let drawHeightMm = rawHeightMm;
        if (drawHeightMm > contentHeightMm) {
          const shrinkRatio = contentHeightMm / drawHeightMm;
          drawHeightMm = contentHeightMm;
          drawWidthMm = contentWidthMm * shrinkRatio;
        }

        const drawX = marginMm + (contentWidthMm - drawWidthMm) / 2;
        const imgData = scratchCanvas.toDataURL('image/jpeg', 0.95);
        pdf.addImage(
          imgData,
          'JPEG',
          drawX,
          marginMm,
          drawWidthMm,
          drawHeightMm,
          undefined,
          'FAST'
        );
        renderedPages += 1;
      }
    }

    const blob = pdf.output('blob');
    return { blob, pageCount: Math.max(1, renderedPages) };
  } finally {
    document.body.removeChild(host);
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function prepareReportPdfFile(
  options: ReportExportOptions
): Promise<PreparedReportPdf> {
  const filename = sanitizeReportFilename(options.subTitle || options.mainTitle);
  const { blob, pageCount } = await generateReportPdfBlob(options.element, options.orientation);
  const file = new File([blob], filename, { type: 'application/pdf' });
  return { file, blob, filename, pageCount };
}

export function canNativeSharePdfFile(file: File): boolean {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.share !== 'function' ||
    typeof navigator.canShare !== 'function'
  ) {
    return false;
  }
  try {
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/**
 * Shares ONLY the PDF File via Web Share API Level 2 (no text-only body),
 * returning 'needs-gesture' when async PDF generation expired mobile Chrome's
 * transient user activation so the UI can offer a 1-tap instant share button.
 */
export async function tryNativeSharePdfFile(file: File): Promise<NativePdfShareStatus> {
  if (!canNativeSharePdfFile(file)) {
    return 'unsupported';
  }
  try {
    await navigator.share({
      files: [file],
    });
    return 'shared';
  } catch (err) {
    const kind = classifyShareError(err);
    if (kind === 'cancelled') return 'cancelled';
    if (kind === 'needs-gesture') return 'needs-gesture';
    return 'unsupported';
  }
}

export async function downloadReportPdf(
  options: ReportExportOptions,
  prepared?: PreparedReportPdf
): Promise<{
  filename: string;
  pageCount: number;
  prepared: PreparedReportPdf;
}> {
  const ready = prepared ?? (await prepareReportPdfFile(options));
  triggerBlobDownload(ready.blob, ready.filename);
  return { filename: ready.filename, pageCount: ready.pageCount, prepared: ready };
}

export interface WhatsAppShareResult {
  method: 'native-share' | 'needs-gesture' | 'download-fallback';
  filename: string;
  pageCount: number;
  file: File;
  blob: Blob;
  whatsappUrl: string;
  cancelled?: boolean;
}

export async function shareReportPdfToWhatsApp(
  options: ReportExportOptions,
  prepared?: PreparedReportPdf
): Promise<WhatsAppShareResult> {
  const ready = prepared ?? (await prepareReportPdfFile(options));
  const status = await tryNativeSharePdfFile(ready.file);

  if (status === 'shared' || status === 'cancelled') {
    return {
      method: 'native-share',
      filename: ready.filename,
      pageCount: ready.pageCount,
      file: ready.file,
      blob: ready.blob,
      whatsappUrl: buildWhatsAppDirectChatUrl(),
      cancelled: status === 'cancelled',
    };
  }

  if (status === 'needs-gesture') {
    // Do NOT download or fall back to text-only WhatsApp; caller shows instant 1-tap Share PDF button
    return {
      method: 'needs-gesture',
      filename: ready.filename,
      pageCount: ready.pageCount,
      file: ready.file,
      blob: ready.blob,
      whatsappUrl: buildWhatsAppDirectChatUrl(),
    };
  }

  // True desktop fallback (browser lacks Web Share Level 2 file sharing)
  triggerBlobDownload(ready.blob, ready.filename);
  return {
    method: 'download-fallback',
    filename: ready.filename,
    pageCount: ready.pageCount,
    file: ready.file,
    blob: ready.blob,
    whatsappUrl: buildWhatsAppDirectChatUrl(),
  };
}

export async function generateDocumentPdfBlob(params: {
  element: HTMLElement;
  orientation?: ReportOrientation;
  tableWrapperSelector?: string;
}): Promise<{ blob: Blob; pageCount: number }> {
  return generateReportPdfBlob(params.element, params.orientation || 'portrait', {
    tableWrapperSelector: params.tableWrapperSelector,
  });
}

export async function downloadDocumentPdf(params: {
  element: HTMLElement;
  filename: string;
  orientation?: ReportOrientation;
  tableWrapperSelector?: string;
}): Promise<{ filename: string; pageCount: number; blob: Blob }> {
  const { blob, pageCount } = await generateDocumentPdfBlob({
    element: params.element,
    orientation: params.orientation || 'portrait',
    tableWrapperSelector: params.tableWrapperSelector,
  });
  triggerBlobDownload(blob, params.filename);
  return { filename: params.filename, pageCount, blob };
}

