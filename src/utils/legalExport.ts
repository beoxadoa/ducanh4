import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  convertMillimetersToTwip,
} from 'docx';
import { saveAs } from 'file-saver';
import * as XLSX from 'xlsx';
import { downloadFile } from '../db/storage';
import {
  LEGAL_CATEGORY_LABELS,
  LEGAL_KEYPOINT_KIND_LABELS,
  LegalDocumentBlock,
  LegalDocumentRecord,
  LegalKeyPoint,
  LegalLibraryBackupPayload,
} from '../types/legalLibrary';
import { recordAuditEvent } from './activityAuditService';

function toSafeSlug(input: string): string {
  return (
    input
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || 'van_ban_phap_luat'
  );
}

const SOLID_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: '94A3B8',
};

const TABLE_BORDERS = {
  top: SOLID_BORDER,
  bottom: SOLID_BORDER,
  left: SOLID_BORDER,
  right: SOLID_BORDER,
  insideHorizontal: SOLID_BORDER,
  insideVertical: SOLID_BORDER,
};

function makeDocxTableFromBlock(block: LegalDocumentBlock): Table {
  const allRows: string[][] = [];
  if (block.headers && block.headers.length > 0) {
    allRows.push(block.headers);
  }
  if (block.rows && block.rows.length > 0) {
    allRows.push(...block.rows);
  }
  if (allRows.length === 0) {
    allRows.push([block.text || '']);
  }

  const colCount = Math.max(...allRows.map((r) => r.length), 1);

  const tableRows = allRows.slice(0, 400).map((row, rIdx) => {
    const isHeader = Boolean(block.headers && rIdx === 0);
    const cells: TableCell[] = [];
    for (let cIdx = 0; cIdx < colCount; cIdx++) {
      const cellText = String(row[cIdx] ?? '');
      cells.push(
        new TableCell({
          shading: isHeader ? { fill: 'F1F5F9' } : undefined,
          margins: {
            top: 80,
            bottom: 80,
            left: 100,
            right: 100,
          },
          children: cellText.split('\n').map(
            (line) =>
              new Paragraph({
                spacing: { after: 40 },
                children: [
                  new TextRun({
                    text: line,
                    font: 'Times New Roman',
                    size: 22,
                    bold: isHeader,
                  }),
                ],
              })
          ),
        })
      );
    }
    return new TableRow({
      tableHeader: isHeader,
      children: cells,
    });
  });

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows: tableRows,
  });
}

