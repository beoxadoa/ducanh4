import {
  AlignmentType,
  BorderStyle,
  Document,
  Header,
  ImageRun,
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
import { recordAuditEvent } from './activityAuditService';
import { formatRecordsSummary } from '../db/storage';
import {
  AppSettings,
  Officer,
  PRESENCE_LABELS,
  RESIDENCE_LABELS,
  RISK_LABELS,
  Sector,
  Subject,
  getSubjectPhotos,
  resolveManagementCategoryLabel,
} from '../types';

const SOLID_BORDER = {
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
  top: SOLID_BORDER,
  bottom: SOLID_BORDER,
  left: SOLID_BORDER,
  right: SOLID_BORDER,
  insideHorizontal: SOLID_BORDER,
  insideVertical: SOLID_BORDER,
};

const ALL_NO_BORDERS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER,
};

function toSafeSlug(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function makeRun(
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

function makeLabeledInlineCell(
  label: string,
  value: string,
  widthTwips: number,
  opts: { uppercaseValue?: boolean; boldValue?: boolean; columnSpan?: number } = {}
): TableCell {
  const displayValue = opts.uppercaseValue ? value.toUpperCase() : value;
  return new TableCell({
    width: { size: widthTwips, type: WidthType.DXA },
    columnSpan: opts.columnSpan,
    verticalAlign: VerticalAlign.TOP,
    margins: { top: 65, bottom: 65, left: 100, right: 100 },
    children: [
      new Paragraph({
        spacing: { before: 20, after: 20, line: 264 },
        children: [
          makeRun(`${label} `, { sizeHalfPt: 23, bold: true }),
          makeRun(displayValue || '—', {
            sizeHalfPt: 23,
            bold: opts.boldValue ?? opts.uppercaseValue ?? false,
          }),
        ],
      }),
    ],
  });
}

function makeLabeledMultilineCell(
  label: string,
  value: string,
  widthTwips: number
): TableCell {
  const normalized = (value || '—').trim() || '—';
  const lines = normalized.split(/\r?\n/);

  return new TableCell({
    width: { size: widthTwips, type: WidthType.DXA },
    columnSpan: 2,
    verticalAlign: VerticalAlign.TOP,
    margins: { top: 70, bottom: 70, left: 100, right: 100 },
    children: [
      new Paragraph({
        spacing: { before: 20, after: 30, line: 264 },
        children: [makeRun(label, { sizeHalfPt: 23, bold: true })],
      }),
      ...lines.map(
        (line) =>
          new Paragraph({
            spacing: { before: 0, after: 25, line: 264 },
            children: [makeRun(line || ' ', { sizeHalfPt: 23 })],
          })
      ),
    ],
  });
}

async function loadImageAsPngBytes(
  src: string,
  targetWidthPx: number,
  targetHeightPx: number,
  coverFit = true
): Promise<{ data: Uint8Array; width: number; height: number } | null> {
  if (!src || typeof document === 'undefined') return null;

  return new Promise((resolve) => {
    const img = new Image();
    if (/^https?:\/\//i.test(src)) {
      img.crossOrigin = 'anonymous';
    }

    const timer = window.setTimeout(() => resolve(null), 4000);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const naturalW = img.naturalWidth || targetWidthPx;
        const naturalH = img.naturalHeight || targetHeightPx;
        const canvas = document.createElement('canvas');

        let outW = targetWidthPx;
        let outH = targetHeightPx;
        if (!coverFit && naturalW > 0 && naturalH > 0) {
          const ratio = Math.min(targetWidthPx / naturalW, targetHeightPx / naturalH, 1);
          outW = Math.max(24, Math.round(naturalW * ratio));
          outH = Math.max(24, Math.round(naturalH * ratio));
        }

        const scale = 2;
        canvas.width = outW * scale;
        canvas.height = outH * scale;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        if (coverFit && naturalW > 0 && naturalH > 0) {
          const srcRatio = naturalW / naturalH;
          const dstRatio = outW / outH;
          let sx = 0;
          let sy = 0;
          let sw = naturalW;
          let sh = naturalH;
          if (srcRatio > dstRatio) {
            sw = naturalH * dstRatio;
            sx = (naturalW - sw) / 2;
          } else {
            sh = naturalW / dstRatio;
            sy = (naturalH - sh) / 2;
          }
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
        } else {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        }

        canvas.toBlob((blob) => {
          if (!blob) {
            resolve(null);
            return;
          }
          blob
            .arrayBuffer()
            .then((buf) =>
              resolve({
                data: new Uint8Array(buf),
                width: outW,
                height: outH,
              })
            )
            .catch(() => resolve(null));
        }, 'image/png');
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };

    img.src = src;
  });
}

async function buildPhotoGridTable(
  title: string,
  sources: string[],
  contentWidthTwips: number
): Promise<Table | null> {
  if (sources.length === 0) return null;
  const loaded = await Promise.all(
    sources.map((src) => loadImageAsPngBytes(src, 145, 108, true))
  );
  const validPhotos = loaded.filter(
    (item): item is { data: Uint8Array; width: number; height: number } => item !== null
  );
  if (validPhotos.length === 0) return null;

  const cols = 3;
  const colW = Math.floor(contentWidthTwips / cols);
  const colWidths = [colW, colW, contentWidthTwips - colW * 2];

  const rows: TableRow[] = [
    new TableRow({
      cantSplit: true,
      children: [
        new TableCell({
          columnSpan: cols,
          width: { size: contentWidthTwips, type: WidthType.DXA },
          shading: { fill: 'F8FAFC' },
          margins: { top: 70, bottom: 70, left: 100, right: 100 },
          children: [
            new Paragraph({
              spacing: { before: 10, after: 10, line: 252 },
              children: [makeRun(`${title} (${validPhotos.length} ảnh)`, { sizeHalfPt: 22, bold: true })],
            }),
          ],
        }),
      ],
    }),
  ];

  for (let i = 0; i < validPhotos.length; i += cols) {
    const slice = validPhotos.slice(i, i + cols);
    const cells: TableCell[] = [];
    for (let c = 0; c < cols; c++) {
      const photo = slice[c];
      cells.push(
        new TableCell({
          width: { size: colWidths[c], type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          margins: { top: 80, bottom: 80, left: 80, right: 80 },
          children: [
            photo
              ? new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new ImageRun({
                      type: 'png',
                      data: photo.data,
                      transformation: {
                        width: photo.width,
                        height: photo.height,
                      },
                    }),
                  ],
                })
              : new Paragraph({
                  spacing: { before: 0, after: 0 },
                  children: [makeRun('', { sizeHalfPt: 20 })],
                }),
          ],
        })
      );
    }
    rows.push(
      new TableRow({
        cantSplit: true,
        children: cells,
      })
    );
  }

  return new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    borders: ALL_SOLID_BORDERS,
    rows,
  });
}

