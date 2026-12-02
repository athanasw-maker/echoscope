import type {
  AnalysisSummary,
  CacheEntry,
  ContactRecord,
  DeviceType,
  RecoveryRequest,
  SmsMessage,
  TimeframeDays,
  UserWorkspaceRecord,
} from '../lib/types';
import type {
  AuthenticatedSessionRecord,
  EchoscopeStore,
  InternalUserSummary,
} from './types';

interface SupabaseUserRow {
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

interface SupabaseSessionRow {
  token: string;
  user_id: string;
  cache_unlocked_until: number;
  created_at: number;
}

interface SupabaseContactRow {
  id: string;
  owner_user_id: string;
  saved_name: string;
  phone: string;
  category: string;
  call_count: number;
  last_call_at: number | null;
  added_at: number;
}

interface SupabaseSmsRow {
  id: string;
  owner_user_id: string;
  contact_id: string;
  direction: 'inbound' | 'outbound';
  snippet: string;
  timestamp: number;
}

interface SupabaseCacheRow {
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

interface SupabaseRecoveryRow {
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

export type FetchLike = typeof fetch;

export class SupabaseDatabase implements EchoscopeStore {
  private readonly restBaseUrl: string;
  private readonly serviceKey: string;
  private readonly fetchImpl: FetchLike;

  constructor(supabaseUrl: string, serviceRoleKey: string, fetchImpl: FetchLike = fetch) {
    this.restBaseUrl = `${supabaseUrl.trim().replace(/\/+$/, '')}/rest/v1`;
    this.serviceKey = serviceRoleKey.trim();
    this.fetchImpl = fetchImpl;
  }

  private async request<T>(
    pathAndQuery: string,
    options: {
      method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
      body?: unknown;
      prefer?: string;
    } = {},
  ): Promise<T> {
    const headers: Record<string, string> = {
      apikey: this.serviceKey,
      Authorization: `Bearer ${this.serviceKey}`,
      'Content-Type': 'application/json',
    };
    if (options.prefer) {
      headers.Prefer = options.prefer;
    }

    const res = await this.fetchImpl(`${this.restBaseUrl}${pathAndQuery}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Supabase error (${res.status}): ${errText.slice(0, 200)}`);
    }

    const text = await res.text();
    if (!text) return undefined as T;
    return JSON.parse(text) as T;
  }

  private async hydrateUserWorkspace(row: SupabaseUserRow): Promise<UserWorkspaceRecord> {
    const uid = encodeURIComponent(row.user_id);
    const [contactRows, smsRows, cacheRows, recoveryRows] = await Promise.all([
      this.request<SupabaseContactRow[]>(
        `/contacts?owner_user_id=eq.${uid}&order=added_at.desc`,
      ),
      this.request<SupabaseSmsRow[]>(
        `/sms_logs?owner_user_id=eq.${uid}&order=timestamp.desc`,
      ),
      this.request<SupabaseCacheRow[]>(
        `/cache_entries?owner_user_id=eq.${uid}&order=deleted_at.desc`,
      ),
      this.request<SupabaseRecoveryRow[]>(
        `/recovery_requests?owner_user_id=eq.${uid}&order=requested_at.desc`,
      ),
    ]);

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
        lastSyncedAt: Number(row.last_synced_at),
      },
      authProvider: row.auth_provider,
      passwordHash: row.password_hash,
      cachePinHash: row.cache_pin_hash,
      contacts: contactRows.map((c) => ({
        id: c.id,
        ownerUserId: c.owner_user_id,
        savedName: c.saved_name,
        phone: c.phone,
        category: c.category,
        callCount: Number(c.call_count),
        lastCallAt: c.last_call_at !== null ? Number(c.last_call_at) : null,
        addedAt: Number(c.added_at),
      })),
      smsLogs: smsRows.map((s) => ({
        id: s.id,
        ownerUserId: s.owner_user_id,
        contactId: s.contact_id,
        direction: s.direction,
        snippet: s.snippet,
        timestamp: Number(s.timestamp),
      })),
      cache: cacheRows.map((entry) => ({
        id: entry.id,
        ownerUserId: entry.owner_user_id,
        savedName: entry.saved_name,
        phone: entry.phone,
        category: entry.category,
        deletedAt: Number(entry.deleted_at),
        daysInactiveAtDeletion: Number(entry.days_inactive_at_deletion),
        interactionPctAtDeletion: Number(entry.interaction_pct_at_deletion),
        totalInteractionsAtDeletion: Number(entry.total_interactions_at_deletion),
        ownerUserName: entry.owner_user_name,
        deviceType: entry.device_type,
        deviceModel: entry.device_model,
        timeframeUsedDays: Number(entry.timeframe_used_days) as TimeframeDays,
      })),
      recoveryRequests: recoveryRows.map((r) => ({
        id: r.id,
        ownerUserId: r.owner_user_id,
        requesterUserName: r.requester_user_name,
        deviceType: r.device_type,
        deviceModel: r.device_model,
        reason: r.reason,
        requestedAt: Number(r.requested_at),
        waitHoursApplied: Number(r.wait_hours_applied),
        unlockAt: Number(r.unlock_at),
        status: r.status,
        ...(r.last_clue_searched !== null ? { lastClueSearched: r.last_clue_searched } : {}),
        ...(r.matched_count !== null ? { matchedCount: Number(r.matched_count) } : {}),
      })),
      lastAnalysis,
    };
  }

