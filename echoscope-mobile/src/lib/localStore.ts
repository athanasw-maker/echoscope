import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import {
  analyzeContacts,
  exportContactsToVcf,
  getRecoveryTiming,
  isValidPin,
  matchMemoryClue,
  mergeImportedContacts,
  parseImportedContacts,
  pruneInactiveContacts,
} from './analyzer';
import type {
  CacheEntry,
  ContactRecord,
  DeviceType,
  MemoryMatchResult,
  RecoveryRequest,
  SmsMessage,
  SystemState,
  TimeframeDays,
  UserDeviceProfile,
} from './types';

const OFFLINE_DB_KEY = 'echoscope_offline_db_v1';
const PIN_KEY_PREFIX = 'echoscope_pin_';
const PASS_KEY_PREFIX = 'echoscope_pass_';

interface OfflineWorkspace {
  profile: UserDeviceProfile;
  hasCachePin: boolean;
  contacts: ContactRecord[];
  smsLogs: SmsMessage[];
  cache: CacheEntry[];
  recoveryRequests: RecoveryRequest[];
  lastAnalysis: ReturnType<typeof analyzeContacts> | null;
}

interface OfflineDatabase {
  currentUserId: string | null;
  users: Record<string, OfflineWorkspace>;
}

async function loadOfflineDb(): Promise<OfflineDatabase> {
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_DB_KEY);
    if (raw) {
      return JSON.parse(raw) as OfflineDatabase;
    }
  } catch {
    // fallback empty db
  }
  return { currentUserId: null, users: {} };
}

async function saveOfflineDb(db: OfflineDatabase): Promise<void> {
  await AsyncStorage.setItem(OFFLINE_DB_KEY, JSON.stringify(db));
}

function toSystemState(
  ws: OfflineWorkspace,
  cacheUnlocked: boolean,
): SystemState {
  return {
    profile: ws.profile,
    hasCachePin: ws.hasCachePin,
    cacheCount: ws.cache.length,
    cacheUnlocked,
    contacts: ws.contacts,
    smsLogs: ws.smsLogs,
    cache: cacheUnlocked ? ws.cache : [],
    recoveryRequests: ws.recoveryRequests,
    recoveryWaitHours: 1,
    lastAnalysis: ws.lastAnalysis,
  };
}

export async function getOfflineSessionState(
  cacheUnlocked: boolean,
): Promise<SystemState | null> {
  const db = await loadOfflineDb();
  if (!db.currentUserId) return null;
  const ws = db.users[db.currentUserId];
  return ws ? toSystemState(ws, cacheUnlocked) : null;
}

export async function offlineRegister(payload: {
  userName: string;
  email: string;
  password: string;
  deviceType: DeviceType;
  deviceModel: string;
  consentAccepted: boolean;
}): Promise<{ ok: true; state: SystemState } | { ok: false; error: string }> {
  const userName = payload.userName.trim();
  const email = payload.email.trim().toLowerCase();
  if (userName.length < 2) {
    return { ok: false, error: 'Enter your name (at least 2 characters).' };
  }
  if (!email.includes('@') || email.length < 5) {
    return { ok: false, error: 'Enter a valid email address.' };
  }
  if (payload.password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' };
  }
  if (!payload.consentAccepted) {
    return { ok: false, error: 'Please accept the privacy consent before creating your account.' };
  }

  const db = await loadOfflineDb();
  const existing = Object.values(db.users).find((u) => u.profile.email === email);
  if (existing) {
    return { ok: false, error: 'An account with this email already exists on this device. Please sign in.' };
  }

  const now = Date.now();
  const userId = `android-user-${now}`;
  const ws: OfflineWorkspace = {
    profile: {
      userId,
      userName,
      email,
      deviceType: payload.deviceType,
      deviceModel: payload.deviceModel.trim() || 'Android Device',
      lastSyncedAt: now,
    },
    hasCachePin: false,
    contacts: [],
    smsLogs: [],
    cache: [],
    recoveryRequests: [],
    lastAnalysis: analyzeContacts([], [], 14, now),
  };

  await SecureStore.setItemAsync(`${PASS_KEY_PREFIX}${userId}`, payload.password);
  db.users[userId] = ws;
  db.currentUserId = userId;
  await saveOfflineDb(db);
  return { ok: true, state: toSystemState(ws, false) };
}

export async function offlineLogin(payload: {
  email: string;
  password: string;
}): Promise<{ ok: true; state: SystemState } | { ok: false; error: string }> {
  const email = payload.email.trim().toLowerCase();
  const db = await loadOfflineDb();
  const ws = Object.values(db.users).find((u) => u.profile.email === email);
  if (!ws) {
    return { ok: false, error: 'Invalid email or password.' };
  }
  const savedPassword = await SecureStore.getItemAsync(`${PASS_KEY_PREFIX}${ws.profile.userId}`);
  if (!savedPassword || savedPassword !== payload.password) {
    return { ok: false, error: 'Invalid email or password.' };
  }
  db.currentUserId = ws.profile.userId;
  await saveOfflineDb(db);
  return { ok: true, state: toSystemState(ws, false) };
}

