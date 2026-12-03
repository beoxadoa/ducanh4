import React, { useEffect, useState } from 'react';
import {
  ExternalLink,
  FileDown,
  FileText,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DEFAULT_APP_LOGO,
  PRESENCE_LABELS,
  PRINT_LOGO_CLASSES,
  RESIDENCE_LABELS,
  RISK_LABELS,
  Subject,
  getPrintHeaderFontSizePx,
  getSubjectPhotos,
  getTextAppearanceClass,
  getUnitFontSizeClass,
  normalizeLogoSize,
  resolveManagementCategoryLabel,
} from '../types';
import { formatRecordsSummary } from '../db/storage';
import { escapePrintHtml, printHtmlDocumentA4, safePrintImageSrc } from '../utils/printA4';
import { exportSubjectProfileToDocx } from '../utils/subjectProfileDocx';
import {
  PrintMarginMode,
  PrintOrientation,
  PrintPreferences,
  getActivePrinterLabel,
  readPrintPreferences,
  writePrintPreferences,
} from '../utils/printerPrefs';
import { PrinterSettingsSidebar } from './PrinterSettingsSidebar';

interface ProfilePrintModalProps {
  subject: Subject | null;
  onClose: () => void;
}

const PROFILE_PHOTO_PREFS_KEY = 'profile_photo_prefs_v1';

function readProfilePhotoPrefs(): { includePortrait: boolean; includeAttachments: boolean; orientation: PrintOrientation } {
  try {
    const raw = localStorage.getItem(PROFILE_PHOTO_PREFS_KEY);
    if (!raw) return { includePortrait: true, includeAttachments: true, orientation: 'portrait' };
    const parsed = JSON.parse(raw) as Partial<{
      includePortrait: boolean;
      includeAttachments: boolean;
      orientation: PrintOrientation;
    }>;
    return {
      includePortrait: parsed?.includePortrait !== false,
      includeAttachments: parsed?.includeAttachments !== false,
      orientation: parsed?.orientation === 'landscape' ? 'landscape' : 'portrait',
    };
  } catch {
    return { includePortrait: true, includeAttachments: true, orientation: 'portrait' };
  }
}

function getMarginsMm(orientation: PrintOrientation, marginMode: PrintMarginMode) {
  if (marginMode === 'compact') {
    return { top: 10, right: 12, bottom: 10, left: 12 };
  }
  return orientation === 'landscape'
    ? { top: 20, right: 20, bottom: 20, left: 25 }
    : { top: 20, right: 15, bottom: 20, left: 30 };
}

