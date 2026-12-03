import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import * as XLSX from 'xlsx';
import {
  LegalDocumentBlock,
  LegalDocumentRecord,
  LegalFileType,
} from '../types/legalLibrary';
import {
  analyzeLegalDocument,
  classifyLegalBlock,
  cleanExtractedText,
} from './legalAnalyzer';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface LegalParseProgress {
  fileName: string;
  stage: string;
  current: number;
  total: number;
}

export function detectLegalFileType(fileName: string): LegalFileType | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.docx')) return 'docx';
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) return 'xlsx';
  if (lower.endsWith('.csv')) return 'csv';
  return null;
}

function makeBlock(
  index: number,
  partial: Omit<LegalDocumentBlock, 'id' | 'index'>
): LegalDocumentBlock {
  return {
    id: `blk-${index}`,
    index,
    ...partial,
  };
}

function shouldStartNewLineInParagraph(prevLine: string, nextLine: string): boolean {
  const prev = prevLine.trim();
  const next = nextLine.trim();
  if (!prev || !next) return true;
  if (classifyLegalBlock(next).kind !== 'paragraph') return true;
  if (classifyLegalBlock(prev).kind !== 'paragraph') return true;
  if (/^(\d+[.)]|[a-zA-ZđĐ]\)|[-•+])\s+/.test(next)) return true;
  if (/[.:;!?…"]$/.test(prev) && /^[A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠƯẠ-Ỹ0-9"“(-]/.test(next)) {
    return true;
  }
  return false;
}

function mergePageLinesToParagraphs(lines: string[]): string[] {
  const merged: string[] = [];
  let buffer = '';

  for (const rawLine of lines) {
    const line = cleanExtractedText(rawLine);
    if (!line) {
      if (buffer) {
        merged.push(buffer);
        buffer = '';
      }
      continue;
    }

    if (!buffer) {
      buffer = line;
      continue;
    }

    if (shouldStartNewLineInParagraph(buffer, line)) {
      merged.push(buffer);
      buffer = line;
    } else {
      buffer = buffer.endsWith('-')
        ? `${buffer.slice(0, -1)}${line}`
        : `${buffer} ${line}`;
    }
  }

  if (buffer) merged.push(buffer);
  return merged;
}

interface PdfTextToken {
  str: string;
  x: number;
  y: number;
  w: number;
  hasEOL?: boolean;
}

function reconstructPdfPageLines(items: unknown[]): string[] {
  const tokens: PdfTextToken[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as {
      str?: unknown;
      transform?: unknown;
      width?: unknown;
      hasEOL?: unknown;
    };
    if (typeof candidate.str !== 'string') continue;
    const tr = Array.isArray(candidate.transform) ? candidate.transform : [];
    const x = typeof tr[4] === 'number' ? tr[4] : 0;
    const y = typeof tr[5] === 'number' ? tr[5] : 0;
    const w = typeof candidate.width === 'number' ? candidate.width : 0;
    tokens.push({
      str: candidate.str,
      x,
      y,
      w,
      hasEOL: Boolean(candidate.hasEOL),
    });
  }

  if (tokens.length === 0) return [];

  // Sort top-to-bottom (descending Y), then left-to-right (ascending X)
  tokens.sort((a, b) => {
    if (Math.abs(a.y - b.y) > 3.2) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: PdfTextToken[][] = [];
  let currentRow: PdfTextToken[] = [];
  let anchorY = tokens[0].y;

  for (const tok of tokens) {
    if (currentRow.length === 0 || Math.abs(tok.y - anchorY) <= 3.2) {
      currentRow.push(tok);
    } else {
      rows.push(currentRow);
      currentRow = [tok];
      anchorY = tok.y;
    }
  }
  if (currentRow.length > 0) rows.push(currentRow);

  const lines: string[] = [];
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    let line = '';
    let prevEndX = -1;
    for (const tok of row) {
      const piece = tok.str;
      if (!piece) continue;
      if (prevEndX >= 0) {
        const gap = tok.x - prevEndX;
        if (gap > 2.5 && !line.endsWith(' ') && !piece.startsWith(' ')) {
          line += ' ';
        }
      }
      line += piece;
      prevEndX = tok.x + tok.w;
    }
    const cleaned = cleanExtractedText(line);
    if (cleaned) {
      lines.push(cleaned);
    }
  }

  return lines;
}

async function parsePdfFile(
  file: File,
  onProgress?: (p: LegalParseProgress) => void
): Promise<{ blocks: LegalDocumentBlock[]; pageCount: number }> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    useWorkerFetch: false,
  });
  const pdf = await loadingTask.promise;
  const totalPages = pdf.numPages;
  const blocks: LegalDocumentBlock[] = [];
  let idx = 0;

  try {
    for (let pageNo = 1; pageNo <= totalPages; pageNo++) {
      onProgress?.({
        fileName: file.name,
        stage: `Đang bóc tách PDF trang ${pageNo}/${totalPages}`,
        current: pageNo,
        total: totalPages,
      });

      const page = await pdf.getPage(pageNo);
      const textContent = await page.getTextContent();
      const rawLines = reconstructPdfPageLines(textContent.items as unknown[]);
      const paragraphs = mergePageLinesToParagraphs(rawLines);

      if (pageNo > 1 && paragraphs.length > 0) {
        blocks.push(
          makeBlock(idx++, {
            kind: 'page_break',
            text: `Trang ${pageNo}`,
            pageNumber: pageNo,
          })
        );
      }

      for (const para of paragraphs) {
        const classified = classifyLegalBlock(para);
        blocks.push(
          makeBlock(idx++, {
            kind: classified.kind,
            level: classified.level,
            text: para,
            pageNumber: pageNo,
          })
        );
      }

      if (pageNo % 12 === 0) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
  } finally {
    await loadingTask.destroy();
  }

  return { blocks, pageCount: totalPages };
}

