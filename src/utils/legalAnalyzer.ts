import {
  LegalBlockKind,
  LegalDocumentBlock,
  LegalDocumentCategory,
  LegalKeyPoint,
} from '../types/legalLibrary';

export function normalizeVietnameseForSearch(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (ch) => (ch === 'đ' ? 'd' : 'D'))
    .toLowerCase();
}

export function cleanExtractedText(input: string): string {
  return input
    .normalize('NFC')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const PHAN_REGEX =
  /^(PHẦN\s+(?:THỨ\s+)?(?:[IVXLCDM]+|\d+|NHẤT|HAI|BA|TƯ|NĂM|SÁU|BẢY|TÁM|CHÍN|MƯỜI|MƯỜI\s+MỘT|MƯỜI\s+HAI)(?:[\s:.\-–—]+.*)?)$/i;
const CHUONG_REGEX =
  /^(CHƯƠNG\s+(?:[IVXLCDM]+|\d+)(?:[\s:.\-–—]+.*)?)$/i;
const MUC_REGEX =
  /^(MỤC\s+(?:\d+|[IVXLCDM]+)(?:[\s:.\-–—]+.*)?)$/i;
const DIEU_REGEX =
  /^(Điều\s+\d+[a-zA-ZđĐ]?\.?(?:\s+.*)?)$/i;

export function classifyLegalBlock(text: string): {
  kind: LegalBlockKind;
  level?: 1 | 2 | 3 | 4;
} {
  const trimmed = text.trim();
  if (!trimmed) return { kind: 'paragraph' };

  if (PHAN_REGEX.test(trimmed) && trimmed.length <= 220) {
    return { kind: 'heading', level: 1 };
  }
  if (CHUONG_REGEX.test(trimmed) && trimmed.length <= 220) {
    return { kind: 'heading', level: 2 };
  }
  if (MUC_REGEX.test(trimmed) && trimmed.length <= 200) {
    return { kind: 'heading', level: 3 };
  }
  if (DIEU_REGEX.test(trimmed) && trimmed.length <= 320) {
    return { kind: 'article', level: 4 };
  }

  return { kind: 'paragraph' };
}

function isLikelyUppercaseSubtitle(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 180 || trimmed.length < 4) return false;
  if (classifyLegalBlock(trimmed).kind !== 'paragraph') return false;
  const letters = trimmed.replace(/[^a-zA-ZÀ-ỹ]/g, '');
  if (letters.length < 3) return false;
  const upperLetters = letters.replace(/[^A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠƯẠ-Ỹ]/g, '');
  return upperLetters.length / letters.length >= 0.85;
}

const TOPIC_PATTERNS: { label: string; keywords: string[]; regex: RegExp }[] = [
  {
    label: 'Phạm vi điều chỉnh & Đối tượng áp dụng',
    keywords: ['phạm vi điều chỉnh', 'đối tượng áp dụng'],
    regex: /\b(phạm vi điều chỉnh|đối tượng áp dụng)\b/i,
  },
  {
    label: 'Giải thích từ ngữ / Khái niệm',
    keywords: ['giải thích từ ngữ', 'khái niệm'],
    regex: /\b(giải thích từ ngữ|được hiểu như sau)\b/i,
  },
  {
    label: 'Nguyên tắc xử lý / Trách nhiệm pháp lý',
    keywords: ['nguyên tắc xử lý', 'trách nhiệm hình sự', 'nguyên tắc cơ bản'],
    regex: /\b(nguyên tắc xử lý|tuổi chịu trách nhiệm hình sự|trách nhiệm hình sự)\b/i,
  },
  {
    label: 'Thời hiệu & Thời hạn tố tụng / xử phạt',
    keywords: ['thời hiệu', 'thời hạn'],
    regex: /\b(thời hiệu truy cứu|thời hiệu xử phạt|thời hạn tạm giam|thời hạn tạm giữ|thời hạn điều tra)\b/i,
  },
  {
    label: 'Tình tiết giảm nhẹ / tăng nặng trách nhiệm',
    keywords: ['tình tiết giảm nhẹ', 'tình tiết tăng nặng'],
    regex: /\b(tình tiết giảm nhẹ|tình tiết tăng nặng)\b/i,
  },
  {
    label: 'Khung hình phạt & Biện pháp tư pháp',
    keywords: ['phạt tù', 'chung thân', 'tử hình', 'cải tạo không giam giữ', 'án treo'],
    regex: /\b(tù chung thân|tử hình|án treo|cải tạo không giam giữ|phạt tù từ)\b/i,
  },
  {
    label: 'Biện pháp ngăn chặn & Truy nã',
    keywords: ['tạm giữ', 'tạm giam', 'truy nã', 'cấm đi khỏi nơi cư trú'],
    regex: /\b(quyết định truy nã|tạm giữ|tạm giam|cấm đi khỏi nơi cư trú|bảo lĩnh)\b/i,
  },
  {
    label: 'Quản lý cư trú, căn cước & địa bàn',
    keywords: ['thường trú', 'tạm trú', 'lưu trú', 'khai báo tạm vắng', 'cư trú'],
    regex: /\b(đăng ký thường trú|đăng ký tạm trú|thông báo lưu trú|khai báo tạm vắng|cơ sở dữ liệu về cư trú)\b/i,
  },
  {
    label: 'Tội phạm ma túy, vũ khí, trật tự an toàn xã hội',
    keywords: ['chất ma túy', 'vũ khí', 'trật tự công cộng', 'trộm cắp', 'cố ý gây thương tích'],
    regex: /\b(tổ chức sử dụng trái phép chất ma túy|tàng trữ trái phép|vũ khí quân dụng|gây rối trật tự công cộng|trộm cắp tài sản|cố ý gây thương tích)\b/i,
  },
  {
    label: 'Mức phạt tiền & Thẩm quyền xử phạt hành chính',
    keywords: ['phạt tiền', 'thẩm quyền xử phạt', 'tước quyền sử dụng'],
    regex: /\b(phạt tiền từ|thẩm quyền xử phạt|trục xuất|tịch thu tang vật)\b/i,
  },
  {
    label: 'Hiệu lực thi hành & Điều khoản chuyển tiếp',
    keywords: ['hiệu lực thi hành', 'điều khoản chuyển tiếp'],
    regex: /\b(hiệu lực thi hành|có hiệu lực từ ngày|điều khoản chuyển tiếp)\b/i,
  },
];

