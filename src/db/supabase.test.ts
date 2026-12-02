import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeContacts } from '../lib/analyzer';
import type { UserWorkspaceRecord } from '../lib/types';
import { SupabaseDatabase, type FetchLike } from './supabase';

interface RecordedRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

function createFakeSupabaseFetch() {
  const requests: RecordedRequest[] = [];
  const state = {
    users: [] as Array<Record<string, unknown>>,
    sessions: [] as Array<Record<string, unknown>>,
    contacts: [] as Array<Record<string, unknown>>,
    sms_logs: [] as Array<Record<string, unknown>>,
    cache_entries: [] as Array<Record<string, unknown>>,
    recovery_requests: [] as Array<Record<string, unknown>>,
  };

  type TableName = keyof typeof state;

  const parseFilters = (searchParams: URLSearchParams) => {
    const eq: Record<string, string> = {};
    for (const [k, v] of searchParams.entries()) {
      if (k === 'order' || k === 'limit' || k === 'select' || k === 'on_conflict') continue;
      if (v.startsWith('eq.')) {
        eq[k] = v.slice(3);
      }
    }
    return eq;
  };

  const fetchMock: FetchLike = async (input, init) => {
    const rawUrl = typeof input === 'string' ? input : input.toString();
    const parsedUrl = new URL(rawUrl);
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    requests.push({ url: rawUrl, method, headers, body });

    const table = parsedUrl.pathname.replace(/^\/rest\/v1\//, '') as TableName;
    if (!(table in state)) {
      return new Response(`Unknown table ${table}`, { status: 404 });
    }

    const filters = parseFilters(parsedUrl.searchParams);
    const matches = (row: Record<string, unknown>) =>
      Object.entries(filters).every(([k, v]) => String(row[k]) === v);

    if (method === 'GET') {
      const limit = Number(parsedUrl.searchParams.get('limit') || '0');
      let rows = state[table].filter(matches);
      if (limit > 0) rows = rows.slice(0, limit);
      return new Response(JSON.stringify(rows), { status: 200 });
    }

    if (method === 'POST') {
      const items = Array.isArray(body) ? body : [body];
      for (const item of items) {
        if (
          headers.Prefer?.includes('resolution=merge-duplicates') &&
          item &&
          typeof item === 'object' &&
          'id' in item
        ) {
          const idx = state[table].findIndex((r) => r.id === (item as { id: string }).id);
          if (idx >= 0) {
            state[table][idx] = item as Record<string, unknown>;
            continue;
          }
        }
        state[table].push(item as Record<string, unknown>);
      }
      return new Response(null, { status: 201 });
    }

    if (method === 'PATCH') {
      for (const row of state[table]) {
        if (matches(row) && body && typeof body === 'object') {
          Object.assign(row, body);
        }
      }
      return new Response(null, { status: 204 });
    }

    if (method === 'DELETE') {
      state[table] = state[table].filter((r) => !matches(r));
      return new Response(null, { status: 204 });
    }

    return new Response('Method not allowed', { status: 405 });
  };

  return { fetchMock, requests, state };
}

test('SupabaseDatabase sends service-role auth headers and persists workspaces, sessions, prune, restore, and recovery', async () => {
  const { fetchMock, requests, state } = createFakeSupabaseFetch();
  const db = new SupabaseDatabase('https://demo-proj.supabase.co/', 'srv-secret-key', fetchMock);
  const now = 1_795_000_000_000;

  const user: UserWorkspaceRecord = {
    profile: {
      userId: 'u-supa-1',
      userName: 'Juma Supa',
      email: 'juma@example.com',
      deviceType: 'Android',
      deviceModel: 'Galaxy S24',
      lastSyncedAt: now,
    },
    authProvider: 'local',
    passwordHash: 'salt:hash',
    cachePinHash: 'pin:hash',
    contacts: [],
    smsLogs: [],
    cache: [],
    recoveryRequests: [],
    lastAnalysis: analyzeContacts([], [], 14, now),
  };

  await db.registerUserAndSession(user, 'tok+special/1');

  assert.equal(requests[0].headers.apikey, 'srv-secret-key');
  assert.equal(requests[0].headers.Authorization, 'Bearer srv-secret-key');
  assert.equal(state.users.length, 1);
  assert.equal(state.sessions.length, 1);

  const byEmail = await db.getUserByEmail('JUMA@EXAMPLE.COM');
  assert.equal(byEmail?.profile.userId, 'u-supa-1');

  await db.setSessionCacheUnlockedUntil('tok+special/1', now + 600_000);
  const session = await db.getSession('tok+special/1');
  assert.equal(session?.cacheUnlockedUntil, now + 600_000);
  assert.ok(
    requests.some((r) => r.url.includes(encodeURIComponent('tok+special/1'))),
    'session token query parameters must be URI encoded',
  );

  const c1 = {
    id: 'c-1',
    ownerUserId: 'u-supa-1',
    savedName: 'Mama',
    phone: '+255712000001',
    category: 'Family',
    callCount: 25,
    lastCallAt: now,
    addedAt: now - 5000,
  };
  const c2 = {
    id: 'c-2',
    ownerUserId: 'u-supa-1',
    savedName: 'Old Client',
    phone: '+255712000099',
    category: 'Work',
    callCount: 1,
    lastCallAt: now - 30 * 86_400_000,
    addedAt: now - 30 * 86_400_000,
  };
  const s2 = {
    id: 's-2',
    ownerUserId: 'u-supa-1',
    contactId: 'c-2',
    direction: 'outbound' as const,
    snippet: 'Check in',
    timestamp: now - 30 * 86_400_000,
  };

  await db.replaceContactsAndSms(
    'u-supa-1',
    [c1, c2],
    [s2],
    now,
    analyzeContacts([c1, c2], [s2], 14, now),
  );
  assert.equal(state.contacts.length, 2);
  assert.equal(state.sms_logs.length, 1);

  await db.pruneContactsToCache(
    'u-supa-1',
    [c1],
    [
      {
        id: 'cache-2',
        ownerUserId: 'u-supa-1',
        savedName: 'enc:v1:name',
        phone: 'enc:v1:phone',
        category: 'Work',
        deletedAt: now,
        daysInactiveAtDeletion: 30,
        interactionPctAtDeletion: 3.7,
        totalInteractionsAtDeletion: 2,
        ownerUserName: 'Juma Supa',
        deviceType: 'Android',
        deviceModel: 'Galaxy S24',
        timeframeUsedDays: 14,
      },
    ],
    analyzeContacts([c1], [], 14, now),
  );
  assert.equal(state.contacts.length, 1);
  assert.equal(state.cache_entries.length, 1);

  await db.restoreCacheEntryToContact(
    'u-supa-1',
    'cache-2',
    c2,
    analyzeContacts([c1, c2], [], 14, now),
  );
  assert.equal(state.contacts.length, 2);
  assert.equal(state.cache_entries.length, 0);

  await db.createRecoveryRequest({
    id: 'rec-1',
    ownerUserId: 'u-supa-1',
    requesterUserName: 'Juma Supa',
    deviceType: 'Android',
    deviceModel: 'Galaxy S24',
    reason: 'Lost phone',
    requestedAt: now,
    waitHoursApplied: 6,
    unlockAt: now + 6 * 3_600_000,
    status: 'pending',
  });
  await db.updateRecoverySearchResult('rec-1', 'u-supa-1', 'Client', 1, 'fulfilled');

  const updated = await db.getUserById('u-supa-1');
  assert.equal(updated?.recoveryRequests[0].status, 'fulfilled');
  assert.equal(updated?.recoveryRequests[0].matchedCount, 1);

  const summaries = await db.listInternalUserSummaries();
  assert.equal(summaries.length, 1);
  assert.equal(summaries[0].contactCount, 2);
});

test('SupabaseDatabase surfaces upstream HTTP errors clearly', async () => {
  const failingFetch: FetchLike = async () =>
    new Response('invalid api key', { status: 401 });
  const db = new SupabaseDatabase('https://demo-proj.supabase.co', 'bad-key', failingFetch);

  await assert.rejects(
    () => db.getUserByEmail('nobody@example.com'),
    /Supabase error \(401\): invalid api key/,
  );
});
