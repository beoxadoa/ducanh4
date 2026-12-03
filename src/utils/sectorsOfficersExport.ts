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
  AppSettings,
  Officer,
  SECTOR_STATUS_LABELS,
  Sector,
  Subject,
} from '../types';
import { escapePrintHtml } from './printA4';
import { recordAuditEvent } from './activityAuditService';
import { PrintMarginMode, PrintOrientation } from './printerPrefs';

export type SectorsOfficersPrintScope = 'sectors' | 'officers' | 'both';

export interface SectorsOfficersExportParams {
  scope: SectorsOfficersPrintScope;
  orientation: PrintOrientation;
  marginMode: PrintMarginMode;
  settings: AppSettings;
  sectors: Sector[];
  officers: Officer[];
  subjects: Subject[];
}

export function getSectorsOfficersMarginsMm(
  orientation: PrintOrientation,
  marginMode: PrintMarginMode
): { top: number; right: number; bottom: number; left: number } {
  if (marginMode === 'compact') {
    return { top: 10, right: 12, bottom: 10, left: 12 };
  }
  if (orientation === 'landscape') {
    return { top: 20, right: 20, bottom: 20, left: 25 };
  }
  return { top: 20, right: 15, bottom: 20, left: 30 };
}

function getHeaderTitles(
  scope: SectorsOfficersPrintScope,
  settings: AppSettings,
  sectorsCount: number,
  officersCount: number
) {
  const unitUpper = (settings.unitName || 'CÔNG AN PHƯỜNG / XÃ').trim().toUpperCase();
  const wardClean = (settings.wardName || 'ĐỊA BÀN CƠ SỞ').trim();
  const parentAgency = 'CÔNG AN TỈNH / THÀNH PHỐ';
  const today = new Date();
  const dd = String(today.getDate()).padStart(2, '0');
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const yyyy = today.getFullYear();

  const docNumber =
    scope === 'officers'
      ? 'Số: .../DS-CB'
      : scope === 'sectors'
        ? 'Số: .../DS-KP'
        : 'Số: .../DS-CBKP';

  const docAbstract =
    scope === 'officers'
      ? `Danh sách cán bộ (${officersCount} đồng chí)`
      : scope === 'sectors'
        ? `Danh sách Tổ dân phố / Khu phố và phân công phụ trách (${sectorsCount} khu phố)`
        : `Tổng hợp danh sách Cán bộ (${officersCount}) và Khu phố phụ trách (${sectorsCount})`;

  const fileBaseName =
    scope === 'officers'
      ? `danh-sach-can-bo-${yyyy}-${mm}-${dd}`
      : scope === 'sectors'
        ? `danh-sach-khu-pho-${yyyy}-${mm}-${dd}`
        : `danh-sach-can-bo-va-khu-pho-${yyyy}-${mm}-${dd}`;

  return {
    parentAgency,
    issuingAgency: unitUpper,
    wardClean,
    docNumber,
    nationTitle: 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
    nationMotto: 'Độc lập - Tự do - Hạnh phúc',
    placeAndDate: `${wardClean}, ngày ${dd} tháng ${mm} năm ${yyyy}`,
    docType: 'DANH SÁCH',
    docAbstract,
    fileBaseName,
    leftSigTitle: 'CÁN BỘ LẬP DANH SÁCH',
    leftSigNote: '(Ký, ghi rõ họ tên)',
    rightSigTitle: `TRƯỞNG ${unitUpper}`,
    rightSigNote: '(Ký tên, đóng dấu)',
  };
}

