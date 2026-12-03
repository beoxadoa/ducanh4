export interface WebView2Bridge {
  postMessage: (message: unknown) => void;
  addEventListener: (
    type: 'message',
    listener: (event: { data?: unknown }) => void
  ) => void;
  removeEventListener: (
    type: 'message',
    listener: (event: { data?: unknown }) => void
  ) => void;
}

declare global {
  interface Window {
    chrome?: {
      webview?: WebView2Bridge;
    };
  }
}

export function isWebView2Environment(): boolean {
  if (typeof window === 'undefined') return false;
  if (Boolean(window.chrome?.webview)) return true;
  if (typeof navigator !== 'undefined' && /QuanLyDoiTuongDesktop/i.test(navigator.userAgent)) {
    return true;
  }
  return false;
}

export function openExternalUrl(rawUrl: string): void {
  if (typeof window === 'undefined') return;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl, window.location.origin);
  } catch {
    return;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return;
  }

  // If link points outside the current app origin and we are inside WebView2,
  // hand off cleanly to the Windows default browser so external sites never share the app session.
  const webview = window.chrome?.webview;
  if (webview && parsed.origin !== window.location.origin) {
    try {
      webview.postMessage({
        type: 'OPEN_EXTERNAL_URL',
        url: parsed.toString(),
      });
      return;
    } catch {
      // Fallback below
    }
  }

  window.open(parsed.toString(), '_blank', 'noopener,noreferrer');
}

export function notifyWebView2SessionState(locked: boolean): void {
  const webview = typeof window !== 'undefined' ? window.chrome?.webview : undefined;
  if (!webview) return;
  try {
    webview.postMessage({
      type: 'SESSION_STATE_CHANGED',
      locked,
    });
  } catch {
    // Ignore bridge error
  }
}

export function subscribeWebView2HostMessages(onLockSession: () => void): () => void {
  const webview = typeof window !== 'undefined' ? window.chrome?.webview : undefined;
  if (!webview) return () => {};

  const handler = (event: { data?: unknown }) => {
    const raw = event?.data;
    let payload: { type?: string } | null = null;
    if (typeof raw === 'string') {
      try {
        payload = JSON.parse(raw) as { type?: string };
      } catch {
        payload = null;
      }
    } else if (raw && typeof raw === 'object') {
      payload = raw as { type?: string };
    }

    if (payload?.type === 'LOCK_SESSION') {
      onLockSession();
    }
  };

  webview.addEventListener('message', handler);
  return () => {
    webview.removeEventListener('message', handler);
  };
}