export async function exportLegalDocumentToDocx(
  doc: LegalDocumentRecord,
  options: { includeKeyPoints?: boolean } = {}
): Promise<void> {
  const children: (Paragraph | Table)[] = [];

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 100 },
      children: [
        new TextRun({
          text: doc.title.toUpperCase(),
          font: 'Times New Roman',
          size: 30,
          bold: true,
        }),
      ],
    })
  );

  const metaLineParts = [
    `Phân loại: ${LEGAL_CATEGORY_LABELS[doc.category]}`,
    doc.documentNumber ? `Số hiệu: ${doc.documentNumber}` : '',
    doc.issuedYear ? `Năm: ${doc.issuedYear}` : '',
    `Tệp gốc: ${doc.fileName}`,
  ].filter(Boolean);

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: metaLineParts.join(' · '),
          font: 'Times New Roman',
          size: 22,
          italics: true,
          color: '475569',
        }),
      ],
    })
  );

  if (options.includeKeyPoints && doc.keyPoints.length > 0) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 120, after: 100 },
        children: [
          new TextRun({
            text: `TÓM TẮT Ý CHÍNH & MỤC LỤC (${doc.keyPoints.length} mục)`,
            font: 'Times New Roman',
            size: 26,
            bold: true,
          }),
        ],
      })
    );

    const kpTableRows: TableRow[] = [
      new TableRow({
        tableHeader: true,
        children: ['Loại', 'Mục / Điều', 'Tiêu đề / Nội dung chính', 'Trang'].map(
          (header) =>
            new TableCell({
              shading: { fill: 'E2E8F0' },
              margins: { top: 70, bottom: 70, left: 90, right: 90 },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: header,
                      font: 'Times New Roman',
                      size: 22,
                      bold: true,
                    }),
                  ],
                }),
              ],
            })
        ),
      }),
      ...doc.keyPoints.slice(0, 350).map(
        (kp) =>
          new TableRow({
            children: [
              LEGAL_KEYPOINT_KIND_LABELS[kp.kind],
              kp.code,
              kp.summary ? `${kp.title} — ${kp.summary}` : kp.title,
              kp.pageNumber ? String(kp.pageNumber) : '—',
            ].map(
              (val) =>
                new TableCell({
                  margins: { top: 60, bottom: 60, left: 90, right: 90 },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: val,
                          font: 'Times New Roman',
                          size: 21,
                        }),
                      ],
                    }),
                  ],
                })
            ),
          })
      ),
    ];

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: TABLE_BORDERS,
        rows: kpTableRows,
      })
    );

    children.push(
      new Paragraph({
        spacing: { before: 220, after: 120 },
        children: [
          new TextRun({
            text: 'NỘI DUNG VĂN BẢN',
            font: 'Times New Roman',
            size: 26,
            bold: true,
          }),
        ],
      })
    );
  }

  for (const block of doc.blocks) {
    if (block.kind === 'page_break') continue;
    if (block.kind === 'table') {
      children.push(makeDocxTableFromBlock(block));
      children.push(new Paragraph({ spacing: { after: 100 } }));
      continue;
    }

    if (block.kind === 'heading') {
      children.push(
        new Paragraph({
          alignment:
            block.level === 1 || block.level === 2 ? AlignmentType.CENTER : AlignmentType.LEFT,
          spacing: { before: 160, after: 80 },
          children: [
            new TextRun({
              text: block.text,
              font: 'Times New Roman',
              size: block.level === 1 ? 28 : 26,
              bold: true,
            }),
          ],
        })
      );
      continue;
    }

    if (block.kind === 'article') {
      const m = block.text.match(/^(Điều\s+\d+[a-zA-ZđĐ]?\.?)\s*(.*)$/i);
      if (m) {
        children.push(
          new Paragraph({
            spacing: { before: 120, after: 60 },
            children: [
              new TextRun({
                text: `${m[1]} `,
                font: 'Times New Roman',
                size: 26,
                bold: true,
              }),
              new TextRun({
                text: m[2],
                font: 'Times New Roman',
                size: 26,
                bold: true,
              }),
            ],
          })
        );
        continue;
      }
    }

    children.push(
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        spacing: { after: 90, line: 276 },
        children: [
          new TextRun({
            text: block.text,
            font: 'Times New Roman',
            size: 26,
          }),
        ],
      })
    );
  }

  const wordDoc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: convertMillimetersToTwip(20),
              bottom: convertMillimetersToTwip(20),
              left: convertMillimetersToTwip(30),
              right: convertMillimetersToTwip(15),
            },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(wordDoc);
  const fileName = `${toSafeSlug(doc.title)}.docx`;
  saveAs(blob, fileName);

  recordAuditEvent({
    group: 'DATA_ACTION',
    type: 'EXPORT_DOCX',
    module: 'Thư viện pháp luật',
    targetId: doc.id,
    targetLabel: doc.title,
    summary: `Xuất văn bản pháp luật "${doc.title}" ra Word (.docx).`,
  });
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '').replace(/\r?\n/g, ' ');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportLegalKeyPointsToSpreadsheet(
  doc: LegalDocumentRecord,
  keyPoints: LegalKeyPoint[],
  format: 'xlsx' | 'csv'
): void {
  const rows = keyPoints.map((kp, idx) => ({
    STT: idx + 1,
    'Loại mục': LEGAL_KEYPOINT_KIND_LABELS[kp.kind],
    'Mã / Điều': kp.code,
    'Tiêu đề / Ý chính': kp.title,
    'Tóm tắt / Ghi chú': kp.summary || '',
    'Chương liên quan': kp.chapterLabel || '',
    Trang: kp.pageNumber || '',
    Nguồn: kp.isManual ? 'Thủ công' : 'Tự động',
  }));

  const slug = toSafeSlug(doc.title);
  if (format === 'csv') {
    const headers = Object.keys(
      rows[0] || {
        STT: '',
        'Loại mục': '',
        'Mã / Điều': '',
        'Tiêu đề / Ý chính': '',
        'Tóm tắt / Ghi chú': '',
        'Chương liên quan': '',
        Trang: '',
        Nguồn: '',
      }
    );
    const csvLines = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) =>
        headers.map((h) => escapeCsvCell((r as Record<string, unknown>)[h])).join(',')
      ),
    ];
    downloadFile(
      `\uFEFF${csvLines.join('\r\n')}`,
      `Y_chinh_${slug}.csv`,
      'text/csv;charset=utf-8'
    );
  } else {
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 18 },
      { wch: 16 },
      { wch: 42 },
      { wch: 52 },
      { wch: 28 },
      { wch: 8 },
      { wch: 12 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Y_chinh');
    XLSX.writeFile(wb, `Y_chinh_${slug}.xlsx`);
  }

  recordAuditEvent({
    group: 'DATA_ACTION',
    type: 'EXPORT_EXCEL_CSV',
    module: 'Thư viện pháp luật',
    targetId: doc.id,
    targetLabel: doc.title,
    summary: `Xuất ${keyPoints.length} ý chính của "${doc.title}" ra ${format.toUpperCase()}.`,
  });
}