function getElementsByLocalName(parent: Element, localName: string): Element[] {
  const out: Element[] = [];
  for (let i = 0; i < parent.children.length; i++) {
    const child = parent.children[i];
    if (child.localName === localName) {
      out.push(child);
    }
  }
  return out;
}

function extractParagraphTextFromXml(pEl: Element): { text: string; styleId: string } {
  let styleId = '';
  const pPr = getElementsByLocalName(pEl, 'pPr')[0];
  if (pPr) {
    const pStyle = getElementsByLocalName(pPr, 'pStyle')[0];
    if (pStyle) {
      styleId = pStyle.getAttribute('w:val') || pStyle.getAttribute('val') || '';
    }
  }

  const parts: string[] = [];
  const walk = (node: Element) => {
    for (let i = 0; i < node.children.length; i++) {
      const child = node.children[i];
      const name = child.localName;
      if (name === 't' || name === 'delText') {
        parts.push(child.textContent || '');
      } else if (name === 'tab') {
        parts.push(' ');
      } else if (name === 'br' || name === 'cr') {
        parts.push('\n');
      } else if (name !== 'pPr' && name !== 'rPr' && name !== 'instrText') {
        walk(child);
      }
    }
  };
  walk(pEl);

  return {
    text: cleanExtractedText(parts.join('')),
    styleId,
  };
}

function extractTableRowsFromXml(tblEl: Element): string[][] {
  const rows: string[][] = [];
  const trEls = getElementsByLocalName(tblEl, 'tr');
  for (const tr of trEls) {
    const tcEls = getElementsByLocalName(tr, 'tc');
    const rowCells: string[] = [];
    for (const tc of tcEls) {
      const cellParagraphs = getElementsByLocalName(tc, 'p')
        .map((p) => extractParagraphTextFromXml(p).text)
        .filter(Boolean);
      rowCells.push(cellParagraphs.join('\n'));
    }
    if (rowCells.some((cell) => cell.trim() !== '')) {
      rows.push(rowCells);
    }
  }
  return rows;
}

function detectWordHeadingLevel(styleId: string): 1 | 2 | 3 | 4 | undefined {
  const lower = styleId.trim().toLowerCase();
  if (!lower) return undefined;
  if (lower === 'title' || lower === 'heading1' || lower === '1') return 1;
  if (lower === 'subtitle' || lower === 'heading2' || lower === '2') return 2;
  if (lower === 'heading3' || lower === '3') return 3;
  if (lower === 'heading4' || lower === '4') return 4;
  return undefined;
}