export async function offlineLogout(): Promise<void> {
  const db = await loadOfflineDb();
  db.currentUserId = null;
  await saveOfflineDb(db);
}

export async function offlineImport(
  rawText: string,
  cacheUnlocked: boolean,
): Promise<{ ok: true; state: SystemState; importedCount: number } | { ok: false; error: string }> {
  const db = await loadOfflineDb();
  const ws = db.currentUserId ? db.users[db.currentUserId] : null;
  if (!ws) return { ok: false, error: 'Authentication required.' };

  const parsed = parseImportedContacts(rawText, ws.profile.userId);
  if (parsed.contacts.length === 0) {
    return {
      ok: false,
      error: 'No valid contacts found. Use VCF (BEGIN:VCARD) or CSV lines: Name, Phone, SMSCount, CallCount, DaysAgo.',
    };
  }

  const merged = mergeImportedContacts(ws.contacts, ws.smsLogs, parsed.contacts, parsed.smsLogs);
  ws.contacts = merged.contacts;
  ws.smsLogs = merged.smsLogs;
  ws.profile.lastSyncedAt = Date.now();
  const tf = ws.lastAnalysis?.timeframeDays ?? 14;
  ws.lastAnalysis = analyzeContacts(ws.contacts, ws.smsLogs, tf);
  await saveOfflineDb(db);
  return { ok: true, state: toSystemState(ws, cacheUnlocked), importedCount: parsed.contacts.length };
}

export async function offlineAnalyze(
  timeframeDays: TimeframeDays,
  cacheUnlocked: boolean,
): Promise<{ ok: true; state: SystemState } | { ok: false; error: string }> {
  const db = await loadOfflineDb();
  const ws = db.currentUserId ? db.users[db.currentUserId] : null;
  if (!ws) return { ok: false, error: 'Authentication required.' };

  ws.lastAnalysis = analyzeContacts(ws.contacts, ws.smsLogs, timeframeDays);
  await saveOfflineDb(db);
  return { ok: true, state: toSystemState(ws, cacheUnlocked) };
}

export async function offlinePrune(
  timeframeDays: TimeframeDays,
  cacheUnlocked: boolean,
): Promise<{ ok: true; state: SystemState; prunedCount: number } | { ok: false; error: string }> {
  const db = await loadOfflineDb();
  const ws = db.currentUserId ? db.users[db.currentUserId] : null;
  if (!ws) return { ok: false, error: 'Authentication required.' };

  if (!ws.hasCachePin) {
    return { ok: false, error: 'Create your 4–8 digit Cache PIN first before moving inactive contacts to Cache.' };
  }

  const pruned = pruneInactiveContacts(ws.contacts, ws.smsLogs, timeframeDays, ws.profile);
  const movedIds = new Set(pruned.prunedEntries.map((e) => e.id.split('-')[1]));
  ws.contacts = pruned.remainingContacts;
  ws.smsLogs = ws.smsLogs.filter((m) => !movedIds.has(m.contactId));
  ws.cache = [...pruned.prunedEntries, ...ws.cache];
  ws.lastAnalysis = analyzeContacts(ws.contacts, ws.smsLogs, timeframeDays);
  await saveOfflineDb(db);
  return { ok: true, state: toSystemState(ws, cacheUnlocked), prunedCount: pruned.prunedEntries.length };
}

export async function offlineSetupPin(
  pin: string,
  currentPin?: string,
): Promise<{ ok: true; state: SystemState } | { ok: false; error: string }> {
  const db = await loadOfflineDb();
  const ws = db.currentUserId ? db.users[db.currentUserId] : null;
  if (!ws) return { ok: false, error: 'Authentication required.' };

  if (!isValidPin(pin)) {
    return { ok: false, error: 'Cache PIN must be 4–8 digits.' };
  }

  const key = `${PIN_KEY_PREFIX}${ws.profile.userId}`;
  if (ws.hasCachePin) {
    const existingPin = await SecureStore.getItemAsync(key);
    if (!currentPin || currentPin.trim() !== existingPin) {
      return { ok: false, error: 'Enter your current Cache PIN to change it.' };
    }
  }

  await SecureStore.setItemAsync(key, pin.trim());
  ws.hasCachePin = true;
  await saveOfflineDb(db);
  return { ok: true, state: toSystemState(ws, true) };
}

export async function offlineUnlockCache(
  pin: string,
): Promise<{ ok: true; state: SystemState } | { ok: false; error: string }> {
  const db = await loadOfflineDb();
  const ws = db.currentUserId ? db.users[db.currentUserId] : null;
  if (!ws) return { ok: false, error: 'Authentication required.' };
  if (!ws.hasCachePin) return { ok: false, error: 'No Cache PIN configured yet.' };
  if (!isValidPin(pin)) return { ok: false, error: 'Cache PIN must be 4–8 digits.' };

  const savedPin = await SecureStore.getItemAsync(`${PIN_KEY_PREFIX}${ws.profile.userId}`);
  if (!savedPin || savedPin !== pin.trim()) {
    return { ok: false, error: 'Incorrect Cache PIN. Use DB Recovery if you cannot access your Cache.' };
  }
  return { ok: true, state: toSystemState(ws, true) };
}