export function exportLegalSearchResultsToSpreadsheet(
  doc: LegalDocumentRecord,
  query: string,
  matchedBlocks: LegalDocumentBlock[],
  format: 'xlsx' | 'csv'
): void {
  const rows = matchedBlocks.map((blk, idx) => ({
    STT: idx + 1,
    'Từ khóa tra cứu': query,
    'Loại đoạn':
      blk.kind === 'article'
        ? 'Điều khoản'
        : blk.kind === 'heading'
          ? 'Tiêu đề / Chương'
          : blk.kind === 'table'
            ? 'Bảng biểu'
            : 'Nội dung',
    'Trang / Sheet': blk.pageNumber
      ? `Trang ${blk.pageNumber}`
      : blk.sheetName || '',
    'Nội dung trích xuất': blk.text.slice(0, 3000),
  }));

  const slug = toSafeSlug(doc.title);
  if (format === 'csv') {
    const headers = Object.keys(
      rows[0] || {
        STT: '',
        'Từ khóa tra cứu': '',
        'Loại đoạn': '',
        'Trang / Sheet': '',
        'Nội dung trích xuất': '',
      }
    );
    const csvLines = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) =>
        headers.map((h) => escapeCsvCell((r as Record<string, unknown>)[h])).join(',')
      ),
    ];
    downloadFile(
      `\uFEFF${csvLines.join('\r\n')}`,
      `Tra_cuu_${slug}.csv`,
      'text/csv;charset=utf-8'
    );
  } else {
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 22 },
      { wch: 18 },
      { wch: 16 },
      { wch: 70 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Ket_qua_tra_cuu');
    XLSX.writeFile(wb, `Tra_cuu_${slug}.xlsx`);
  }

  recordAuditEvent({
    group: 'DATA_ACTION',
    type: 'EXPORT_EXCEL_CSV',
    module: 'Thư viện pháp luật',
    targetId: doc.id,
    targetLabel: doc.title,
    summary: `Xuất ${matchedBlocks.length} kết quả tra cứu "${query}" trong "${doc.title}" ra ${format.toUpperCase()}.`,
  });
}

export function exportLegalLibraryBackupJson(payload: LegalLibraryBackupPayload): void {
  const datePart = new Date().toISOString().slice(0, 10);
  downloadFile(
    JSON.stringify(payload, null, 2),
    `thu_vien_phap_luat_backup_${datePart}.json`,
    'application/json;charset=utf-8'
  );

  recordAuditEvent({
    group: 'DATA_ACTION',
    type: 'LEGAL_LIBRARY_BACKUP',
    module: 'Thư viện pháp luật',
    summary: `Sao lưu toàn bộ Thư viện pháp luật (${payload.documents.length} văn bản) ra JSON.`,
  });
}
