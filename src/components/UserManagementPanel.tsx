import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  UserPlus,
  Edit2,
  Trash2,
  Save,
  X,
  Search,
  Eye,
  EyeOff,
  AlertTriangle,
  ShieldCheck,
  Lock,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CollapsibleSection } from './CollapsibleSection';
import {
  DEFAULT_MEMBER_PERMISSIONS,
  FULL_ADMIN_PERMISSIONS,
  PERMISSION_LABELS,
  UserAccount,
  UserPermissions,
  UserRole,
} from '../types';

type CrudMode = 'idle' | 'viewing' | 'adding' | 'editing';

interface FormState {
  username: string;
  password: string;
  fullName: string;
  gender: 'Nam' | 'Nữ';
  phone: string;
  email: string;
  address: string;
  rank: string;
  role: UserRole;
  active: boolean;
  permissions: UserPermissions;
}

function emptyFormState(defaultAddress = ''): FormState {
  return {
    username: '',
    password: '',
    fullName: '',
    gender: 'Nam',
    phone: '',
    email: '',
    address: defaultAddress,
    rank: '',
    role: 'MEMBER',
    active: true,
    permissions: { ...DEFAULT_MEMBER_PERMISSIONS },
  };
}

function userToFormState(user: UserAccount): FormState {
  return {
    username: user.username,
    password: '',
    fullName: user.fullName,
    gender: user.gender === 'Nữ' ? 'Nữ' : 'Nam',
    phone: user.phone || '',
    email: user.email || '',
    address: user.address || '',
    rank: user.rank || '',
    role: user.role,
    active: user.active,
    permissions:
      user.role === 'ADMIN' ? { ...FULL_ADMIN_PERMISSIONS } : { ...user.permissions },
  };
}

export interface UserManagementPanelProps {
  isSectionOpen?: (id: string) => boolean;
  onToggleSection?: (id: string) => void;
}