function stripFileExtension(fileName: string): string {
  return fileName.replace(/\.(pdf|docx|xlsx|xls|csv)$/i, '').replace(/[_-]+/g, ' ').trim();
}

function detectDocumentCategory(textSample: string, fileName: string): LegalDocumentCategory {
  const probe = `${fileName}\n${textSample}`.toLowerCase();
  if (/\bbộ luật\b/.test(probe)) return 'BO_LUAT';
  if (/\bluật\b/.test(probe) && !/\bnghị định\b/.test(probe)) return 'LUAT';
  if (/\bnghị định\b/.test(probe)) return 'NGHI_DINH';
  if (/\bthông tư\b/.test(probe)) return 'THONG_TU';
  if (/\b(quyết định|chỉ thị|nghị quyết)\b/.test(probe)) return 'QUYET_DINH';
  return 'TAI_LIEU_KHAC';
}

function detectDocumentNumber(textSample: string): string | undefined {
  const match = textSample.match(
    /(?:Số\s*:\s*|Luật số\s*:\s*|Bộ luật số\s*:\s*)?(\d{1,4}\/\d{4}\/[A-ZĐ0-9\-]+(?:\s*-\s*[A-ZĐ0-9]+)?)/i
  );
  return match ? match[1].trim() : undefined;
}