export function buildSectorsOfficersPrintHtml(
  params: SectorsOfficersExportParams
): string {
  const { scope, orientation, marginMode, settings, sectors, officers, subjects } = params;
  const margins = getSectorsOfficersMarginsMm(orientation, marginMode);
  const meta = getHeaderTitles(scope, settings, sectors.length, officers.length);
  const officerMap = new Map(officers.map((o) => [o.id, o]));

  const sectorsRowsHtml =
    sectors.length === 0
      ? `<tr><td colspan="9" class="center">Chưa có dữ liệu khu phố / tổ dân phố.</td></tr>`
      : sectors
          .map((sec, idx) => {
            const off = officerMap.get(sec.officerId);
            const secSubjects = subjects.filter((s) => s.sectorId === sec.id);
            const highRisk = secSubjects.filter((s) => s.riskLevel === 'CAO').length;
            const cskvText = off
              ? `${off.rank} ${off.fullName}${off.phone ? `<div class="sub">${escapePrintHtml(off.phone)}</div>` : ''}`
              : 'Chưa phân công';
            const repText = sec.representativeBoard
              ? `${escapePrintHtml(sec.representativeBoard)}${sec.representativePhone ? `<div class="sub">${escapePrintHtml(sec.representativePhone)}</div>` : ''}`
              : '—';
            const pctpText = sec.pctpOfficerName
              ? `${escapePrintHtml(sec.pctpOfficerName)}${sec.pctpOfficerPhone ? `<div class="sub">${escapePrintHtml(sec.pctpOfficerPhone)}</div>` : ''}`
              : '—';

            return `
          <tr>
            <td class="center num">${idx + 1}</td>
            <td class="center num">${escapePrintHtml(sec.code)}</td>
            <td><strong>${escapePrintHtml(sec.name)}</strong>${sec.areaNote ? `<div class="sub">${escapePrintHtml(sec.areaNote)}</div>` : ''}</td>
            <td class="right num">${sec.householdsCount}</td>
            <td>${repText}</td>
            <td>${cskvText}</td>
            <td>${pctpText}</td>
            <td class="right num">${secSubjects.length}${highRisk > 0 ? `<div class="sub">${highRisk} cao</div>` : ''}</td>
            <td class="center">${escapePrintHtml(SECTOR_STATUS_LABELS[sec.securityStatus] || '—')}</td>
          </tr>`;
          })
          .join('');

  const officersRowsHtml =
    officers.length === 0
      ? `<tr><td colspan="9" class="center">Chưa có dữ liệu cán bộ.</td></tr>`
      : officers
          .map((off, idx) => {
            const assignedSectors = sectors.filter((s) => s.officerId === off.id);
            const managedSubjects = subjects.filter((s) => s.officerId === off.id);
            const highRisk = managedSubjects.filter((s) => s.riskLevel === 'CAO').length;
            return `
          <tr>
            <td class="center num">${idx + 1}</td>
            <td class="center num">${escapePrintHtml(off.badgeCode || '—')}</td>
            <td><strong>${escapePrintHtml(`${off.rank} ${off.fullName}`.trim())}</strong></td>
            <td>${escapePrintHtml(off.position || '—')}</td>
            <td>${escapePrintHtml(off.workUnit || '—')}</td>
            <td class="center num">${escapePrintHtml(off.phone || '—')}</td>
            <td>${assignedSectors.length > 0 ? escapePrintHtml(assignedSectors.map((s) => s.name).join(', ')) : 'Chưa giao khu phố'}</td>
            <td class="right num">${managedSubjects.length}${highRisk > 0 ? `<div class="sub">${highRisk} cao</div>` : ''}</td>
            <td class="center">${off.active ? 'Đang công tác' : 'Tạm nghỉ / Điều chuyển'}</td>
          </tr>`;
          })
          .join('');

  const sectorsSectionHtml = `
    ${scope === 'both' ? '<h2 class="sec-heading">I. Danh sách Khu phố / Tổ dân phố và phân công phụ trách</h2>' : ''}
    <table>
      <thead>
        <tr>
          <th style="width:34px;">STT</th>
          <th style="width:62px;">Mã tổ</th>
          <th>Tên Tổ dân phố / Khu phố</th>
          <th style="width:52px;">Số hộ</th>
          <th>Ban đại diện khu phố</th>
          <th>CSKV phụ trách</th>
          <th>Cán bộ PCTP</th>
          <th style="width:62px;">Đối tượng</th>
          <th style="width:90px;">Tình hình ANTT</th>
        </tr>
      </thead>
      <tbody>${sectorsRowsHtml}</tbody>
    </table>
  `;

  const officersSectionHtml = `
    ${scope === 'both' ? '<h2 class="sec-heading">II. Danh sách Cán bộ</h2>' : ''}
    <table>
      <thead>
        <tr>
          <th style="width:34px;">STT</th>
          <th style="width:74px;">Số hiệu CAND</th>
          <th>Cấp bậc, Họ và tên</th>
          <th>Chức vụ / Nhiệm vụ</th>
          <th>Đơn vị công tác</th>
          <th style="width:86px;">Số điện thoại</th>
          <th>Khu phố phụ trách</th>
          <th style="width:62px;">Đối tượng</th>
          <th style="width:94px;">Trạng thái</th>
        </tr>
      </thead>
      <tbody>${officersRowsHtml}</tbody>
    </table>
  `;

  const bodySections =
    scope === 'sectors'
      ? sectorsSectionHtml
      : scope === 'officers'
        ? officersSectionHtml
        : `${sectorsSectionHtml}${officersSectionHtml}`;

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${escapePrintHtml(meta.fileBaseName)}</title>
  <style>
    @page {
      size: A4 ${orientation};
      margin: ${margins.top}mm ${margins.right}mm ${margins.bottom}mm ${margins.left}mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
      font-family: "Times New Roman", Times, Georgia, serif;
      font-size: 13pt;
      line-height: 1.25;
    }
    .nd30-header {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12pt;
    }
    .nd30-header td {
      border: none;
      padding: 0;
      vertical-align: top;
      text-align: center;
    }
    .agency-parent { font-size: 12pt; text-transform: uppercase; }
    .agency-name {
      font-size: 12.5pt;
      font-weight: 700;
      text-transform: uppercase;
      display: inline-block;
      border-bottom: 1pt solid #000000;
      padding-bottom: 2pt;
      margin-top: 2pt;
    }
    .nation-title { font-size: 12.5pt; font-weight: 700; text-transform: uppercase; }
    .nation-motto {
      font-size: 13.5pt;
      font-weight: 700;
      display: inline-block;
      border-bottom: 1pt solid #000000;
      padding-bottom: 2pt;
      margin-top: 2pt;
    }
    .doc-number { font-size: 13pt; padding-top: 6pt; }
    .place-date { font-size: 13pt; font-style: italic; padding-top: 6pt; }
    .title-block { text-align: center; margin: 14pt 0 12pt 0; }
    .doc-type { font-size: 14pt; font-weight: 700; text-transform: uppercase; margin: 0; }
    .doc-abstract { font-size: 13.5pt; font-weight: 700; margin: 3pt 0 0 0; }
    .sec-heading {
      font-size: 13pt;
      font-weight: 700;
      margin: 12pt 0 6pt 0;
      page-break-after: avoid;
      break-after: avoid;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11pt;
      line-height: 1.2;
      margin-bottom: 10pt;
    }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th, td {
      border: 0.75pt solid #000000;
      padding: 4pt 5pt;
      vertical-align: top;
      text-align: left;
      color: #000000;
    }
    th {
      background: #f8fafc;
      font-weight: 700;
      text-align: center;
      vertical-align: middle;
    }
    .center { text-align: center; }
    .right { text-align: right; }
    .num { font-variant-numeric: tabular-nums; }
    .sub { font-size: 10pt; margin-top: 2pt; }
    .signatures {
      width: 100%;
      border-collapse: collapse;
      margin-top: 18pt;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .signatures td {
      border: none;
      width: 50%;
      text-align: center;
      vertical-align: top;
      padding: 0 8pt;
      font-size: 12.5pt;
    }
    .sig-title { font-weight: 700; text-transform: uppercase; }
    .sig-note { font-style: italic; font-size: 12pt; margin-top: 3pt; }
  </style>
</head>
<body>
  <table class="nd30-header">
    <tr>
      <td style="width:44%;">
        <div class="agency-parent">${escapePrintHtml(meta.parentAgency)}</div>
        <div class="agency-name">${escapePrintHtml(meta.issuingAgency)}</div>
        <div class="doc-number">${escapePrintHtml(meta.docNumber)}</div>
      </td>
      <td style="width:56%;">
        <div class="nation-title">${escapePrintHtml(meta.nationTitle)}</div>
        <div class="nation-motto">${escapePrintHtml(meta.nationMotto)}</div>
        <div class="place-date">${escapePrintHtml(meta.placeAndDate)}</div>
      </td>
    </tr>
  </table>

  <div class="title-block">
    <h1 class="doc-type">${escapePrintHtml(meta.docType)}</h1>
    <p class="doc-abstract">${escapePrintHtml(meta.docAbstract)}</p>
  </div>

  ${bodySections}

  <table class="signatures">
    <tr>
      <td>
        <div class="sig-title">${escapePrintHtml(meta.leftSigTitle)}</div>
        <div class="sig-note">${escapePrintHtml(meta.leftSigNote)}</div>
      </td>
      <td>
        <div class="sig-title">${escapePrintHtml(meta.rightSigTitle)}</div>
        <div class="sig-note">${escapePrintHtml(meta.rightSigNote)}</div>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const ALL_NO_BORDERS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER,
};

const SOLID_BORDER = { style: BorderStyle.SINGLE, size: 6, color: '000000' };
const ALL_SOLID_BORDERS = {
  top: SOLID_BORDER,
  bottom: SOLID_BORDER,
  left: SOLID_BORDER,
  right: SOLID_BORDER,
  insideHorizontal: SOLID_BORDER,
  insideVertical: SOLID_BORDER,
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
    bold: opts.bold,
    italics: opts.italics,
    color: '000000',
    underline: opts.underline
      ? { type: UnderlineType.SINGLE, color: '000000' }
      : undefined,
  });
}

