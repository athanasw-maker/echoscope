export type DeviceType = 'iPhone' | 'Android';

export type TimeframeDays = 7 | 14 | 21 | 30;

export type LanguageCode = 'en' | 'sw';

export type StorageMode = 'server' | 'offline';

export type ActiveTab = 'analysis' | 'phonebook' | 'cache' | 'recovery';

export interface UserDeviceProfile {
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

export interface AnalyzedContact {
  contact: ContactRecord;
  smsCount: number;
  inboundSms: number;
  outboundSms: number;
  callCount: number;
  totalInteractions: number;
  sharePct: number;
  lastInteractionAt: number | null;
  daysSinceLastContact: number;
  isInactive: boolean;
  tier: 'Frequent' | 'Occasional' | 'Inactive';
}

export interface AnalysisSummary {
  timeframeDays: TimeframeDays;
  analyzedAt: number;
  totalContacts: number;
  totalInteractions: number;
  inactiveCount: number;
  activeCount: number;
  topContactName: string | null;
  topContactPct: number;
  results: AnalyzedContact[];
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

export interface MemoryMatchResult {
  entry: CacheEntry;
  score: number;
  matchReason: 'Exact name match' | 'Word match' | 'Similar spelling' | 'Phone suffix match';
}

export interface SystemState {
  profile: UserDeviceProfile;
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

export interface AndroidPhoneContactInput {
  name?: string | null;
  phoneNumbers?: Array<{ number?: string | null }>;
}
