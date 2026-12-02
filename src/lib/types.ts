export type DeviceType = 'iPhone' | 'Android';
export type TimeframeDays = 7 | 14 | 21 | 30;

export interface UserProfile {
  userId: string;
  userName: string;
  email: string;
  deviceType: DeviceType;
  deviceModel: string;
  lastSyncedAt: number;
}

export interface ContactRecord {
  id: string;
  ownerUserId: string;
  savedName: string;
  phone: string;
  category: string;
  callCount: number;
  lastCallAt: number | null;
  addedAt: number;
}

export interface SmsMessage {
  id: string;
  ownerUserId: string;
  contactId: string;
  direction: 'inbound' | 'outbound';
  snippet: string;
  timestamp: number;
}

export interface CacheEntry {
  id: string;
  ownerUserId: string;
  savedName: string;
  phone: string;
  category: string;
  deletedAt: number;
  daysInactiveAtDeletion: number;
  interactionPctAtDeletion: number;
  totalInteractionsAtDeletion: number;
  ownerUserName: string;
  deviceType: DeviceType;
  deviceModel: string;
  timeframeUsedDays: TimeframeDays;
}

export interface RecoveryRequest {
  id: string;
  ownerUserId: string;
  requesterUserName: string;
  deviceType: DeviceType;
  deviceModel: string;
  reason: string;
  requestedAt: number;
  waitHoursApplied: number;
  unlockAt: number;
  status: 'pending' | 'released' | 'fulfilled';
  lastClueSearched?: string;
  matchedCount?: number;
}

export interface ContactAnalysisItem {
  contactId: string;
  savedName: string;
  phone: string;
  category: string;
  callCount: number;
  smsCount: number;
  totalInteractions: number;
  interactionPct: number;
  lastInteractionAt: number | null;
  daysSinceLastInteraction: number;
  isInactive: boolean;
}

export interface AnalysisSummary {
  timeframeDays: TimeframeDays;
  generatedAt: number;
  totalContacts: number;
  activeCount: number;
  inactiveCount: number;
  totalInteractions: number;
  items: ContactAnalysisItem[];
}

export interface UserWorkspaceRecord {
  profile: UserProfile;
  authProvider?: 'local' | 'google';
  passwordHash: string | null;
  cachePinHash: string | null;
  contacts: ContactRecord[];
  smsLogs: SmsMessage[];
  cache: CacheEntry[];
  recoveryRequests: RecoveryRequest[];
  lastAnalysis: AnalysisSummary | null;
}

export interface SystemDatabase {
  users: Record<string, UserWorkspaceRecord>;
  sessions: Record<string, string>;
}

export interface SystemState {
  profile: UserProfile;
  hasCachePin: boolean;
  cacheCount: number;
  cacheUnlocked: boolean;
  contacts: ContactRecord[];
  smsLogs: SmsMessage[];
  cache: CacheEntry[];
  recoveryRequests: RecoveryRequest[];
  recoveryWaitHours: number;
  lastAnalysis: AnalysisSummary | null;
}
