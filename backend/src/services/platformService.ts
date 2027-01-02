import type { AuditLogEntry, PlatformConfig } from '@tradebook/shared';
import { getDb } from '../config/firebase.js';

export const PLATFORM_COLLECTION = 'platformConfig';
export const PLATFORM_DOC_ID = 'global';
export const AUDIT_COLLECTION = 'auditLogs';

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  allowPublicSignup: true,
  allowGoogleLogin: true,
  maintenanceMode: false,
  maintenanceMessage: 'Trade Book is currently undergoing scheduled maintenance. Please check back shortly.',
  announcementEnabled: false,
  announcementMessage: '',
  announcementType: 'info',
  aiInsightsEnabled: true,
  liveMarketQuotesEnabled: true,
  maxUsersPerWorkspace: 10,
  updatedAt: new Date().toISOString(),
};

let cachedConfig: { data: PlatformConfig; fetchedAt: number } | null = null;
const CACHE_TTL_MS = 10_000;

export const getPlatformConfig = async (bypassCache = false): Promise<PlatformConfig> => {
  if (!bypassCache && cachedConfig && Date.now() - cachedConfig.fetchedAt < CACHE_TTL_MS) {
    return cachedConfig.data;
  }
  const ref = getDb().collection(PLATFORM_COLLECTION).doc(PLATFORM_DOC_ID);
  const snap = await ref.get();
  const data: PlatformConfig = snap.exists
    ? { ...DEFAULT_PLATFORM_CONFIG, ...(snap.data() as Partial<PlatformConfig>) }
    : { ...DEFAULT_PLATFORM_CONFIG };

  cachedConfig = { data, fetchedAt: Date.now() };
  return data;
};

export const updatePlatformConfig = async (
  patch: Partial<PlatformConfig>,
  updatedBy: string,
): Promise<PlatformConfig> => {
  const current = await getPlatformConfig(true);
  const next: PlatformConfig = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
    updatedBy,
  };
  await getDb().collection(PLATFORM_COLLECTION).doc(PLATFORM_DOC_ID).set(next);
  cachedConfig = { data: next, fetchedAt: Date.now() };
  return next;
};

export const logAuditEvent = async (
  entry: Omit<AuditLogEntry, 'id' | 'createdAt'>,
): Promise<void> => {
  try {
    const ref = getDb().collection(AUDIT_COLLECTION).doc();
    const doc: AuditLogEntry = {
      id: ref.id,
      ...entry,
      createdAt: new Date().toISOString(),
    };
    await ref.set(doc);
  } catch (err) {
    console.warn('[AuditLog] Failed to record event:', err);
  }
};

export const listAuditLogs = async (limit = 100): Promise<AuditLogEntry[]> => {
  const snap = await getDb().collection(AUDIT_COLLECTION).get();
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLogEntry, 'id'>) }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
};