export interface ExportSubjectProfileDocxParams {
  subject: Subject;
  sector?: Sector;
  officer?: Officer;
  settings: AppSettings;
}

export async function exportSubjectProfileToDocx({
  subject,
  sector,
  officer,
  settings,
}: ExportSubjectProfileDocxParams): Promise<string> {
  const today = new Date();
  const dateStamp = today.toISOString().slice(0, 10);

  // NĐ 30/2020/NĐ-CP A4 Portrait margins (Top 20, Right 15, Bottom 20, Left 30)
  const marginsMm = { top: 20, right: 15, bottom: 20, left: 30 };
  const contentWidthMm = 210 - marginsMm.left - marginsMm.right; // 165mm
  const contentWidthTwips = convertMillimetersToTwip(contentWidthMm);
  const halfWidthTwips = Math.floor(contentWidthTwips / 2);
  const secondHalfTwips = contentWidthTwips - halfWidthTwips;

  const leftHeaderTwips = Math.round(contentWidthTwips * 0.44);
  const rightHeaderTwips = contentWidthTwips - leftHeaderTwips;

  const unitLabel = (settings.unitName || 'CÔNG AN PHƯỜNG').trim();
  const wardLabel = (settings.wardName || 'Địa bàn cơ sở').trim();

  const displayCategory = resolveManagementCategoryLabel(
    subject.category,
    settings.managementCategories,
    subject.customCategory,
    true
  );

  const criminalHistoryDisplay =
    subject.criminalHistoryText?.trim() || formatRecordsSummary(subject.records);

  const otherRelativesDisplay =
    subject.otherRelatives?.trim() ||
    (subject.spouseName && subject.spouseName !== 'Chưa kết hôn'
      ? `Vợ/chồng: ${subject.spouseName}`
      : '');

  const coordsText =
    typeof subject.latitude === 'number' && typeof subject.longitude === 'number'
      ? `Tọa độ: ${subject.latitude.toFixed(6)}, ${subject.longitude.toFixed(6)}`
      : 'Chưa cập nhật tọa độ';
  const gpsDisplay = subject.locationNote?.trim()
    ? `${coordsText} — ${subject.locationNote}`
    : coordsText;

  // Load portrait & attachment images concurrently
  const housePhotos = getSubjectPhotos(subject, 'house');
  const vehiclePhotos = getSubjectPhotos(subject, 'vehicle');

  const [portraitImg, houseTable, vehicleTable] = await Promise.all([
    subject.photoDataUrl ? loadImageAsPngBytes(subject.photoDataUrl, 98, 128, true) : Promise.resolve(null),
    buildPhotoGridTable('Ảnh nhà ở / Nơi sinh sống', housePhotos, contentWidthTwips),
    buildPhotoGridTable('Ảnh phương tiện di chuyển', vehiclePhotos, contentWidthTwips),
  ]);

  // 1. NĐ 30/2020/NĐ-CP Agency + National Header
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
                children: [makeRun(unitLabel.toUpperCase(), { sizeHalfPt: 24 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 30, line: 264 },
                children: [
                  makeRun('TỔ CẢNH SÁT KHU VỰC', {
                    sizeHalfPt: 24,
                    bold: true,
                    underline: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 40, after: 20, line: 252 },
                children: [
                  makeRun('Hồ sơ số: ', { sizeHalfPt: 22 }),
                  makeRun(subject.fileCode || '—', { sizeHalfPt: 22, bold: true }),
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
                children: [
                  makeRun('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', {
                    sizeHalfPt: 24,
                    bold: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 40, line: 264 },
                children: [
                  makeRun('Độc lập - Tự do - Hạnh phúc', {
                    sizeHalfPt: 26,
                    bold: true,
                    underline: true,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // 2. Title + Portrait Box Row
  const portraitColTwips = convertMillimetersToTwip(32);
  const titleColTwips = contentWidthTwips - portraitColTwips;

  const titleAndPortraitTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    borders: ALL_NO_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: titleColTwips, type: WidthType.DXA },
            borders: ALL_NO_BORDERS,
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 80, bottom: 40, left: 0, right: 140 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 60, after: 60, line: 276 },
                children: [
                  makeRun('LÝ LỊCH ĐỐI TƯỢNG QUẢN LÝ', { sizeHalfPt: 30, bold: true }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 20, after: 30, line: 264 },
                children: [
                  makeRun('Tổ dân phố: ', { sizeHalfPt: 22 }),
                  makeRun(sector?.name || '—', { sizeHalfPt: 22, bold: true }),
                  makeRun(' · CSKV phụ trách: ', { sizeHalfPt: 22 }),
                  makeRun(officer ? `${officer.rank} ${officer.fullName}` : '—', {
                    sizeHalfPt: 22,
                    bold: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20, line: 264 },
                children: [
                  makeRun('Hiện diện: ', { sizeHalfPt: 22 }),
                  makeRun(PRESENCE_LABELS[subject.presenceStatus || 'CO_MAT'], {
                    sizeHalfPt: 22,
                    bold: true,
                  }),
                  makeRun(' · Cư trú: ', { sizeHalfPt: 22 }),
                  makeRun(RESIDENCE_LABELS[subject.residenceStatus], {
                    sizeHalfPt: 22,
                    bold: true,
                  }),
                  makeRun(' · Nguy cơ: ', { sizeHalfPt: 22 }),
                  makeRun(RISK_LABELS[subject.riskLevel], { sizeHalfPt: 22, bold: true }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: portraitColTwips, type: WidthType.DXA },
            borders: ALL_SOLID_BORDERS,
            verticalAlign: VerticalAlign.CENTER,
            shading: portraitImg ? undefined : { fill: 'F8FAFC' },
            margins: { top: 40, bottom: 40, left: 40, right: 40 },
            children: [
              portraitImg
                ? new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 0 },
                    children: [
                      new ImageRun({
                        type: 'png',
                        data: portraitImg.data,
                        transformation: {
                          width: portraitImg.width,
                          height: portraitImg.height,
                        },
                      }),
                    ],
                  })
                : new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 420, after: 420 },
                    children: [makeRun('Chưa có ảnh', { sizeHalfPt: 20, italics: true })],
                  }),
            ],
          }),
        ],
      }),
    ],
  });

  // 3. Section I: Demographic Information
  const demographicTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    borders: ALL_SOLID_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledInlineCell('1. Họ và tên:', subject.fullName || '—', halfWidthTwips, {
            uppercaseValue: true,
          }),
          makeLabeledInlineCell('2. Tên gọi khác:', subject.otherName || '—', secondHalfTwips),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledInlineCell(
            '3. Ngày, tháng, năm sinh:',
            String(subject.birthDate || subject.birthYear || '—'),
            halfWidthTwips
          ),
          makeLabeledInlineCell('4. Giới tính:', subject.gender || '—', secondHalfTwips),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledInlineCell('5. Dân tộc:', subject.ethnicity || '—', halfWidthTwips),
          makeLabeledInlineCell('6. Quốc tịch:', subject.nationality || '—', secondHalfTwips),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledInlineCell('7. Tôn giáo:', subject.religion || '—', halfWidthTwips),
          makeLabeledInlineCell('8. Số điện thoại:', subject.phone || '—', secondHalfTwips),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledInlineCell('9. Số CMND / CCCD:', subject.cccd || '—', halfWidthTwips, {
            boldValue: true,
          }),
          makeLabeledInlineCell(
            '10. Số hộ chiếu:',
            subject.passportNumber || '—',
            secondHalfTwips
          ),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledInlineCell(
            '11. Tình trạng hôn nhân:',
            subject.maritalStatus || '—',
            halfWidthTwips
          ),
          makeLabeledInlineCell(
            '12. Trình độ học vấn:',
            subject.educationLevel || '—',
            secondHalfTwips
          ),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledInlineCell('13. Nghề nghiệp:', subject.occupation || '—', halfWidthTwips),
          makeLabeledInlineCell('14. Quê quán:', subject.hometown || '—', secondHalfTwips),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledInlineCell(
            '15. Nơi thường trú:',
            subject.permanentAddress || '—',
            contentWidthTwips,
            { columnSpan: 2 }
          ),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledInlineCell(
            '16. Nơi ở hiện tại:',
            subject.currentAddress || '—',
            contentWidthTwips,
            { columnSpan: 2 }
          ),
        ],
      }),
    ],
  });

  // 4. Section II: Management Details
  const managementTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    borders: ALL_SOLID_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledInlineCell('17. ĐỐI TƯỢNG:', subject.subjectGroup || '—', halfWidthTwips),
          makeLabeledInlineCell(
            '18. LOẠI:',
            subject.subjectClassification || '—',
            secondHalfTwips
          ),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledInlineCell('19. DANH MỤC:', subject.catalogCode || '—', halfWidthTwips),
          makeLabeledInlineCell('20. HỆ:', subject.systemCode || '—', secondHalfTwips),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledInlineCell('21. HỒ SƠ SỐ:', subject.fileCode || '—', halfWidthTwips),
          makeLabeledInlineCell('22. Diện quản lý tổng hợp:', displayCategory, secondHalfTwips),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledMultilineCell(
            '23. Tiền án, tiền sự (nếu có):',
            criminalHistoryDisplay || 'Chưa ghi nhận tiền án, tiền sự.',
            contentWidthTwips
          ),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledMultilineCell(
            '24. Đặc điểm, mối quan hệ cần chú ý:',
            subject.characteristicsAndRelations || '—',
            contentWidthTwips
          ),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledMultilineCell(
            '25. Biểu hiện hoạt động và phân loại đối tượng:',
            subject.activityAndClassification || '—',
            contentWidthTwips
          ),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledMultilineCell(
            '26. Các thay đổi khác:',
            subject.otherChanges || '—',
            contentWidthTwips
          ),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledInlineCell('27. Tên cha:', subject.fatherName || '—', halfWidthTwips),
          makeLabeledInlineCell('28. Tên mẹ:', subject.motherName || '—', secondHalfTwips),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledMultilineCell(
            '29. Thân nhân khác:',
            otherRelativesDisplay || '—',
            contentWidthTwips
          ),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledMultilineCell(
            '30. Phương tiện di chuyển:',
            subject.vehicleInfo || '—',
            contentWidthTwips
          ),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledMultilineCell(
            '31. Định vị vị trí đang sinh sống (GPS & Mô tả thực địa):',
            gpsDisplay,
            contentWidthTwips
          ),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          makeLabeledMultilineCell(
            '32. Ghi chú nghiệp vụ:',
            subject.notes || 'Không có ghi chú bổ sung.',
            contentWidthTwips
          ),
        ],
      }),
    ],
  });

  // 5. Signatures Table
  const commanderLabel =
    unitLabel === 'Quản lý đối tượng' ? 'CHỈ HUY ĐƠN VỊ' : `CHỈ HUY ${unitLabel.toUpperCase()}`;

  const signatureTable = new Table({
    width: { size: contentWidthTwips, type: WidthType.DXA },
    borders: ALL_NO_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: halfWidthTwips, type: WidthType.DXA },
            borders: ALL_NO_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 280, after: 40, line: 264 },
                children: [makeRun(commanderLabel, { sizeHalfPt: 24, bold: true })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 900, line: 264 },
                children: [makeRun('(Ký tên, đóng dấu)', { sizeHalfPt: 22, italics: true })],
              }),
            ],
          }),
          new TableCell({
            width: { size: secondHalfTwips, type: WidthType.DXA },
            borders: ALL_NO_BORDERS,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 220, after: 30, line: 264 },
                children: [
                  makeRun(
                    `${wardLabel}, ngày ${today.getDate()} tháng ${today.getMonth() + 1} năm ${today.getFullYear()}`,
                    { sizeHalfPt: 22, italics: true }
                  ),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 760, line: 264 },
                children: [
                  makeRun('CÁN BỘ LẬP / CSKV PHỤ TRÁCH', { sizeHalfPt: 24, bold: true }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 40, line: 264 },
                children: [
                  makeRun(officer ? `${officer.rank} ${officer.fullName}` : '', {
                    sizeHalfPt: 24,
                    bold: true,
                  }),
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
      spacing: { before: 120, after: 40 },
      children: [],
    }),
    titleAndPortraitTable,
    new Paragraph({
      spacing: { before: 200, after: 80, line: 264 },
      keepNext: true,
      children: [makeRun('I. THÔNG TIN NHÂN KHẨU', { sizeHalfPt: 24, bold: true })],
    }),
    demographicTable,
    new Paragraph({
      spacing: { before: 200, after: 80, line: 264 },
      keepNext: true,
      children: [makeRun('II. NỘI DUNG ĐỐI TƯỢNG QUẢN LÝ', { sizeHalfPt: 24, bold: true })],
    }),
    managementTable,
  ];

  if (houseTable || vehicleTable) {
    children.push(
      new Paragraph({
        spacing: { before: 200, after: 80, line: 264 },
        keepNext: true,
        children: [makeRun('III. HÌNH ẢNH TÀI LIỆU ĐÍNH KÈM', { sizeHalfPt: 24, bold: true })],
      })
    );
    if (houseTable) {
      children.push(houseTable);
    }
    if (vehicleTable) {
      if (houseTable) {
        children.push(
          new Paragraph({
            spacing: { before: 100, after: 40 },
            children: [],
          })
        );
      }
      children.push(vehicleTable);
    }
  }

  children.push(signatureTable);

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: 'Times New Roman',
            size: 24,
            color: '000000',
          },
          paragraph: {
            spacing: { line: 264 },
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
              orientation: PageOrientation.PORTRAIT,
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

  const slug = toSafeSlug(subject.fileCode || subject.fullName || 'doi_tuong') || 'doi_tuong';
  const fileName = `Ly_lich_${slug}_${dateStamp}.docx`;
  const blob = await Packer.toBlob(doc);
  saveAs(blob, fileName);
  recordAuditEvent({
    group: 'DATA_ACTION',
    type: 'EXPORT_DOCX',
    module: 'Hồ sơ đối tượng',
    targetId: subject.id,
    targetLabel: fileName,
    summary: `Xuất lý lịch đối tượng ${subject.fullName} ra tệp Word (${fileName}).`,
  });
  return fileName;
}
