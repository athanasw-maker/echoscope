import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'url';
import type {
  AnalysisSummary,
  CacheEntry,
  ContactRecord,
  DeviceType,
  RecoveryRequest,
  SmsMessage,
  SystemDatabase,
  TimeframeDays,
  UserWorkspaceRecord,
} from '../lib/types';
import type {
  AuthenticatedSessionRecord,
  EchoscopeStore,
  InternalUserSummary,
} from './types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCHEMA_FILE = path.resolve(__dirname, 'schema.sql');

interface UserRow {
  user_id: string;
  user_name: string;
  email: string;
  device_type: DeviceType;
  device_model: string;
  last_synced_at: number;
  auth_provider: 'local' | 'google';
  password_hash: string | null;
  cache_pin_hash: string | null;
  last_analysis_json: string | null;
  created_at: number;
}

interface ContactRow {
  id: string;
  owner_user_id: string;
  saved_name: string;
  phone: string;
  category: string;
  call_count: number;
  last_call_at: number | null;
  added_at: number;
}

interface SmsRow {
  id: string;
  owner_user_id: string;
  contact_id: string;
  direction: 'inbound' | 'outbound';
  snippet: string;
  timestamp: number;
}

interface CacheRow {
  id: string;
  owner_user_id: string;
  saved_name: string;
  phone: string;
  category: string;
  deleted_at: number;
  days_inactive_at_deletion: number;
  interaction_pct_at_deletion: number;
  total_interactions_at_deletion: number;
  owner_user_name: string;
  device_type: DeviceType;
  device_model: string;
  timeframe_used_days: TimeframeDays;
}

interface RecoveryRow {
  id: string;
  owner_user_id: string;
  requester_user_name: string;
  device_type: DeviceType;
  device_model: string;
  reason: string;
  requested_at: number;
  wait_hours_applied: number;
  unlock_at: number;
  status: 'pending' | 'released' | 'fulfilled';
  last_clue_searched: string | null;
  matched_count: number | null;
}

export class EchoscopeDatabase implements EchoscopeStore {
  public readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      const dir = path.dirname(dbPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    if (dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }
    const schemaSql = fs.readFileSync(SCHEMA_FILE, 'utf-8');
    this.db.exec(schemaSql);

    // Ensure existing SQLite files created before cache_unlocked_until get the column cleanly
    const cols = this.db.prepare('PRAGMA table_info(sessions)').all() as unknown as Array<{
      name: string;
    }>;
    if (!cols.some((c) => c.name === 'cache_unlocked_until')) {
      this.db.exec('ALTER TABLE sessions ADD COLUMN cache_unlocked_until INTEGER NOT NULL DEFAULT 0;');
    }
  }

  close(): void {
    this.db.close();
  }

  runTransaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  private mapUserRow(row: UserRow): UserWorkspaceRecord {
    const contacts = (
      this.db
        .prepare('SELECT * FROM contacts WHERE owner_user_id = ? ORDER BY added_at DESC')
        .all(row.user_id) as unknown as ContactRow[]
    ).map((c) => ({
      id: c.id,
      ownerUserId: c.owner_user_id,
      savedName: c.saved_name,
      phone: c.phone,
      category: c.category,
      callCount: c.call_count,
      lastCallAt: c.last_call_at,
      addedAt: c.added_at,
    }));

    const smsLogs = (
      this.db
        .prepare('SELECT * FROM sms_logs WHERE owner_user_id = ? ORDER BY timestamp DESC')
        .all(row.user_id) as unknown as SmsRow[]
    ).map((s) => ({
      id: s.id,
      ownerUserId: s.owner_user_id,
      contactId: s.contact_id,
      direction: s.direction,
      snippet: s.snippet,
      timestamp: s.timestamp,
    }));

    const cache = (
      this.db
        .prepare('SELECT * FROM cache_entries WHERE owner_user_id = ? ORDER BY deleted_at DESC')
        .all(row.user_id) as unknown as CacheRow[]
    ).map((entry) => ({
      id: entry.id,
      ownerUserId: entry.owner_user_id,
      savedName: entry.saved_name,
      phone: entry.phone,
      category: entry.category,
      deletedAt: entry.deleted_at,
      daysInactiveAtDeletion: entry.days_inactive_at_deletion,
      interactionPctAtDeletion: entry.interaction_pct_at_deletion,
      totalInteractionsAtDeletion: entry.total_interactions_at_deletion,
      ownerUserName: entry.owner_user_name,
      deviceType: entry.device_type,
      deviceModel: entry.device_model,
      timeframeUsedDays: entry.timeframe_used_days,
    }));

    const recoveryRequests = (
      this.db
        .prepare('SELECT * FROM recovery_requests WHERE owner_user_id = ? ORDER BY requested_at DESC')
        .all(row.user_id) as unknown as RecoveryRow[]
    ).map((r) => ({
      id: r.id,
      ownerUserId: r.owner_user_id,
      requesterUserName: r.requester_user_name,
      deviceType: r.device_type,
      deviceModel: r.device_model,
      reason: r.reason,
      requestedAt: r.requested_at,
      waitHoursApplied: r.wait_hours_applied,
      unlockAt: r.unlock_at,
      status: r.status,
      ...(r.last_clue_searched !== null ? { lastClueSearched: r.last_clue_searched } : {}),
      ...(r.matched_count !== null ? { matchedCount: r.matched_count } : {}),
    }));

    let lastAnalysis: AnalysisSummary | null = null;
    if (row.last_analysis_json) {
      try {
        lastAnalysis = JSON.parse(row.last_analysis_json) as AnalysisSummary;
      } catch {
        lastAnalysis = null;
      }
    }

    return {
      profile: {
        userId: row.user_id,
        userName: row.user_name,
        email: row.email,
        deviceType: row.device_type,
        deviceModel: row.device_model,
        lastSyncedAt: row.last_synced_at,
      },
      authProvider: row.auth_provider,
      passwordHash: row.password_hash,
      cachePinHash: row.cache_pin_hash,
      contacts,
      smsLogs,
      cache,
      recoveryRequests,
      lastAnalysis,
    };
  }

  async getUserByEmail(email: string): Promise<UserWorkspaceRecord | null> {
    const normalized = email.trim().toLowerCase();
    const row = this.db
      .prepare('SELECT * FROM users WHERE email = ? LIMIT 1')
      .get(normalized) as unknown as UserRow | undefined;
    return row ? this.mapUserRow(row) : null;
  }

  async getUserById(userId: string): Promise<UserWorkspaceRecord | null> {
    const row = this.db
      .prepare('SELECT * FROM users WHERE user_id = ? LIMIT 1')
      .get(userId) as unknown as UserRow | undefined;
    return row ? this.mapUserRow(row) : null;
  }

  async getSession(token: string): Promise<AuthenticatedSessionRecord | null> {
    const row = this.db
      .prepare(
        `SELECT u.*, s.cache_unlocked_until AS session_cache_unlocked_until
         FROM sessions s
         JOIN users u ON u.user_id = s.user_id
         WHERE s.token = ? LIMIT 1`,
      )
      .get(token) as unknown as (UserRow & { session_cache_unlocked_until: number }) | undefined;
    if (!row) return null;
    return {
      workspace: this.mapUserRow(row),
      cacheUnlockedUntil: Number(row.session_cache_unlocked_until || 0),
    };
  }

