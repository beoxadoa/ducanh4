const CRED_VAULT_DB = 'ward_police_cred_vault_v1';
const CRED_VAULT_VERSION = 1;
const KEY_STORE = 'vault_keys';
const CRED_STORE = 'credentials';
const MASTER_KEY_ID = 'device_aes_gcm_key';
const ACTIVE_CRED_ID = 'remembered_login';

interface StoredVaultEntry {
  id: string;
  username: string;
  ivBase64: string;
  cipherBase64: string;
  updatedAt: string;
}

export interface RememberedCredential {
  username: string;
  password: string;
  updatedAt: string;
}

function isVaultSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof indexedDB !== 'undefined' &&
    typeof crypto !== 'undefined' &&
    Boolean(crypto.subtle) &&
    typeof crypto.getRandomValues === 'function'
  );
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(CRED_VAULT_DB, CRED_VAULT_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(KEY_STORE)) {
        db.createObjectStore(KEY_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(CRED_STORE)) {
        db.createObjectStore(CRED_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Không thể mở kho lưu trữ bảo mật'));
  });
}

async function getOrCreateDeviceKey(db: IDBDatabase): Promise<CryptoKey> {
  const existing = await new Promise<CryptoKey | null>((resolve, reject) => {
    const tx = db.transaction(KEY_STORE, 'readonly');
    const req = tx.objectStore(KEY_STORE).get(MASTER_KEY_ID);
    req.onsuccess = () => {
      const row = req.result as { id: string; key?: CryptoKey } | undefined;
      resolve(row?.key ?? null);
    };
    req.onerror = () => reject(req.error);
  });

  if (existing) return existing;

  const generated = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(KEY_STORE, 'readwrite');
    tx.objectStore(KEY_STORE).put({ id: MASTER_KEY_ID, key: generated });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return generated;
}

export async function saveRememberedCredential(
  username: string,
  password: string
): Promise<boolean> {
  if (!isVaultSupported()) return false;
  const cleanUser = username.trim().toLowerCase();
  if (!cleanUser || !password) return false;

  try {
    const db = await openVaultDb();
    const key = await getOrCreateDeviceKey(db);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(
      JSON.stringify({ username: cleanUser, password })
    );
    const cipherBuf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      encoded
    );

    const entry: StoredVaultEntry = {
      id: ACTIVE_CRED_ID,
      username: cleanUser,
      ivBase64: bytesToBase64(iv),
      cipherBase64: bytesToBase64(new Uint8Array(cipherBuf)),
      updatedAt: new Date().toISOString(),
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CRED_STORE, 'readwrite');
      tx.objectStore(CRED_STORE).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  }
}

export async function readRememberedCredential(): Promise<RememberedCredential | null> {
  if (!isVaultSupported()) return null;
  try {
    const db = await openVaultDb();
    const entry = await new Promise<StoredVaultEntry | null>((resolve, reject) => {
      const tx = db.transaction(CRED_STORE, 'readonly');
      const req = tx.objectStore(CRED_STORE).get(ACTIVE_CRED_ID);
      req.onsuccess = () => resolve((req.result as StoredVaultEntry | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
    if (!entry || !entry.ivBase64 || !entry.cipherBase64) return null;

    const key = await new Promise<CryptoKey | null>((resolve, reject) => {
      const tx = db.transaction(KEY_STORE, 'readonly');
      const req = tx.objectStore(KEY_STORE).get(MASTER_KEY_ID);
      req.onsuccess = () => {
        const row = req.result as { id: string; key?: CryptoKey } | undefined;
        resolve(row?.key ?? null);
      };
      req.onerror = () => reject(req.error);
    });
    if (!key) return null;

    const ivBytes = base64ToBytes(entry.ivBase64);
    const cipherBytes = base64ToBytes(entry.cipherBase64);
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(ivBytes) },
      key,
      new Uint8Array(cipherBytes)
    );
    const decoded = JSON.parse(new TextDecoder().decode(plainBuf)) as {
      username?: string;
      password?: string;
    };
    if (!decoded?.username || !decoded?.password) return null;
    return {
      username: decoded.username,
      password: decoded.password,
      updatedAt: entry.updatedAt,
    };
  } catch {
    return null;
  }
}

export async function clearRememberedCredential(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CRED_STORE, 'readwrite');
      tx.objectStore(CRED_STORE).delete(ACTIVE_CRED_ID);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage error
  }
}

export async function clearRememberedCredentialIfMatches(username: string): Promise<void> {
  const cleanUser = username.trim().toLowerCase();
  if (!cleanUser) return;
  const saved = await readRememberedCredential();
  if (saved && saved.username.toLowerCase() === cleanUser) {
    await clearRememberedCredential();
  }
}