function makeHeaderCell(label: string, widthTwips: number): TableCell {
  return new TableCell({
    width: { size: widthTwips, type: WidthType.DXA },
    verticalAlign: VerticalAlign.CENTER,
    shading: { fill: 'F8FAFC' },
    margins: { top: 80, bottom: 80, left: 80, right: 80 },
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 20, after: 20, line: 252 },
        children: [makeTimesRun(label, { sizeHalfPt: 22, bold: true })],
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
  } = {}
): TableCell {
  const alignment =
    opts.align === 'center'
      ? AlignmentType.CENTER
      : opts.align === 'right'
        ? AlignmentType.RIGHT
        : AlignmentType.LEFT;

  const paragraphs: Paragraph[] = [
    new Paragraph({
      alignment,
      spacing: { before: 35, after: opts.secondary ? 15 : 35, line: 252 },
      children: [makeTimesRun(primary, { sizeHalfPt: 21, bold: opts.boldPrimary })],
    }),
  ];

  if (opts.secondary) {
    paragraphs.push(
      new Paragraph({
        alignment,
        spacing: { before: 0, after: 35, line: 240 },
        children: [makeTimesRun(opts.secondary, { sizeHalfPt: 19 })],
      })
    );
  }

  return new TableCell({
    width: { size: widthTwips, type: WidthType.DXA },
    verticalAlign: VerticalAlign.TOP,
    margins: { top: 55, bottom: 55, left: 75, right: 75 },
    children: paragraphs,
  });
}