  private createUserWorkspaceSync(workspace: UserWorkspaceRecord): void {
    const now = workspace.profile.lastSyncedAt || Date.now();
    this.db
      .prepare(
        `INSERT INTO users (
          user_id, user_name, email, device_type, device_model, last_synced_at,
          auth_provider, password_hash, cache_pin_hash, last_analysis_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        workspace.profile.userId,
        workspace.profile.userName,
        workspace.profile.email.trim().toLowerCase(),
        workspace.profile.deviceType,
        workspace.profile.deviceModel,
        workspace.profile.lastSyncedAt,
        workspace.authProvider ?? 'local',
        workspace.passwordHash,
        workspace.cachePinHash,
        workspace.lastAnalysis ? JSON.stringify(workspace.lastAnalysis) : null,
        now,
      );
  }

  async registerUserAndSession(workspace: UserWorkspaceRecord, token: string): Promise<void> {
    this.runTransaction(() => {
      this.createUserWorkspaceSync(workspace);
      this.db
        .prepare(
          'INSERT INTO sessions (token, user_id, cache_unlocked_until, created_at) VALUES (?, ?, 0, ?)',
        )
        .run(token, workspace.profile.userId, Date.now());
    });
  }

  async createSession(token: string, userId: string): Promise<void> {
    this.db
      .prepare(
        'INSERT INTO sessions (token, user_id, cache_unlocked_until, created_at) VALUES (?, ?, 0, ?)',
      )
      .run(token, userId, Date.now());
  }

  async deleteSession(token: string): Promise<void> {
    this.db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }

  async setSessionCacheUnlockedUntil(token: string, unlockedUntilMs: number): Promise<void> {
    this.db
      .prepare('UPDATE sessions SET cache_unlocked_until = ? WHERE token = ?')
      .run(unlockedUntilMs, token);
  }

  async updateLastSynced(userId: string, lastSyncedAt: number): Promise<void> {
    this.db
      .prepare('UPDATE users SET last_synced_at = ? WHERE user_id = ?')
      .run(lastSyncedAt, userId);
  }

  async updateLastAnalysis(userId: string, summary: AnalysisSummary | null): Promise<void> {
    this.db
      .prepare('UPDATE users SET last_analysis_json = ? WHERE user_id = ?')
      .run(summary ? JSON.stringify(summary) : null, userId);
  }

  async updateCachePinHash(userId: string, cachePinHash: string): Promise<void> {
    this.db
      .prepare('UPDATE users SET cache_pin_hash = ? WHERE user_id = ?')
      .run(cachePinHash, userId);
  }

  async replaceContactsAndSms(
    userId: string,
    contacts: ContactRecord[],
    smsLogs: SmsMessage[],
    lastSyncedAt: number,
    summary: AnalysisSummary | null,
  ): Promise<void> {
    this.runTransaction(() => {
      this.db.prepare('DELETE FROM sms_logs WHERE owner_user_id = ?').run(userId);
      this.db.prepare('DELETE FROM contacts WHERE owner_user_id = ?').run(userId);
      this.replaceContactsAndSmsInline(userId, contacts, smsLogs);
      this.db
        .prepare('UPDATE users SET last_synced_at = ?, last_analysis_json = ? WHERE user_id = ?')
        .run(lastSyncedAt, summary ? JSON.stringify(summary) : null, userId);
    });
  }

  async pruneContactsToCache(
    userId: string,
    remainingContacts: ContactRecord[],
    encryptedCacheEntries: CacheEntry[],
    summary: AnalysisSummary | null,
  ): Promise<void> {
    this.runTransaction(() => {
      const keepIds = new Set(remainingContacts.map((c) => c.id));
      const existing = this.db
        .prepare('SELECT id FROM contacts WHERE owner_user_id = ?')
        .all(userId) as unknown as Array<{ id: string }>;

      const deleteContact = this.db.prepare(
        'DELETE FROM contacts WHERE id = ? AND owner_user_id = ?',
      );
      for (const row of existing) {
        if (!keepIds.has(row.id)) {
          deleteContact.run(row.id, userId);
        }
      }

      const insertCache = this.db.prepare(
        `INSERT OR REPLACE INTO cache_entries (
          id, owner_user_id, saved_name, phone, category, deleted_at,
          days_inactive_at_deletion, interaction_pct_at_deletion, total_interactions_at_deletion,
          owner_user_name, device_type, device_model, timeframe_used_days
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const entry of encryptedCacheEntries) {
        insertCache.run(
          entry.id,
          userId,
          entry.savedName,
          entry.phone,
          entry.category,
          entry.deletedAt,
          entry.daysInactiveAtDeletion,
          entry.interactionPctAtDeletion,
          entry.totalInteractionsAtDeletion,
          entry.ownerUserName,
          entry.deviceType,
          entry.deviceModel,
          entry.timeframeUsedDays,
        );
      }

      this.db
        .prepare('UPDATE users SET last_analysis_json = ? WHERE user_id = ?')
        .run(summary ? JSON.stringify(summary) : null, userId);
    });
  }

  async restoreCacheEntryToContact(
    userId: string,
    entryId: string,
    restoredContact: ContactRecord,
    summary: AnalysisSummary | null,
  ): Promise<void> {
    this.runTransaction(() => {
      this.db
        .prepare('DELETE FROM cache_entries WHERE id = ? AND owner_user_id = ?')
        .run(entryId, userId);

      this.db
        .prepare(
          `INSERT INTO contacts (
            id, owner_user_id, saved_name, phone, category, call_count, last_call_at, added_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          restoredContact.id,
          userId,
          restoredContact.savedName,
          restoredContact.phone,
          restoredContact.category,
          restoredContact.callCount,
          restoredContact.lastCallAt,
          restoredContact.addedAt,
        );

      this.db
        .prepare('UPDATE users SET last_analysis_json = ? WHERE user_id = ?')
        .run(summary ? JSON.stringify(summary) : null, userId);
    });
  }

  private createRecoveryRequestSync(reqRecord: RecoveryRequest): void {
    this.db
      .prepare(
        `INSERT INTO recovery_requests (
          id, owner_user_id, requester_user_name, device_type, device_model,
          reason, requested_at, wait_hours_applied, unlock_at, status,
          last_clue_searched, matched_count
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        reqRecord.id,
        reqRecord.ownerUserId,
        reqRecord.requesterUserName,
        reqRecord.deviceType,
        reqRecord.deviceModel,
        reqRecord.reason,
        reqRecord.requestedAt,
        reqRecord.waitHoursApplied,
        reqRecord.unlockAt,
        reqRecord.status,
        reqRecord.lastClueSearched ?? null,
        reqRecord.matchedCount ?? null,
      );
  }

  async createRecoveryRequest(reqRecord: RecoveryRequest): Promise<void> {
    this.createRecoveryRequestSync(reqRecord);
  }

  async updateRecoverySearchResult(
    requestId: string,
    userId: string,
    clue: string,
    matchedCount: number,
    status: RecoveryRequest['status'],
  ): Promise<void> {
    this.db
      .prepare(
        `UPDATE recovery_requests
         SET last_clue_searched = ?, matched_count = ?, status = ?
         WHERE id = ? AND owner_user_id = ?`,
      )
      .run(clue, matchedCount, status, requestId, userId);
  }

  async listInternalUserSummaries(): Promise<InternalUserSummary[]> {
    const users = this.db
      .prepare('SELECT user_id, user_name, device_type, device_model FROM users ORDER BY created_at DESC')
      .all() as unknown as Array<{
        user_id: string;
        user_name: string;
        device_type: DeviceType;
        device_model: string;
      }>;

    return users.map((u) => {
      const contactCount = (
        this.db
          .prepare('SELECT COUNT(*) AS cnt FROM contacts WHERE owner_user_id = ?')
          .get(u.user_id) as unknown as { cnt: number }
      ).cnt;
      const cacheCount = (
        this.db
          .prepare('SELECT COUNT(*) AS cnt FROM cache_entries WHERE owner_user_id = ?')
          .get(u.user_id) as unknown as { cnt: number }
      ).cnt;
      const recoveryRequests = (
        this.db
          .prepare('SELECT * FROM recovery_requests WHERE owner_user_id = ? ORDER BY requested_at DESC')
          .all(u.user_id) as unknown as RecoveryRow[]
      ).map((r) => ({
        id: r.id,
        ownerUserId: r.owner_user_id,
        requesterUserName: r.requester_user_name,
        deviceType: r.device_type,
        deviceModel: r.device_model,
        reason: r.reason,
        requestedAt: r.requested_at,
        waitHoursApplied: r.wait_hours_applied,
        unlockAt: r.unlock_at,
        status: r.status,
        ...(r.last_clue_searched !== null ? { lastClueSearched: r.last_clue_searched } : {}),
        ...(r.matched_count !== null ? { matchedCount: r.matched_count } : {}),
      }));

      return {
        userId: u.user_id,
        userName: u.user_name,
        deviceType: u.device_type,
        deviceModel: u.device_model,
        contactCount,
        cacheCount,
        recoveryRequests,
      };
    });
  }

  migrateLegacyJsonIfNeeded(
    jsonDbPath: string,
    encryptCacheEntry: (entry: CacheEntry) => CacheEntry,
  ): boolean {
    if (!fs.existsSync(jsonDbPath)) return false;
    const existingCount = (
      this.db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as unknown as { cnt: number }
    ).cnt;
    if (existingCount > 0) return false;

    try {
      const raw = fs.readFileSync(jsonDbPath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<SystemDatabase> & {
        developerPasskey?: string;
        developerConfig?: unknown;
      };
      if (
        !parsed.users ||
        typeof parsed.users !== 'object' ||
        'developerPasskey' in parsed ||
        'developerConfig' in parsed
      ) {
        return false;
      }

      this.runTransaction(() => {
        for (const ws of Object.values(parsed.users ?? {})) {
          this.createUserWorkspaceSync(ws);
          if (ws.contacts?.length || ws.smsLogs?.length) {
            this.replaceContactsAndSmsInline(
              ws.profile.userId,
              ws.contacts ?? [],
              ws.smsLogs ?? [],
            );
          }
          for (const entry of ws.cache ?? []) {
            const encrypted = encryptCacheEntry(entry);
            this.db
              .prepare(
                `INSERT OR REPLACE INTO cache_entries (
                  id, owner_user_id, saved_name, phone, category, deleted_at,
                  days_inactive_at_deletion, interaction_pct_at_deletion, total_interactions_at_deletion,
                  owner_user_name, device_type, device_model, timeframe_used_days
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              )
              .run(
                encrypted.id,
                ws.profile.userId,
                encrypted.savedName,
                encrypted.phone,
                encrypted.category,
                encrypted.deletedAt,
                encrypted.daysInactiveAtDeletion,
                encrypted.interactionPctAtDeletion,
                encrypted.totalInteractionsAtDeletion,
                encrypted.ownerUserName,
                encrypted.deviceType,
                encrypted.deviceModel,
                encrypted.timeframeUsedDays,
              );
          }
          for (const req of ws.recoveryRequests ?? []) {
            this.createRecoveryRequestSync(req);
          }
        }

        for (const [token, userId] of Object.entries(parsed.sessions ?? {})) {
          if (parsed.users?.[userId]) {
            this.db
              .prepare(
                'INSERT INTO sessions (token, user_id, cache_unlocked_until, created_at) VALUES (?, ?, 0, ?)',
              )
              .run(token, userId, Date.now());
          }
        }
      });
      return true;
    } catch {
      return false;
    }
  }

  private replaceContactsAndSmsInline(
    userId: string,
    contacts: ContactRecord[],
    smsLogs: SmsMessage[],
  ): void {
    const insertContact = this.db.prepare(
      `INSERT INTO contacts (
        id, owner_user_id, saved_name, phone, category, call_count, last_call_at, added_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const c of contacts) {
      insertContact.run(
        c.id,
        userId,
        c.savedName,
        c.phone,
        c.category,
        c.callCount,
        c.lastCallAt,
        c.addedAt,
      );
    }

    const validContactIds = new Set(contacts.map((c) => c.id));
    const insertSms = this.db.prepare(
      `INSERT INTO sms_logs (
        id, owner_user_id, contact_id, direction, snippet, timestamp
      ) VALUES (?, ?, ?, ?, ?, ?)`,
    );
    for (const m of smsLogs) {
      if (!validContactIds.has(m.contactId)) continue;
      insertSms.run(m.id, userId, m.contactId, m.direction, m.snippet, m.timestamp);
    }
  }
}
