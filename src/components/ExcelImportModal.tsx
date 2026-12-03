import React, { useRef, useState } from 'react';
import { X, Upload, FileSpreadsheet, Download, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  downloadExcelImportTemplate,
  ExcelParseOutput,
  parseSubjectsExcelFile,
} from '../db/excel';
import { PRESENCE_LABELS, resolveManagementCategoryLabel } from '../types';

interface ExcelImportModalProps {
  open: boolean;
  onClose: () => void;
}

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({ open, onClose }) => {
  const { subjects, sectors, officers, settings, importSubjectsBatch, showToast } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [parseResult, setParseResult] = useState<ExcelParseOutput | null>(null);
  const [fileName, setFileName] = useState('');
  const [overwriteDuplicates, setOverwriteDuplicates] = useState(true);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  if (!open) return null;

  const sectorMap = new Map(sectors.map((s) => [s.id, s.name]));

  const processFile = async (file: File) => {
    const ext = file.name.toLowerCase();
    if (!ext.endsWith('.xlsx') && !ext.endsWith('.xls') && !ext.endsWith('.csv')) {
      showToast('Vui lòng chọn tệp định dạng .xlsx, .xls hoặc .csv', 'error');
      return;
    }
    setParsing(true);
    setFileName(file.name);
    try {
      const result = await parseSubjectsExcelFile(
        file,
        sectors,
        officers,
        subjects,
        settings.managementCategories
      );
      setParseResult(result);
    } catch {
      showToast('Không thể đọc tệp Excel đã chọn. Vui lòng kiểm tra lại định dạng.', 'error');
      setParseResult(null);
      setFileName('');
    } finally {
      setParsing(false);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processFile(file);
  };

  const handleDownloadTemplate = () => {
    downloadExcelImportTemplate(
      sectors,
      officers,
      settings.subjectGroupOptions,
      settings.subjectTypeOptions,
      settings.managementCategories
    );
    showToast('Đã tải tệp Excel mẫu (mau-nhap-doi-tuong.xlsx)');
  };

  const handleConfirmImport = async () => {
    if (!parseResult || parseResult.validRows.length === 0) return;
    setImporting(true);
    await importSubjectsBatch(
      parseResult.validRows.map((r) => r.subject),
      overwriteDuplicates
    );
    setImporting(false);
    setParseResult(null);
    setFileName('');
    onClose();
  };

  const handleCloseModal = () => {
    setParseResult(null);
    setFileName('');
    setIsDragging(false);
    onClose();
  };

  const handleReset = () => {
    setParseResult(null);
    setFileName('');
  };

  const duplicateCount =
    parseResult?.validRows.filter((r) => r.isDuplicateCccd).length ?? 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Nhập hồ sơ đối tượng từ Excel (có mẫu file chuẩn)
            </h2>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            aria-label="Đóng"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Template Download Banner */}
          <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-emerald-900/50 dark:bg-emerald-950/30">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                Bước 1: Tải file Excel mẫu chuẩn (.xlsx)
              </p>
              <p className="text-xs leading-relaxed text-emerald-800/90 dark:text-emerald-200/80">
                File mẫu gồm 2 trang: <strong>MauNhapDoiTuong</strong> (đầy đủ 38 cột thông tin nhân khẩu, ĐKHKTT, ĐỐI TƯỢNG, LOẠI, gia đình, địa bàn) và <strong>HuongDan</strong> (liệt kê sẵn các Tổ dân phố, CSKV & danh mục đang cấu hình).
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              <span>Tải file Excel mẫu (.xlsx)</span>
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleFileSelected}
            className="hidden"
          />

          {!parseResult ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
                isDragging
                  ? 'border-blue-800 bg-blue-50/60 dark:border-blue-500 dark:bg-blue-950/30'
                  : 'border-slate-300 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-950/60'
              }`}
            >
              <Upload className="h-8 w-8 text-slate-400" />
              <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
                Bước 2: Kéo thả hoặc chọn tệp Excel danh sách đối tượng cần nhập
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Hỗ trợ .xlsx, .xls, .csv — đọc và đối soát dữ liệu hoàn toàn ngoại tuyến trên máy
              </p>
              <button
                type="button"
                disabled={parsing}
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>{parsing ? 'Đang đọc dữ liệu...' : 'Chọn tệp Excel từ máy tính'}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    Tệp: <strong>{fileName}</strong>
                  </span>
                  <span>·</span>
                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                    {parseResult.validRows.length} hợp lệ
                  </span>
                  <span>·</span>
                  <span className="font-mono font-semibold text-red-600 dark:text-red-400">
                    {parseResult.errors.length} lỗi
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-xs font-medium text-blue-900 hover:underline dark:text-blue-400"
                >
                  Chọn tệp khác
                </button>
              </div>

              {duplicateCount > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
                  <div className="flex items-center gap-2 font-medium">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      Phát hiện {duplicateCount} hồ sơ có số CMND/CCCD trùng lặp.
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-4">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        checked={overwriteDuplicates}
                        onChange={() => setOverwriteDuplicates(true)}
                      />
                      <span>Cập nhật thông tin mới (giữ nguyên tiền án/ảnh cũ)</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        checked={!overwriteDuplicates}
                        onChange={() => setOverwriteDuplicates(false)}
                      />
                      <span>Bỏ qua hồ sơ trùng CCCD</span>
                    </label>
                  </div>
                </div>
              )}

              {parseResult.errors.length > 0 && (
                <div className="max-h-32 overflow-y-auto rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                  <p className="font-medium">
                    Các dòng không hợp lệ ({parseResult.errors.length} dòng — sẽ được bỏ qua):
                  </p>
                  <ul className="mt-1 list-disc pl-5 space-y-0.5">
                    {parseResult.errors.map((err, i) => (
                      <li key={i}>
                        Dòng {err.rowNumber}: {err.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {parseResult.validRows.length > 0 && (
                <div className="max-h-64 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 dark:bg-slate-950">
                      <tr className="border-b border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400">
                        <th className="px-3 py-2">Dòng</th>
                        <th className="px-3 py-2">Hồ sơ số</th>
                        <th className="px-3 py-2">Họ và tên</th>
                        <th className="px-3 py-2">Ngày sinh</th>
                        <th className="px-3 py-2">CMND/CCCD</th>
                        <th className="px-3 py-2">Tổ dân phố</th>
                        <th className="px-3 py-2">Diện quản lý</th>
                        <th className="px-3 py-2">Hiện diện</th>
                        <th className="px-3 py-2">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {parseResult.validRows.map((r) => (
                        <tr key={r.rowNumber}>
                          <td className="px-3 py-2 font-mono tabular-nums">{r.rowNumber}</td>
                          <td className="px-3 py-2 font-mono whitespace-nowrap">
                            {r.subject.fileCode || '—'}
                          </td>
                          <td className="px-3 py-2 font-medium whitespace-nowrap">
                            {r.subject.fullName}
                          </td>
                          <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                            {r.subject.birthDate || r.subject.birthYear}
                          </td>
                          <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap">
                            {r.subject.cccd || '—'}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {sectorMap.get(r.subject.sectorId) || '—'}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {resolveManagementCategoryLabel(
                              r.subject.category,
                              settings.managementCategories,
                              r.subject.customCategory,
                              false
                            )}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {PRESENCE_LABELS[r.subject.presenceStatus]}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {r.isDuplicateCccd ? (
                              <span className="text-amber-600 dark:text-amber-400">
                                Trùng CCCD
                              </span>
                            ) : (
                              <span className="text-emerald-700 dark:text-emerald-400">
                                Hồ sơ mới
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
          <button
            type="button"
            onClick={handleCloseModal}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
          >
            Đóng
          </button>
          <button
            type="button"
            disabled={!parseResult || parseResult.validRows.length === 0 || importing}
            onClick={handleConfirmImport}
            className="rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {importing
              ? 'Đang nhập...'
              : `Xác nhận nhập (${parseResult?.validRows.length || 0} hồ sơ)`}
          </button>
        </div>
      </div>
    </div>
  );
};