function detectIssuedYear(textSample: string, docNumber?: string): string | undefined {
  if (docNumber) {
    const yearMatch = docNumber.match(/\/(\d{4})\//);
    if (yearMatch) return yearMatch[1];
  }
  const dateMatch = textSample.match(/ngày\s+\d{1,2}\s+tháng\s+\d{1,2}\s+năm\s+(19\d{2}|20\d{2})/i);
  if (dateMatch) return dateMatch[1];
  return undefined;
}

function detectDocumentTitle(blocks: LegalDocumentBlock[], fileName: string): string {
  const topBlocks = blocks.slice(0, 20).map((b) => b.text.trim()).filter(Boolean);
  for (let i = 0; i < topBlocks.length; i++) {
    const line = topBlocks[i];
    if (
      /^(BỘ LUẬT|LUẬT|NGHỊ ĐỊNH|THÔNG TƯ|QUYẾT ĐỊNH|CHỈ THỊ|NGHỊ QUYẾT)\b/i.test(line) &&
      line.length <= 160
    ) {
      const next = topBlocks[i + 1];
      if (
        next &&
        next.length <= 140 &&
        !/^(Căn cứ|Số:|Hà Nội|Điều\s+\d|Chương\s+|Phần\s+|QUỐC HỘI|CHÍNH PHỦ)/i.test(next) &&
        line.length < 55
      ) {
        return `${line} ${next}`.replace(/\s+/g, ' ').trim();
      }
      return line;
    }
  }

  const firstHeading = blocks.find((b) => b.kind === 'heading' && b.text.length >= 6 && b.text.length <= 140);
  if (firstHeading) return firstHeading.text;

  return stripFileExtension(fileName) || 'Văn bản pháp luật';
}

function splitArticleHeading(text: string): { code: string; title: string } {
  const m = text.match(/^(Điều\s+\d+[a-zA-ZđĐ]?)\.?\s*(.*)$/i);
  if (!m) {
    return { code: 'Điều khoản', title: text.slice(0, 120) };
  }
  const code = m[1].replace(/^điều/i, 'Điều');
  const title = m[2].trim() || code;
  return { code, title };
}

export interface AnalyzedLegalResult {
  title: string;
  documentNumber?: string;
  issuedYear?: string;
  category: LegalDocumentCategory;
  summary: string;
  keyPoints: LegalKeyPoint[];
}

export function analyzeLegalDocument(
  blocks: LegalDocumentBlock[],
  fileName: string
): AnalyzedLegalResult {
  const sampleText = blocks
    .slice(0, 25)
    .map((b) => b.text)
    .join('\n');

  const title = detectDocumentTitle(blocks, fileName);
  const documentNumber = detectDocumentNumber(sampleText);
  const issuedYear = detectIssuedYear(sampleText, documentNumber);
  const category = detectDocumentCategory(sampleText, fileName);

  const keyPoints: LegalKeyPoint[] = [];
  let currentChapterBlockId: string | undefined;
  let currentChapterLabel: string | undefined;

  // 1. Structural TOC + Article detection
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const text = block.text.trim();
    if (!text || block.kind === 'page_break') continue;

    if (block.kind === 'heading') {
      const level = block.level;
      if (level === 1 || PHAN_REGEX.test(text)) {
        const nextBlock = blocks[i + 1];
        const subtitle =
          nextBlock && isLikelyUppercaseSubtitle(nextBlock.text) ? nextBlock.text.trim() : '';
        const label = subtitle ? `${text} — ${subtitle}` : text;
        keyPoints.push({
          id: `kp-phan-${block.id}`,
          kind: 'phan',
          code: text.split(/\s+/).slice(0, 3).join(' '),
          title: label,
          blockId: block.id,
          blockIndex: block.index,
          pageNumber: block.pageNumber,
        });
        continue;
      }

      if (level === 2 || CHUONG_REGEX.test(text)) {
        const nextBlock = blocks[i + 1];
        const subtitle =
          nextBlock && isLikelyUppercaseSubtitle(nextBlock.text) ? nextBlock.text.trim() : '';
        const label = subtitle ? `${text} — ${subtitle}` : text;
        const codeMatch = text.match(/^(Chương\s+(?:[IVXLCDM]+|\d+))/i);
        const code = codeMatch ? codeMatch[1] : 'Chương';
        currentChapterBlockId = block.id;
        currentChapterLabel = label;
        keyPoints.push({
          id: `kp-chuong-${block.id}`,
          kind: 'chuong',
          code,
          title: subtitle || text,
          summary: subtitle ? text : undefined,
          blockId: block.id,
          blockIndex: block.index,
          pageNumber: block.pageNumber,
          chapterBlockId: block.id,
          chapterLabel: label,
        });
        continue;
      }

      if (level === 3 || MUC_REGEX.test(text)) {
        const nextBlock = blocks[i + 1];
        const subtitle =
          nextBlock && isLikelyUppercaseSubtitle(nextBlock.text) ? nextBlock.text.trim() : '';
        const codeMatch = text.match(/^(Mục\s+(?:\d+|[IVXLCDM]+))/i);
        const code = codeMatch ? codeMatch[1] : 'Mục';
        keyPoints.push({
          id: `kp-muc-${block.id}`,
          kind: 'muc',
          code,
          title: subtitle || text,
          blockId: block.id,
          blockIndex: block.index,
          pageNumber: block.pageNumber,
          chapterBlockId: currentChapterBlockId,
          chapterLabel: currentChapterLabel,
        });
        continue;
      }

      // Generic heading (from Word headings or Excel sheet titles)
      keyPoints.push({
        id: `kp-hd-${block.id}`,
        kind: 'topic',
        code: block.sheetName ? 'Sheet' : 'Mục',
        title: text.slice(0, 140),
        blockId: block.id,
        blockIndex: block.index,
        pageNumber: block.pageNumber,
        chapterBlockId: currentChapterBlockId,
        chapterLabel: currentChapterLabel,
      });
      continue;
    }

    if (block.kind === 'article' || DIEU_REGEX.test(text)) {
      const { code, title: articleTitle } = splitArticleHeading(text);
      const nextSnippetBlock = blocks
        .slice(i + 1, i + 3)
        .find((b) => b.kind === 'paragraph' && b.text.trim().length > 15);
      const summary = nextSnippetBlock
        ? nextSnippetBlock.text.trim().slice(0, 180) +
          (nextSnippetBlock.text.trim().length > 180 ? '…' : '')
        : undefined;

      keyPoints.push({
        id: `kp-dieu-${block.id}`,
        kind: 'dieu',
        code,
        title: articleTitle.slice(0, 180),
        summary,
        blockId: block.id,
        blockIndex: block.index,
        pageNumber: block.pageNumber,
        chapterBlockId: currentChapterBlockId,
        chapterLabel: currentChapterLabel,
      });
    }
  }

  // 2. Semantic topic highlights across paragraphs and table blocks
  const usedTopicLabels = new Map<string, number>();
  const usedTopicBlocks = new Set<string>();
  let totalTopicsAdded = 0;

  let runningChapterId: string | undefined;
  let runningChapterLabel: string | undefined;

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (block.kind === 'heading' && (block.level === 2 || CHUONG_REGEX.test(block.text))) {
      runningChapterId = block.id;
      runningChapterLabel = block.text.trim();
    }
    if (block.kind === 'page_break' || block.kind === 'heading') continue;
    const text = block.text.trim();
    if (text.length < 20) continue;

    for (const pattern of TOPIC_PATTERNS) {
      if (totalTopicsAdded >= 35) break;
      const countForLabel = usedTopicLabels.get(pattern.label) || 0;
      if (countForLabel >= 3) continue;
      if (usedTopicBlocks.has(block.id)) continue;

      if (pattern.regex.test(text)) {
        usedTopicLabels.set(pattern.label, countForLabel + 1);
        usedTopicBlocks.add(block.id);
        totalTopicsAdded++;
        keyPoints.push({
          id: `kp-topic-${block.id}`,
          kind: 'topic',
          code: 'Ý chính',
          title: pattern.label,
          summary: text.slice(0, 180) + (text.length > 180 ? '…' : ''),
          blockId: block.id,
          blockIndex: block.index,
          pageNumber: block.pageNumber,
          chapterBlockId: runningChapterId,
          chapterLabel: runningChapterLabel,
          keywords: pattern.keywords,
        });
        break;
      }
    }
    if (totalTopicsAdded >= 35) break;
  }

  // 3. Fallback key points if file is a table/memo without articles or topics
  if (keyPoints.length === 0) {
    const candidates = blocks
      .filter((b) => b.kind !== 'page_break' && b.text.trim().length > 12)
      .slice(0, 15);
    candidates.forEach((b, idx) => {
      keyPoints.push({
        id: `kp-auto-${b.id}`,
        kind: 'topic',
        code: b.kind === 'table' ? `Bảng ${idx + 1}` : `Đoạn ${idx + 1}`,
        title: b.text.trim().slice(0, 120),
        summary: b.text.trim().slice(0, 180),
        blockId: b.id,
        blockIndex: b.index,
        pageNumber: b.pageNumber,
      });
    });
  }

  keyPoints.sort((a, b) => a.blockIndex - b.blockIndex);

  const phanCount = keyPoints.filter((k) => k.kind === 'phan').length;
  const chuongCount = keyPoints.filter((k) => k.kind === 'chuong').length;
  const dieuCount = keyPoints.filter((k) => k.kind === 'dieu').length;
  const topicCount = keyPoints.filter((k) => k.kind === 'topic').length;

  const summaryParts: string[] = [];
  if (documentNumber) summaryParts.push(`Số hiệu: ${documentNumber}`);
  if (phanCount > 0) summaryParts.push(`${phanCount} phần`);
  if (chuongCount > 0) summaryParts.push(`${chuongCount} chương`);
  if (dieuCount > 0) summaryParts.push(`${dieuCount} điều`);
  if (topicCount > 0) summaryParts.push(`${topicCount} ý chính nổi bật`);
  if (summaryParts.length === 0) {
    summaryParts.push(`${blocks.length} đoạn/bảng nội dung`);
  }

  return {
    title,
    documentNumber,
    issuedYear,
    category,
    summary: summaryParts.join(' · '),
    keyPoints,
  };
}