export const UserManagementPanel: React.FC<UserManagementPanelProps> = ({
  isSectionOpen: externalIsSectionOpen,
  onToggleSection: externalOnToggleSection,
}) => {
  const {
    users,
    currentUser,
    settings,
    createUserAccount,
    updateUserAccount,
    deleteUserAccount,
  } = useApp();

  const [localOpenMap, setLocalOpenMap] = useState<Record<string, boolean>>({});
  const isSectionOpen = (id: string) =>
    externalIsSectionOpen ? externalIsSectionOpen(id) : localOpenMap[id] !== false;
  const toggleSection = (id: string) => {
    if (externalOnToggleSection) {
      externalOnToggleSection(id);
    } else {
      setLocalOpenMap((prev) => ({ ...prev, [id]: prev[id] === false }));
    }
  };

  const [mode, setMode] = useState<CrudMode>('idle');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(() => emptyFormState(''));
  const [showPassword, setShowPassword] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<UserAccount | null>(null);

  const usernameInputRef = useRef<HTMLInputElement | null>(null);
  const fullNameInputRef = useRef<HTMLInputElement | null>(null);

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) || null,
    [users, selectedUserId]
  );

  // Auto-select first user on initial render if none selected
  useEffect(() => {
    if (mode === 'idle' && !selectedUserId && users.length > 0) {
      const initial = users[0];
      setSelectedUserId(initial.id);
      setForm(userToFormState(initial));
      setMode('viewing');
    }
  }, [users, selectedUserId, mode]);

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        (u.address || '').toLowerCase().includes(q)
    );
  }, [users, searchTerm]);

  const isEditingOrAdding = mode === 'adding' || mode === 'editing';
  const isProtectedAdmin = selectedUser?.username.toLowerCase() === 'admin';
  const isCurrentLoggedIn = Boolean(selectedUser && currentUser?.id === selectedUser.id);
  const canEditSelected = Boolean(selectedUser && !isEditingOrAdding);
  const canDeleteSelected = Boolean(
    selectedUser && !isEditingOrAdding && !isProtectedAdmin && !isCurrentLoggedIn
  );

  const handleSelectRow = (user: UserAccount) => {
    setSelectedUserId(user.id);
    setForm(userToFormState(user));
    setFormError('');
    setShowPassword(false);
    setMode('viewing');
  };

  const handleClickAdd = () => {
    setFormError('');
    setShowPassword(false);
    setForm(emptyFormState(settings.unitName));
    setMode('adding');
    window.setTimeout(() => {
      usernameInputRef.current?.focus();
    }, 0);
  };

  const handleClickEdit = () => {
    if (!selectedUser) return;
    setFormError('');
    setShowPassword(false);
    setForm(userToFormState(selectedUser));
    setMode('editing');
    window.setTimeout(() => {
      fullNameInputRef.current?.focus();
    }, 0);
  };

  const handleClickCancel = () => {
    setFormError('');
    setShowPassword(false);
    if (selectedUser) {
      setForm(userToFormState(selectedUser));
      setMode('viewing');
    } else {
      setForm(emptyFormState(''));
      setMode('idle');
    }
  };

  const handleRequestDelete = () => {
    if (!selectedUser) return;
    if (selectedUser.username.toLowerCase() === 'admin') {
      setFormError('Không thể xóa tài khoản quản trị mặc định (admin).');
      return;
    }
    if (currentUser?.id === selectedUser.id) {
      setFormError('Không thể tự xóa tài khoản đang đăng nhập.');
      return;
    }
    setDeleteConfirmUser(selectedUser);
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmUser) return;
    const res = await deleteUserAccount(deleteConfirmUser.id);
    if (!res.ok) {
      setFormError(res.error || 'Không thể xóa tài khoản.');
      setDeleteConfirmUser(null);
      return;
    }
    const remaining = users.filter((u) => u.id !== deleteConfirmUser.id);
    setDeleteConfirmUser(null);
    setFormError('');
    if (remaining.length > 0) {
      const next = remaining[0];
      setSelectedUserId(next.id);
      setForm(userToFormState(next));
      setMode('viewing');
    } else {
      setSelectedUserId(null);
      setForm(emptyFormState(''));
      setMode('idle');
    }
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!isEditingOrAdding) return;
    setFormError('');

    if (mode === 'adding') {
      if (!form.username.trim()) {
        setFormError('Vui lòng nhập Tên đăng nhập.');
        usernameInputRef.current?.focus();
        return;
      }
      if (!form.fullName.trim()) {
        setFormError('Vui lòng nhập Họ và tên cán bộ.');
        fullNameInputRef.current?.focus();
        return;
      }
      if (form.password.length < 6) {
        setFormError('Mật khẩu ban đầu phải có ít nhất 6 ký tự.');
        return;
      }
      if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
        setFormError('Định dạng Email không hợp lệ.');
        return;
      }

      setSaving(true);
      const res = await createUserAccount({
        username: form.username,
        fullName: form.fullName,
        gender: form.gender,
        phone: form.phone,
        email: form.email,
        address: form.address,
        rank: form.rank,
        role: form.role,
        password: form.password,
        permissions:
          form.role === 'ADMIN' ? { ...FULL_ADMIN_PERMISSIONS } : { ...form.permissions },
      });
      setSaving(false);

      if (!res.ok) {
        setFormError(res.error || 'Không thể tạo tài khoản cán bộ mới.');
        return;
      }
      if (res.user) {
        setSelectedUserId(res.user.id);
        setForm(userToFormState(res.user));
      }
      setShowPassword(false);
      setMode('viewing');
      return;
    }

    if (mode === 'editing' && selectedUser) {
      if (!form.fullName.trim()) {
        setFormError('Vui lòng nhập Họ và tên cán bộ.');
        fullNameInputRef.current?.focus();
        return;
      }
      if (form.password.trim() && form.password.trim().length < 6) {
        setFormError('Mật khẩu mới phải có ít nhất 6 ký tự.');
        return;
      }
      if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
        setFormError('Định dạng Email không hợp lệ.');
        return;
      }

      setSaving(true);
      const res = await updateUserAccount(selectedUser.id, {
        fullName: form.fullName,
        gender: form.gender,
        phone: form.phone,
        email: form.email,
        address: form.address,
        rank: form.rank,
        role: form.role,
        active: form.active,
        permissions:
          form.role === 'ADMIN' ? { ...FULL_ADMIN_PERMISSIONS } : { ...form.permissions },
        newPassword: form.password.trim() ? form.password.trim() : undefined,
      });
      setSaving(false);

      if (!res.ok) {
        setFormError(res.error || 'Không thể cập nhật thông tin cán bộ.');
        return;
      }
      if (res.user) {
        setForm(userToFormState(res.user));
      }
      setShowPassword(false);
      setMode('viewing');
    }
  };

  const togglePermission = (key: keyof UserPermissions) => {
    if (!isEditingOrAdding) return;
    setForm((prev) => ({
      ...prev,
      permissions: { ...prev.permissions, [key]: !prev.permissions[key] },
    }));
  };

  const modeBadge =
    mode === 'adding'
      ? { label: 'Đang thêm mới', cls: 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800' }
      : mode === 'editing'
        ? { label: 'Đang chỉnh sửa', cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800' }
        : mode === 'viewing'
          ? { label: 'Chế độ xem (Khóa nhập)', cls: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700' }
          : { label: 'Chưa chọn cán bộ', cls: 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700' };

  return (
    <div className="space-y-5">
      {/* Khu vực 1: Form "Cập nhật thông tin cán bộ" */}
      <CollapsibleSection
        id="accounts-user-form"
        title="Quản trị người dùng — Cập nhật thông tin cán bộ"
        subtitle="Đồng bộ trực tiếp với tài khoản đăng nhập, khóa tự động và danh sách Cán bộ phụ trách hồ sơ đối tượng"
        isOpen={isSectionOpen('accounts-user-form')}
        onToggle={() => toggleSection('accounts-user-form')}
        badge={
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium ${modeBadge.cls}`}
          >
            {mode === 'viewing' && <Lock className="h-3 w-3" />}
            <span>{modeBadge.label}</span>
          </span>
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
              {formError}
            </div>
          )}

          {/* Grid 2 cột cân đối gồm 7 trường thông tin cốt lõi + mở rộng cấp bậc & vai trò */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* 1. Tên đăng nhập */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Tên đăng nhập <span className="text-red-500">*</span>
              </label>
              <input
                ref={usernameInputRef}
                type="text"
                required
                disabled={mode !== 'adding'}
                value={form.username}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, username: e.target.value.toLowerCase() }))
                }
                placeholder="Ví dụ: cskv.tuan (3–24 ký tự)"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-800/70 dark:disabled:text-slate-400"
              />
              {mode === 'editing' && (
                <p className="mt-1 text-[11px] text-slate-400">
                  Tên đăng nhập được cố định khi chỉnh sửa tài khoản hiện có.
                </p>
              )}
            </div>

            {/* 2. Mật khẩu */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Mật khẩu {mode === 'adding' && <span className="text-red-500">*</span>}
              </label>
              <div className="relative mt-1">
                <input
                  type={showPassword ? 'text' : 'password'}
                  disabled={!isEditingOrAdding}
                  required={mode === 'adding'}
                  value={mode === 'viewing' && selectedUser ? '•••••' : form.password}
                  onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
                  placeholder={
                    mode === 'editing'
                      ? '••••• (để trống nếu giữ mật khẩu cũ)'
                      : mode === 'adding'
                        ? 'Nhập mật khẩu (tối thiểu 6 ký tự)'
                        : '•••••'
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-10 text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-800/70 dark:disabled:text-slate-400"
                />
                <button
                  type="button"
                  disabled={!isEditingOrAdding}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 disabled:opacity-40 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {mode === 'editing' && (
                <p className="mt-1 text-[11px] text-slate-400">
                  Để trống ô mật khẩu nếu giữ nguyên mật khẩu hiện tại.
                </p>
              )}
            </div>

            {/* 3. Họ và tên cán bộ */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Họ và tên cán bộ <span className="text-red-500">*</span>
              </label>
              <input
                ref={fullNameInputRef}
                type="text"
                required
                disabled={!isEditingOrAdding}
                value={form.fullName}
                onChange={(e) => setForm((prev) => ({ ...prev, fullName: e.target.value }))}
                placeholder="Ví dụ: Nguyễn Minh Tuấn"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-800/70 dark:disabled:text-slate-400"
              />
            </div>

            {/* 4. Giới tính */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Giới tính
              </label>
              <div className="mt-1 flex h-[38px] items-center gap-6 rounded-lg border border-slate-300 bg-white px-3.5 dark:border-slate-700 dark:bg-slate-950">
                {(['Nam', 'Nữ'] as const).map((g) => (
                  <label
                    key={g}
                    className={`inline-flex items-center gap-2 text-sm ${
                      isEditingOrAdding
                        ? 'cursor-pointer text-slate-800 dark:text-slate-200'
                        : 'cursor-not-allowed text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <input
                      type="radio"
                      name="officer-gender"
                      disabled={!isEditingOrAdding}
                      checked={form.gender === g}
                      onChange={() => setForm((prev) => ({ ...prev, gender: g }))}
                      className="h-4 w-4 border-slate-300 text-blue-900 focus:ring-blue-800"
                    />
                    <span>{g}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* 5. Điện thoại */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Điện thoại
              </label>
              <input
                type="text"
                inputMode="numeric"
                disabled={!isEditingOrAdding}
                value={form.phone}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, phone: e.target.value.replace(/\D/g, '') }))
                }
                placeholder="Chỉ nhập chữ số (VD: 0912345678)"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-800/70 dark:disabled:text-slate-400"
              />
            </div>

            {/* 6. Email */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Email
              </label>
              <input
                type="email"
                disabled={!isEditingOrAdding}
                value={form.email}
                onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="canbo@donvi.gov.vn"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-800/70 dark:disabled:text-slate-400"
              />
            </div>

            {/* 7. Địa chỉ (Đơn vị / Địa bàn công tác) */}
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Địa chỉ (Đơn vị / Địa bàn công tác)
              </label>
              <input
                type="text"
                disabled={!isEditingOrAdding}
                value={form.address}
                onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
                placeholder="Ví dụ: Công an Phường — Cảnh sát khu vực Tổ 1, 2"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-800/70 dark:disabled:text-slate-400"
              />
            </div>

            {/* Mở rộng đồng bộ hệ thống: Cấp bậc & Vai trò */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Cấp bậc
              </label>
              <input
                type="text"
                list="officer-rank-suggestions"
                disabled={!isEditingOrAdding}
                value={form.rank}
                onChange={(e) => setForm((prev) => ({ ...prev, rank: e.target.value }))}
                placeholder="Ví dụ: Đại úy, Thiếu tá, Trung tá..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-800/70 dark:disabled:text-slate-400"
              />
              <datalist id="officer-rank-suggestions">
                <option value="Trung tá" />
                <option value="Thiếu tá" />
                <option value="Đại úy" />
                <option value="Thượng úy" />
                <option value="Trung úy" />
                <option value="Thiếu úy" />
              </datalist>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Vai trò phân quyền
                </label>
                <select
                  disabled={!isEditingOrAdding || (mode === 'editing' && isProtectedAdmin)}
                  value={form.role}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, role: e.target.value as UserRole }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-800/70 dark:disabled:text-slate-400"
                >
                  <option value="MEMBER">Cán bộ địa bàn</option>
                  <option value="ADMIN">Quản trị hệ thống (Admin)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Trạng thái tài khoản
                </label>
                <select
                  disabled={!isEditingOrAdding || (mode === 'editing' && isProtectedAdmin)}
                  value={form.active ? 'ACTIVE' : 'LOCKED'}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, active: e.target.value === 'ACTIVE' }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-800 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-800/70 dark:disabled:text-slate-400"
                >
                  <option value="ACTIVE">Đang hoạt động</option>
                  <option value="LOCKED">Tạm khóa đăng nhập</option>
                </select>
              </div>
            </div>
          </div>

          {/* Phân quyền chi tiết cho Cán bộ địa bàn */}
          {form.role === 'MEMBER' && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <ShieldCheck className="h-3.5 w-3.5 text-blue-900 dark:text-blue-400" />
                <span>Phân quyền chức năng cho Cán bộ địa bàn</span>
              </div>
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {(Object.entries(PERMISSION_LABELS) as [keyof UserPermissions, string][]).map(
                  ([key, label]) => (
                    <label
                      key={key}
                      className={`flex items-start gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-900 ${
                        isEditingOrAdding
                          ? 'cursor-pointer text-slate-700 hover:bg-slate-50 dark:text-slate-300'
                          : 'cursor-not-allowed text-slate-500 opacity-75 dark:text-slate-400'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!isEditingOrAdding}
                        checked={form.permissions[key]}
                        onChange={() => togglePermission(key)}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-blue-900"
                      />
                      <span className="leading-snug">{label}</span>
                    </label>
                  )
                )}
              </div>
            </div>
          )}

          {/* Khu vực 2: Thanh công cụ thao tác (Toolbar) */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isEditingOrAdding}
                onClick={handleClickAdd}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Thêm</span>
              </button>

              <button
                type="button"
                disabled={!canEditSelected}
                onClick={handleClickEdit}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Edit2 className="h-3.5 w-3.5" />
                <span>Sửa</span>
              </button>

              <button
                type="button"
                disabled={!canDeleteSelected}
                onClick={handleRequestDelete}
                title={
                  isProtectedAdmin
                    ? 'Không thể xóa tài khoản quản trị mặc định (admin)'
                    : isCurrentLoggedIn
                      ? 'Không thể xóa tài khoản đang đăng nhập'
                      : 'Xóa tài khoản đang chọn'
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-red-900/50 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Xóa</span>
              </button>

              <div className="mx-1 hidden h-5 w-px bg-slate-200 sm:block dark:bg-slate-700" />

              <button
                type="submit"
                disabled={!isEditingOrAdding || saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Đang lưu...' : 'Lưu'}</span>
              </button>

              <button
                type="button"
                disabled={!isEditingOrAdding}
                onClick={handleClickCancel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" />
                <span>Hủy</span>
              </button>
            </div>

            {selectedUser && isProtectedAdmin && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Tài khoản <span className="font-mono font-semibold">admin</span> được bảo vệ không thể xóa.
              </span>
            )}
          </div>
        </form>
      </CollapsibleSection>

      {/* Khu vực 3: Bảng danh sách người dùng (Data Grid) */}
      <CollapsibleSection
        id="accounts-user-list"
        title={`Danh sách tài khoản cán bộ (${filteredUsers.length}/${users.length})`}
        subtitle="Bấm chọn một dòng để xem chi tiết, Sửa hoặc Xóa ở biểu mẫu phía trên"
        isOpen={isSectionOpen('accounts-user-list')}
        onToggle={() => toggleSection('accounts-user-list')}
        headerActions={
          <div className="relative w-48 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm tên truy cập hoặc họ tên..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-8 text-xs text-slate-900 focus:border-blue-800 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        }
      >
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                <th className="w-12 px-3 py-2.5 text-center font-semibold">TT</th>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Tên truy cập</th>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Họ và tên</th>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Giới tính</th>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Điện thoại</th>
                <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Email</th>
                <th className="px-3 py-2.5 font-semibold">Địa chỉ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredUsers.map((u, idx) => {
                const isSelected = selectedUserId === u.id && mode !== 'adding';
                return (
                  <tr
                    key={u.id}
                    onClick={() => handleSelectRow(u)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-50/90 text-slate-900 dark:bg-blue-950/50 dark:text-slate-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <td className="px-3 py-2.5 text-center font-mono tabular-nums text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-2.5 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span>{u.username}</span>
                        {u.role === 'ADMIN' && (
                          <span className="rounded bg-blue-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-blue-900 dark:bg-blue-900/60 dark:text-blue-200">
                            Admin
                          </span>
                        )}
                        {!u.active && (
                          <span className="rounded bg-red-100 px-1.5 py-0.5 font-sans text-[10px] font-medium text-red-700 dark:bg-red-900/50 dark:text-red-300">
                            Khóa
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {u.rank ? `${u.rank} ${u.fullName}` : u.fullName}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {u.gender || 'Nam'}
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {u.phone || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {u.email || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400 min-w-[180px]">
                      {u.address || '—'}
                    </td>
                  </tr>
                );
              })}
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-xs text-slate-500">
                    Không tìm thấy tài khoản cán bộ phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      {/* Delete Confirmation Modal (thay cho window.confirm) */}
      {deleteConfirmUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Xác nhận xóa tài khoản cán bộ
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Bạn có chắc chắn muốn xóa tài khoản{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {deleteConfirmUser.fullName}
                  </strong>{' '}
                  (<span className="font-mono">{deleteConfirmUser.username}</span>)? Cán bộ liên
                  kết trong danh sách phụ trách cũng sẽ được cập nhật.
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmUser(null)}
                className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-red-700"
              >
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