function computeColWidths(ratios: number[], totalWidthTwips: number): number[] {
  const sum = ratios.reduce((a, b) => a + b, 0);
  const widths = ratios.map((r) => Math.floor((totalWidthTwips * r) / sum));
  const used = widths.reduce((a, b) => a + b, 0);
  widths[widths.length - 1] += totalWidthTwips - used;
  return widths;
}

export async function exportSectorsOfficersToDocx(
  params: SectorsOfficersExportParams
): Promise<void> {
  const { scope, orientation, marginMode, settings, sectors, officers, subjects } = params;
  const marginsMm = getSectorsOfficersMarginsMm(orientation, marginMode);
  const pageWidthMm = orientation === 'landscape' ? 297 : 210;
  const contentWidthMm = pageWidthMm - marginsMm.left - marginsMm.right;
  const contentWidthTwips = convertMillimetersToTwip(contentWidthMm);
  const leftHeaderTwips = Math.round(contentWidthTwips * 0.44);
  const rightHeaderTwips = contentWidthTwips - leftHeaderTwips;

  const meta = getHeaderTitles(scope, settings, sectors.length, officers.length);
  const officerMap = new Map(officers.map((o) => [o.id, o]));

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
                children: [makeTimesRun(meta.parentAgency, { sizeHalfPt: 24 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 40, line: 264 },
                children: [
                  makeTimesRun(meta.issuingAgency, {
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
                children: [makeTimesRun(meta.nationTitle, { sizeHalfPt: 25, bold: true })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 40, line: 264 },
                children: [
                  makeTimesRun(meta.nationMotto, {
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
                spacing: { before: 100, after: 40, line: 264 },
                children: [makeTimesRun(meta.docNumber, { sizeHalfPt: 26 })],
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
                spacing: { before: 100, after: 40, line: 264 },
                children: [
                  makeTimesRun(meta.placeAndDate, { sizeHalfPt: 26, italics: true }),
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
      spacing: { before: 220, after: 60, line: 276 },
      children: [makeTimesRun(meta.docType, { sizeHalfPt: 28, bold: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 180, line: 276 },
      children: [makeTimesRun(meta.docAbstract, { sizeHalfPt: 27, bold: true })],
    }),
  ];

  if (scope === 'sectors' || scope === 'both') {
    if (scope === 'both') {
      children.push(
        new Paragraph({
          spacing: { before: 120, after: 90, line: 276 },
          keepNext: true,
          children: [
            makeTimesRun('I. Danh sách Khu phố / Tổ dân phố và phân công phụ trách', {
              sizeHalfPt: 26,
              bold: true,
            }),
          ],
        })
      );
    }

    const secWidths = computeColWidths(
      [0.5, 0.85, 1.55, 0.65, 1.45, 1.55, 1.4, 0.75, 1.15],
      contentWidthTwips
    );

    const sectorTableRows: TableRow[] = [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          makeHeaderCell('STT', secWidths[0]),
          makeHeaderCell('Mã tổ', secWidths[1]),
          makeHeaderCell('Tên Tổ dân phố / Khu phố', secWidths[2]),
          makeHeaderCell('Số hộ', secWidths[3]),
          makeHeaderCell('Ban đại diện khu phố', secWidths[4]),
          makeHeaderCell('CSKV phụ trách', secWidths[5]),
          makeHeaderCell('Cán bộ PCTP', secWidths[6]),
          makeHeaderCell('Đối tượng', secWidths[7]),
          makeHeaderCell('Tình hình ANTT', secWidths[8]),
        ],
      }),
      ...(sectors.length === 0
        ? [
            new TableRow({
              cantSplit: true,
              children: [
                new TableCell({
                  columnSpan: 9,
                  width: { size: contentWidthTwips, type: WidthType.DXA },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 60, after: 60 },
                      children: [makeTimesRun('Chưa có dữ liệu khu phố / tổ dân phố.', { sizeHalfPt: 22 })],
                    }),
                  ],
                }),
              ],
            }),
          ]
        : sectors.map((sec, idx) => {
            const off = officerMap.get(sec.officerId);
            const secSubjects = subjects.filter((s) => s.sectorId === sec.id);
            const highRisk = secSubjects.filter((s) => s.riskLevel === 'CAO').length;
            return new TableRow({
              cantSplit: true,
              children: [
                makeBodyCell(String(idx + 1), secWidths[0], { align: 'center' }),
                makeBodyCell(sec.code || '—', secWidths[1], { align: 'center' }),
                makeBodyCell(sec.name, secWidths[2], {
                  boldPrimary: true,
                  secondary: sec.areaNote || undefined,
                }),
                makeBodyCell(String(sec.householdsCount), secWidths[3], { align: 'right' }),
                makeBodyCell(sec.representativeBoard || '—', secWidths[4], {
                  secondary: sec.representativePhone || undefined,
                }),
                makeBodyCell(
                  off ? `${off.rank} ${off.fullName}`.trim() : 'Chưa phân công',
                  secWidths[5],
                  { secondary: off?.phone || undefined }
                ),
                makeBodyCell(sec.pctpOfficerName || '—', secWidths[6], {
                  secondary: sec.pctpOfficerPhone || undefined,
                }),
                makeBodyCell(String(secSubjects.length), secWidths[7], {
                  align: 'right',
                  secondary: highRisk > 0 ? `${highRisk} cao` : undefined,
                }),
                makeBodyCell(
                  SECTOR_STATUS_LABELS[sec.securityStatus] || '—',
                  secWidths[8],
                  { align: 'center' }
                ),
              ],
            });
          })),
    ];

    children.push(
      new Table({
        width: { size: contentWidthTwips, type: WidthType.DXA },
        borders: ALL_SOLID_BORDERS,
        rows: sectorTableRows,
      })
    );
  }

  if (scope === 'officers' || scope === 'both') {
    if (scope === 'both') {
      children.push(
        new Paragraph({
          spacing: { before: 220, after: 90, line: 276 },
          keepNext: true,
          children: [
            makeTimesRun('II. Danh sách Cán bộ', {
              sizeHalfPt: 26,
              bold: true,
            }),
          ],
        })
      );
    }

    const offWidths = computeColWidths(
      [0.5, 0.95, 1.55, 1.35, 1.35, 1.0, 1.55, 0.75, 1.15],
      contentWidthTwips
    );

    const officerTableRows: TableRow[] = [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          makeHeaderCell('STT', offWidths[0]),
          makeHeaderCell('Số hiệu CAND', offWidths[1]),
          makeHeaderCell('Cấp bậc, Họ và tên', offWidths[2]),
          makeHeaderCell('Chức vụ / Nhiệm vụ', offWidths[3]),
          makeHeaderCell('Đơn vị công tác', offWidths[4]),
          makeHeaderCell('Số điện thoại', offWidths[5]),
          makeHeaderCell('Khu phố phụ trách', offWidths[6]),
          makeHeaderCell('Đối tượng', offWidths[7]),
          makeHeaderCell('Trạng thái', offWidths[8]),
        ],
      }),
      ...(officers.length === 0
        ? [
            new TableRow({
              cantSplit: true,
              children: [
                new TableCell({
                  columnSpan: 9,
                  width: { size: contentWidthTwips, type: WidthType.DXA },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 60, after: 60 },
                      children: [makeTimesRun('Chưa có dữ liệu cán bộ.', { sizeHalfPt: 22 })],
                    }),
                  ],
                }),
              ],
            }),
          ]
        : officers.map((off, idx) => {
            const assignedSectors = sectors.filter((s) => s.officerId === off.id);
            const managedSubjects = subjects.filter((s) => s.officerId === off.id);
            const highRisk = managedSubjects.filter((s) => s.riskLevel === 'CAO').length;
            return new TableRow({
              cantSplit: true,
              children: [
                makeBodyCell(String(idx + 1), offWidths[0], { align: 'center' }),
                makeBodyCell(off.badgeCode || '—', offWidths[1], { align: 'center' }),
                makeBodyCell(`${off.rank} ${off.fullName}`.trim(), offWidths[2], {
                  boldPrimary: true,
                }),
                makeBodyCell(off.position || '—', offWidths[3]),
                makeBodyCell(off.workUnit || '—', offWidths[4]),
                makeBodyCell(off.phone || '—', offWidths[5], { align: 'center' }),
                makeBodyCell(
                  assignedSectors.length > 0
                    ? assignedSectors.map((s) => s.name).join(', ')
                    : 'Chưa giao khu phố',
                  offWidths[6]
                ),
                makeBodyCell(String(managedSubjects.length), offWidths[7], {
                  align: 'right',
                  secondary: highRisk > 0 ? `${highRisk} cao` : undefined,
                }),
                makeBodyCell(
                  off.active ? 'Đang công tác' : 'Tạm nghỉ / Điều chuyển',
                  offWidths[8],
                  { align: 'center' }
                ),
              ],
            });
          })),
    ];

    children.push(
      new Table({
        width: { size: contentWidthTwips, type: WidthType.DXA },
        borders: ALL_SOLID_BORDERS,
        rows: officerTableRows,
      })
    );
  }

  const sigColW = Math.floor(contentWidthTwips / 2);
  const sigTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    borders: ALL_NO_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: sigColW, type: WidthType.DXA },
            borders: ALL_NO_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 260, after: 40, line: 264 },
                children: [makeTimesRun(meta.leftSigTitle, { sizeHalfPt: 25, bold: true })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20, line: 264 },
                children: [makeTimesRun(meta.leftSigNote, { sizeHalfPt: 24, italics: true })],
              }),
            ],
          }),
          new TableCell({
            width: { size: contentWidthTwips - sigColW, type: WidthType.DXA },
            borders: ALL_NO_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 260, after: 40, line: 264 },
                children: [makeTimesRun(meta.rightSigTitle, { sizeHalfPt: 25, bold: true })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20, line: 264 },
                children: [makeTimesRun(meta.rightSigNote, { sizeHalfPt: 24, italics: true })],
              }),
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
          first: new Header({ children: [] }),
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
  const fileName = `${meta.fileBaseName}.docx`;
  saveAs(blob, fileName);
  recordAuditEvent({
    group: 'DATA_ACTION',
    type: 'EXPORT_DOCX',
    module: 'Khu phố & CSKV',
    targetLabel: fileName,
    summary: `Xuất ${meta.docAbstract} ra tệp Word (${fileName}).`,
  });
}