export const ProfilePrintModal: React.FC<ProfilePrintModalProps> = ({
  subject,
  onClose,
}) => {
  const { sectors, officers, settings, showToast } = useApp();

  const [prefs, setPrefs] = useState<PrintPreferences>(() => readPrintPreferences());
  const [photoOpts, setPhotoOpts] = useState(() => readProfilePhotoPrefs());
  const [showPrinterPanel, setShowPrinterPanel] = useState(true);
  const [isExportingDocx, setIsExportingDocx] = useState(false);
  const [fallbackPrintUrl, setFallbackPrintUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!subject) return;
    document.body.classList.add('printing-profile');
    setFallbackPrintUrl(null);
    return () => {
      document.body.classList.remove('printing-profile');
    };
  }, [subject]);

  if (!subject) return null;

  const updatePrefs = (partial: Partial<PrintPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...partial };
      writePrintPreferences(next);
      return next;
    });
  };

  const updatePhotoOpts = (
    partial: Partial<{ includePortrait: boolean; includeAttachments: boolean; orientation: PrintOrientation }>
  ) => {
    setPhotoOpts((prev) => {
      const next = { ...prev, ...partial };
      try {
        localStorage.setItem(PROFILE_PHOTO_PREFS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const sector = sectors.find((s) => s.id === subject.sectorId);
  const officer = officers.find((o) => o.id === subject.officerId);
  const today = new Date();
  const marginsMm = getMarginsMm(photoOpts.orientation, prefs.marginMode);
  const marginCss = `${marginsMm.top}mm ${marginsMm.right}mm ${marginsMm.bottom}mm ${marginsMm.left}mm`;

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

  const activePrinterLabel = getActivePrinterLabel(prefs);

  const handlePrintProfileA4 = () => {
    const safeLogo = safePrintImageSrc(settings.logoDataUrl || DEFAULT_APP_LOGO);
    const safePortrait = photoOpts.includePortrait ? safePrintImageSrc(subject.photoDataUrl) : '';
    const logoSizePx = normalizeLogoSize(settings.logoSize);
    const printLogoPx = Math.max(36, Math.min(76, Math.round(logoSizePx * 0.72)));
    const unitFontPx = getPrintHeaderFontSizePx(settings.unitStyle, 'unit');
    const wardFontPx = getPrintHeaderFontSizePx(settings.wardStyle, 'ward');

    const houseList = photoOpts.includeAttachments
      ? getSubjectPhotos(subject, 'house')
          .map((src) => safePrintImageSrc(src))
          .filter(Boolean)
      : [];
    const vehicleList = photoOpts.includeAttachments
      ? getSubjectPhotos(subject, 'vehicle')
          .map((src) => safePrintImageSrc(src))
          .filter(Boolean)
      : [];

    const coordsText =
      typeof subject.latitude === 'number' && typeof subject.longitude === 'number'
        ? `Tọa độ: ${subject.latitude.toFixed(6)}, ${subject.longitude.toFixed(6)}`
        : 'Chưa cập nhật tọa độ';
    const gpsDisplay = subject.locationNote?.trim()
      ? `${coordsText} — ${subject.locationNote}`
      : coordsText;

    const photoSectionsHtml =
      houseList.length === 0 && vehicleList.length === 0
        ? ''
        : `
          ${
            houseList.length > 0
              ? `<div class="photo-box">
                  <div class="photo-box-title">Ảnh nhà ở / Nơi sinh sống (${houseList.length} ảnh)</div>
                  <div class="photo-grid">
                    ${houseList
                      .map(
                        (src, idx) =>
                          `<img src="${escapePrintHtml(src)}" alt="Ảnh nhà ${idx + 1}" />`
                      )
                      .join('')}
                  </div>
                </div>`
              : ''
          }
          ${
            vehicleList.length > 0
              ? `<div class="photo-box">
                  <div class="photo-box-title">Ảnh phương tiện di chuyển (${vehicleList.length} ảnh)</div>
                  <div class="photo-grid">
                    ${vehicleList
                      .map(
                        (src, idx) =>
                          `<img src="${escapePrintHtml(src)}" alt="Ảnh phương tiện ${idx + 1}" />`
                      )
                      .join('')}
                  </div>
                </div>`
              : ''
          }
        `;

    const fullHtml = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Ly-lich-${escapePrintHtml(subject.fileCode || subject.fullName)}</title>
  <style>
    @page { size: A4 ${photoOpts.orientation}; margin: ${marginCss}; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #0f172a;
      font-family: "Times New Roman", Times, Georgia, serif;
      font-size: 12px;
      line-height: 1.42;
    }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
    }
    .unit-block { display: flex; align-items: center; gap: 10px; }
    .unit-title { font-weight: 700; text-transform: uppercase; font-size: ${unitFontPx}px; }
    .unit-sub { color: #475569; margin-top: 2px; font-size: ${wardFontPx}px; }
    .file-code { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 11px; margin-top: 2px; }
    .nation-block { text-align: center; }
    .nation-title { font-weight: 700; text-transform: uppercase; }
    .nation-motto { font-weight: 700; text-decoration: underline; text-underline-offset: 4px; margin-top: 2px; }
    .title-row {
      margin-top: 16px;
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 20px;
    }
    .title-center { flex: 1; text-align: center; padding-top: 8px; }
    .title-center h1 { margin: 0; font-size: 17px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.4px; }
    .title-meta { margin-top: 4px; font-size: 11.5px; color: #334155; }
    .portrait-box {
      width: 28mm;
      height: 36mm;
      border: 1px solid #64748b;
      background: #f8fafc;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      flex-shrink: 0;
      font-size: 11px;
      color: #64748b;
      text-align: center;
    }
    .portrait-box img { width: 100%; height: 100%; object-fit: cover; }
    h2 {
      margin: 16px 0 6px 0;
      padding-bottom: 3px;
      border-bottom: 1px solid #64748b;
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
    }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    td {
      border: 1px solid #94a3b8;
      padding: 5px 8px;
      vertical-align: top;
      text-align: left;
    }
    tr { break-inside: avoid; page-break-inside: avoid; }
    .half { width: 50%; }
    .mono { font-family: ui-monospace, SFMono-Regular, monospace; }
    .pre { white-space: pre-line; margin-top: 3px; }
    .upper { text-transform: uppercase; font-weight: 700; }
    .photo-box {
      margin-top: 10px;
      border: 1px solid #94a3b8;
      padding: 8px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .photo-box-title { font-size: 11px; font-weight: 700; text-transform: uppercase; margin-bottom: 6px; }
    .photo-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
    .photo-grid img { width: 100%; height: 82px; object-fit: cover; border: 1px solid #cbd5e1; }
    .signatures {
      margin-top: 24px;
      display: grid;
      grid-template-columns: 1fr 1fr;
      text-align: center;
      font-size: 12px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .sig-title { font-weight: 700; text-transform: uppercase; margin-top: 2px; }
    .sig-italic { font-style: italic; color: #475569; margin-top: 2px; }
    .sig-name { margin-top: 52px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="doc-header">
    <div class="unit-block">
      ${safeLogo ? `<img src="${escapePrintHtml(safeLogo)}" alt="Logo" style="height:${printLogoPx}px;width:${printLogoPx}px;object-fit:contain;" />` : ''}
      <div>
        <div class="unit-title">${escapePrintHtml(settings.unitName)}</div>
        <div class="unit-sub">Tổ Cảnh sát khu vực</div>
        <div class="file-code">Hồ sơ số: <strong>${escapePrintHtml(subject.fileCode || '—')}</strong></div>
      </div>
    </div>
    <div class="nation-block">
      <div class="nation-title">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
      <div class="nation-motto">Độc lập - Tự do - Hạnh phúc</div>
    </div>
  </div>

  <div class="title-row">
    <div class="title-center">
      <h1>LÝ LỊCH ĐỐI TƯỢNG QUẢN LÝ</h1>
      <div class="title-meta">
        Tổ dân phố: <strong>${escapePrintHtml(sector?.name || '—')}</strong> · CSKV phụ trách: <strong>${escapePrintHtml(officer ? `${officer.rank} ${officer.fullName}` : '—')}</strong>
      </div>
      <div class="title-meta">
        Hiện diện: <strong>${escapePrintHtml(PRESENCE_LABELS[subject.presenceStatus || 'CO_MAT'])}</strong> · Cư trú: <strong>${escapePrintHtml(RESIDENCE_LABELS[subject.residenceStatus])}</strong> · Nguy cơ: <strong>${escapePrintHtml(RISK_LABELS[subject.riskLevel])}</strong>
      </div>
    </div>
    ${
      photoOpts.includePortrait
        ? `<div class="portrait-box">
            ${
              safePortrait
                ? `<img src="${escapePrintHtml(safePortrait)}" alt="${escapePrintHtml(subject.fullName)}" />`
                : '<span>Chưa có ảnh</span>'
            }
          </div>`
        : ''
    }
  </div>

  <h2>I. Thông tin nhân khẩu</h2>
  <table>
    <tbody>
      <tr>
        <td class="half"><strong>1. Họ và tên:</strong> <span class="upper">${escapePrintHtml(subject.fullName || '—')}</span></td>
        <td class="half"><strong>2. Tên gọi khác:</strong> ${escapePrintHtml(subject.otherName || '—')}</td>
      </tr>
      <tr>
        <td><strong>3. Ngày, tháng, năm sinh:</strong> <span class="mono">${escapePrintHtml(subject.birthDate || subject.birthYear || '—')}</span></td>
        <td><strong>4. Giới tính:</strong> ${escapePrintHtml(subject.gender || '—')}</td>
      </tr>
      <tr>
        <td><strong>5. Dân tộc:</strong> ${escapePrintHtml(subject.ethnicity || '—')}</td>
        <td><strong>6. Quốc tịch:</strong> ${escapePrintHtml(subject.nationality || '—')}</td>
      </tr>
      <tr>
        <td><strong>7. Tôn giáo:</strong> ${escapePrintHtml(subject.religion || '—')}</td>
        <td><strong>8. Số điện thoại:</strong> <span class="mono">${escapePrintHtml(subject.phone || '—')}</span></td>
      </tr>
      <tr>
        <td><strong>9. Số CMND / CCCD:</strong> <span class="mono"><strong>${escapePrintHtml(subject.cccd || '—')}</strong></span></td>
        <td><strong>10. Số hộ chiếu:</strong> <span class="mono">${escapePrintHtml(subject.passportNumber || '—')}</span></td>
      </tr>
      <tr>
        <td><strong>11. Tình trạng hôn nhân:</strong> ${escapePrintHtml(subject.maritalStatus || '—')}</td>
        <td><strong>12. Trình độ học vấn:</strong> ${escapePrintHtml(subject.educationLevel || '—')}</td>
      </tr>
      <tr>
        <td><strong>13. Nghề nghiệp:</strong> ${escapePrintHtml(subject.occupation || '—')}</td>
        <td><strong>14. Quê quán:</strong> ${escapePrintHtml(subject.hometown || '—')}</td>
      </tr>
      <tr>
        <td colspan="2"><strong>15. Nơi thường trú:</strong> ${escapePrintHtml(subject.permanentAddress || '—')}</td>
      </tr>
      <tr>
        <td colspan="2"><strong>16. Nơi ở hiện tại:</strong> ${escapePrintHtml(subject.currentAddress || '—')}</td>
      </tr>
    </tbody>
  </table>

  <h2>II. Nội dung đối tượng quản lý</h2>
  <table>
    <tbody>
      <tr>
        <td class="half"><strong>17. ĐỐI TƯỢNG:</strong> ${escapePrintHtml(subject.subjectGroup || '—')}</td>
        <td class="half"><strong>18. LOẠI:</strong> ${escapePrintHtml(subject.subjectClassification || '—')}</td>
      </tr>
      <tr>
        <td><strong>19. DANH MỤC:</strong> <span class="mono">${escapePrintHtml(subject.catalogCode || '—')}</span></td>
        <td><strong>20. HỆ:</strong> <span class="mono">${escapePrintHtml(subject.systemCode || '—')}</span></td>
      </tr>
      <tr>
        <td><strong>21. HỒ SƠ SỐ:</strong> <span class="mono">${escapePrintHtml(subject.fileCode || '—')}</span></td>
        <td><strong>22. Diện quản lý tổng hợp:</strong> ${escapePrintHtml(displayCategory)}</td>
      </tr>
      <tr>
        <td colspan="2"><strong>23. Tiền án, tiền sự (nếu có):</strong><div class="pre">${escapePrintHtml(criminalHistoryDisplay || 'Chưa ghi nhận tiền án, tiền sự.')}</div></td>
      </tr>
      <tr>
        <td colspan="2"><strong>24. Đặc điểm, mối quan hệ cần chú ý:</strong><div class="pre">${escapePrintHtml(subject.characteristicsAndRelations || '—')}</div></td>
      </tr>
      <tr>
        <td colspan="2"><strong>25. Biểu hiện hoạt động và phân loại đối tượng:</strong><div class="pre">${escapePrintHtml(subject.activityAndClassification || '—')}</div></td>
      </tr>
      <tr>
        <td colspan="2"><strong>26. Các thay đổi khác:</strong><div class="pre">${escapePrintHtml(subject.otherChanges || '—')}</div></td>
      </tr>
      <tr>
        <td><strong>27. Tên cha:</strong> ${escapePrintHtml(subject.fatherName || '—')}</td>
        <td><strong>28. Tên mẹ:</strong> ${escapePrintHtml(subject.motherName || '—')}</td>
      </tr>
      <tr>
        <td colspan="2"><strong>29. Thân nhân khác:</strong><div class="pre">${escapePrintHtml(otherRelativesDisplay || '—')}</div></td>
      </tr>
      <tr>
        <td colspan="2"><strong>30. Phương tiện di chuyển:</strong><div class="pre">${escapePrintHtml(subject.vehicleInfo || '—')}</div></td>
      </tr>
      <tr>
        <td colspan="2"><strong>31. Định vị vị trí đang sinh sống (GPS &amp; Mô tả thực địa):</strong><div class="pre">${escapePrintHtml(gpsDisplay)}</div></td>
      </tr>
      <tr>
        <td colspan="2"><strong>32. Ghi chú nghiệp vụ:</strong><div class="pre">${escapePrintHtml(subject.notes || 'Không có ghi chú bổ sung.')}</div></td>
      </tr>
    </tbody>
  </table>

  ${photoSectionsHtml}

  <div class="signatures">
    <div>
      <div class="sig-title">CHỈ HUY ${escapePrintHtml(settings.unitName === 'Quản lý đối tượng' ? 'ĐƠN VỊ' : settings.unitName)}</div>
      <div class="sig-italic">(Ký tên, đóng dấu)</div>
    </div>
    <div>
      <div class="sig-italic">${escapePrintHtml(settings.wardName)}, ngày ${today.getDate()} tháng ${today.getMonth() + 1} năm ${today.getFullYear()}</div>
      <div class="sig-title">CÁN BỘ LẬP / CSKV PHỤ TRÁCH</div>
      <div class="sig-name">${escapePrintHtml(officer ? `${officer.rank} ${officer.fullName}` : '')}</div>
    </div>
  </div>
</body>
</html>`;

    printHtmlDocumentA4(fullHtml, {
      printerLabel: prefs.printerMode === 'system' ? undefined : activePrinterLabel,
      copies: prefs.copies,
      forceStandaloneTab: prefs.forceStandaloneTab,
      onFallbackTab: (url) => {
        setFallbackPrintUrl(url);
        showToast('Đang mở giao diện chọn máy in ở tab in A4...');
      },
    });
  };

  const handleExportProfileDocx = async () => {
    if (isExportingDocx) return;
    setIsExportingDocx(true);
    try {
      const fileName = await exportSubjectProfileToDocx({
        subject,
        sector,
        officer,
        settings,
      });
      showToast(`Đã xuất lý lịch đối tượng (${fileName})`);
    } catch {
      showToast('Không thể xuất tệp Word (.docx). Vui lòng thử lại.', 'error');
    } finally {
      setIsExportingDocx(false);
    }
  };

  const houseList = getSubjectPhotos(subject, 'house');
  const vehicleList = getSubjectPhotos(subject, 'vehicle');

  return (
    <div className="profile-print-overlay fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-2 sm:p-4 print:static print:block print:bg-white print:p-0">
      <div className="profile-print-container flex h-[94vh] max-h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 print:h-auto print:max-h-none print:max-w-none print:border-none print:shadow-none">
        {/* Preview Toolbar */}
        <div className="no-print shrink-0 border-b border-slate-200 px-4 py-3 sm:px-5 space-y-2 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <FileText className="h-4 w-4 text-blue-900 dark:text-blue-400" />
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Xem trước &amp; Chọn máy in — Lý lịch đối tượng (A4)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPrinterPanel((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  showPrinterPanel
                    ? 'border-blue-900 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
                }`}
              >
                {showPrinterPanel ? (
                  <PanelLeftClose className="h-3.5 w-3.5" />
                ) : (
                  <PanelLeftOpen className="h-3.5 w-3.5" />
                )}
                <span>{showPrinterPanel ? 'Ẩn chọn máy in' : 'Chọn máy in'}</span>
              </button>

              <button
                type="button"
                onClick={handleExportProfileDocx}
                disabled={isExportingDocx}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-800/30 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-900 hover:bg-blue-100 disabled:opacity-60 dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-200 dark:hover:bg-blue-950/70 whitespace-nowrap"
              >
                {isExportingDocx ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileDown className="h-3.5 w-3.5" />
                )}
                <span>{isExportingDocx ? 'Đang xuất...' : 'Xuất .docx'}</span>
              </button>

              <button
                type="button"
                onClick={handlePrintProfileA4}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>In lý lịch (A4)</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <X className="h-3.5 w-3.5" />
                <span>Đóng</span>
              </button>
            </div>
          </div>

          {fallbackPrintUrl && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
              <span>
                Nếu hộp thoại chọn máy in chưa tự mở do trình duyệt chặn cửa sổ bật lên, bấm nút bên phải:
              </span>
              <a
                href={fallbackPrintUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-900 px-3 py-1 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Mở trang chọn máy in (A4)</span>
              </a>
            </div>
          )}
        </div>

        {/* Split Body: Left Printer Setup + Right Live Preview */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row print:block print:overflow-visible">
          {showPrinterPanel && (
            <PrinterSettingsSidebar
              prefs={prefs}
              onUpdatePrefs={updatePrefs}
              orientation={photoOpts.orientation}
              onChangeOrientation={(o) => updatePhotoOpts({ orientation: o })}
              onPrintNow={handlePrintProfileA4}
              extraOptions={
                <div className="space-y-1.5">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    4. Nội dung ảnh kèm theo
                  </p>
                  <label className="flex cursor-pointer items-center gap-2 text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={photoOpts.includePortrait}
                      onChange={(e) =>
                        updatePhotoOpts({ includePortrait: e.target.checked })
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300 accent-blue-900"
                    />
                    <span>Kèm ảnh chân dung đối tượng</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={photoOpts.includeAttachments}
                      onChange={(e) =>
                        updatePhotoOpts({ includeAttachments: e.target.checked })
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300 accent-blue-900"
                    />
                    <span>Kèm ảnh nhà ở &amp; phương tiện</span>
                  </label>
                </div>
              }
            />
          )}

          {/* Printable A4 Sheet Preview */}
          <div className="min-h-0 flex-1 overflow-auto bg-[#f1f5f9] p-4 sm:p-6 dark:bg-slate-950 print:overflow-visible print:bg-white print:p-0">
            <div className="no-print mx-auto mb-3 flex max-w-[297mm] flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white/90 px-3 py-1.5 text-[11px] text-slate-600 shadow-xs dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-300">
              <span>
                Đang xem trước · Máy in:{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {activePrinterLabel}
                </strong>
              </span>
              <span className="font-mono tabular-nums">
                {photoOpts.orientation === 'landscape' ? 'A4 Ngang' : 'A4 Dọc'} · Lề{' '}
                {marginsMm.top}/{marginsMm.right}/{marginsMm.bottom}/{marginsMm.left}mm ·{' '}
                {prefs.copies} bản · {prefs.previewZoom}%
              </span>
            </div>

            <div
              id="profile-print-sheet"
              style={{
                width: photoOpts.orientation === 'landscape' ? '297mm' : '210mm',
                minHeight: photoOpts.orientation === 'landscape' ? '210mm' : '297mm',
                padding: marginCss,
                zoom: prefs.previewZoom / 100,
              }}
              className="print-surface mx-auto rounded-lg border border-slate-300 bg-white text-slate-900 shadow-sm print:w-auto print:min-h-0 print:border-none print:p-0 print:shadow-none"
            >
              {/* Institutional Header */}
              <div className="flex items-start justify-between gap-4 text-xs">
                <div className="flex items-center gap-2.5">
                  <img
                    src={settings.logoDataUrl || DEFAULT_APP_LOGO}
                    alt="Logo đơn vị"
                    referrerPolicy="no-referrer"
                    className={`${PRINT_LOGO_CLASSES[normalizeLogoSize(settings.logoSize)]} object-contain`}
                  />
                  <div>
                    <p
                      className={`font-bold uppercase ${getUnitFontSizeClass(settings.unitStyle, 'print')} ${getTextAppearanceClass(settings.unitStyle)}`}
                      style={settings.unitStyle?.color ? { color: settings.unitStyle.color } : undefined}
                    >
                      {settings.unitName}
                    </p>
                    <p className="mt-0.5 text-slate-600">Tổ Cảnh sát khu vực</p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-700">
                      Hồ sơ số: <strong>{subject.fileCode || '—'}</strong>
                    </p>
                  </div>
                </div>

                <div className="text-center">
                  <p className="font-bold uppercase">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
                  <p className="mt-0.5 font-semibold underline underline-offset-4">
                    Độc lập - Tự do - Hạnh phúc
                  </p>
                </div>
              </div>

              {/* Title + Top-right Portrait Box */}
              <div className="mt-5 flex items-start justify-between gap-6">
                <div className="flex-1 pt-3 text-center">
                  <h1 className="text-lg font-bold uppercase tracking-wide">
                    LÝ LỊCH ĐỐI TƯỢNG QUẢN LÝ
                  </h1>
                  <p className="mt-1 text-xs text-slate-600">
                    Tổ dân phố: <strong>{sector?.name || '—'}</strong> · CSKV phụ trách:{' '}
                    <strong>{officer ? `${officer.rank} ${officer.fullName}` : '—'}</strong>
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    Hiện diện:{' '}
                    <strong>{PRESENCE_LABELS[subject.presenceStatus || 'CO_MAT']}</strong> · Cư
                    trú: <strong>{RESIDENCE_LABELS[subject.residenceStatus]}</strong> · Nguy cơ:{' '}
                    <strong>{RISK_LABELS[subject.riskLevel]}</strong>
                  </p>
                </div>

                {photoOpts.includePortrait && (
                  <div className="flex h-36 w-28 shrink-0 items-center justify-center overflow-hidden border border-slate-500 bg-slate-50 text-center text-[11px] text-slate-500">
                    {subject.photoDataUrl ? (
                      <img
                        src={subject.photoDataUrl}
                        alt={subject.fullName}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="px-2">Chưa có ảnh</span>
                    )}
                  </div>
                )}
              </div>

              {/* Section I: Demographic Information */}
              <div className="mt-5">
                <h2 className="border-b border-slate-400 pb-1 text-xs font-bold uppercase tracking-wide">
                  I. Thông tin nhân khẩu
                </h2>
                <table className="mt-2.5 w-full border-collapse border border-slate-400 text-xs">
                  <tbody>
                    <tr>
                      <td className="w-1/2 border border-slate-300 px-2.5 py-1.5">
                        <strong>1. Họ và tên:</strong>{' '}
                        <span className="uppercase font-semibold">{subject.fullName || '—'}</span>
                      </td>
                      <td className="w-1/2 border border-slate-300 px-2.5 py-1.5">
                        <strong>2. Tên gọi khác:</strong> {subject.otherName || '—'}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        <strong>3. Ngày, tháng, năm sinh:</strong>{' '}
                        <span className="font-mono">
                          {subject.birthDate || subject.birthYear || '—'}
                        </span>
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        <strong>4. Giới tính:</strong> {subject.gender || '—'}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        <strong>5. Dân tộc:</strong> {subject.ethnicity || '—'}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        <strong>6. Quốc tịch:</strong> {subject.nationality || '—'}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        <strong>7. Tôn giáo:</strong> {subject.religion || '—'}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        <strong>8. Số điện thoại:</strong>{' '}
                        <span className="font-mono">{subject.phone || '—'}</span>
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        <strong>9. Số CMND / CCCD:</strong>{' '}
                        <span className="font-mono font-semibold">{subject.cccd || '—'}</span>
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        <strong>10. Số hộ chiếu:</strong>{' '}
                        <span className="font-mono">{subject.passportNumber || '—'}</span>
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        <strong>11. Tình trạng hôn nhân:</strong> {subject.maritalStatus || '—'}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        <strong>12. Trình độ học vấn:</strong> {subject.educationLevel || '—'}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        <strong>13. Nghề nghiệp:</strong> {subject.occupation || '—'}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        <strong>14. Quê quán:</strong> {subject.hometown || '—'}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} className="border border-slate-300 px-2.5 py-1.5">
                        <strong>15. Nơi thường trú:</strong> {subject.permanentAddress || '—'}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} className="border border-slate-300 px-2.5 py-1.5">
                        <strong>16. Nơi ở hiện tại:</strong> {subject.currentAddress || '—'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Section II: Subject Management Details */}
              <div className="mt-5">
                <h2 className="border-b border-slate-400 pb-1 text-xs font-bold uppercase tracking-wide">
                  II. Nội dung đối tượng quản lý
                </h2>
                <table className="mt-2.5 w-full border-collapse border border-slate-400 text-xs">
                  <tbody>
                    <tr>
                      <td className="w-1/2 border border-slate-300 px-2.5 py-1.5">
                        <strong>17. ĐỐI TƯỢNG:</strong> {subject.subjectGroup || '—'}
                      </td>
                      <td className="w-1/2 border border-slate-300 px-2.5 py-1.5">
                        <strong>18. LOẠI:</strong> {subject.subjectClassification || '—'}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        <strong>19. DANH MỤC:</strong>{' '}
                        <span className="font-mono">{subject.catalogCode || '—'}</span>
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        <strong>20. HỆ:</strong>{' '}
                        <span className="font-mono">{subject.systemCode || '—'}</span>
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        <strong>21. HỒ SƠ SỐ:</strong>{' '}
                        <span className="font-mono">{subject.fileCode || '—'}</span>
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        <strong>22. Diện quản lý tổng hợp:</strong> {displayCategory}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} className="border border-slate-300 px-2.5 py-1.5">
                        <p className="font-bold">23. Tiền án, tiền sự (nếu có):</p>
                        <p className="mt-1 whitespace-pre-line leading-relaxed">
                          {criminalHistoryDisplay || 'Chưa ghi nhận tiền án, tiền sự.'}
                        </p>
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} className="border border-slate-300 px-2.5 py-1.5">
                        <p className="font-bold">24. Đặc điểm, mối quan hệ cần chú ý:</p>
                        <p className="mt-1 whitespace-pre-line leading-relaxed">
                          {subject.characteristicsAndRelations || '—'}
                        </p>
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} className="border border-slate-300 px-2.5 py-1.5">
                        <p className="font-bold">25. Biểu hiện hoạt động và phân loại đối tượng:</p>
                        <p className="mt-1 whitespace-pre-line leading-relaxed">
                          {subject.activityAndClassification || '—'}
                        </p>
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} className="border border-slate-300 px-2.5 py-1.5">
                        <p className="font-bold">26. Các thay đổi khác:</p>
                        <p className="mt-1 whitespace-pre-line leading-relaxed">
                          {subject.otherChanges || '—'}
                        </p>
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        <strong>27. Tên cha:</strong> {subject.fatherName || '—'}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5">
                        <strong>28. Tên mẹ:</strong> {subject.motherName || '—'}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} className="border border-slate-300 px-2.5 py-1.5">
                        <p className="font-bold">29. Thân nhân khác:</p>
                        <p className="mt-1 whitespace-pre-line leading-relaxed">
                          {otherRelativesDisplay || '—'}
                        </p>
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} className="border border-slate-300 px-2.5 py-1.5">
                        <p className="font-bold">30. Phương tiện di chuyển:</p>
                        <p className="mt-1 whitespace-pre-line leading-relaxed">
                          {subject.vehicleInfo || '—'}
                        </p>
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} className="border border-slate-300 px-2.5 py-1.5">
                        <p className="font-bold">31. Định vị vị trí đang sinh sống (GPS &amp; Mô tả thực địa):</p>
                        <p className="mt-1 whitespace-pre-line leading-relaxed">
                          {typeof subject.latitude === 'number' &&
                          typeof subject.longitude === 'number' ? (
                            <span className="font-mono font-semibold">
                              Tọa độ: {subject.latitude.toFixed(6)}, {subject.longitude.toFixed(6)}
                            </span>
                          ) : (
                            'Chưa cập nhật tọa độ'
                          )}
                          {subject.locationNote?.trim() ? ` — ${subject.locationNote}` : ''}
                        </p>
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} className="border border-slate-300 px-2.5 py-1.5">
                        <p className="font-bold">32. Ghi chú nghiệp vụ:</p>
                        <p className="mt-1 whitespace-pre-line leading-relaxed">
                          {subject.notes || 'Không có ghi chú bổ sung.'}
                        </p>
                      </td>
                    </tr>
                  </tbody>
                </table>

                {photoOpts.includeAttachments && (houseList.length > 0 || vehicleList.length > 0) && (
                  <div className="mt-4 space-y-3">
                    {houseList.length > 0 && (
                      <div className="border border-slate-300 p-2.5">
                        <p className="mb-2 text-[11px] font-bold uppercase">
                          Ảnh nhà ở / Nơi sinh sống ({houseList.length} ảnh)
                        </p>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                          {houseList.map((src, idx) => (
                            <img
                              key={`print-house-${idx}`}
                              src={src}
                              alt={`Ảnh nhà ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="h-24 w-full border border-slate-200 object-cover"
                            />
                          ))}
                        </div>
                      </div>
                    )}
                    {vehicleList.length > 0 && (
                      <div className="border border-slate-300 p-2.5">
                        <p className="mb-2 text-[11px] font-bold uppercase">
                          Ảnh phương tiện di chuyển ({vehicleList.length} ảnh)
                        </p>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                          {vehicleList.map((src, idx) => (
                            <img
                              key={`print-vehicle-${idx}`}
                              src={src}
                              alt={`Ảnh phương tiện ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="h-24 w-full border border-slate-200 object-cover"
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Footer & Signatures */}
              <div className="mt-7 grid grid-cols-2 text-center text-xs">
                <div>
                  <p className="font-bold uppercase">
                    CHỈ HUY {settings.unitName === 'Quản lý đối tượng' ? 'ĐƠN VỊ' : settings.unitName}
                  </p>
                  <p className="mt-1 text-[11px] italic text-slate-500">(Ký tên, đóng dấu)</p>
                </div>
                <div>
                  <p className="italic">
                    {settings.wardName}, ngày {today.getDate()} tháng {today.getMonth() + 1} năm{' '}
                    {today.getFullYear()}
                  </p>
                  <p className="mt-1 font-bold uppercase">CÁN BỘ LẬP / CSKV PHỤ TRÁCH</p>
                  <p className="mt-14 font-semibold">
                    {officer ? `${officer.rank} ${officer.fullName}` : ''}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
