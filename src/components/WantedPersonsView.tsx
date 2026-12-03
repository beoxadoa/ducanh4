import React, { useMemo, useState } from 'react';
import {
  Search,
  RotateCcw,
  Plus,
  Edit2,
  Trash2,
  FileBarChart2,
  X,
  AlertTriangle,
  User,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { WantedPerson } from '../types';
import { WantedPrintModal } from './WantedPrintModal';

interface WantedPersonsViewProps {
  onOpenAdd: () => void;
  onOpenEdit: (person: WantedPerson, readOnly?: boolean) => void;
}

function normalizeSearch(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

export const WantedPersonsView: React.FC<WantedPersonsViewProps> = ({
  onOpenAdd,
  onOpenEdit,
}) => {
  const {
    wantedPersons,
    deleteWantedPersonItem,
    setActiveSection,
    hasPermission,
  } = useApp();

  const canManage = hasPermission('manageWanted');

  const [nameQuery, setNameQuery] = useState('');
  const [addressQuery, setAddressQuery] = useState('');
  const [chargeQuery, setChargeQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<WantedPerson | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const filteredWanted = useMemo(() => {
    const nq = normalizeSearch(nameQuery);
    const aq = normalizeSearch(addressQuery);
    const cq = normalizeSearch(chargeQuery);

    return wantedPersons.filter((w) => {
      if (nq) {
        const matchName =
          normalizeSearch(w.fullName).includes(nq) ||
          normalizeSearch(w.otherName).includes(nq);
        if (!matchName) return false;
      }
      if (aq && !normalizeSearch(w.permanentAddress).includes(aq)) {
        return false;
      }
      if (cq && !normalizeSearch(w.charge).includes(cq)) {
        return false;
      }
      return true;
    });
  }, [wantedPersons, nameQuery, addressQuery, chargeQuery]);

  const selectedPerson = useMemo(
    () => filteredWanted.find((w) => w.id === selectedId) || null,
    [filteredWanted, selectedId]
  );

  const hasFilters =
    nameQuery.trim() !== '' || addressQuery.trim() !== '' || chargeQuery.trim() !== '';

  const resetFilters = () => {
    setNameQuery('');
    setAddressQuery('');
    setChargeQuery('');
  };

  const filterSummary = [
    nameQuery.trim() ? `Họ tên: "${nameQuery.trim()}"` : '',
    addressQuery.trim() ? `Thường trú: "${addressQuery.trim()}"` : '',
    chargeQuery.trim() ? `Tội danh: "${chargeQuery.trim()}"` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const handleEditSelected = () => {
    if (!selectedPerson) return;
    onOpenEdit(selectedPerson, !canManage);
  };

  const handleRequestDelete = () => {
    if (!selectedPerson || !canManage) return;
    setConfirmDeleteTarget(selectedPerson);
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteTarget) return;
    await deleteWantedPersonItem(confirmDeleteTarget.id);
    if (selectedId === confirmDeleteTarget.id) {
      setSelectedId(null);
    }
    setConfirmDeleteTarget(null);
  };

  return (
    <div className="space-y-4">
      {/* Khu vực 1: Khung "Thông tin tìm kiếm" */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Thông tin tìm kiếm
            </h2>
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Đặt lại</span>
            </button>
          )}
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Họ và tên (hoặc tên gọi khác)
            </label>
            <input
              type="text"
              value={nameQuery}
              onChange={(e) => setNameQuery(e.target.value)}
              placeholder="Tìm tương đối theo tên..."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Nơi thường trú
            </label>
            <input
              type="text"
              value={addressQuery}
              onChange={(e) => setAddressQuery(e.target.value)}
              placeholder="Nhập địa chỉ thường trú..."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Tội danh truy nã
            </label>
            <input
              type="text"
              value={chargeQuery}
              onChange={(e) => setChargeQuery(e.target.value)}
              placeholder="Nhập tội danh truy nã..."
              className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>
      </section>

      {/* Khu vực 2: Bộ đếm & Bảng danh sách */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400" />
            <span>
              Tổng số đối tượng truy nã:{' '}
              <span className="font-mono tabular-nums text-red-600 dark:text-red-400">
                {filteredWanted.length}
              </span>
              {hasFilters && (
                <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
                  / {wantedPersons.length} tổng hồ sơ
                </span>
              )}
            </span>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Nhấp để chọn dòng · Nhấp đúp để {canManage ? 'chỉnh sửa nhanh' : 'xem chi tiết'}
          </p>
        </div>

        {filteredWanted.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                  <th className="px-3 py-3 text-center whitespace-nowrap">STT</th>
                  <th className="px-3 py-3 whitespace-nowrap">Họ và tên</th>
                  <th className="px-3 py-3 whitespace-nowrap">Tên gọi khác</th>
                  <th className="px-3 py-3 whitespace-nowrap">Ngày sinh</th>
                  <th className="px-3 py-3 whitespace-nowrap">Giới tính</th>
                  <th className="px-3 py-3 whitespace-nowrap">Số CMND/CCCD</th>
                  <th className="px-3 py-3 whitespace-nowrap">Nơi thường trú</th>
                  <th className="px-3 py-3 whitespace-nowrap">Tội danh truy nã</th>
                  <th className="px-3 py-3 whitespace-nowrap">Nơi truy nã</th>
                  <th className="px-3 py-3 whitespace-nowrap">Nơi ở trước khi trốn</th>
                  <th className="px-3 py-3 whitespace-nowrap">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredWanted.map((w, index) => {
                  const isSelected = w.id === selectedId;
                  return (
                    <tr
                      key={w.id}
                      onClick={() => setSelectedId(w.id)}
                      onDoubleClick={() => onOpenEdit(w, !canManage)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-50/90 ring-1 ring-inset ring-blue-300 dark:bg-blue-950/50 dark:ring-blue-700'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <td className="px-3 py-3 text-center font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {index + 1}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2.5 min-w-[160px]">
                          <div className="flex h-9 w-7 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
                            {w.photoDataUrl ? (
                              <img
                                src={w.photoDataUrl}
                                alt={w.fullName}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <User className="h-3.5 w-3.5 text-slate-400" />
                            )}
                          </div>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {w.fullName}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {w.otherName || '—'}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {w.birthDate || (w.birthYear > 0 ? String(w.birthYear) : '—')}
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {w.gender}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {w.cccd || '—'}
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-700 dark:text-slate-300 min-w-[180px]">
                        {w.permanentAddress || '—'}
                      </td>
                      <td className="px-3 py-3 text-xs font-medium text-red-700 dark:text-red-400 min-w-[180px]">
                        {w.charge}
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-700 dark:text-slate-300 min-w-[170px]">
                        {w.wantedLocation || '—'}
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-700 dark:text-slate-300 min-w-[170px]">
                        {w.lastResidenceBeforeFleeing || '—'}
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-400 min-w-[160px]">
                        {w.notes || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Không tìm thấy đối tượng truy nã nào phù hợp
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {hasFilters
                ? 'Hãy thay đổi tiêu chí tìm kiếm hoặc đặt lại bộ lọc.'
                : 'Chưa có hồ sơ đối tượng truy nã nào trong cơ sở dữ liệu.'}
            </p>
          </div>
        )}
      </section>

      {/* Khu vực 3: Thanh công cụ chức năng phía dưới */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2.5">
          {canManage && (
            <button
              type="button"
              onClick={onOpenAdd}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Plus className="h-4 w-4" />
              <span>Thêm mới</span>
            </button>
          )}

          {canManage && (
            <button
              type="button"
              disabled={!selectedPerson}
              onClick={handleEditSelected}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Edit2 className="h-3.5 w-3.5" />
              <span>Sửa</span>
            </button>
          )}

          {canManage && (
            <button
              type="button"
              disabled={!selectedPerson}
              onClick={handleRequestDelete}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-4 py-2 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-red-900/50 dark:bg-slate-950 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Xóa</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70"
          >
            <FileBarChart2 className="h-4 w-4" />
            <span>Báo cáo</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setActiveSection('dashboard')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <X className="h-3.5 w-3.5" />
          <span>Đóng lại</span>
        </button>
      </section>

      {/* Delete Confirmation Modal (No window.confirm) */}
      {confirmDeleteTarget && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Xác nhận xóa hồ sơ đối tượng truy nã
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Bạn có chắc chắn muốn xóa hồ sơ truy nã của{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {confirmDeleteTarget.fullName}
                  </strong>{' '}
                  (Tội danh: {confirmDeleteTarget.charge})? Hành động này không thể hoàn tác.
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteTarget(null)}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700"
              >
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* A4 Report & CSV/Excel Export Modal */}
      <WantedPrintModal
        open={reportOpen}
        wantedList={filteredWanted}
        filterSummary={filterSummary}
        onClose={() => setReportOpen(false)}
      />
    </div>
  );
};
