import React, { useState } from 'react';
import { Check, FileEdit, Minus, Plus, Printer, Trash2 } from 'lucide-react';
import {
  PrintMarginMode,
  PrintOrientation,
  PrintPreferences,
  getActivePrinterLabel,
} from '../utils/printerPrefs';

interface PrinterSettingsSidebarProps {
  prefs: PrintPreferences;
  onUpdatePrefs: (partial: Partial<PrintPreferences>) => void;
  orientation: PrintOrientation;
  onChangeOrientation: (orientation: PrintOrientation) => void;
  showMarginSelector?: boolean;
  isPrinting?: boolean;
  onPrintNow: () => void;
  extraOptions?: React.ReactNode;
  reportContentPanel?: React.ReactNode;
  reportSettingsDirty?: boolean;
  defaultTab?: 'content' | 'printer';
}

export const PrinterSettingsSidebar: React.FC<PrinterSettingsSidebarProps> = ({
  prefs,
  onUpdatePrefs,
  orientation,
  onChangeOrientation,
  showMarginSelector = true,
  isPrinting = false,
  onPrintNow,
  extraOptions,
  reportContentPanel,
  reportSettingsDirty = false,
  defaultTab = 'content',
}) => {
  const [newPrinterInput, setNewPrinterInput] = useState('');
  const [activeTab, setActiveTab] = useState<'content' | 'printer'>(
    reportContentPanel ? defaultTab : 'printer'
  );

  const handleAddPrinter = () => {
    const clean = newPrinterInput.trim();
    if (!clean) return;
    const nextSaved = prefs.savedPrinters.includes(clean)
      ? prefs.savedPrinters
      : [clean, ...prefs.savedPrinters];
    onUpdatePrefs({
      printerMode: 'custom',
      customPrinterName: clean,
      savedPrinters: nextSaved,
    });
    setNewPrinterInput('');
  };

  const handleRemovePrinter = (name: string) => {
    const nextSaved = prefs.savedPrinters.filter((p) => p !== name);
    const removingActive = prefs.printerMode === 'custom' && prefs.customPrinterName === name;
    onUpdatePrefs({
      savedPrinters: nextSaved,
      customPrinterName: removingActive ? '' : prefs.customPrinterName,
      printerMode: removingActive ? 'system' : prefs.printerMode,
    });
  };

  const effectiveTab = reportContentPanel ? activeTab : 'printer';

  return (
    <aside
      className={`no-print flex w-full shrink-0 flex-col border-b border-slate-200 bg-white lg:border-b-0 lg:border-r dark:border-slate-800 dark:bg-slate-900 ${
        reportContentPanel ? 'lg:w-[348px]' : 'lg:w-80'
      }`}
    >
      {reportContentPanel ? (
        <div className="border-b border-slate-200 px-3 pt-2.5 pb-2 dark:border-slate-800">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('content')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                effectiveTab === 'content'
                  ? 'bg-white text-[#1E3A2F] shadow-xs dark:bg-slate-900 dark:text-emerald-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <FileEdit className="h-3.5 w-3.5 shrink-0" />
              <span>Nội dung báo cáo</span>
              {reportSettingsDirty && (
                <span
                  className="h-2 w-2 rounded-full bg-amber-500"
                  title="Có thay đổi chưa lưu mặc định"
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('printer')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                effectiveTab === 'printer'
                  ? 'bg-white text-blue-900 shadow-xs dark:bg-slate-900 dark:text-blue-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Printer className="h-3.5 w-3.5 shrink-0" />
              <span>Chọn máy in</span>
            </button>
          </div>
          <p className="mt-1.5 px-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Đích in:{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {getActivePrinterLabel(prefs)}
            </strong>
          </p>
        </div>
      ) : (
        <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Printer className="h-4 w-4 text-blue-900 dark:text-blue-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-900 dark:text-slate-100">
              Chọn máy in trước khi in
            </h3>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Đích đang chọn:{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {getActivePrinterLabel(prefs)}
            </strong>
          </p>
        </div>
      )}

      {effectiveTab === 'content' && reportContentPanel ? (
        <div className="flex-1 overflow-y-auto px-3.5 py-3 text-xs">{reportContentPanel}</div>
      ) : (
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3.5 text-xs">
          {/* 1. Printer Destination */}
          <div className="space-y-2">
            <p className="font-semibold text-slate-900 dark:text-slate-100">1. Máy in / Đích in</p>

          <label
            className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2 transition-colors ${
              prefs.printerMode === 'system'
                ? 'border-blue-900 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
            }`}
          >
            <input
              type="radio"
              name="sidebarPrinterMode"
              checked={prefs.printerMode === 'system'}
              onChange={() => onUpdatePrefs({ printerMode: 'system' })}
              className="mt-0.5 accent-blue-900"
            />
            <div>
              <p className="font-medium text-slate-900 dark:text-slate-100">
                Máy in mặc định hệ thống
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Chọn trực tiếp máy in kết nối trên Windows / trình duyệt khi bấm In
              </p>
            </div>
          </label>

          <label
            className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2 transition-colors ${
              prefs.printerMode === 'pdf'
                ? 'border-blue-900 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
            }`}
          >
            <input
              type="radio"
              name="sidebarPrinterMode"
              checked={prefs.printerMode === 'pdf'}
              onChange={() => onUpdatePrefs({ printerMode: 'pdf' })}
              className="mt-0.5 accent-blue-900"
            />
            <div>
              <p className="font-medium text-slate-900 dark:text-slate-100">
                Lưu thành tệp PDF
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Chọn Save as PDF / Microsoft Print to PDF ở hộp thoại in
              </p>
            </div>
          </label>

          <div
            className={`rounded-lg border p-2 space-y-2 transition-colors ${
              prefs.printerMode === 'custom'
                ? 'border-blue-900 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="radio"
                name="sidebarPrinterMode"
                checked={prefs.printerMode === 'custom'}
                onChange={() =>
                  onUpdatePrefs({
                    printerMode: 'custom',
                    customPrinterName:
                      prefs.customPrinterName || prefs.savedPrinters[0] || '',
                  })
                }
                className="mt-0.5 accent-blue-900"
              />
              <div>
                <p className="font-medium text-slate-900 dark:text-slate-100">
                  Máy in tại đơn vị
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Chọn hoặc thêm tên máy in văn phòng
                </p>
              </div>
            </label>

            <div className="pl-5 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {prefs.savedPrinters.map((printerName) => {
                  const selected =
                    prefs.printerMode === 'custom' &&
                    prefs.customPrinterName === printerName;
                  return (
                    <div
                      key={printerName}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] ${
                        selected
                          ? 'border-blue-900 bg-blue-900 text-white dark:border-blue-500 dark:bg-blue-600'
                          : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePrefs({
                            printerMode: 'custom',
                            customPrinterName: printerName,
                          })
                        }
                        className="inline-flex items-center gap-1 font-medium"
                      >
                        {selected && <Check className="h-3 w-3" />}
                        <span>{printerName}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemovePrinter(printerName)}
                        aria-label={`Xóa ${printerName}`}
                        className="ml-0.5 opacity-70 hover:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newPrinterInput}
                  onChange={(e) => setNewPrinterInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddPrinter();
                    }
                  }}
                  placeholder="Tên máy in mới..."
                  className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-900 focus:border-blue-800 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={handleAddPrinter}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Plus className="h-3 w-3" />
                  <span>Thêm</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Copies & Orientation */}
        <div className="space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-800">
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            2. Số bản &amp; Khổ giấy A4
          </p>

          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-700 dark:text-slate-300">Số bản in:</span>
            <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950">
              <button
                type="button"
                onClick={() =>
                  onUpdatePrefs({ copies: Math.max(1, prefs.copies - 1) })
                }
                aria-label="Giảm số bản in"
                className="px-2 py-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[2.25rem] text-center font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {prefs.copies}
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdatePrefs({ copies: Math.min(20, prefs.copies + 1) })
                }
                aria-label="Tăng số bản in"
                className="px-2 py-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'portrait', label: 'A4 Dọc' },
                { id: 'landscape', label: 'A4 Ngang' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeOrientation(opt.id)}
                className={`rounded-lg border px-2.5 py-1.5 font-medium transition-colors ${
                  orientation === opt.id
                    ? 'border-blue-900 bg-blue-900 text-white dark:border-blue-500 dark:bg-blue-600'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {showMarginSelector && (
            <div>
              <p className="mb-1 text-[11px] text-slate-600 dark:text-slate-400">Lề trang in:</p>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'nd30', label: 'Chuẩn NĐ 30' },
                    { id: 'compact', label: 'Gọn (10/12mm)' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdatePrefs({ marginMode: opt.id as PrintMarginMode })}
                    className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                      prefs.marginMode === opt.id
                        ? 'border-blue-900 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 3. Preview Zoom */}
        <div className="space-y-1.5 border-t border-slate-200 pt-3 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              3. Thu phóng xem trước
            </span>
            <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              {prefs.previewZoom}%
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {[75, 90, 100].map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => onUpdatePrefs({ previewZoom: z })}
                className={`rounded-lg border py-1 text-[11px] font-medium tabular-nums transition-colors ${
                  prefs.previewZoom === z
                    ? 'border-blue-900 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                }`}
              >
                {z}%
              </button>
            ))}
          </div>
        </div>

        {extraOptions && (
          <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
            {extraOptions}
          </div>
        )}

        {/* Standalone tab option */}
        <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
          <label className="flex cursor-pointer items-start gap-2 text-[11px] text-slate-600 dark:text-slate-400">
            <input
              type="checkbox"
              checked={prefs.forceStandaloneTab}
              onChange={(e) => onUpdatePrefs({ forceStandaloneTab: e.target.checked })}
              className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 accent-blue-900"
            />
            <span>Mở tab in riêng để chọn máy in (khuyên dùng nếu hộp thoại bị chặn)</span>
          </label>
        </div>
        </div>
      )}

      {/* Primary Action Footer */}
      <div className="border-t border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
        <button
          type="button"
          onClick={onPrintNow}
          disabled={isPrinting}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-65 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          <Printer className="h-4 w-4" />
          <span>{isPrinting ? 'Đang mở chọn máy in...' : 'Mở chọn máy in & In (A4)'}</span>
        </button>
      </div>
    </aside>
  );
};
