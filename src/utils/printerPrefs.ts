export type PrintOrientation = 'portrait' | 'landscape';
export type PrintMarginMode = 'nd30' | 'compact';
export type PrinterDestinationMode = 'system' | 'pdf' | 'custom';

export interface PrintPreferences {
  printerMode: PrinterDestinationMode;
  customPrinterName: string;
  savedPrinters: string[];
  copies: number;
  previewZoom: number;
  marginMode: PrintMarginMode;
  forceStandaloneTab: boolean;
}

const PRINT_PREFS_STORAGE_KEY = 'app_printer_prefs_v1';

export const DEFAULT_UNIT_PRINTERS = [
  'Canon LBP 2900',
  'HP LaserJet Pro',
  'Brother HL-L2321D',
];

export const DEFAULT_PRINT_PREFERENCES: PrintPreferences = {
  printerMode: 'system',
  customPrinterName: '',
  savedPrinters: DEFAULT_UNIT_PRINTERS,
  copies: 1,
  previewZoom: 100,
  marginMode: 'nd30',
  forceStandaloneTab: false,
};

export function readPrintPreferences(): PrintPreferences {
  try {
    const raw = localStorage.getItem(PRINT_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PRINT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<PrintPreferences>;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_PRINT_PREFERENCES;
    const copiesRaw = typeof parsed.copies === 'number' ? Math.round(parsed.copies) : 1;
    const zoomRaw = typeof parsed.previewZoom === 'number' ? Math.round(parsed.previewZoom) : 100;
    return {
      printerMode:
        parsed.printerMode === 'pdf' || parsed.printerMode === 'custom'
          ? parsed.printerMode
          : 'system',
      customPrinterName:
        typeof parsed.customPrinterName === 'string' ? parsed.customPrinterName : '',
      savedPrinters:
        Array.isArray(parsed.savedPrinters) && parsed.savedPrinters.length > 0
          ? parsed.savedPrinters.filter(
              (item): item is string => typeof item === 'string' && item.trim().length > 0
            )
          : DEFAULT_UNIT_PRINTERS,
      copies: Math.max(1, Math.min(20, copiesRaw)),
      previewZoom: [75, 90, 100].includes(zoomRaw) ? zoomRaw : 100,
      marginMode: parsed.marginMode === 'compact' ? 'compact' : 'nd30',
      forceStandaloneTab: Boolean(parsed.forceStandaloneTab),
    };
  } catch {
    return DEFAULT_PRINT_PREFERENCES;
  }
}

export function writePrintPreferences(prefs: PrintPreferences): void {
  try {
    localStorage.setItem(PRINT_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage error
  }
}

export function getActivePrinterLabel(prefs: PrintPreferences): string {
  if (prefs.printerMode === 'pdf') {
    return 'Lưu thành tệp PDF (Print to PDF)';
  }
  if (prefs.printerMode === 'custom' && prefs.customPrinterName.trim()) {
    return prefs.customPrinterName.trim();
  }
  return 'Máy in mặc định hệ thống';
}