  async getUserByEmail(email: string): Promise<UserWorkspaceRecord | null> {
    const normalized = encodeURIComponent(email.trim().toLowerCase());
    const rows = await this.request<SupabaseUserRow[]>(
      `/users?email=eq.${normalized}&limit=1`,
    );
    if (!rows.length) return null;
    return this.hydrateUserWorkspace(rows[0]);
  }

  async getUserById(userId: string): Promise<UserWorkspaceRecord | null> {
    const uid = encodeURIComponent(userId);
    const rows = await this.request<SupabaseUserRow[]>(
      `/users?user_id=eq.${uid}&limit=1`,
    );
    if (!rows.length) return null;
    return this.hydrateUserWorkspace(rows[0]);
  }

  async getSession(token: string): Promise<AuthenticatedSessionRecord | null> {
    const tok = encodeURIComponent(token);
    const sessions = await this.request<SupabaseSessionRow[]>(
      `/sessions?token=eq.${tok}&limit=1`,
    );
    if (!sessions.length) return null;
    const workspace = await this.getUserById(sessions[0].user_id);
    if (!workspace) return null;
    return {
      workspace,
      cacheUnlockedUntil: Number(sessions[0].cache_unlocked_until || 0),
    };
  }

  async registerUserAndSession(workspace: UserWorkspaceRecord, token: string): Promise<void> {
    const now = workspace.profile.lastSyncedAt || Date.now();
    await this.request('/users', {
      method: 'POST',
      body: {
        user_id: workspace.profile.userId,
        user_name: workspace.profile.userName,
        email: workspace.profile.email.trim().toLowerCase(),
        device_type: workspace.profile.deviceType,
        device_model: workspace.profile.deviceModel,
        last_synced_at: workspace.profile.lastSyncedAt,
        auth_provider: workspace.authProvider ?? 'local',
        password_hash: workspace.passwordHash,
        cache_pin_hash: workspace.cachePinHash,
        last_analysis_json: workspace.lastAnalysis ? JSON.stringify(workspace.lastAnalysis) : null,
        created_at: now,
      },
    });
    await this.createSession(token, workspace.profile.userId);
  }

  async createSession(token: string, userId: string): Promise<void> {
    await this.request('/sessions', {
      method: 'POST',
      body: {
        token,
        user_id: userId,
        cache_unlocked_until: 0,
        created_at: Date.now(),
      },
    });
  }

  async deleteSession(token: string): Promise<void> {
    await this.request(`/sessions?token=eq.${encodeURIComponent(token)}`, {
      method: 'DELETE',
    });
  }

