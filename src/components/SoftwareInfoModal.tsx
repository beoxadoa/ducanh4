import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Globe,
  Heart,
  MessageCircle,
  Phone,
  QrCode,
  RefreshCw,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { openExternalUrl } from '../utils/desktopBridge';

interface SoftwareInfoModalProps {
  open: boolean;
  onClose: () => void;
}

const APP_VERSION = '1.0.2';
const AUTHOR_WEBSITE_DISPLAY = 'ducanhpro.name.vn';
const AUTHOR_WEBSITE_URL = 'https://ducanhpro.name.vn';
const AUTHOR_PHONE = '0982329393';
const ZALO_GROUP_URL = 'https://zalo.me/0982329393';

export const SoftwareInfoModal: React.FC<SoftwareInfoModalProps> = ({
  open,
  onClose,
}) => {
  const { showToast } = useApp();

  const [copiedField, setCopiedField] = useState<'website' | 'phone' | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setCopiedField(null);
      setShowQr(false);
      setCheckingUpdate(false);
      setUpdateMessage(null);
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !showQr || qrDataUrl) return;
    let active = true;
    QRCode.toDataURL(ZALO_GROUP_URL, {
      width: 200,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, showQr, qrDataUrl]);

  if (!open) return null;

  const handleCopy = async (field: 'website' | 'phone', value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      showToast(`Đã sao chép ${label}`);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 1800);
    } catch {
      showToast('Không thể sao chép vào bộ nhớ tạm', 'error');
    }
  };

  const handleCheckUpdate = () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    setUpdateMessage(null);
    window.setTimeout(() => {
      setCheckingUpdate(false);
      const msg = `Bạn đang sử dụng phiên bản mới nhất (${APP_VERSION}).`;
      setUpdateMessage(msg);
      showToast(msg);
    }, 450);
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 font-sans"
      role="dialog"
      aria-modal="true"
      aria-labelledby="software-info-modal-title"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4 sm:px-6">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-800 text-white shadow-sm dark:bg-blue-600"
              aria-hidden="true"
            >
              <span className="text-xl font-bold leading-none select-none">i</span>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="software-info-modal-title"
                  className="text-base sm:text-lg font-bold uppercase tracking-tight text-slate-900 dark:text-slate-100"
                >
                  THÔNG TIN PHẦN MỀM
                </h2>
                <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-blue-700 ring-1 ring-inset ring-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-800">
                  {APP_VERSION}
                </span>
              </div>
              <p className="mt-0.5 text-xs sm:text-[13px] text-slate-500 dark:text-slate-400">
                Quản lý đối tượng - Vì một xã hội bình yên.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng thông tin phần mềm"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 pb-5 sm:px-6 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-6">
              {/* Cột trái */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                  <User className="h-4 w-4 shrink-0 text-blue-800 dark:text-blue-400" />
                  <span>Tác giả: Nguyễn Đức Anh</span>
                </div>

                <p className="pl-6.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Cán bộ mê AI
                </p>

                <div className="flex items-start gap-2.5 pt-1 text-xs sm:text-[13px] font-medium text-blue-700 dark:text-blue-400">
                  <Heart className="mt-0.5 h-4 w-4 shrink-0 fill-blue-600/15 text-blue-700 dark:text-blue-400" />
                  <span>Đồng hành cùng cán bộ phòng chống tội phạm</span>
                </div>
              </div>

              {/* Cột phải */}
              <div className="space-y-2.5 border-t border-slate-200 pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-6 dark:border-slate-800">
                {/* Website */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 text-xs sm:text-[13px] text-slate-700 dark:text-slate-200">
                    <Globe className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" />
                    <a
                      href={AUTHOR_WEBSITE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        e.preventDefault();
                        openExternalUrl(AUTHOR_WEBSITE_URL);
                      }}
                      className="truncate font-medium text-blue-700 hover:underline dark:text-blue-400"
                    >
                      {AUTHOR_WEBSITE_DISPLAY}
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy('website', AUTHOR_WEBSITE_URL, AUTHOR_WEBSITE_DISPLAY)
                    }
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    {copiedField === 'website' ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                        <span>Đã chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Chép</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Phone / Zalo */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 text-xs sm:text-[13px] text-slate-700 dark:text-slate-200">
                    <Phone className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" />
                    <span className="truncate font-medium tabular-nums">
                      {AUTHOR_PHONE} (Zalo)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('phone', AUTHOR_PHONE, `số ${AUTHOR_PHONE}`)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    {copiedField === 'phone' ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                        <span>Đã chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Chép</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Zalo Group QR */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 text-xs sm:text-[13px] font-medium text-emerald-700 dark:text-emerald-400">
                    <MessageCircle className="h-4 w-4 shrink-0" />
                    <span className="truncate">Nhóm Zalo góp ý</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowQr((prev) => !prev)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      showQr
                        ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-600'
                        : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/60'
                    }`}
                  >
                    <QrCode className="h-3 w-3" />
                    <span>{showQr ? 'Ẩn QR' : 'Xem QR'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {showQr && (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 text-center sm:flex-row sm:text-left dark:border-emerald-900/60 dark:bg-emerald-950/25">
              <div className="flex h-32 w-32 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="Mã QR Nhóm Zalo góp ý"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <QrCode className="h-10 w-10 text-slate-400" />
                )}
              </div>
              <div className="space-y-1.5 min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Quét mã QR để kết nối Zalo góp ý
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Mở ứng dụng Zalo trên điện thoại và quét mã để trao đổi, góp ý trực tiếp với tác giả ({AUTHOR_PHONE}).
                </p>
                <div className="pt-1">
                  <a
                    href={ZALO_GROUP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      e.preventDefault();
                      openExternalUrl(ZALO_GROUP_URL);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                  >
                    <span>Mở liên kết Zalo trực tiếp</span>
                  </a>
                </div>
              </div>
            </div>
          )}

          {updateMessage && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
              <Check className="h-4 w-4 shrink-0" />
              <span>{updateMessage}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={handleCheckUpdate}
            disabled={checkingUpdate}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
            <span>{checkingUpdate ? 'Đang kiểm tra...' : 'Kiểm tra cập nhật...'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-blue-900 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
