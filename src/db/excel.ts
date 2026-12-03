import * as XLSX from 'xlsx';
import {
  ActivityLog,
  DEFAULT_MANAGEMENT_CATEGORIES,
  DEFAULT_SUBJECT_GROUP_OPTIONS,
  DEFAULT_SUBJECT_TYPE_OPTIONS,
  LOG_TYPE_LABELS,
  ManagementCategory,
  ManagementCategoryOption,
  MaritalStatus,
  Officer,
  PRESENCE_LABELS,
  PresenceStatus,
  RESIDENCE_LABELS,
  ResidenceStatus,
  RISK_LABELS,
  RiskLevel,
  SECTOR_STATUS_LABELS,
  Sector,
  Subject,
  WantedPerson,
  resolveManagementCategoryLabel,
} from '../types';
import { extractBirthYear, formatRecordsSummary } from './storage';

function normalizeText(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function formatExcelDateValue(raw: string, isoFormat = false): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^\d{4,5}(\.\d+)?$/.test(trimmed)) {
    const serial = Math.floor(Number(trimmed));
    if (serial > 1000 && serial < 70000) {
      const parsed = XLSX.SSF.parse_date_code(serial);
      if (parsed && parsed.y && parsed.m && parsed.d) {
        const dd = String(parsed.d).padStart(2, '0');
        const mm = String(parsed.m).padStart(2, '0');
        const yyyy = String(parsed.y);
        return isoFormat ? `${yyyy}-${mm}-${dd}` : `${dd}/${mm}/${yyyy}`;
      }
    }
  }
  return trimmed;
}

