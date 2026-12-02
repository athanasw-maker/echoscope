import type {
  AnalysisSummary,
  CacheEntry,
  ContactRecord,
  DeviceType,
  RecoveryRequest,
  SmsMessage,
  UserWorkspaceRecord,
} from '../lib/types';

export interface InternalUserSummary {
  userId: string;
  userName: string;
  deviceType: DeviceType;
  deviceModel: string;
  contactCount: number;
  cacheCount: number;
  recoveryRequests: RecoveryRequest[];
}

export interface AuthenticatedSessionRecord {
  workspace: UserWorkspaceRecord;
  cacheUnlockedUntil: number;
}

export interface EchoscopeStore {
  getUserByEmail(email: string): Promise<UserWorkspaceRecord | null>;
  getUserById(userId: string): Promise<UserWorkspaceRecord | null>;
  getSession(token: string): Promise<AuthenticatedSessionRecord | null>;
  registerUserAndSession(workspace: UserWorkspaceRecord, token: string): Promise<void>;
  createSession(token: string, userId: string): Promise<void>;
  deleteSession(token: string): Promise<void>;
  setSessionCacheUnlockedUntil(token: string, unlockedUntilMs: number): Promise<void>;
  updateLastSynced(userId: string, lastSyncedAt: number): Promise<void>;
  updateLastAnalysis(userId: string, summary: AnalysisSummary | null): Promise<void>;
  updateCachePinHash(userId: string, cachePinHash: string): Promise<void>;
  replaceContactsAndSms(
    userId: string,
    contacts: ContactRecord[],
    smsLogs: SmsMessage[],
    lastSyncedAt: number,
    summary: AnalysisSummary | null,
  ): Promise<void>;
  pruneContactsToCache(
    userId: string,
    remainingContacts: ContactRecord[],
    encryptedCacheEntries: CacheEntry[],
    summary: AnalysisSummary | null,
  ): Promise<void>;
  restoreCacheEntryToContact(
    userId: string,
    entryId: string,
    restoredContact: ContactRecord,
    summary: AnalysisSummary | null,
  ): Promise<void>;
  createRecoveryRequest(reqRecord: RecoveryRequest): Promise<void>;
  updateRecoverySearchResult(
    requestId: string,
    userId: string,
    clue: string,
    matchedCount: number,
    status: RecoveryRequest['status'],
  ): Promise<void>;
  listInternalUserSummaries(): Promise<InternalUserSummary[]>;
}
