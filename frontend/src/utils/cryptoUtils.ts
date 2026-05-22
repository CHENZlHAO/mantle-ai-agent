/**
 * Client-side encrypted wallet storage.
 * Web Crypto API based AES-256-GCM encryption.
 * Key derived via PBKDF2 from user-supplied 6-digit PIN.
 */
const STORAGE_KEY = "mantle_encrypted_wallet";
const SALT_LENGTH = 16;
const IV_LENGTH = 12;
const PBKDF2_ITERATIONS = 200_000;

function bufToB64(buf: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < buf.byteLength; i++) {
    binary += String.fromCharCode(buf[i]);
  }
  return btoa(binary);
}

function b64ToBuf(b64: string): Uint8Array {
  const binary = atob(b64);
  const buf = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    buf[i] = binary.charCodeAt(i);
  }
  return buf;
}

async function deriveKey(pin: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    "raw", enc.encode(pin) as BufferSource, "PBKDF2", false, ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export interface EncryptedWallet {
  encryptedData: string;
}

export async function encryptWallet(privateKey: string, pin: string): Promise<EncryptedWallet> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
  const key = await deriveKey(pin, salt);
  const enc = new TextEncoder();
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as BufferSource }, key, enc.encode(privateKey) as BufferSource
  );

  const combined = new Uint8Array(salt.length + iv.length + ciphertext.byteLength);
  combined.set(salt, 0);
  combined.set(iv, salt.length);
  combined.set(new Uint8Array(ciphertext), salt.length + iv.length);

  return { encryptedData: bufToB64(combined) };
}

export async function decryptWallet(encrypted: EncryptedWallet, pin: string): Promise<string | null> {
  try {
    const combined = b64ToBuf(encrypted.encryptedData);
    const salt = combined.slice(0, SALT_LENGTH);
    const iv = combined.slice(SALT_LENGTH, SALT_LENGTH + IV_LENGTH);
    const ciphertext = combined.slice(SALT_LENGTH + IV_LENGTH);

    const key = await deriveKey(pin, salt);
    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv as BufferSource }, key, ciphertext as BufferSource
    );
    return new TextDecoder().decode(decrypted);
  } catch {
    return null;
  }
}

export function saveEncryptedWallet(encrypted: EncryptedWallet): void {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(encrypted));
}

export function loadEncryptedWallet(): EncryptedWallet | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearEncryptedWallet(): void {
  sessionStorage.removeItem(STORAGE_KEY);
}