export function exportSubjectsToExcel(
  subjects: Subject[],
  sectors: Sector[],
  officers: Officer[],
  filenamePrefix = 'danh-sach-doi-tuong',
  managementCategories?: ManagementCategoryOption[]
): void {
  const sectorMap = new Map(sectors.map((s) => [s.id, s.name]));
  const officerMap = new Map(officers.map((o) => [o.id, `${o.rank} ${o.fullName}`.trim()]));

  const rows = subjects.map((s, idx) => ({
    STT: idx + 1,
    'HỒ SƠ SỐ': s.fileCode || '',
    'Họ và tên': s.fullName || '',
    'Tên gọi khác': s.otherName || '',
    'Ngày tháng năm sinh': s.birthDate || String(s.birthYear || ''),
    'Giới tính': s.gender,
    'Dân tộc': s.ethnicity || '',
    'Quốc tịch': s.nationality || '',
    'Tôn giáo': s.religion || '',
    'Số CMND / CCCD': s.cccd || '',
    'Số hộ chiếu': s.passportNumber || '',
    'Trình trạng hôn nhân': s.maritalStatus || '',
    'Trình độ học vấn': s.educationLevel || '',
    'Nghề nghiệp': s.occupation || '',
    'Quê quán': s.hometown || '',
    'Nơi thường trú': s.permanentAddress || '',
    'Nơi ở hiện tại': s.currentAddress || '',
    'Số điện thoại': s.phone || '',
    'ĐỐI TƯỢNG': s.subjectGroup || '',
    'DANH MỤC': s.catalogCode || '',
    'HỆ': s.systemCode || '',
    'LOẠI': s.subjectClassification || '',
    'Tiền án tiền sự': s.criminalHistoryText || formatRecordsSummary(s.records),
    'Đặc điểm, mối quan hệ cần chú ý': s.characteristicsAndRelations || '',
    'Biểu hiện hoạt động và phân loại đối tượng': s.activityAndClassification || '',
    'Các thay đổi khác': s.otherChanges || '',
    'Tên cha': s.fatherName || '',
    'Tên mẹ': s.motherName || '',
    'Thân nhân khác': s.otherRelatives || s.spouseName || '',
    'Phương tiện di chuyển': s.vehicleInfo || '',
    'Vĩ độ GPS': typeof s.latitude === 'number' ? s.latitude.toFixed(6) : '',
    'Kinh độ GPS': typeof s.longitude === 'number' ? s.longitude.toFixed(6) : '',
    'Mô tả vị trí sinh sống': s.locationNote || '',
    'Ghi chú': s.notes || '',
    'Tổ dân phố': sectorMap.get(s.sectorId) || '',
    'CSKV phụ trách': officerMap.get(s.officerId) || '',
    'Diện quản lý': resolveManagementCategoryLabel(
      s.category,
      managementCategories,
      s.customCategory,
      true
    ),
    'Hiện diện': PRESENCE_LABELS[s.presenceStatus || 'CO_MAT'],
    'Tình trạng cư trú': RESIDENCE_LABELS[s.residenceStatus],
    'Mức độ nguy cơ': RISK_LABELS[s.riskLevel],
    'Kiểm tra gần nhất': s.lastCheckDate || '',
    'Hẹn kiểm tra tiếp': s.nextCheckDate || '',
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 5 },
    { wch: 15 },
    { wch: 24 },
    { wch: 16 },
    { wch: 14 },
    { wch: 10 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 16 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
    { wch: 30 },
    { wch: 30 },
    { wch: 14 },
    { wch: 18 },
    { wch: 14 },
    { wch: 12 },
    { wch: 24 },
    { wch: 36 },
    { wch: 32 },
    { wch: 32 },
    { wch: 26 },
    { wch: 20 },
    { wch: 20 },
    { wch: 28 },
    { wch: 28 },
    { wch: 13 },
    { wch: 13 },
    { wch: 30 },
    { wch: 32 },
    { wch: 16 },
    { wch: 24 },
    { wch: 24 },
    { wch: 14 },
    { wch: 22 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'DoiTuong');
  const dateStamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(workbook, `${filenamePrefix}-${dateStamp}.xlsx`);
}

export function exportLogsToExcel(
  logs: ActivityLog[],
  subjects: Subject[],
  sectors: Sector[],
  officers: Officer[]
): void {
  const subjectMap = new Map(subjects.map((s) => [s.id, `${s.fullName} (${s.fileCode})`]));
  const sectorMap = new Map(sectors.map((s) => [s.id, s.name]));
  const officerMap = new Map(officers.map((o) => [o.id, `${o.rank} ${o.fullName}`.trim()]));

  const rows = logs.map((l, idx) => ({
    STT: idx + 1,
    'Thời gian': l.dateTime.replace('T', ' '),
    'Phân loại': LOG_TYPE_LABELS[l.type],
    'Tiêu đề': l.title,
    'Đối tượng liên quan': l.subjectId ? subjectMap.get(l.subjectId) || '' : 'Chung địa bàn',
    'Tổ dân phố': sectorMap.get(l.sectorId) || '',
    'Cán bộ thực hiện': officerMap.get(l.officerId) || '',
    'Nội dung chi tiết': l.detail,
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 5 },
    { wch: 18 },
    { wch: 22 },
    { wch: 32 },
    { wch: 26 },
    { wch: 18 },
    { wch: 24 },
    { wch: 45 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'NhatKyDienBien');
  const dateStamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(workbook, `nhat-ky-dien-bien-${dateStamp}.xlsx`);
}

export function exportWantedToExcel(
  wantedList: WantedPerson[],
  filenamePrefix = 'danh-sach-doi-tuong-truy-na'
): void {
  const rows = wantedList.map((w, idx) => ({
    STT: idx + 1,
    'Họ và tên': w.fullName || '',
    'Tên gọi khác': w.otherName || '',
    'Ngày sinh': w.birthDate || String(w.birthYear || ''),
    'Giới tính': w.gender,
    'Số CMND / CCCD': w.cccd || '',
    'Nơi thường trú': w.permanentAddress || '',
    'Họ tên cha': w.fatherName || '',
    'Họ tên mẹ': w.motherName || '',
    'Thân nhân khác': w.otherRelatives || '',
    'Tội danh truy nã': w.charge || '',
    'Nơi truy nã': w.wantedLocation || '',
    'Nơi ở trước khi trốn': w.lastResidenceBeforeFleeing || '',
    'Ghi chú': w.notes || '',
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 5 },
    { wch: 24 },
    { wch: 16 },
    { wch: 14 },
    { wch: 10 },
    { wch: 16 },
    { wch: 32 },
    { wch: 20 },
    { wch: 20 },
    { wch: 28 },
    { wch: 32 },
    { wch: 28 },
    { wch: 32 },
    { wch: 36 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'DoiTuongTruyNa');
  const dateStamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(workbook, `${filenamePrefix}-${dateStamp}.xlsx`);
}

export function exportSectorsOfficersToExcel(
  sectors: Sector[],
  officers: Officer[],
  subjects: Subject[],
  primaryTab: 'sectors' | 'officers' = 'sectors',
  filenamePrefix = 'can-bo-va-khu-pho'
): void {
  const officerMap = new Map(officers.map((o) => [o.id, o]));

  const officerRows = officers.map((off, idx) => {
    const assignedSectors = sectors.filter((s) => s.officerId === off.id);
    const managedSubjects = subjects.filter((s) => s.officerId === off.id);
    const highRiskCount = managedSubjects.filter((s) => s.riskLevel === 'CAO').length;
    return {
      STT: idx + 1,
      'Số hiệu CAND': off.badgeCode || '',
      'Cấp bậc': off.rank || '',
      'Họ và tên': off.fullName || '',
      'Chức vụ / Nhiệm vụ': off.position || '',
      'Đơn vị công tác': off.workUnit || '',
      'Số điện thoại': off.phone || '',
      'Khu phố / Tổ phụ trách':
        assignedSectors.length > 0
          ? assignedSectors.map((s) => s.name).join(', ')
          : 'Chưa giao khu phố',
      'Số đối tượng quản lý': managedSubjects.length,
      'Nguy cơ cao': highRiskCount,
      'Trạng thái công tác': off.active ? 'Đang công tác' : 'Tạm nghỉ / Điều chuyển',
    };
  });

  const sectorRows = sectors.map((sec, idx) => {
    const off = officerMap.get(sec.officerId);
    const secSubjects = subjects.filter((s) => s.sectorId === sec.id);
    const highRiskCount = secSubjects.filter((s) => s.riskLevel === 'CAO').length;
    return {
      STT: idx + 1,
      'Mã tổ / khu phố': sec.code || '',
      'Tên Tổ dân phố / Khu phố': sec.name || '',
      'Số hộ dân': sec.householdsCount,
      'Ban đại diện khu phố': sec.representativeBoard || '',
      'SĐT Ban đại diện': sec.representativePhone || '',
      'CSKV phụ trách': off ? `${off.rank} ${off.fullName}`.trim() : 'Chưa phân công',
      'SĐT CSKV': off?.phone || '',
      'Cán bộ PCTP phụ trách': sec.pctpOfficerName || '',
      'SĐT PCTP': sec.pctpOfficerPhone || '',
      'Số đối tượng': secSubjects.length,
      'Nguy cơ cao': highRiskCount,
      'Tình hình ANTT': SECTOR_STATUS_LABELS[sec.securityStatus] || '',
      'Đặc điểm địa bàn': sec.areaNote || '',
    };
  });

  const officerSheet = XLSX.utils.json_to_sheet(
    officerRows.length > 0
      ? officerRows
      : [
          {
            STT: '',
            'Số hiệu CAND': '',
            'Cấp bậc': '',
            'Họ và tên': '',
            'Chức vụ / Nhiệm vụ': '',
            'Đơn vị công tác': '',
            'Số điện thoại': '',
            'Khu phố / Tổ phụ trách': '',
            'Số đối tượng quản lý': '',
            'Nguy cơ cao': '',
            'Trạng thái công tác': '',
          },
        ]
  );
  officerSheet['!cols'] = [
    { wch: 5 },
    { wch: 15 },
    { wch: 13 },
    { wch: 24 },
    { wch: 26 },
    { wch: 24 },
    { wch: 15 },
    { wch: 28 },
    { wch: 18 },
    { wch: 14 },
    { wch: 22 },
  ];

  const sectorSheet = XLSX.utils.json_to_sheet(
    sectorRows.length > 0
      ? sectorRows
      : [
          {
            STT: '',
            'Mã tổ / khu phố': '',
            'Tên Tổ dân phố / Khu phố': '',
            'Số hộ dân': '',
            'Ban đại diện khu phố': '',
            'SĐT Ban đại diện': '',
            'CSKV phụ trách': '',
            'SĐT CSKV': '',
            'Cán bộ PCTP phụ trách': '',
            'SĐT PCTP': '',
            'Số đối tượng': '',
            'Nguy cơ cao': '',
            'Tình hình ANTT': '',
            'Đặc điểm địa bàn': '',
          },
        ]
  );
  sectorSheet['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 24 },
    { wch: 12 },
    { wch: 24 },
    { wch: 15 },
    { wch: 24 },
    { wch: 15 },
    { wch: 24 },
    { wch: 15 },
    { wch: 13 },
    { wch: 13 },
    { wch: 18 },
    { wch: 36 },
  ];

  const workbook = XLSX.utils.book_new();
  if (primaryTab === 'officers') {
    XLSX.utils.book_append_sheet(workbook, officerSheet, 'DanhSachCanBo');
    XLSX.utils.book_append_sheet(workbook, sectorSheet, 'KhuPhoPhanCong');
  } else {
    XLSX.utils.book_append_sheet(workbook, sectorSheet, 'KhuPhoPhanCong');
    XLSX.utils.book_append_sheet(workbook, officerSheet, 'DanhSachCanBo');
  }

  const dateStamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(workbook, `${filenamePrefix}-${dateStamp}.xlsx`);
}

export function downloadExcelImportTemplate(
  sectors: Sector[],
  officers: Officer[],
  subjectGroupOptions: string[] = DEFAULT_SUBJECT_GROUP_OPTIONS,
  subjectTypeOptions: string[] = DEFAULT_SUBJECT_TYPE_OPTIONS,
  managementCategories: ManagementCategoryOption[] = DEFAULT_MANAGEMENT_CATEGORIES
): void {
  const effectiveCategories =
    managementCategories.length > 0 ? managementCategories : DEFAULT_MANAGEMENT_CATEGORIES;
  const today = new Date().toISOString().slice(0, 10);
  const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  const sampleRow = {
    STT: 1,
    'HỒ SƠ SỐ': 'HS-2026-099',
    'Họ và tên': 'Nguyễn Văn Mẫu',
    'Tên gọi khác': '',
    'Ngày tháng năm sinh': '15/06/1990',
    'Giới tính': 'Nam',
    'Dân tộc': 'Kinh',
    'Quốc tịch': 'Việt Nam',
    'Tôn giáo': 'Không',
    'Số CMND / CCCD': '001090012345',
    'Số hộ chiếu': '',
    'Trình trạng hôn nhân': 'Đã kết hôn',
    'Trình độ học vấn': '12/12',
    'Nghề nghiệp': 'Lao động tự do',
    'Quê quán': 'Hà Nội',
    'Nơi thường trú': 'Số 10 đường Giải Phóng, Tổ dân phố 1',
    'Nơi ở hiện tại': 'Số 10 đường Giải Phóng, Tổ dân phố 1',
    'Số điện thoại': '0912000111',
    'ĐỐI TƯỢNG': subjectGroupOptions[0] || 'Hình sự',
    'DANH MỤC': 'DM-HS-01',
    'HỆ': 'CSHS',
    'LOẠI': subjectTypeOptions[1] || subjectTypeOptions[0] || 'Loại II - Quản lý nghiệp vụ',
    'Tiền án tiền sự': 'Chưa có',
    'Đặc điểm, mối quan hệ cần chú ý': '',
    'Biểu hiện hoạt động và phân loại đối tượng': '',
    'Các thay đổi khác': '',
    'Tên cha': 'Nguyễn Văn A',
    'Tên mẹ': 'Trần Thị B',
    'Thân nhân khác': 'Vợ: Lê Thị C',
    'Phương tiện di chuyển': 'Xe máy Honda Wave Đen, BKS: 29B1-123.45',
    'Vĩ độ GPS': '21.028511',
    'Kinh độ GPS': '105.804817',
    'Mô tả vị trí sinh sống': 'Ngõ 12, nhà số 10 cổng sắt màu xanh',
    'Ghi chú': 'Dòng mẫu — có thể sửa trực tiếp hoặc xóa dòng mẫu và điền danh sách thực tế',
    'Tổ dân phố': sectors[0]?.name || 'Tổ dân phố 1',
    'CSKV phụ trách': officers[0] ? `${officers[0].rank} ${officers[0].fullName}`.trim() : '',
    'Diện quản lý': effectiveCategories[0]?.label || 'Có tiền án',
    'Hiện diện': 'Có mặt',
    'Tình trạng cư trú': 'Thường trú',
    'Mức độ nguy cơ': 'Trung bình',
    'Kiểm tra gần nhất': today,
    'Hẹn kiểm tra tiếp': nextMonth,
  };

  const wsMain = XLSX.utils.json_to_sheet([sampleRow]);
  wsMain['!cols'] = [
    { wch: 6 },
    { wch: 15 },
    { wch: 24 },
    { wch: 16 },
    { wch: 18 },
    { wch: 11 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 17 },
    { wch: 14 },
    { wch: 18 },
    { wch: 15 },
    { wch: 18 },
    { wch: 18 },
    { wch: 30 },
    { wch: 30 },
    { wch: 15 },
    { wch: 20 },
    { wch: 14 },
    { wch: 12 },
    { wch: 26 },
    { wch: 34 },
    { wch: 30 },
    { wch: 32 },
    { wch: 24 },
    { wch: 20 },
    { wch: 20 },
    { wch: 26 },
    { wch: 38 },
    { wch: 18 },
    { wch: 24 },
    { wch: 24 },
    { wch: 14 },
    { wch: 22 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
  ];

  const guideRows = [
    {
      'Trường thông tin': 'Bắt buộc nhập',
      'Giá trị hợp lệ / Lưu ý': 'Họ và tên (bắt buộc). Khuyên nhập Số CMND / CCCD (9 hoặc 12 số) để tự động nhận diện trùng hồ sơ.',
    },
    {
      'Trường thông tin': 'Số CMND / CCCD & Điện thoại',
      'Giá trị hợp lệ / Lưu ý': 'Định dạng ô Excel dạng Text hoặc thêm dấu nháy đơn phía trước (VD: \'001090012345) để không bị mất số 0 đầu.',
    },
    {
      'Trường thông tin': 'Ngày tháng năm sinh',
      'Giá trị hợp lệ / Lưu ý': 'Định dạng dd/mm/yyyy (VD: 15/06/1990) hoặc năm sinh (VD: 1990).',
    },
    { 'Trường thông tin': 'Giới tính', 'Giá trị hợp lệ / Lưu ý': 'Nam | Nữ | Khác' },
    {
      'Trường thông tin': 'Trình trạng hôn nhân',
      'Giá trị hợp lệ / Lưu ý': 'Chưa kết hôn | Đã kết hôn | Ly hôn | Góa',
    },
    {
      'Trường thông tin': 'ĐỐI TƯỢNG',
      'Giá trị hợp lệ / Lưu ý': subjectGroupOptions.join(' | '),
    },
    {
      'Trường thông tin': 'LOẠI',
      'Giá trị hợp lệ / Lưu ý': subjectTypeOptions.join(' | '),
    },
    {
      'Trường thông tin': 'Diện quản lý',
      'Giá trị hợp lệ / Lưu ý': effectiveCategories.map((c) => c.label).join(' | '),
    },
    { 'Trường thông tin': 'Hiện diện', 'Giá trị hợp lệ / Lưu ý': 'Có mặt | Vắng mặt' },
    {
      'Trường thông tin': 'Tình trạng cư trú',
      'Giá trị hợp lệ / Lưu ý': Object.values(RESIDENCE_LABELS).join(' | '),
    },
    {
      'Trường thông tin': 'Mức độ nguy cơ',
      'Giá trị hợp lệ / Lưu ý': Object.values(RISK_LABELS).join(' | '),
    },
    {
      'Trường thông tin': 'Tổ dân phố hiện có',
      'Giá trị hợp lệ / Lưu ý': sectors.map((s) => s.name).join(' | ') || 'Tổ dân phố 1',
    },
    {
      'Trường thông tin': 'CSKV phụ trách hiện có',
      'Giá trị hợp lệ / Lưu ý':
        officers.map((o) => `${o.rank} ${o.fullName}`.trim()).join(' | ') || 'Chưa có CSKV',
    },
  ];
  const wsGuide = XLSX.utils.json_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 28 }, { wch: 96 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsMain, 'MauNhapDoiTuong');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'HuongDan');
  XLSX.writeFile(wb, 'mau-nhap-doi-tuong.xlsx');
}

export interface ParsedExcelRowResult {
  subject: Subject;
  rowNumber: number;
  isDuplicateCccd: boolean;
}

export interface ExcelParseOutput {
  validRows: ParsedExcelRowResult[];
  errors: { rowNumber: number; reason: string }[];
  skippedBlankRows: number;
}

function mapCategory(
  raw: string,
  managementCategories: ManagementCategoryOption[] = DEFAULT_MANAGEMENT_CATEGORIES
): { category: ManagementCategory; customCategory?: string } {
  const n = normalizeText(raw);
  const fallbackKey = managementCategories[0]?.key || 'THEO_DOI_DAC_BIET';
  if (!n) return { category: fallbackKey };

  // Match configured categories by exact label, exact key, or substring
  const exactMatch = managementCategories.find(
    (c) => normalizeText(c.label) === n || normalizeText(c.key) === n
  );
  if (exactMatch) {
    if (exactMatch.key === 'KHAC') {
      const splitParts = raw.split(':');
      return {
        category: 'KHAC',
        customCategory: splitParts.length > 1 ? splitParts.slice(1).join(':').trim() : undefined,
      };
    }
    return { category: exactMatch.key };
  }

  const partialMatch = managementCategories.find(
    (c) =>
      c.key !== 'KHAC' &&
      normalizeText(c.label).length >= 3 &&
      (n.includes(normalizeText(c.label)) || normalizeText(c.label).includes(n))
  );
  if (partialMatch) {
    return { category: partialMatch.key };
  }

  if (n.includes('tien an')) return { category: 'TIEN_AN' };
  if (n.includes('tien su')) return { category: 'TIEN_SU' };
  if (n.includes('chap hanh an') || n.includes('an treo')) return { category: 'CHAP_HANH_AN' };
  if (n.includes('sau cai') || n.includes('ma tuy')) return { category: 'SAU_CAI' };
  if (n.includes('dac biet')) return { category: 'THEO_DOI_DAC_BIET' };
  if (n.includes('khac')) {
    const splitParts = raw.split(':');
    return {
      category: 'KHAC',
      customCategory: splitParts.length > 1 ? splitParts.slice(1).join(':').trim() : raw.trim(),
    };
  }
  return { category: 'KHAC', customCategory: raw.trim() };
}

function mapPresence(raw: string, residenceStatus: ResidenceStatus): PresenceStatus {
  const n = normalizeText(raw);
  if (n.includes('vang')) return 'VANG_MAT';
  if (n.includes('co mat')) return 'CO_MAT';
  if (residenceStatus === 'TAM_VANG' || residenceStatus === 'VANG_MAT_KHONG_RO') {
    return 'VANG_MAT';
  }
  return 'CO_MAT';
}

function mapResidence(raw: string): ResidenceStatus {
  const n = normalizeText(raw);
  if (n.includes('khong ro')) return 'VANG_MAT_KHONG_RO';
  if (n.includes('tam vang')) return 'TAM_VANG';
  if (n.includes('tam tru')) return 'TAM_TRU';
  return 'THUONG_TRU';
}

function mapRisk(raw: string): RiskLevel {
  const n = normalizeText(raw);
  if (n.includes('cao') || n.includes('trong diem')) return 'CAO';
  if (n.includes('thap')) return 'THAP';
  return 'TRUNG_BINH';
}

function mapMaritalStatus(raw: string): MaritalStatus {
  const n = normalizeText(raw);
  if (n.includes('chua ket hon')) return 'Chưa kết hôn';
  if (n.includes('da ket hon')) return 'Đã kết hôn';
  if (n.includes('ly hon')) return 'Ly hôn';
  if (n.includes('goa')) return 'Góa';
  return '';
}

export async function parseSubjectsExcelFile(
  file: File,
  sectors: Sector[],
  officers: Officer[],
  existingSubjects: Subject[],
  managementCategories: ManagementCategoryOption[] = DEFAULT_MANAGEMENT_CATEGORIES
): Promise<ExcelParseOutput> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    return {
      validRows: [],
      errors: [{ rowNumber: 1, reason: 'Tệp Excel không có trang tính nào.' }],
      skippedBlankRows: 0,
    };
  }

  const sheet = wb.Sheets[firstSheetName];
  const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });

  const existingCccds = new Set(
    existingSubjects.map((s) => s.cccd.trim()).filter((c) => c.length > 0)
  );
  const validRows: ParsedExcelRowResult[] = [];
  const errors: { rowNumber: number; reason: string }[] = [];
  let skippedBlankRows = 0;

  const today = new Date().toISOString().slice(0, 10);
  const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  rawObjects.forEach((rawRow, idx) => {
    const rowNumber = idx + 2;
    const normalizedMap = new Map<string, string>();
    let hasAnyValue = false;

    Object.entries(rawRow).forEach(([k, v]) => {
      const val = String(v ?? '').trim();
      if (val && normalizeText(k) !== 'stt') {
        hasAnyValue = true;
      }
      normalizedMap.set(normalizeText(k), val);
    });

    if (!hasAnyValue) {
      skippedBlankRows++;
      return;
    }

    const pick = (...keys: string[]) => {
      // 1. Exact column header match first
      for (const key of keys) {
        const val = normalizedMap.get(key);
        if (val) return val;
      }
      // 2. Partial header match only for keys >= 4 characters (avoid matching 'he', 'to', etc. inside unrelated words)
      for (const key of keys) {
        if (key.length < 4) continue;
        for (const [colName, colVal] of normalizedMap.entries()) {
          if (colName.includes(key) && colVal) {
            return colVal;
          }
        }
      }
      return '';
    };

    const fullName = pick('ho va ten', 'ho ten', 'ten doi tuong');
    const rawCccd = pick('so cmnd / cccd', 'so cmnd/cccd', 'so cccd', 'cccd', 'cmnd')
      .replace(/^'/, '')
      .replace(/\D/g, '');
    const currentAddress = pick('noi o hien tai', 'dia chi hien tai', 'dia chi');

    if (!fullName) {
      errors.push({ rowNumber, reason: 'Thiếu Họ và tên đối tượng.' });
      return;
    }
    if (rawCccd && rawCccd.length < 9) {
      errors.push({
        rowNumber,
        reason: `Hồ sơ "${fullName}" có số CMND/CCCD "${rawCccd}" chưa đủ 9 chữ số.`,
      });
      return;
    }

    const sectorText = normalizeText(pick('to dan pho', 'dia ban'));
    const matchedSector =
      sectors.find(
        (s) =>
          (sectorText && normalizeText(s.name) === sectorText) ||
          (sectorText && normalizeText(s.code) === sectorText) ||
          (sectorText && normalizeText(s.name).includes(sectorText))
      ) || sectors[0];

    const officerText = normalizeText(pick('cskv phu trach', 'cskv', 'can bo phu trach', 'can bo'));
    const matchedOfficer =
      officers.find(
        (o) =>
          (officerText && normalizeText(`${o.rank} ${o.fullName}`).includes(officerText)) ||
          (officerText && normalizeText(o.fullName).includes(officerText))
      ) ||
      officers.find((o) => o.id === matchedSector?.officerId) ||
      officers[0];

    const residenceStatus = mapResidence(pick('tinh trang cu tru', 'cu tru'));
    const presenceStatus = mapPresence(pick('hien dien', 'co mat'), residenceStatus);
    const { category, customCategory } = mapCategory(
      pick('dien quan ly', 'loai quan ly'),
      managementCategories
    );
    const riskLevel = mapRisk(pick('muc do nguy co', 'nguy co'));

    const genderRaw = normalizeText(pick('gioi tinh'));
    const gender: Subject['gender'] = genderRaw.includes('nu')
      ? 'Nữ'
      : genderRaw.includes('khac')
        ? 'Khác'
        : 'Nam';

    const birthDate = formatExcelDateValue(
      pick('ngay thang nam sinh', 'ngay sinh', 'nam sinh'),
      false
    );
    const birthYear = extractBirthYear(birthDate, Number(pick('nam sinh')) || 1990);
    const permanentAddress =
      pick('noi thuong tru', 'noi dkhktt', 'dkhktt', 'ho khau') || currentAddress || '';

    const fileCode =
      pick('ho so so', 'ma ho so') ||
      `HS-2026-${String(existingSubjects.length + validRows.length + 1).padStart(3, '0')}`;

    const lastCheckDate =
      formatExcelDateValue(pick('kiem tra gan nhat'), true) || today;
    const nextCheckDate =
      formatExcelDateValue(pick('hen kiem tra tiep', 'hen kiem tra'), true) || nextMonth;

    const rawLat = Number(pick('vi do gps', 'vi do', 'latitude'));
    const rawLng = Number(pick('kinh do gps', 'kinh do', 'longitude'));
    const validLat =
      pick('vi do gps', 'vi do', 'latitude') !== '' &&
      Number.isFinite(rawLat) &&
      rawLat >= -90 &&
      rawLat <= 90
        ? rawLat
        : undefined;
    const validLng =
      pick('kinh do gps', 'kinh do', 'longitude') !== '' &&
      Number.isFinite(rawLng) &&
      rawLng >= -180 &&
      rawLng <= 180
        ? rawLng
        : undefined;

    const subject: Subject = {
      id: `sub-${Date.now()}-${idx}`,
      fileCode,
      fullName,
      otherName: pick('ten goi khac', 'bi danh'),
      birthDate,
      birthYear,
      gender,
      ethnicity: pick('dan toc') || 'Kinh',
      nationality: pick('quoc tich') || 'Việt Nam',
      religion: pick('ton giao') || 'Không',
      cccd: rawCccd,
      passportNumber: pick('so ho chieu', 'ho chieu'),
      maritalStatus: mapMaritalStatus(pick('tinh trang hon nhan', 'hon nhan')),
      educationLevel: pick('trinh do hoc van', 'hoc van'),
      occupation: pick('nghe nghiep'),
      hometown: pick('que quan'),
      permanentAddress,
      currentAddress: currentAddress || permanentAddress,
      phone: pick('so dien thoai', 'dien thoai').replace(/^'/, '').replace(/\D/g, ''),
      subjectGroup: pick('doi tuong'),
      catalogCode: pick('danh muc'),
      systemCode: pick('he'),
      subjectClassification: pick('loai'),
      criminalHistoryText: pick('tien an tien su', 'tien an'),
      characteristicsAndRelations: pick('dac diem, moi quan he can chu y', 'dac diem', 'moi quan he'),
      activityAndClassification: pick(
        'bieu hien hoat dong va phan loai doi tuong',
        'bieu hien hoat dong'
      ),
      otherChanges: pick('cac thay doi khac', 'thay doi khac'),
      fatherName: pick('ten cha', 'ho ten bo', 'ten bo'),
      motherName: pick('ten me', 'ho ten me'),
      spouseName: pick('ho ten vo', 'ten vo'),
      otherRelatives: pick('than nhan khac', 'ho ten vo'),
      vehicleInfo: pick('phuong tien di chuyen', 'phuong tien', 'bien so xe'),
      latitude: validLat,
      longitude: validLng,
      locationNote: pick('mo ta vi tri sinh song', 'mo ta vi tri', 'vi tri dinh vi'),
      sectorId: matchedSector?.id || '',
      officerId: matchedOfficer?.id || '',
      category,
      customCategory,
      presenceStatus,
      residenceStatus,
      riskLevel,
      lastCheckDate,
      nextCheckDate,
      records: [],
      notes: pick('ghi chu'),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const isDuplicate = rawCccd ? existingCccds.has(rawCccd) : false;
    if (rawCccd) {
      existingCccds.add(rawCccd);
    }

    validRows.push({
      subject,
      rowNumber,
      isDuplicateCccd: isDuplicate,
    });
  });

  return { validRows, errors, skippedBlankRows };
}
