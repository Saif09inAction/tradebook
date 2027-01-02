import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';

let cachedKey: Buffer | null = null;

/**
 * Derives a stable 32-byte AES-256-GCM key.
 * Best practice: set BROKER_ENCRYPTION_KEY (64 hex chars or strong passphrase) in backend/.env / Render.
 * If unset, derives deterministically from the Firebase project/service account identity so tokens stay
 * decryptable across server restarts without storing plaintext secrets.
 */
const getEncryptionKey = (): Buffer => {
  if (cachedKey) return cachedKey;

  let seed = env.BROKER_ENCRYPTION_KEY?.trim() || '';
  if (!seed) {
    if (env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()) {
      seed = env.FIREBASE_SERVICE_ACCOUNT_JSON.trim();
    } else if (env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim()) {
      const resolved = path.resolve(process.cwd(), env.FIREBASE_SERVICE_ACCOUNT_PATH);
      if (fs.existsSync(resolved)) {
        seed = fs.readFileSync(resolved, 'utf8');
      }
    }
  }
  if (!seed) {
    seed = `tradebook-fallback-${env.FIREBASE_PROJECT_ID}`;
  }

  cachedKey = crypto.createHash('sha256').update(seed).digest();
  return cachedKey;
};

export const encryptSecret = (plainText: string): string => {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
};

export const decryptSecret = (payload: string): string => {
  const parts = payload.split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted payload');
  }
  const [ivB64, tagB64, dataB64] = parts;
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
};

export const maskSecret = (val: string): string => {
  if (!val) return '••••';
  if (val.length <= 4) return '••••';
  return `${'•'.repeat(Math.min(6, val.length - 4))}${val.slice(-4)}`;
};
