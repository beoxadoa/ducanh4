import {
  AlignmentType,
  BorderStyle,
  Document,
  Header,
  Packer,
  PageNumber,
  PageOrientation,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  UnderlineType,
  VerticalAlign,
  WidthType,
  convertMillimetersToTwip,
} from 'docx';
import { saveAs } from 'file-saver';
import {
  ActivityLog,
  AppSettings,
  DEFAULT_MANAGEMENT_CATEGORIES,
  LOG_TYPE_LABELS,
  ManagementCategoryOption,
  Officer,
  PRESENCE_LABELS,
  RESIDENCE_LABELS,
  RISK_LABELS,
  SECTOR_STATUS_LABELS,
  Sector,
  Subject,
  resolveManagementCategoryLabel,
} from '../types';
import { escapePrintHtml } from './printA4';
import { recordAuditEvent } from './activityAuditService';
import {
  ReportContentSettings,
  formatCurrentReportDateText,
  normalizeReportSettings,
  readCachedReportSettings,
} from './reportSettings';

export type A4Orientation = 'portrait' | 'landscape';

export type SubjectListColumnKey =
  | 'stt'
  | 'fullName'
  | 'birthYear'
  | 'cccd'
  | 'address'
  | 'categoryRisk'
  | 'presenceResidence'
  | 'sectorOfficer'
  | 'phone'
  | 'notes';

export interface ReportColumnDef {
  key: SubjectListColumnKey;
  label: string;
  defaultVisible: boolean;
}

export const SUBJECT_PRINT_COLUMNS: ReportColumnDef[] = [
  { key: 'stt', label: 'STT', defaultVisible: true },
  { key: 'fullName', label: 'Họ và tên & Mã HS', defaultVisible: true },
  { key: 'birthYear', label: 'Ngày / Năm sinh', defaultVisible: true },
  { key: 'cccd', label: 'Số CCCD', defaultVisible: true },
  { key: 'address', label: 'Nơi ĐKHKTT / Nơi ở', defaultVisible: true },
  { key: 'categoryRisk', label: 'Diện / Nguy cơ', defaultVisible: true },
  { key: 'presenceResidence', label: 'Hiện diện / Cư trú', defaultVisible: true },
  { key: 'sectorOfficer', label: 'Tổ / CSKV', defaultVisible: true },
  { key: 'phone', label: 'Số điện thoại', defaultVisible: false },
  { key: 'notes', label: 'Ghi chú', defaultVisible: false },
];

export const DEFAULT_VISIBLE_COLUMNS: SubjectListColumnKey[] = SUBJECT_PRINT_COLUMNS.filter(
  (c) => c.defaultVisible
).map((c) => c.key);