  async setSessionCacheUnlockedUntil(token: string, unlockedUntilMs: number): Promise<void> {
    await this.request(`/sessions?token=eq.${encodeURIComponent(token)}`, {
      method: 'PATCH',
      body: { cache_unlocked_until: unlockedUntilMs },
    });
  }

  async updateLastSynced(userId: string, lastSyncedAt: number): Promise<void> {
    await this.request(`/users?user_id=eq.${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: { last_synced_at: lastSyncedAt },
    });
  }

  async updateLastAnalysis(userId: string, summary: AnalysisSummary | null): Promise<void> {
    await this.request(`/users?user_id=eq.${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: { last_analysis_json: summary ? JSON.stringify(summary) : null },
    });
  }

  async updateCachePinHash(userId: string, cachePinHash: string): Promise<void> {
    await this.request(`/users?user_id=eq.${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: { cache_pin_hash: cachePinHash },
    });
  }

  async replaceContactsAndSms(
    userId: string,
    contacts: ContactRecord[],
    smsLogs: SmsMessage[],
    lastSyncedAt: number,
    summary: AnalysisSummary | null,
  ): Promise<void> {
    const uid = encodeURIComponent(userId);
    await this.request(`/sms_logs?owner_user_id=eq.${uid}`, { method: 'DELETE' });
    await this.request(`/contacts?owner_user_id=eq.${uid}`, { method: 'DELETE' });

    if (contacts.length > 0) {
      await this.request('/contacts', {
        method: 'POST',
        body: contacts.map((c) => ({
          id: c.id,
          owner_user_id: userId,
          saved_name: c.savedName,
          phone: c.phone,
          category: c.category,
          call_count: c.callCount,
          last_call_at: c.lastCallAt,
          added_at: c.addedAt,
        })),
      });
    }

    const validIds = new Set(contacts.map((c) => c.id));
    const filteredSms = smsLogs.filter((m) => validIds.has(m.contactId));
    for (let i = 0; i < filteredSms.length; i += 200) {
      const batch = filteredSms.slice(i, i + 200);
      await this.request('/sms_logs', {
        method: 'POST',
        body: batch.map((m) => ({
          id: m.id,
          owner_user_id: userId,
          contact_id: m.contactId,
          direction: m.direction,
          snippet: m.snippet,
          timestamp: m.timestamp,
        })),
      });
    }

    await this.request(`/users?user_id=eq.${uid}`, {
      method: 'PATCH',
      body: {
        last_synced_at: lastSyncedAt,
        last_analysis_json: summary ? JSON.stringify(summary) : null,
      },
    });
  }

  async pruneContactsToCache(
    userId: string,
    remainingContacts: ContactRecord[],
    encryptedCacheEntries: CacheEntry[],
    summary: AnalysisSummary | null,
  ): Promise<void> {
    const uid = encodeURIComponent(userId);
    const keepIds = new Set(remainingContacts.map((c) => c.id));
    const existing = await this.request<Array<{ id: string }>>(
      `/contacts?owner_user_id=eq.${uid}&select=id`,
    );

    for (const row of existing) {
      if (!keepIds.has(row.id)) {
        await this.request(
          `/contacts?id=eq.${encodeURIComponent(row.id)}&owner_user_id=eq.${uid}`,
          { method: 'DELETE' },
        );
      }
    }

    if (encryptedCacheEntries.length > 0) {
      await this.request('/cache_entries?on_conflict=id', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates',
        body: encryptedCacheEntries.map((entry) => ({
          id: entry.id,
          owner_user_id: userId,
          saved_name: entry.savedName,
          phone: entry.phone,
          category: entry.category,
          deleted_at: entry.deletedAt,
          days_inactive_at_deletion: entry.daysInactiveAtDeletion,
          interaction_pct_at_deletion: entry.interactionPctAtDeletion,
          total_interactions_at_deletion: entry.totalInteractionsAtDeletion,
          owner_user_name: entry.ownerUserName,
          device_type: entry.deviceType,
          device_model: entry.deviceModel,
          timeframe_used_days: entry.timeframeUsedDays,
        })),
      });
    }

    await this.updateLastAnalysis(userId, summary);
  }

  async restoreCacheEntryToContact(
    userId: string,
    entryId: string,
    restoredContact: ContactRecord,
    summary: AnalysisSummary | null,
  ): Promise<void> {
    const uid = encodeURIComponent(userId);
    await this.request(
      `/cache_entries?id=eq.${encodeURIComponent(entryId)}&owner_user_id=eq.${uid}`,
      { method: 'DELETE' },
    );
    await this.request('/contacts', {
      method: 'POST',
      body: {
        id: restoredContact.id,
        owner_user_id: userId,
        saved_name: restoredContact.savedName,
        phone: restoredContact.phone,
        category: restoredContact.category,
        call_count: restoredContact.callCount,
        last_call_at: restoredContact.lastCallAt,
        added_at: restoredContact.addedAt,
      },
    });
    await this.updateLastAnalysis(userId, summary);
  }

  async createRecoveryRequest(reqRecord: RecoveryRequest): Promise<void> {
    await this.request('/recovery_requests', {
      method: 'POST',
      body: {
        id: reqRecord.id,
        owner_user_id: reqRecord.ownerUserId,
        requester_user_name: reqRecord.requesterUserName,
        device_type: reqRecord.deviceType,
        device_model: reqRecord.deviceModel,
        reason: reqRecord.reason,
        requested_at: reqRecord.requestedAt,
        wait_hours_applied: reqRecord.waitHoursApplied,
        unlock_at: reqRecord.unlockAt,
        status: reqRecord.status,
        last_clue_searched: reqRecord.lastClueSearched ?? null,
        matched_count: reqRecord.matchedCount ?? null,
      },
    });
  }

  async updateRecoverySearchResult(
    requestId: string,
    userId: string,
    clue: string,
    matchedCount: number,
    status: RecoveryRequest['status'],
  ): Promise<void> {
    await this.request(
      `/recovery_requests?id=eq.${encodeURIComponent(requestId)}&owner_user_id=eq.${encodeURIComponent(userId)}`,
      {
        method: 'PATCH',
        body: {
          last_clue_searched: clue,
          matched_count: matchedCount,
          status,
        },
      },
    );
  }

  async listInternalUserSummaries(): Promise<InternalUserSummary[]> {
    const users = await this.request<
      Array<{
        user_id: string;
        user_name: string;
        device_type: DeviceType;
        device_model: string;
      }>
    >('/users?select=user_id,user_name,device_type,device_model&order=created_at.desc');

    return Promise.all(
      users.map(async (u) => {
        const uid = encodeURIComponent(u.user_id);
        const [contacts, cache, recoveryRows] = await Promise.all([
          this.request<Array<{ id: string }>>(`/contacts?owner_user_id=eq.${uid}&select=id`),
          this.request<Array<{ id: string }>>(`/cache_entries?owner_user_id=eq.${uid}&select=id`),
          this.request<SupabaseRecoveryRow[]>(
            `/recovery_requests?owner_user_id=eq.${uid}&order=requested_at.desc`,
          ),
        ]);
        return {
          userId: u.user_id,
          userName: u.user_name,
          deviceType: u.device_type,
          deviceModel: u.device_model,
          contactCount: contacts.length,
          cacheCount: cache.length,
          recoveryRequests: recoveryRows.map((r) => ({
            id: r.id,
            ownerUserId: r.owner_user_id,
            requesterUserName: r.requester_user_name,
            deviceType: r.device_type,
            deviceModel: r.device_model,
            reason: r.reason,
            requestedAt: Number(r.requested_at),
            waitHoursApplied: Number(r.wait_hours_applied),
            unlockAt: Number(r.unlock_at),
            status: r.status,
            ...(r.last_clue_searched !== null ? { lastClueSearched: r.last_clue_searched } : {}),
            ...(r.matched_count !== null ? { matchedCount: Number(r.matched_count) } : {}),
          })),
        };
      }),
    );
  }
}