async function parseDocxFile(
  file: File,
  onProgress?: (p: LegalParseProgress) => void
): Promise<{ blocks: LegalDocumentBlock[] }> {
  onProgress?.({
    fileName: file.name,
    stage: 'Đang giải nén và đọc cấu trúc Word (.docx)...',
    current: 1,
    total: 3,
  });

  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const docEntry = zip.file('word/document.xml');
  if (!docEntry) {
    throw new Error('Không tìm thấy nội dung word/document.xml trong file Word (.docx).');
  }

  const xmlText = await docEntry.async('string');
  onProgress?.({
    fileName: file.name,
    stage: 'Đang trích xuất đoạn văn và bảng biểu...',
    current: 2,
    total: 3,
  });

  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
  const parseError = xmlDoc.getElementsByTagName('parsererror')[0];
  if (parseError) {
    throw new Error('Cấu trúc XML bên trong file Word không hợp lệ.');
  }

  const bodyEl =
    xmlDoc.getElementsByTagNameNS('*', 'body')[0] || xmlDoc.getElementsByTagName('w:body')[0];
  if (!bodyEl) {
    throw new Error('Không đọc được phần nội dung chính của tài liệu Word.');
  }

  const blocks: LegalDocumentBlock[] = [];
  let idx = 0;

  const processBodyNode = (node: Element) => {
    const name = node.localName;
    if (name === 'p') {
      const { text, styleId } = extractParagraphTextFromXml(node);
      if (!text) return;
      const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
      for (const line of lines) {
        const classified = classifyLegalBlock(line);
        const wordHeadingLevel = detectWordHeadingLevel(styleId);
        if (classified.kind !== 'paragraph') {
          blocks.push(
            makeBlock(idx++, {
              kind: classified.kind,
              level: classified.level,
              text: line,
            })
          );
        } else if (wordHeadingLevel) {
          blocks.push(
            makeBlock(idx++, {
              kind: 'heading',
              level: wordHeadingLevel,
              text: line,
            })
          );
        } else {
          blocks.push(
            makeBlock(idx++, {
              kind: 'paragraph',
              text: line,
            })
          );
        }
      }
    } else if (name === 'tbl') {
      const rows = extractTableRowsFromXml(node);
      if (rows.length === 0) return;
      const colCount = Math.max(...rows.map((r) => r.length));
      const normalizedRows = rows.map((r) => {
        const padded = [...r];
        while (padded.length < colCount) padded.push('');
        return padded;
      });
      const flatText = normalizedRows.map((r) => r.filter(Boolean).join(' | ')).join('\n');
      blocks.push(
        makeBlock(idx++, {
          kind: 'table',
          text: flatText,
          headers: normalizedRows.length > 1 ? normalizedRows[0] : undefined,
          rows: normalizedRows.length > 1 ? normalizedRows.slice(1) : normalizedRows,
        })
      );
    } else if (name === 'sdt') {
      const sdtContent = getElementsByLocalName(node, 'sdtContent')[0];
      if (sdtContent) {
        for (let i = 0; i < sdtContent.children.length; i++) {
          processBodyNode(sdtContent.children[i]);
        }
      }
    }
  };

  for (let i = 0; i < bodyEl.children.length; i++) {
    processBodyNode(bodyEl.children[i]);
  }

  onProgress?.({
    fileName: file.name,
    stage: 'Đang phân tích mục lục và ý chính...',
    current: 3,
    total: 3,
  });

  return { blocks };
}

function decodeCsvText(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.slice(2));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.slice(2));
  }
  const hasUtf8Bom =
    bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  return new TextDecoder('utf-8').decode(hasUtf8Bom ? bytes.slice(3) : bytes);
}