export interface ReportMarginsMm {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ReportSummarySectorRow {
  stt: number;
  sectorName: string;
  officerName: string;
  householdsCount: number;
  subjectsCount: number;
  highRiskCount: number;
  securityStatus: string;
}

export interface ReportSummaryCountRow {
  stt: number;
  label: string;
  count: number;
}

export interface ReportListCellValue {
  primary: string;
  secondary?: string;
  align: 'left' | 'center' | 'right';
  boldPrimary?: boolean;
  monoSecondary?: boolean;
}

export interface ReportListRow {
  id: string;
  cells: Record<SubjectListColumnKey, ReportListCellValue>;
}

export interface ReportDocumentData {
  mode: 'summary' | 'by_category';
  orientation: A4Orientation;
  pageSizeMm: { width: number; height: number };
  marginsMm: ReportMarginsMm;
  header: {
    parentAgency: string;
    issuingAgency: string;
    docNumber: string;
    nationTitle: string;
    nationMotto: string;
    placeAndDate: string;
  };
  docType: string;
  docAbstract: string;
  docSubtitle: string;
  summary: {
    totalSubjects: number;
    highRiskCount: number;
    absentCount: number;
    totalLogs: number;
    sectorRows: ReportSummarySectorRow[];
    categoryRows: ReportSummaryCountRow[];
    residenceAndLogRows: ReportSummaryCountRow[];
  };
  list: {
    categoryTitle: string;
    totalCount: number;
    columns: ReportColumnDef[];
    rows: ReportListRow[];
  };
  signatures: {
    leftTitle: string;
    leftNote: string;
    rightTitle: string;
    rightNote: string;
    rightSignerName?: string;
  };
  fileBaseName: string;
}

export function getNd30MarginsMm(orientation: A4Orientation): ReportMarginsMm {
  if (orientation === 'landscape') {
    return { top: 20, right: 20, bottom: 20, left: 25 };
  }
  return { top: 20, right: 15, bottom: 20, left: 30 };
}

export function getNd30PageSizeMm(orientation: A4Orientation): { width: number; height: number } {
  return orientation === 'landscape'
    ? { width: 297, height: 210 }
    : { width: 210, height: 297 };
}

function toSafeAsciiSlug(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
}

export interface BuildReportDataParams {
  mode: 'summary' | 'by_category';
  orientation: A4Orientation;
  categoryTitle: string;
  categorySlug: string;
  activeColumns: ReportColumnDef[];
  filteredSubjects: Subject[];
  subjects: Subject[];
  sectors: Sector[];
  officers: Officer[];
  logs: ActivityLog[];
  settings: AppSettings;
  reportSettings?: Partial<ReportContentSettings>;
  date?: Date;
}

export function buildReportDocumentData({
  mode,
  orientation,
  categoryTitle,
  categorySlug,
  activeColumns,
  filteredSubjects,
  subjects,
  sectors,
  officers,
  logs,
  settings,
  reportSettings,
  date = new Date(),
}: BuildReportDataParams): ReportDocumentData {
  const dateStamp = date.toISOString().slice(0, 10);

  const unitLabel = (settings.unitName || 'CÔNG AN PHƯỜNG').trim();
  const wardLabel = (settings.wardName || 'Địa bàn cơ sở').trim();
  const resolvedReport = reportSettings
    ? normalizeReportSettings(reportSettings)
    : readCachedReportSettings().settings;

  const parentAgency = (resolvedReport.coQuanChuQuan || unitLabel).trim().toUpperCase();
  const issuingAgency = (resolvedReport.donViThucHien || 'TỔ CẢNH SÁT KHU VỰC').trim().toUpperCase();
  const rawDocNumber = resolvedReport.soBaoCao.trim();
  const docNumber = rawDocNumber
    ? /^số\s*:/i.test(rawDocNumber)
      ? rawDocNumber
      : `Số: ${rawDocNumber}`
    : mode === 'summary'
      ? 'Số: .../BC-CSKV'
      : 'Số: .../DS-CSKV';
  const nationTitle = (resolvedReport.quocHieu || 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM')
    .trim()
    .toUpperCase();
  const nationMotto = (resolvedReport.tieuNgu || 'Độc lập - Tự do - Hạnh phúc').trim();
  const placeLabel = (resolvedReport.diaDanh || wardLabel).trim();
  const dateText = resolvedReport.autoDate
    ? formatCurrentReportDateText(date)
    : resolvedReport.customDateText.trim() || formatCurrentReportDateText(date);
  const rightTitle = (resolvedReport.chucDanhNguoiKy || 'TRƯỞNG CÔNG AN PHƯỜNG')
    .trim()
    .toUpperCase();
  const rightSignerName = resolvedReport.hoTenNguoiKy.trim();

  const sectorRows: ReportSummarySectorRow[] = sectors.map((sec, index) => {
    const off = officers.find((o) => o.id === sec.officerId);
    const secSubs = subjects.filter((s) => s.sectorId === sec.id);
    const high = secSubs.filter((s) => s.riskLevel === 'CAO').length;
    return {
      stt: index + 1,
      sectorName: sec.name,
      officerName: off ? `${off.rank} ${off.fullName}` : 'Chưa phân công',
      householdsCount: sec.householdsCount,
      subjectsCount: secSubs.length,
      highRiskCount: high,
      securityStatus: SECTOR_STATUS_LABELS[sec.securityStatus],
    };
  });

  const baseCategories =
    settings.managementCategories ?? DEFAULT_MANAGEMENT_CATEGORIES;
  const catMap = new Map<string, ManagementCategoryOption>(
    baseCategories.map((c) => [c.key, c])
  );
  subjects.forEach((s) => {
    if (s.category && !catMap.has(s.category)) {
      catMap.set(s.category, {
        key: s.category,
        label: resolveManagementCategoryLabel(s.category, baseCategories),
      });
    }
  });
  const categoryRows: ReportSummaryCountRow[] = Array.from(catMap.values()).map(
    (opt, index) => ({
      stt: index + 1,
      label: opt.label,
      count: subjects.filter((s) => s.category === opt.key).length,
    })
  );

  const residenceEntries = Object.entries(RESIDENCE_LABELS).map(([key, label]) => ({
    label,
    count: subjects.filter((s) => s.residenceStatus === key).length,
  }));
  const logEntries = Object.entries(LOG_TYPE_LABELS).map(([key, label]) => ({
    label: `Nhật ký: ${label}`,
    count: logs.filter((l) => l.type === key).length,
  }));
  const residenceAndLogRows: ReportSummaryCountRow[] = [
    ...residenceEntries,
    ...logEntries,
  ].map((item, index) => ({
    stt: index + 1,
    label: item.label,
    count: item.count,
  }));

  const listRows: ReportListRow[] = filteredSubjects.map((sub, idx) => {
    const sec = sectors.find((s) => s.id === sub.sectorId);
    const off = officers.find((o) => o.id === sub.officerId);
    const catText = resolveManagementCategoryLabel(
      sub.category,
      settings.managementCategories,
      sub.customCategory,
      false
    );

    return {
      id: sub.id,
      cells: {
        stt: {
          primary: String(idx + 1),
          align: 'center',
        },
        fullName: {
          primary: sub.fullName || '—',
          secondary: sub.fileCode || undefined,
          align: 'left',
          boldPrimary: true,
          monoSecondary: true,
        },
        birthYear: {
          primary: String(sub.birthDate || sub.birthYear || '—'),
          align: 'center',
        },
        cccd: {
          primary: sub.cccd || '—',
          align: 'center',
        },
        address: {
          primary: `ĐKHKTT: ${sub.permanentAddress || '—'}`,
          secondary: `Hiện tại: ${sub.currentAddress || '—'}`,
          align: 'left',
        },
        categoryRisk: {
          primary: catText,
          secondary: RISK_LABELS[sub.riskLevel],
          align: 'left',
        },
        presenceResidence: {
          primary: PRESENCE_LABELS[sub.presenceStatus || 'CO_MAT'],
          secondary: RESIDENCE_LABELS[sub.residenceStatus],
          align: 'left',
          boldPrimary: true,
        },
        sectorOfficer: {
          primary: sec?.name || '—',
          secondary: off ? `${off.rank} ${off.fullName}` : '—',
          align: 'left',
        },
        phone: {
          primary: sub.phone || '—',
          align: 'center',
        },
        notes: {
          primary: sub.notes || '—',
          align: 'left',
        },
      },
    };
  });

  const safeSlug = toSafeAsciiSlug(categorySlug || 'dien_quan_ly');
  const fileBaseName =
    mode === 'summary'
      ? `Bao_cao_tong_hop_dia_ban_${dateStamp}`
      : `Danh_sach_doi_tuong_${safeSlug}_${dateStamp}`;

  return {
    mode,
    orientation,
    pageSizeMm: getNd30PageSizeMm(orientation),
    marginsMm: getNd30MarginsMm(orientation),
    header: {
      parentAgency,
      issuingAgency,
      docNumber,
      nationTitle,
      nationMotto,
      placeAndDate: `${placeLabel}, ${dateText}`,
    },
    docType: 'BÁO CÁO',
    docAbstract:
      mode === 'summary'
        ? 'Tổng hợp tình hình đối tượng và địa bàn'
        : `Danh sách đối tượng thuộc diện: ${categoryTitle}`,
    docSubtitle:
      mode === 'summary'
        ? 'Số liệu trích xuất trực tiếp từ cơ sở dữ liệu nội bộ tại đơn vị'
        : `Tổng số hồ sơ thuộc danh sách: ${filteredSubjects.length} đối tượng`,
    summary: {
      totalSubjects: subjects.length,
      highRiskCount: subjects.filter((s) => s.riskLevel === 'CAO').length,
      absentCount: subjects.filter((s) => (s.presenceStatus || 'CO_MAT') === 'VANG_MAT').length,
      totalLogs: logs.length,
      sectorRows,
      categoryRows,
      residenceAndLogRows,
    },
    list: {
      categoryTitle,
      totalCount: filteredSubjects.length,
      columns: activeColumns,
      rows: listRows,
    },
    signatures: {
      leftTitle: 'NGƯỜI LẬP BÁO CÁO',
      leftNote: '(Ký, ghi rõ họ tên)',
      rightTitle,
      rightNote: '(Ký tên, đóng dấu)',
      rightSignerName,
    },
    fileBaseName,
  };
}

export function buildReportA4Html(
  reportData: ReportDocumentData,
  { showToolbar, autoPrint = false }: { showToolbar: boolean; autoPrint?: boolean }
): string {
  const { marginsMm, pageSizeMm, orientation, header, docType, docAbstract, docSubtitle } =
    reportData;
  const pageMarginCss = `${marginsMm.top}mm ${marginsMm.right}mm ${marginsMm.bottom}mm ${marginsMm.left}mm`;

  const headerHtml = `
    <table class="nd30-header-table" role="presentation">
      <tbody>
        <tr>
          <td class="nd30-agency-cell">
            <div class="nd30-parent-agency">${escapePrintHtml(header.parentAgency)}</div>
            <div class="nd30-issuing-agency">${escapePrintHtml(header.issuingAgency)}</div>
            <div class="nd30-agency-rule"></div>
          </td>
          <td class="nd30-nation-cell">
            <div class="nd30-nation-title">${escapePrintHtml(header.nationTitle)}</div>
            <div class="nd30-nation-motto"><span>${escapePrintHtml(header.nationMotto)}</span></div>
          </td>
        </tr>
        <tr>
          <td class="nd30-ref-cell">${escapePrintHtml(header.docNumber)}</td>
          <td class="nd30-date-cell">${escapePrintHtml(header.placeAndDate)}</td>
        </tr>
      </tbody>
    </table>
  `;

  let bodyHtml = '';

  if (reportData.mode === 'summary') {
    const { totalSubjects, highRiskCount, absentCount, totalLogs, sectorRows, categoryRows, residenceAndLogRows } =
      reportData.summary;

    const sectorRowsHtml =
      sectorRows.length === 0
        ? `<tr><td colspan="7" class="center empty-row">Chưa có dữ liệu tổ dân phố.</td></tr>`
        : sectorRows
            .map(
              (row) => `
          <tr>
            <td class="center num">${row.stt}</td>
            <td><strong>${escapePrintHtml(row.sectorName)}</strong></td>
            <td>${escapePrintHtml(row.officerName)}</td>
            <td class="right num">${row.householdsCount}</td>
            <td class="right num">${row.subjectsCount}</td>
            <td class="right num">${row.highRiskCount}</td>
            <td>${escapePrintHtml(row.securityStatus)}</td>
          </tr>
        `
            )
            .join('');

    const categoryRowsHtml = categoryRows
      .map(
        (row) => `
        <tr>
          <td class="center num" style="width: 38pt;">${row.stt}</td>
          <td>${escapePrintHtml(row.label)}</td>
          <td class="right num" style="width: 60pt;"><strong>${row.count}</strong></td>
        </tr>
      `
      )
      .join('');

    const residenceRowsHtml = residenceAndLogRows
      .map(
        (row) => `
        <tr>
          <td class="center num" style="width: 38pt;">${row.stt}</td>
          <td>${escapePrintHtml(row.label)}</td>
          <td class="right num" style="width: 60pt;"><strong>${row.count}</strong></td>
        </tr>
      `
      )
      .join('');

    bodyHtml = `
      <div class="nd30-title-wrap">
        <div class="nd30-doc-type">${escapePrintHtml(docType)}</div>
        <div class="nd30-doc-abstract">${escapePrintHtml(docAbstract)}</div>
        <div class="nd30-doc-subtitle">${escapePrintHtml(docSubtitle)}</div>
      </div>

      <table class="nd30-kpi-table">
        <thead>
          <tr>
            <th>Tổng đối tượng</th>
            <th>Nguy cơ cao</th>
            <th>Đang vắng mặt</th>
            <th>Tổng nhật ký</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="center num kpi-num">${totalSubjects}</td>
            <td class="center num kpi-num">${highRiskCount}</td>
            <td class="center num kpi-num">${absentCount}</td>
            <td class="center num kpi-num">${totalLogs}</td>
          </tr>
        </tbody>
      </table>

      <h3>I. Thống kê theo Tổ dân phố và CSKV phụ trách</h3>
      <table class="nd30-data-table">
        <thead>
          <tr>
            <th style="width: 34pt;">STT</th>
            <th>Tổ dân phố</th>
            <th>CSKV phụ trách</th>
            <th style="width: 56pt;">Số hộ</th>
            <th style="width: 64pt;">Đối tượng</th>
            <th style="width: 72pt;">Nguy cơ cao</th>
            <th>Tình hình ANTT</th>
          </tr>
        </thead>
        <tbody>${sectorRowsHtml}</tbody>
      </table>

      <h3>II. Phân loại theo diện quản lý</h3>
      <table class="nd30-data-table">
        <thead>
          <tr>
            <th style="width: 38pt;">STT</th>
            <th>Diện quản lý</th>
            <th style="width: 60pt;">Số lượng</th>
          </tr>
        </thead>
        <tbody>${categoryRowsHtml}</tbody>
      </table>

      <h3>III. Phân loại theo cư trú và Nhật ký diễn biến</h3>
      <table class="nd30-data-table">
        <thead>
          <tr>
            <th style="width: 38pt;">STT</th>
            <th>Chỉ tiêu theo dõi</th>
            <th style="width: 60pt;">Số lượng</th>
          </tr>
        </thead>
        <tbody>${residenceRowsHtml}</tbody>
      </table>
    `;
  } else {
    const { columns, rows } = reportData.list;
    const theadCells = columns
      .map((col) => `<th>${escapePrintHtml(col.label)}</th>`)
      .join('');

    const tbodyRows =
      rows.length === 0
        ? `<tr><td colspan="${columns.length}" class="center empty-row">Không có đối tượng nào thuộc diện quản lý này.</td></tr>`
        : rows
            .map((row) => {
              const cellsHtml = columns
                .map((col) => {
                  const cell = row.cells[col.key];
                  const alignClass =
                    cell.align === 'center'
                      ? 'center'
                      : cell.align === 'right'
                        ? 'right'
                        : '';
                  const primaryHtml = cell.boldPrimary
                    ? `<strong>${escapePrintHtml(cell.primary)}</strong>`
                    : escapePrintHtml(cell.primary);
                  const secondaryHtml = cell.secondary
                    ? `<div class="sub-line">${escapePrintHtml(cell.secondary)}</div>`
                    : '';
                  return `<td class="${alignClass} num">${primaryHtml}${secondaryHtml}</td>`;
                })
                .join('');
              return `<tr>${cellsHtml}</tr>`;
            })
            .join('');

    bodyHtml = `
      <div class="nd30-title-wrap">
        <div class="nd30-doc-type">${escapePrintHtml(docType)}</div>
        <div class="nd30-doc-abstract">${escapePrintHtml(docAbstract)}</div>
        <div class="nd30-doc-subtitle">${escapePrintHtml(docSubtitle)}</div>
      </div>

      <table class="nd30-data-table">
        <thead><tr>${theadCells}</tr></thead>
        <tbody>${tbodyRows}</tbody>
      </table>
    `;
  }

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapePrintHtml(reportData.fileBaseName)}</title>
  <style>
    @media print {
      @page {
        size: A4 ${orientation};
        margin: ${pageMarginCss};
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: ${showToolbar ? '24px' : '0'};
      background: ${showToolbar ? '#f1f5f9' : '#ffffff'};
      color: #000000;
      font-family: "Times New Roman", Times, Georgia, serif;
      font-size: 13pt;
      line-height: 1.25;
    }
    .toolbar {
      max-width: ${pageSizeMm.width}mm;
      margin: 0 auto 14px auto;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px 16px;
      font-family: system-ui, -apple-system, sans-serif;
    }
    .toolbar-info { font-size: 12px; color: #334155; }
    .print-btn {
      background: #1e3a8a;
      color: #ffffff;
      border: none;
      border-radius: 6px;
      padding: 8px 14px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .sheet {
      width: 100%;
      max-width: ${pageSizeMm.width}mm;
      min-height: ${showToolbar ? `${pageSizeMm.height}mm` : 'auto'};
      margin: 0 auto;
      background: #ffffff;
      color: #000000;
      padding: ${showToolbar ? pageMarginCss : '0'};
      border: ${showToolbar ? '1px solid #cbd5e1' : 'none'};
      box-shadow: ${showToolbar ? '0 4px 18px rgba(15, 23, 42, 0.08)' : 'none'};
    }
    .nd30-header-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12pt;
    }
    .nd30-header-table td {
      border: none;
      padding: 0;
      vertical-align: top;
      text-align: center;
      color: #000000;
    }
    .nd30-agency-cell { width: 44%; }
    .nd30-nation-cell { width: 56%; }
    .nd30-parent-agency {
      font-size: 12pt;
      font-weight: 400;
      text-transform: uppercase;
      line-height: 1.2;
    }
    .nd30-issuing-agency {
      font-size: 12.5pt;
      font-weight: 700;
      text-transform: uppercase;
      margin-top: 2pt;
      line-height: 1.2;
    }
    .nd30-agency-rule {
      width: 42%;
      height: 1px;
      background: #000000;
      margin: 3pt auto 0 auto;
    }
    .nd30-nation-title {
      font-size: 12.5pt;
      font-weight: 700;
      text-transform: uppercase;
      line-height: 1.2;
    }
    .nd30-nation-motto {
      font-size: 13.5pt;
      font-weight: 700;
      margin-top: 2pt;
      line-height: 1.2;
    }
    .nd30-nation-motto span {
      display: inline-block;
      border-bottom: 1px solid #000000;
      padding-bottom: 2pt;
    }
    .nd30-ref-cell,
    .nd30-date-cell {
      padding-top: 6pt !important;
      font-size: 13pt;
    }
    .nd30-date-cell { font-style: italic; }
    .nd30-title-wrap {
      text-align: center;
      margin: 12pt 0 10pt 0;
    }
    .nd30-doc-type {
      font-size: 14pt;
      font-weight: 700;
      text-transform: uppercase;
    }
    .nd30-doc-abstract {
      font-size: 13.5pt;
      font-weight: 700;
      margin-top: 3pt;
    }
    .nd30-doc-subtitle {
      font-size: 12pt;
      font-style: italic;
      margin-top: 3pt;
    }
    h3 {
      margin: 12pt 0 6pt 0;
      font-size: 13pt;
      font-weight: 700;
      color: #000000;
      page-break-after: avoid;
      break-after: avoid;
    }
    .nd30-kpi-table,
    .nd30-data-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11.5pt;
      line-height: 1.2;
      margin-bottom: 8pt;
    }
    .nd30-kpi-table th,
    .nd30-kpi-table td,
    .nd30-data-table th,
    .nd30-data-table td {
      border: 1px solid #000000;
      padding: 4.5pt 6pt;
      vertical-align: top;
      color: #000000;
    }
    thead { display: table-header-group; }
    .nd30-kpi-table th,
    .nd30-data-table th {
      font-weight: 700;
      text-align: center;
      background: #f8fafc;
    }
    tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .kpi-num {
      font-size: 14pt;
      font-weight: 700;
    }
    .num { font-variant-numeric: tabular-nums; }
    .center { text-align: center; }
    .right { text-align: right; }
    .sub-line {
      font-size: 10.5pt;
      margin-top: 2pt;
    }
    .empty-row {
      padding: 14pt;
      font-style: italic;
    }
    .nd30-signatures {
      width: 100%;
      border-collapse: collapse;
      margin-top: 20pt;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .nd30-signatures td {
      width: 50%;
      border: none;
      text-align: center;
      vertical-align: top;
      padding: 4pt;
      color: #000000;
    }
    .sig-title {
      font-size: 13pt;
      font-weight: 700;
      text-transform: uppercase;
    }
    .sig-note {
      font-size: 12pt;
      font-style: italic;
      margin-top: 2pt;
      margin-bottom: 54pt;
    }
    .sig-name {
      font-size: 13pt;
      font-weight: 700;
    }
    @media print {
      body { background: #ffffff !important; padding: 0 !important; color: #000000 !important; }
      .toolbar { display: none !important; }
      .sheet { border: none !important; box-shadow: none !important; padding: 0 !important; max-width: none !important; min-height: auto !important; }
    }
  </style>
</head>
<body>
  ${
    showToolbar
      ? `<div class="toolbar">
    <div class="toolbar-info">Bản in chuẩn NĐ 30/2020/NĐ-CP · A4 ${orientation === 'landscape' ? 'Khổ ngang' : 'Khổ dọc'} — ${escapePrintHtml(header.parentAgency)}</div>
    <button type="button" class="print-btn" onclick="window.print()">In bản này (A4)</button>
  </div>`
      : ''
  }
  <div class="sheet">
    ${headerHtml}
    ${bodyHtml}
    <table class="nd30-signatures" role="presentation">
      <tbody>
        <tr>
          <td>
            <div class="sig-title">${escapePrintHtml(reportData.signatures.leftTitle)}</div>
            <div class="sig-note">${escapePrintHtml(reportData.signatures.leftNote)}</div>
          </td>
          <td>
            <div class="sig-title">${escapePrintHtml(reportData.signatures.rightTitle)}</div>
            <div class="sig-note">${escapePrintHtml(reportData.signatures.rightNote)}</div>
            ${
              reportData.signatures.rightSignerName
                ? `<div class="sig-name">${escapePrintHtml(reportData.signatures.rightSignerName)}</div>`
                : ''
            }
          </td>
        </tr>
      </tbody>
    </table>
  </div>
  ${
    autoPrint
      ? `<script>
    window.addEventListener('load', function () {
      setTimeout(function () {
        try {
          window.focus();
          window.print();
        } catch (e) {
          console.error('Auto print failed:', e);
        }
      }, 180);
    });
  </script>`
      : ''
  }
</body>
</html>`;
}

const SOLID_BLACK_BORDER = {
  style: BorderStyle.SINGLE,
  size: 6,
  color: '000000',
};

const NO_BORDER = {
  style: BorderStyle.NONE,
  size: 0,
  color: 'FFFFFF',
};

const ALL_SOLID_BORDERS = {
  top: SOLID_BLACK_BORDER,
  bottom: SOLID_BLACK_BORDER,
  left: SOLID_BLACK_BORDER,
  right: SOLID_BLACK_BORDER,
  insideHorizontal: SOLID_BLACK_BORDER,
  insideVertical: SOLID_BLACK_BORDER,
};

const ALL_NO_BORDERS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER,
};

function makeTimesRun(
  text: string,
  opts: {
    sizeHalfPt?: number;
    bold?: boolean;
    italics?: boolean;
    underline?: boolean;
  } = {}
): TextRun {
  return new TextRun({
    text,
    font: 'Times New Roman',
    size: opts.sizeHalfPt ?? 24,
    bold: opts.bold ?? false,
    italics: opts.italics ?? false,
    color: '000000',
    underline: opts.underline ? { type: UnderlineType.SINGLE, color: '000000' } : undefined,
  });
}

function makeCellParagraphs(
  primary: string,
  secondary: string | undefined,
  opts: {
    align: 'left' | 'center' | 'right';
    boldPrimary?: boolean;
    sizeHalfPt?: number;
  }
): Paragraph[] {
  const alignment =
    opts.align === 'center'
      ? AlignmentType.CENTER
      : opts.align === 'right'
        ? AlignmentType.RIGHT
        : AlignmentType.LEFT;
  const size = opts.sizeHalfPt ?? 22;

  const paragraphs: Paragraph[] = [
    new Paragraph({
      alignment,
      spacing: { before: 40, after: secondary ? 20 : 40, line: 264 },
      children: [makeTimesRun(primary, { sizeHalfPt: size, bold: opts.boldPrimary })],
    }),
  ];

  if (secondary) {
    paragraphs.push(
      new Paragraph({
        alignment,
        spacing: { before: 0, after: 40, line: 252 },
        children: [makeTimesRun(secondary, { sizeHalfPt: Math.max(20, size - 2) })],
      })
    );
  }

  return paragraphs;
}

function makeHeaderCell(label: string, widthTwips: number): TableCell {
  return new TableCell({
    width: { size: widthTwips, type: WidthType.DXA },
    verticalAlign: VerticalAlign.CENTER,
    shading: { fill: 'F8FAFC' },
    margins: {
      top: 80,
      bottom: 80,
      left: 100,
      right: 100,
    },
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 20, after: 20, line: 252 },
        children: [makeTimesRun(label, { sizeHalfPt: 23, bold: true })],
      }),
    ],
  });
}

function makeBodyCell(
  primary: string,
  widthTwips: number,
  opts: {
    secondary?: string;
    align?: 'left' | 'center' | 'right';
    boldPrimary?: boolean;
    sizeHalfPt?: number;
  } = {}
): TableCell {
  return new TableCell({
    width: { size: widthTwips, type: WidthType.DXA },
    verticalAlign: VerticalAlign.TOP,
    margins: {
      top: 65,
      bottom: 65,
      left: 95,
      right: 95,
    },
    children: makeCellParagraphs(primary, opts.secondary, {
      align: opts.align ?? 'left',
      boldPrimary: opts.boldPrimary,
      sizeHalfPt: opts.sizeHalfPt ?? 22,
    }),
  });
}

function distributeColumnWidths(
  columns: ReportColumnDef[],
  totalWidthTwips: number
): number[] {
  const weights: Record<SubjectListColumnKey, number> = {
    stt: 0.55,
    fullName: 1.7,
    birthYear: 0.95,
    cccd: 1.15,
    address: 2.1,
    categoryRisk: 1.45,
    presenceResidence: 1.35,
    sectorOfficer: 1.4,
    phone: 1.05,
    notes: 1.6,
  };
  const sumWeights = columns.reduce((acc, c) => acc + (weights[c.key] || 1), 0);
  const widths = columns.map((c) =>
    Math.floor((totalWidthTwips * (weights[c.key] || 1)) / sumWeights)
  );
  const used = widths.reduce((a, b) => a + b, 0);
  if (widths.length > 0) {
    widths[widths.length - 1] += totalWidthTwips - used;
  }
  return widths;
}

export async function exportReportToDocx(reportData: ReportDocumentData): Promise<void> {
  const { marginsMm, pageSizeMm, orientation, header, docType, docAbstract, docSubtitle } =
    reportData;

  const contentWidthMm = pageSizeMm.width - marginsMm.left - marginsMm.right;
  const contentWidthTwips = convertMillimetersToTwip(contentWidthMm);
  const leftHeaderTwips = Math.round(contentWidthTwips * 0.44);
  const rightHeaderTwips = contentWidthTwips - leftHeaderTwips;

  // Borderless 2-column NĐ 30/2020/NĐ-CP header table
  const headerTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    borders: ALL_NO_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: leftHeaderTwips, type: WidthType.DXA },
            borders: ALL_NO_BORDERS,
            verticalAlign: VerticalAlign.TOP,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20, line: 264 },
                children: [makeTimesRun(header.parentAgency, { sizeHalfPt: 24 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 40, line: 264 },
                children: [
                  makeTimesRun(header.issuingAgency, {
                    sizeHalfPt: 25,
                    bold: true,
                    underline: true,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: rightHeaderTwips, type: WidthType.DXA },
            borders: ALL_NO_BORDERS,
            verticalAlign: VerticalAlign.TOP,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20, line: 264 },
                children: [makeTimesRun(header.nationTitle, { sizeHalfPt: 25, bold: true })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 40, line: 264 },
                children: [
                  makeTimesRun(header.nationMotto, {
                    sizeHalfPt: 27,
                    bold: true,
                    underline: true,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: leftHeaderTwips, type: WidthType.DXA },
            borders: ALL_NO_BORDERS,
            verticalAlign: VerticalAlign.TOP,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 120, after: 40, line: 264 },
                children: [makeTimesRun(header.docNumber, { sizeHalfPt: 26 })],
              }),
            ],
          }),
          new TableCell({
            width: { size: rightHeaderTwips, type: WidthType.DXA },
            borders: ALL_NO_BORDERS,
            verticalAlign: VerticalAlign.TOP,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 120, after: 40, line: 264 },
                children: [
                  makeTimesRun(header.placeAndDate, { sizeHalfPt: 26, italics: true }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const children: Array<Paragraph | Table> = [
    headerTable,
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 240, after: 60, line: 276 },
      children: [makeTimesRun(docType, { sizeHalfPt: 28, bold: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 60, line: 276 },
      children: [makeTimesRun(docAbstract, { sizeHalfPt: 27, bold: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 200, line: 264 },
      children: [makeTimesRun(docSubtitle, { sizeHalfPt: 24, italics: true })],
    }),
  ];

  if (reportData.mode === 'summary') {
    const {
      totalSubjects,
      highRiskCount,
      absentCount,
      totalLogs,
      sectorRows,
      categoryRows,
      residenceAndLogRows,
    } = reportData.summary;

    const kpiColW = Math.floor(contentWidthTwips / 4);
    const kpiWidths = [kpiColW, kpiColW, kpiColW, contentWidthTwips - kpiColW * 3];

    children.push(
      new Table({
        width: { size: contentWidthTwips, type: WidthType.DXA },
        borders: ALL_SOLID_BORDERS,
        rows: [
          new TableRow({
            tableHeader: true,
            cantSplit: true,
            children: [
              makeHeaderCell('Tổng đối tượng', kpiWidths[0]),
              makeHeaderCell('Nguy cơ cao', kpiWidths[1]),
              makeHeaderCell('Đang vắng mặt', kpiWidths[2]),
              makeHeaderCell('Tổng nhật ký', kpiWidths[3]),
            ],
          }),
          new TableRow({
            cantSplit: true,
            children: [
              makeBodyCell(String(totalSubjects), kpiWidths[0], {
                align: 'center',
                boldPrimary: true,
                sizeHalfPt: 26,
              }),
              makeBodyCell(String(highRiskCount), kpiWidths[1], {
                align: 'center',
                boldPrimary: true,
                sizeHalfPt: 26,
              }),
              makeBodyCell(String(absentCount), kpiWidths[2], {
                align: 'center',
                boldPrimary: true,
                sizeHalfPt: 26,
              }),
              makeBodyCell(String(totalLogs), kpiWidths[3], {
                align: 'center',
                boldPrimary: true,
                sizeHalfPt: 26,
              }),
            ],
          }),
        ],
      })
    );

    // Section I
    children.push(
      new Paragraph({
        spacing: { before: 220, after: 100, line: 276 },
        keepNext: true,
        children: [
          makeTimesRun('I. Thống kê theo Tổ dân phố và CSKV phụ trách', {
            sizeHalfPt: 26,
            bold: true,
          }),
        ],
      })
    );

    const secRatios = [0.6, 1.5, 1.85, 0.75, 0.85, 0.95, 1.5];
    const secTotalRatio = secRatios.reduce((a, b) => a + b, 0);
    const secWidths = secRatios.map((r) =>
      Math.floor((contentWidthTwips * r) / secTotalRatio)
    );
    secWidths[secWidths.length - 1] +=
      contentWidthTwips - secWidths.reduce((a, b) => a + b, 0);

    const sectorTableRows: TableRow[] = [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          makeHeaderCell('STT', secWidths[0]),
          makeHeaderCell('Tổ dân phố', secWidths[1]),
          makeHeaderCell('CSKV phụ trách', secWidths[2]),
          makeHeaderCell('Số hộ', secWidths[3]),
          makeHeaderCell('Đối tượng', secWidths[4]),
          makeHeaderCell('Nguy cơ cao', secWidths[5]),
          makeHeaderCell('Tình hình ANTT', secWidths[6]),
        ],
      }),
      ...(sectorRows.length === 0
        ? [
            new TableRow({
              cantSplit: true,
              children: [
                new TableCell({
                  columnSpan: 7,
                  width: { size: contentWidthTwips, type: WidthType.DXA },
                  children: makeCellParagraphs('Chưa có dữ liệu tổ dân phố.', undefined, {
                    align: 'center',
                    sizeHalfPt: 22,
                  }),
                }),
              ],
            }),
          ]
        : sectorRows.map(
            (row) =>
              new TableRow({
                cantSplit: true,
                children: [
                  makeBodyCell(String(row.stt), secWidths[0], { align: 'center' }),
                  makeBodyCell(row.sectorName, secWidths[1], { boldPrimary: true }),
                  makeBodyCell(row.officerName, secWidths[2]),
                  makeBodyCell(String(row.householdsCount), secWidths[3], { align: 'right' }),
                  makeBodyCell(String(row.subjectsCount), secWidths[4], { align: 'right' }),
                  makeBodyCell(String(row.highRiskCount), secWidths[5], { align: 'right' }),
                  makeBodyCell(row.securityStatus, secWidths[6]),
                ],
              })
          )),
    ];

    children.push(
      new Table({
        width: { size: contentWidthTwips, type: WidthType.DXA },
        borders: ALL_SOLID_BORDERS,
        rows: sectorTableRows,
      })
    );

    // Section II
    const sttColW = convertMillimetersToTwip(16);
    const countColW = convertMillimetersToTwip(32);
    const labelColW = contentWidthTwips - sttColW - countColW;

    children.push(
      new Paragraph({
        spacing: { before: 220, after: 100, line: 276 },
        keepNext: true,
        children: [
          makeTimesRun('II. Phân loại theo diện quản lý', {
            sizeHalfPt: 26,
            bold: true,
          }),
        ],
      }),
      new Table({
        width: { size: contentWidthTwips, type: WidthType.DXA },
        borders: ALL_SOLID_BORDERS,
        rows: [
          new TableRow({
            tableHeader: true,
            cantSplit: true,
            children: [
              makeHeaderCell('STT', sttColW),
              makeHeaderCell('Diện quản lý', labelColW),
              makeHeaderCell('Số lượng', countColW),
            ],
          }),
          ...categoryRows.map(
            (row) =>
              new TableRow({
                cantSplit: true,
                children: [
                  makeBodyCell(String(row.stt), sttColW, { align: 'center' }),
                  makeBodyCell(row.label, labelColW),
                  makeBodyCell(String(row.count), countColW, {
                    align: 'right',
                    boldPrimary: true,
                  }),
                ],
              })
          ),
        ],
      })
    );

    // Section III
    children.push(
      new Paragraph({
        spacing: { before: 220, after: 100, line: 276 },
        keepNext: true,
        children: [
          makeTimesRun('III. Phân loại theo cư trú và Nhật ký diễn biến', {
            sizeHalfPt: 26,
            bold: true,
          }),
        ],
      }),
      new Table({
        width: { size: contentWidthTwips, type: WidthType.DXA },
        borders: ALL_SOLID_BORDERS,
        rows: [
          new TableRow({
            tableHeader: true,
            cantSplit: true,
            children: [
              makeHeaderCell('STT', sttColW),
              makeHeaderCell('Chỉ tiêu theo dõi', labelColW),
              makeHeaderCell('Số lượng', countColW),
            ],
          }),
          ...residenceAndLogRows.map(
            (row) =>
              new TableRow({
                cantSplit: true,
                children: [
                  makeBodyCell(String(row.stt), sttColW, { align: 'center' }),
                  makeBodyCell(row.label, labelColW),
                  makeBodyCell(String(row.count), countColW, {
                    align: 'right',
                    boldPrimary: true,
                  }),
                ],
              })
          ),
        ],
      })
    );
  } else {
    const { columns, rows } = reportData.list;
    const colWidths = distributeColumnWidths(columns, contentWidthTwips);

    const tableRows: TableRow[] = [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: columns.map((col, idx) => makeHeaderCell(col.label, colWidths[idx])),
      }),
      ...(rows.length === 0
        ? [
            new TableRow({
              cantSplit: true,
              children: [
                new TableCell({
                  columnSpan: columns.length,
                  width: { size: contentWidthTwips, type: WidthType.DXA },
                  children: makeCellParagraphs(
                    'Không có đối tượng nào thuộc diện quản lý này.',
                    undefined,
                    { align: 'center', sizeHalfPt: 22 }
                  ),
                }),
              ],
            }),
          ]
        : rows.map(
            (row) =>
              new TableRow({
                cantSplit: true,
                children: columns.map((col, idx) => {
                  const cell = row.cells[col.key];
                  return makeBodyCell(cell.primary, colWidths[idx], {
                    secondary: cell.secondary,
                    align: cell.align,
                    boldPrimary: cell.boldPrimary,
                    sizeHalfPt: 22,
                  });
                }),
              })
          )),
    ];

    children.push(
      new Table({
        width: { size: contentWidthTwips, type: WidthType.DXA },
        borders: ALL_SOLID_BORDERS,
        rows: tableRows,
      })
    );
  }

  // Signature block
  const halfSigW = Math.floor(contentWidthTwips / 2);
  const sigTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    borders: ALL_NO_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: halfSigW, type: WidthType.DXA },
            borders: ALL_NO_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 320, after: 40, line: 264 },
                children: [
                  makeTimesRun(reportData.signatures.leftTitle, {
                    sizeHalfPt: 26,
                    bold: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 900, line: 264 },
                children: [
                  makeTimesRun(reportData.signatures.leftNote, {
                    sizeHalfPt: 24,
                    italics: true,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: contentWidthTwips - halfSigW, type: WidthType.DXA },
            borders: ALL_NO_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 320, after: 40, line: 264 },
                children: [
                  makeTimesRun(reportData.signatures.rightTitle, {
                    sizeHalfPt: 26,
                    bold: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 900, line: 264 },
                children: [
                  makeTimesRun(reportData.signatures.rightNote, {
                    sizeHalfPt: 24,
                    italics: true,
                  }),
                ],
              }),
              ...(reportData.signatures.rightSignerName
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 0, after: 40, line: 264 },
                      children: [
                        makeTimesRun(reportData.signatures.rightSignerName, {
                          sizeHalfPt: 26,
                          bold: true,
                        }),
                      ],
                    }),
                  ]
                : []),
            ],
          }),
        ],
      }),
    ],
  });

  children.push(sigTable);

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: 'Times New Roman',
            size: 26,
            color: '000000',
          },
          paragraph: {
            spacing: { line: 276 },
          },
        },
      },
    },
    sections: [
      {
        properties: {
          titlePage: true,
          page: {
            size: {
              // docx auto-swaps width/height internally when orientation is LANDSCAPE
              width: convertMillimetersToTwip(210),
              height: convertMillimetersToTwip(297),
              orientation:
                orientation === 'landscape'
                  ? PageOrientation.LANDSCAPE
                  : PageOrientation.PORTRAIT,
            },
            margin: {
              top: convertMillimetersToTwip(marginsMm.top),
              right: convertMillimetersToTwip(marginsMm.right),
              bottom: convertMillimetersToTwip(marginsMm.bottom),
              left: convertMillimetersToTwip(marginsMm.left),
              header: convertMillimetersToTwip(10),
              footer: convertMillimetersToTwip(10),
            },
          },
        },
        headers: {
          first: new Header({
            children: [],
          }),
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    font: 'Times New Roman',
                    size: 24,
                    color: '000000',
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const fileName = `${reportData.fileBaseName}.docx`;
  saveAs(blob, fileName);
  recordAuditEvent({
    group: 'DATA_ACTION',
    type: 'EXPORT_DOCX',
    module: 'Báo cáo & Thống kê',
    targetLabel: fileName,
    summary: `Xuất báo cáo "${reportData.docAbstract}" ra tệp Word (${fileName}).`,
  });
}