export async function offlineRestoreContact(
  entryId: string,
  recoveryRequestId: string | undefined,
  cacheUnlocked: boolean,
): Promise<{ ok: true; state: SystemState; restoredName: string } | { ok: false; error: string }> {
  const db = await loadOfflineDb();
  const ws = db.currentUserId ? db.users[db.currentUserId] : null;
  if (!ws) return { ok: false, error: 'Authentication required.' };

  const hasUnlockedRecovery = recoveryRequestId
    ? ws.recoveryRequests.some(
        (r) => r.id === recoveryRequestId && getRecoveryTiming(r, Date.now()).isUnlocked,
      )
    : false;

  if (!cacheUnlocked && !hasUnlockedRecovery) {
    return { ok: false, error: 'Unlock your Cache first before restoring contacts.' };
  }

  const idx = ws.cache.findIndex((e) => e.id === entryId);
  if (idx === -1) return { ok: false, error: 'Contact not found in your Cache.' };

  const [entry] = ws.cache.splice(idx, 1);
  const now = Date.now();
  ws.contacts.push({
    id: `c-restored-${now}`,
    ownerUserId: ws.profile.userId,
    savedName: entry.savedName,
    phone: entry.phone,
    category: entry.category,
    callCount: Math.max(1, entry.totalInteractionsAtDeletion),
    lastCallAt: now,
    addedAt: entry.deletedAt,
  });

  const tf = ws.lastAnalysis?.timeframeDays ?? 14;
  ws.lastAnalysis = analyzeContacts(ws.contacts, ws.smsLogs, tf, now);
  await saveOfflineDb(db);
  return { ok: true, state: toSystemState(ws, cacheUnlocked), restoredName: entry.savedName };
}

export async function offlineSubmitRecovery(
  reason: string,
  cacheUnlocked: boolean,
): Promise<{ ok: true; state: SystemState } | { ok: false; error: string }> {
  const db = await loadOfflineDb();
  const ws = db.currentUserId ? db.users[db.currentUserId] : null;
  if (!ws) return { ok: false, error: 'Authentication required.' };

  if (reason.trim().length < 4) {
    return { ok: false, error: 'Please explain why direct Cache access failed.' };
  }

  const now = Date.now();
  const req: RecoveryRequest = {
    id: `req-${now}`,
    ownerUserId: ws.profile.userId,
    requesterUserName: ws.profile.userName,
    deviceType: ws.profile.deviceType,
    deviceModel: ws.profile.deviceModel,
    reason: reason.trim(),
    requestedAt: now,
    waitHoursApplied: 1,
    unlockAt: now + 60 * 60 * 1000,
    status: 'pending',
  };

  ws.recoveryRequests = [req, ...ws.recoveryRequests];
  await saveOfflineDb(db);
  return { ok: true, state: toSystemState(ws, cacheUnlocked) };
}

export async function offlineSearchRecovery(
  requestId: string,
  clue: string,
  cacheUnlocked: boolean,
): Promise<{ ok: true; state: SystemState; matches: MemoryMatchResult[] } | { ok: false; error: string }> {
  const db = await loadOfflineDb();
  const ws = db.currentUserId ? db.users[db.currentUserId] : null;
  if (!ws) return { ok: false, error: 'Authentication required.' };

  const req = ws.recoveryRequests.find((r) => r.id === requestId);
  if (!req) return { ok: false, error: 'Recovery request not found for your account.' };

  const timing = getRecoveryTiming(req, Date.now());
  if (!timing.isUnlocked) {
    return { ok: false, error: `Database request is still locked for ${timing.formattedRemaining}.` };
  }

  if (clue.trim().length < 3) {
    return {
      ok: false,
      error: 'Enter at least 3 characters or last 3 phone digits describing how you saved the contact.',
    };
  }

  const matches = matchMemoryClue(clue.trim(), ws.cache, ws.profile.userId).slice(0, 5);
  req.lastClueSearched = clue.trim();
  req.matchedCount = matches.length;
  if (matches.length > 0) req.status = 'fulfilled';
  await saveOfflineDb(db);
  return { ok: true, state: toSystemState(ws, cacheUnlocked), matches };
}

export async function offlineExportVcf(): Promise<{ ok: true; vcf: string } | { ok: false; error: string }> {
  const db = await loadOfflineDb();
  const ws = db.currentUserId ? db.users[db.currentUserId] : null;
  if (!ws) return { ok: false, error: 'Authentication required.' };
  return { ok: true, vcf: exportContactsToVcf(ws.contacts) };
}