async function parseSpreadsheetFile(
  file: File,
  fileType: 'xlsx' | 'csv',
  onProgress?: (p: LegalParseProgress) => void
): Promise<{ blocks: LegalDocumentBlock[]; sheetCount: number }> {
  onProgress?.({
    fileName: file.name,
    stage: `Đang đọc dữ liệu ${fileType.toUpperCase()}...`,
    current: 1,
    total: 2,
  });

  const buffer = await file.arrayBuffer();
  const workbook =
    fileType === 'csv'
      ? XLSX.read(decodeCsvText(buffer), { type: 'string' })
      : XLSX.read(buffer, { type: 'array' });

  const blocks: LegalDocumentBlock[] = [];
  let idx = 0;
  const sheets = workbook.SheetNames || [];

  for (let sIdx = 0; sIdx < sheets.length; sIdx++) {
    const sheetName = sheets[sIdx];
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      blankrows: false,
    });

    const cleanedMatrix: string[][] = rawMatrix
      .map((row) =>
        (Array.isArray(row) ? row : []).map((cell) =>
          cleanExtractedText(String(cell ?? ''))
        )
      )
      .filter((row) => row.some((cell) => cell !== ''));

    if (cleanedMatrix.length === 0) continue;

    blocks.push(
      makeBlock(idx++, {
        kind: 'heading',
        level: 2,
        text: sheets.length > 1 ? `Bảng dữ liệu: ${sheetName}` : `Nội dung bảng: ${sheetName}`,
        sheetName,
      })
    );

    const colCount = Math.max(...cleanedMatrix.map((r) => r.length), 1);
    const paddedMatrix = cleanedMatrix.map((r) => {
      const next = [...r];
      while (next.length < colCount) next.push('');
      return next;
    });

    const headers = paddedMatrix.length > 1 ? paddedMatrix[0] : undefined;
    const dataRows = paddedMatrix.length > 1 ? paddedMatrix.slice(1) : paddedMatrix;

    // Chunk rows in batches of 80 so large Excel sheets remain smooth to render & scroll
    const CHUNK_SIZE = 80;
    for (let start = 0; start < dataRows.length; start += CHUNK_SIZE) {
      const chunk = dataRows.slice(start, start + CHUNK_SIZE);
      const flatText = [
        ...(start === 0 && headers ? [headers.filter(Boolean).join(' | ')] : []),
        ...chunk.map((r) => r.filter(Boolean).join(' | ')),
      ]
        .filter(Boolean)
        .join('\n');

      blocks.push(
        makeBlock(idx++, {
          kind: 'table',
          text: flatText,
          sheetName,
          headers,
          rows: chunk,
        })
      );
    }
  }

  onProgress?.({
    fileName: file.name,
    stage: 'Hoàn tất chuyển đổi bảng tính...',
    current: 2,
    total: 2,
  });

  return { blocks, sheetCount: sheets.length };
}

export async function parseAndAnalyzeLegalFile(
  file: File,
  importedBy: string,
  onProgress?: (p: LegalParseProgress) => void
): Promise<LegalDocumentRecord> {
  const fileType = detectLegalFileType(file.name);
  if (!fileType) {
    throw new Error(
      `Định dạng tệp "${file.name}" chưa được hỗ trợ. Chỉ nhận .pdf, .docx, .xlsx, .xls hoặc .csv.`
    );
  }
  if (file.size === 0) {
    throw new Error(`Tệp "${file.name}" đang trống (0 bytes).`);
  }

  let blocks: LegalDocumentBlock[] = [];
  let pageCount: number | undefined;
  let sheetCount: number | undefined;

  if (fileType === 'pdf') {
    const res = await parsePdfFile(file, onProgress);
    blocks = res.blocks;
    pageCount = res.pageCount;
  } else if (fileType === 'docx') {
    const res = await parseDocxFile(file, onProgress);
    blocks = res.blocks;
  } else {
    const res = await parseSpreadsheetFile(file, fileType, onProgress);
    blocks = res.blocks;
    sheetCount = res.sheetCount;
  }

  if (blocks.length === 0) {
    throw new Error(
      fileType === 'pdf'
        ? `Không trích xuất được văn bản từ "${file.name}" (có thể tệp PDF chỉ chứa ảnh scan chưa OCR).`
        : `Không trích xuất được nội dung văn bản từ "${file.name}".`
    );
  }

  const analysis = analyzeLegalDocument(blocks, file.name);
  const now = new Date().toISOString();

  return {
    id: `law-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: analysis.title,
    fileName: file.name,
    fileType,
    fileSize: file.size,
    documentNumber: analysis.documentNumber,
    issuedYear: analysis.issuedYear,
    category: analysis.category,
    summary: analysis.summary,
    blockCount: blocks.length,
    keyPointCount: analysis.keyPoints.length,
    pageCount,
    sheetCount,
    importedAt: now,
    updatedAt: now,
    importedBy,
    blocks,
    keyPoints: analysis.keyPoints,
  };
}
