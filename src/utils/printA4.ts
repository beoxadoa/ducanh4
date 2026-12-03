import { recordAuditEvent } from './activityAuditService';

export function escapePrintHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safePrintImageSrc(src?: string): string {
  if (!src) return '';
  const trimmed = src.trim();
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

const PRINT_HOST_ID = 'a4-direct-print-host';
const PRINT_STYLE_ID = 'a4-direct-print-style';
const PRINT_BODY_CLASS = 'direct-a4-printing';

let activeCleanupTimer: number | null = null;
let activeAfterPrintHandler: (() => void) | null = null;
let activeFallbackBlobUrl: string | null = null;

function revokeFallbackBlobUrl(): void {
  if (activeFallbackBlobUrl) {
    URL.revokeObjectURL(activeFallbackBlobUrl);
    activeFallbackBlobUrl = null;
  }
}

function cleanupPrintHost(): void {
  if (activeCleanupTimer !== null) {
    window.clearTimeout(activeCleanupTimer);
    activeCleanupTimer = null;
  }
  if (activeAfterPrintHandler) {
    window.removeEventListener('afterprint', activeAfterPrintHandler);
    activeAfterPrintHandler = null;
  }
  document.body.classList.remove(PRINT_BODY_CLASS);
  document.getElementById(PRINT_HOST_ID)?.remove();
  document.getElementById(PRINT_STYLE_ID)?.remove();
}

function scopeSelectorList(selectorText: string): string {
  return selectorText
    .split(',')
    .map((part) => {
      const sel = part.trim();
      if (!sel) return '';
      if (sel === '*') return `#${PRINT_HOST_ID}, #${PRINT_HOST_ID} *`;
      if (sel === 'body' || sel === 'html') return `#${PRINT_HOST_ID}`;
      if (sel.startsWith('body ')) return `#${PRINT_HOST_ID} ${sel.slice(5)}`;
      return `#${PRINT_HOST_ID} ${sel}`;
    })
    .filter(Boolean)
    .join(', ');
}

function scopeCssForPrintHost(rawCss: string): string {
  let out = '';
  let i = 0;
  const len = rawCss.length;

  while (i < len) {
    while (i < len && /\s/.test(rawCss[i])) {
      out += rawCss[i++];
    }
    if (i >= len) break;

    if (rawCss[i] === '/' && rawCss[i + 1] === '*') {
      const end = rawCss.indexOf('*/', i + 2);
      if (end === -1) break;
      i = end + 2;
      continue;
    }

    const braceOpen = rawCss.indexOf('{', i);
    if (braceOpen === -1) break;
    const header = rawCss.slice(i, braceOpen).trim();

    let depth = 1;
    let j = braceOpen + 1;
    while (j < len && depth > 0) {
      if (rawCss[j] === '{') depth++;
      else if (rawCss[j] === '}') depth--;
      j++;
    }
    const blockBody = rawCss.slice(braceOpen + 1, j - 1);

    if (header.startsWith('@page')) {
      out += `${header} {${blockBody}}\n`;
    } else if (header.startsWith('@media')) {
      out += `${header} {\n${scopeCssForPrintHost(blockBody)}}\n`;
    } else if (header.startsWith('@')) {
      out += `${header} {${blockBody}}\n`;
    } else {
      const scoped = scopeSelectorList(header);
      if (scoped) {
        out += `${scoped} {${blockBody}}\n`;
      }
    }

    i = j;
  }

  return out;
}

function waitForImages(container: HTMLElement, timeoutMs = 600): Promise<void> {
  const imgs = Array.from(container.querySelectorAll('img')).filter((img) => !img.complete);
  if (imgs.length === 0) return Promise.resolve();

  return new Promise((resolve) => {
    let settled = false;
    let remaining = imgs.length;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timer = window.setTimeout(finish, timeoutMs);
    const onDone = () => {
      remaining -= 1;
      if (remaining <= 0) {
        window.clearTimeout(timer);
        finish();
      }
    };
    for (const img of imgs) {
      img.addEventListener('load', onDone, { once: true });
      img.addEventListener('error', onDone, { once: true });
    }
  });
}

function repeatBodyWithPageBreaks(bodyHtml: string, copies: number): string {
  const safeCopies = Math.max(1, Math.min(20, Math.round(copies || 1)));
  if (safeCopies <= 1) return bodyHtml;
  const parts: string[] = [];
  for (let i = 0; i < safeCopies; i++) {
    parts.push(
      i < safeCopies - 1
        ? `<div style="page-break-after: always; break-after: page;">${bodyHtml}</div>`
        : `<div>${bodyHtml}</div>`
    );
  }
  return parts.join('');
}

function buildStandalonePrinterHtml(
  parsed: Document,
  printerHint?: string,
  autoPrint = true,
  copies = 1
): string {
  const docTitle = parsed.title || 'Ban-in-A4';
  const rawStyles = Array.from(parsed.querySelectorAll('style'))
    .map((s) => s.textContent || '')
    .join('\n');
  const bodyContent = repeatBodyWithPageBreaks(parsed.body.innerHTML, copies);
  const safeHint = printerHint ? escapePrintHtml(printerHint) : '';
  const isLandscape = /@page\s*\{[^}]*landscape/i.test(rawStyles);
  const sheetMaxWidth = isLandscape ? '297mm' : '210mm';

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapePrintHtml(docTitle)}</title>
  <style>
    ${rawStyles}
    .standalone-print-toolbar {
      position: sticky;
      top: 0;
      z-index: 50;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin: 0 auto 14px auto;
      max-width: ${sheetMaxWidth};
      padding: 10px 14px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #ffffff;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08);
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 12px;
      color: #1e293b;
    }
    .standalone-print-btn {
      background: #1e3a8a;
      color: #ffffff;
      border: none;
      border-radius: 6px;
      padding: 8px 14px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .standalone-print-btn:hover { background: #1e40af; }
    .standalone-sheet-wrap {
      max-width: ${sheetMaxWidth};
      margin: 0 auto;
      background: #ffffff;
      padding: 10mm 12mm;
      border: 1px solid #cbd5e1;
      box-shadow: 0 4px 16px rgba(15, 23, 42, 0.08);
    }
    @media screen {
      body {
        background: #f1f5f9 !important;
        padding: 16px !important;
      }
    }
    @media print {
      body {
        background: #ffffff !important;
        padding: 0 !important;
      }
      .standalone-print-toolbar { display: none !important; }
      .standalone-sheet-wrap {
        max-width: none !important;
        margin: 0 !important;
        padding: 0 !important;
        border: none !important;
        box-shadow: none !important;
      }
    }
  </style>
</head>
<body>
  <div class="standalone-print-toolbar">
    <div>
      <strong>Chọn máy in &amp; In bản A4</strong>
      ${safeHint ? ` · Đích in gợi ý: <strong>${safeHint}</strong>` : ''}
    </div>
    <button type="button" class="standalone-print-btn" onclick="window.print()">Chọn máy in &amp; In (A4)</button>
  </div>
  <div class="standalone-sheet-wrap">
    ${bodyContent}
  </div>
  ${
    autoPrint
      ? `<script>
    window.addEventListener('load', function () {
      setTimeout(function () {
        try {
          window.focus();
          window.print();
        } catch (e) {
          console.error('Auto print failed:', e);
        }
      }, 180);
    });
  </script>`
      : ''
  }
</body>
</html>`;
}

export interface PrintHtmlDocumentOptions {
  printerLabel?: string;
  copies?: number;
  forceStandaloneTab?: boolean;
  onFallbackTab?: (blobUrl: string) => void;
}

export function printHtmlDocumentA4(
  html: string,
  options?: PrintHtmlDocumentOptions
): void {
  cleanupPrintHost();

  const parser = new DOMParser();
  const parsed = parser.parseFromString(html, 'text/html');
  parsed.querySelectorAll('script').forEach((node) => node.remove());
  const copyCount = Math.max(1, Math.min(20, Math.round(options?.copies ?? 1)));
  const docTitle = parsed.title?.trim() || 'Phiếu in A4';

  recordAuditEvent({
    group: 'DATA_ACTION',
    type: 'PRINT_A4',
    module: 'In ấn A4',
    targetLabel: docTitle,
    summary: `In ngay A4: "${docTitle}" (${copyCount} bản${options?.printerLabel ? `, máy in: ${options.printerLabel}` : ''}).`,
  });

  const openStandalonePrinterTab = () => {
    revokeFallbackBlobUrl();
    const standaloneHtml = buildStandalonePrinterHtml(
      parsed,
      options?.printerLabel,
      true,
      copyCount
    );
    const blob = new Blob([standaloneHtml], { type: 'text/html;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    activeFallbackBlobUrl = blobUrl;

    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    options?.onFallbackTab?.(blobUrl);
  };

  if (options?.forceStandaloneTab) {
    openStandalonePrinterTab();
    return;
  }

  try {
    const rawCss = Array.from(parsed.querySelectorAll('style'))
      .map((s) => s.textContent || '')
      .join('\n');

    const scopedCss = scopeCssForPrintHost(rawCss);

    const styleEl = document.createElement('style');
    styleEl.id = PRINT_STYLE_ID;
    styleEl.textContent = `
      @media screen {
        #${PRINT_HOST_ID} {
          display: none !important;
        }
      }
      @media print {
        html,
        body.${PRINT_BODY_CLASS} {
          margin: 0 !important;
          padding: 0 !important;
          background: #ffffff !important;
          color: #000000 !important;
          width: auto !important;
          height: auto !important;
          overflow: visible !important;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        body.${PRINT_BODY_CLASS} > *:not(#${PRINT_HOST_ID}) {
          display: none !important;
        }
        #${PRINT_HOST_ID} {
          display: block !important;
          position: static !important;
          width: 100% !important;
          margin: 0 !important;
          padding: 0 !important;
          background: #ffffff !important;
          color: #000000 !important;
        }
      }
      ${scopedCss}
    `;
    document.head.appendChild(styleEl);

    const host = document.createElement('div');
    host.id = PRINT_HOST_ID;
    host.setAttribute('aria-hidden', 'true');
    host.innerHTML = repeatBodyWithPageBreaks(parsed.body.innerHTML, copyCount);
    document.body.appendChild(host);
    document.body.classList.add(PRINT_BODY_CLASS);

    const isInIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    const triggerPrint = () => {
      let printLifecycleStarted = false;

      const handleBeforePrint = () => {
        printLifecycleStarted = true;
      };

      activeAfterPrintHandler = () => {
        printLifecycleStarted = true;
        window.removeEventListener('beforeprint', handleBeforePrint);
        window.setTimeout(cleanupPrintHost, 150);
      };

      window.addEventListener('beforeprint', handleBeforePrint, { once: true });
      window.addEventListener('afterprint', activeAfterPrintHandler, { once: true });
      activeCleanupTimer = window.setTimeout(() => {
        window.removeEventListener('beforeprint', handleBeforePrint);
        cleanupPrintHost();
      }, 60000);

      void host.offsetHeight;
      const startTime = Date.now();
      try {
        window.focus();
        window.print();
        const elapsed = Date.now() - startTime;
        if (isInIframe && !printLifecycleStarted && elapsed < 60) {
          window.removeEventListener('beforeprint', handleBeforePrint);
          cleanupPrintHost();
          openStandalonePrinterTab();
        }
      } catch {
        window.removeEventListener('beforeprint', handleBeforePrint);
        cleanupPrintHost();
        openStandalonePrinterTab();
      }
    };

    const pendingImgs = Array.from(host.querySelectorAll('img')).filter((img) => !img.complete);
    if (pendingImgs.length === 0) {
      triggerPrint();
    } else {
      waitForImages(host).then(triggerPrint);
    }
  } catch {
    cleanupPrintHost();
    openStandalonePrinterTab();
  }
}
