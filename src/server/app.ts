import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { getStore } from '../db/provider';
import type { EchoscopeStore } from '../db/types';
import {
  analyzeContacts,
  exportContactsToVcf,
  getRecoveryTiming,
  matchMemoryClue,
  mergeImportedContacts,
  parseImportedContacts,
  pruneInactiveContacts,
} from '../lib/analyzer';
import type {
  CacheEntry,
  DeviceType,
  RecoveryRequest,
  SystemState,
  TimeframeDays,
  UserWorkspaceRecord,
} from '../lib/types';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const SECRET_FILE = path.join(DATA_DIR, '.session-secret');
const SESSION_COOKIE_NAME = 'echoscope_session';
const CACHE_OPEN_MS = 10 * 60 * 1000;
const PIN_REGEX = /^\d{4,8}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let cachedServerSecret: string | null = null;

function getServerSecret(): string {
  if (cachedServerSecret) return cachedServerSecret;
  const envSecret = (process.env.SESSION_SECRET || '').trim();
  if (envSecret && !envSecret.includes('MY_SESSION_SECRET') && envSecret.length >= 16) {
    cachedServerSecret = envSecret;
    return cachedServerSecret;
  }

  try {
    if (fs.existsSync(SECRET_FILE)) {
      const existing = fs.readFileSync(SECRET_FILE, 'utf-8').trim();
      if (existing.length >= 32) {
        cachedServerSecret = existing;
        return cachedServerSecret;
      }
    }
  } catch {
    // ignore read failures on read-only serverless filesystems
  }

  const generated = crypto.randomBytes(32).toString('hex');
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(SECRET_FILE, generated, { mode: 0o600 });
  } catch {
    // Vercel / serverless filesystem may be read-only
  }
  cachedServerSecret = generated;
  return cachedServerSecret;
}

function getCacheAesKey(): Buffer {
  return crypto.createHash('sha256').update(getServerSecret()).digest();
}

function encryptField(plaintext: string): string {
  if (plaintext.startsWith('enc:v1:')) return plaintext;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getCacheAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

function decryptField(value: string): string {
  if (!value.startsWith('enc:v1:')) return value;
  const parts = value.split(':');
  if (parts.length !== 5) return value;
  try {
    const iv = Buffer.from(parts[2], 'base64url');
    const tag = Buffer.from(parts[3], 'base64url');
    const encrypted = Buffer.from(parts[4], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getCacheAesKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return '[Encrypted entry unavailable]';
  }
}

export function encryptCacheEntry(entry: CacheEntry): CacheEntry {
  return {
    ...entry,
    savedName: encryptField(entry.savedName),
    phone: encryptField(entry.phone),
  };
}

export function decryptCacheEntry(entry: CacheEntry): CacheEntry {
  return {
    ...entry,
    savedName: decryptField(entry.savedName),
    phone: decryptField(entry.phone),
  };
}

function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifySecret(secret: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const derived = crypto.scryptSync(secret, salt, 64);
    const expected = Buffer.from(hashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function getConfiguredWaitHours(): number {
  const raw = Number(process.env.DEVELOPER_WAIT_HOURS || '6');
  if (!Number.isFinite(raw)) return 6;
  return Math.min(72, Math.max(1, Math.round(raw)));
}

function getDb(): EchoscopeStore {
  return getStore({
    dataDir: DATA_DIR,
    encryptCacheEntry,
  });
}

interface FailureRateLimiter {
  check: (req: express.Request, res: express.Response) => boolean;
  recordFailure: (req: express.Request) => void;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = decodeURIComponent(part.slice(eqIdx + 1).trim());
    if (key) result[key] = val;
  }
  return result;
}

function getLimiterSubjectKey(req: express.Request): string {
  const authHeader = req.header('authorization') ?? '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (match && match[1].trim()) {
    return `tok:${match[1].trim()}`;
  }
  const cookies = parseCookies(req.header('cookie'));
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    return `tok:${cookieToken}`;
  }
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  return `ip:${clientIp}`;
}

function createFailureRateLimiter(options: {
  windowMs: number;
  maxFailures: number;
  message: string;
  keyPrefix: string;
}): FailureRateLimiter {
  const failures = new Map<string, number[]>();
  return {
    check(req, res) {
      const now = Date.now();
      const key = `${options.keyPrefix}:${getLimiterSubjectKey(req)}`;
      const recent = (failures.get(key) ?? []).filter((ts) => now - ts < options.windowMs);
      failures.set(key, recent);
      if (recent.length >= options.maxFailures) {
        const retryAfterSec = Math.max(1, Math.ceil((recent[0] + options.windowMs - now) / 1000));
        res.setHeader('Retry-After', String(retryAfterSec));
        res.status(429).json({ error: options.message });
        return false;
      }
      return true;
    },
    recordFailure(req) {
      const now = Date.now();
      const key = `${options.keyPrefix}:${getLimiterSubjectKey(req)}`;
      const recent = (failures.get(key) ?? []).filter((ts) => now - ts < options.windowMs);
      recent.push(now);
      failures.set(key, recent);
      if (failures.size > 500) {
        for (const [k, arr] of failures.entries()) {
          if (arr.every((ts) => now - ts >= options.windowMs)) {
            failures.delete(k);
          }
        }
      }
    },
  };
}

interface PendingOAuthState {
  deviceType: DeviceType;
  deviceModel: string;
  createdAt: number;
}

function signOAuthState(payload: PendingOAuthState): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getCacheAesKey())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyOAuthState(state: string): PendingOAuthState | null {
  const parts = state.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac('sha256', getCacheAesKey())
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as PendingOAuthState;
    if (Date.now() - parsed.createdAt > 10 * 60 * 1000) return null;
    if (parsed.deviceType !== 'iPhone' && parsed.deviceType !== 'Android') return null;
    return parsed;
  } catch {
    return null;
  }
}

function getAppBaseUrl(req?: express.Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && !configured.includes('MY_APP_URL')) {
    return configured;
  }
  if (req) {
    const proto = (req.header('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
    const host = (req.header('x-forwarded-host') || req.header('host') || '').split(',')[0].trim();
    if (host) {
      return `${proto}://${host}`;
    }
  }
  const port = Number(process.env.PORT) || 3000;
  return `http://localhost:${port}`;
}

function isHttpsRequest(req: express.Request): boolean {
  return req.secure || req.header('x-forwarded-proto') === 'https';
}

function setSessionCookie(req: express.Request, res: express.Response, token: string): void {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'Max-Age=2592000',
  ];
  if (isHttpsRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: express.Request, res: express.Response): void {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isHttpsRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

async function authenticateUser(
  req: express.Request,
  db: EchoscopeStore,
): Promise<{ token: string; workspace: UserWorkspaceRecord; cacheUnlocked: boolean } | null> {
  const authHeader = req.header('authorization') ?? '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  let token = match ? match[1].trim() : '';

  if (!token) {
    const cookies = parseCookies(req.header('cookie'));
    const cookieToken = cookies[SESSION_COOKIE_NAME];
    if (cookieToken) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        const requestedWith = req.header('x-requested-with');
        if (requestedWith !== 'Echoscope') {
          return null;
        }
      }
      token = cookieToken;
    }
  }

  if (!token) return null;
  const session = await db.getSession(token);
  if (!session) return null;
  const cacheUnlocked = session.cacheUnlockedUntil > Date.now();
  return { token, workspace: session.workspace, cacheUnlocked };
}

function buildUserState(workspace: UserWorkspaceRecord, cacheUnlocked: boolean): SystemState {
  return {
    profile: workspace.profile,
    hasCachePin: Boolean(workspace.cachePinHash),
    cacheCount: workspace.cache.length,
    cacheUnlocked,
    contacts: workspace.contacts,
    smsLogs: workspace.smsLogs,
    cache: cacheUnlocked ? workspace.cache.map(decryptCacheEntry) : [],
    recoveryRequests: workspace.recoveryRequests,
    recoveryWaitHours: getConfiguredWaitHours(),
    lastAnalysis: workspace.lastAnalysis,
  };
}

function parseTimeframe(val: unknown): TimeframeDays {
  const num = Number(val);
  if (num === 7 || num === 14 || num === 21 || num === 30) {
    return num;
  }
  return 14;
}

function asyncRoute(
  handler: (req: express.Request, res: express.Response) => Promise<void>,
): express.RequestHandler {
  return (req, res) => {
    void handler(req, res).catch((err) => {
      console.error('Request handler error:', err instanceof Error ? err.message : String(err));
      if (!res.headersSent) {
        res.status(500).json({ error: 'Server error while processing request. Please try again.' });
      }
    });
  };
}

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '5mb' }));

  const loginLimiter = createFailureRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxFailures: 10,
    message: 'Too many failed login attempts. Try again in 15 minutes.',
    keyPrefix: 'login',
  });
  const cacheUnlockLimiter = createFailureRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxFailures: 5,
    message: 'Too many incorrect Cache PIN attempts. Wait 15 minutes or use DB Recovery.',
    keyPrefix: 'unlock',
  });
  const cacheSetupPinLimiter = createFailureRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxFailures: 5,
    message: 'Too many incorrect current PIN attempts. Try again in 15 minutes.',
    keyPrefix: 'setup-pin',
  });
  const recoverySearchLimiter = createFailureRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxFailures: 5,
    message: 'Too many memory-clue search failures. Please wait 15 minutes before retrying.',
    keyPrefix: 'rec-search',
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post(
    '/api/auth/register',
    asyncRoute(async (req, res) => {
      const userName = String(req.body?.userName ?? '').trim();
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const password = String(req.body?.password ?? '');
      const deviceType: DeviceType = req.body?.deviceType === 'Android' ? 'Android' : 'iPhone';
      const deviceModel = String(
        req.body?.deviceModel ?? (deviceType === 'Android' ? 'Android Phone' : 'iPhone 15 · iOS 18'),
      ).trim();
      const consentAccepted = Boolean(req.body?.consentAccepted);

      if (userName.length < 2) {
        res.status(400).json({ error: 'Enter your full name (at least 2 characters).' });
        return;
      }
      if (!EMAIL_REGEX.test(email)) {
        res.status(400).json({ error: 'Enter a valid email address.' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }
      if (!consentAccepted) {
        res.status(400).json({ error: 'Please accept the private data consent checkbox.' });
        return;
      }

      const db = getDb();
      const existing = await db.getUserByEmail(email);
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
        return;
      }

      const now = Date.now();
      const userId = `user-${crypto.randomUUID()}`;
      const sessionToken = crypto.randomUUID();
      const workspace: UserWorkspaceRecord = {
        profile: {
          userId,
          userName,
          email,
          deviceType,
          deviceModel,
          lastSyncedAt: now,
        },
        authProvider: 'local',
        passwordHash: hashSecret(password),
        cachePinHash: null,
        contacts: [],
        smsLogs: [],
        cache: [],
        recoveryRequests: [],
        lastAnalysis: analyzeContacts([], [], 14, now),
      };

      await db.registerUserAndSession(workspace, sessionToken);
      setSessionCookie(req, res, sessionToken);
      res.json({ state: buildUserState(workspace, false), token: sessionToken });
    }),
  );

  app.post(
    '/api/auth/login',
    asyncRoute(async (req, res) => {
      if (!loginLimiter.check(req, res)) return;

      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const password = String(req.body?.password ?? '');
      if (!EMAIL_REGEX.test(email) || !password) {
        loginLimiter.recordFailure(req);
        res.status(400).json({ error: 'Enter your email and password.' });
        return;
      }

      const db = getDb();
      const workspace = await db.getUserByEmail(email);
      if (!workspace || !workspace.passwordHash || !verifySecret(password, workspace.passwordHash)) {
        loginLimiter.recordFailure(req);
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const sessionToken = crypto.randomUUID();
      await db.createSession(sessionToken, workspace.profile.userId);
      setSessionCookie(req, res, sessionToken);
      res.json({ state: buildUserState(workspace, false), token: sessionToken });
    }),
  );

  app.get('/api/auth/google/url', (req, res) => {
    const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
    const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
    if (!clientId || !clientSecret || clientId.includes('MY_GOOGLE_CLIENT_ID')) {
      res.status(503).json({
        error: 'Google Sign-In is not configured on this server. Register or sign in with email & password.',
      });
      return;
    }

    const deviceType: DeviceType = req.query.deviceType === 'Android' ? 'Android' : 'iPhone';
    const deviceModel = String(
      req.query.deviceModel ?? (deviceType === 'Android' ? 'Android Phone' : 'iPhone 15 · iOS 18'),
    ).trim();

    const state = signOAuthState({ deviceType, deviceModel, createdAt: Date.now() });
    const redirectUri = `${getAppBaseUrl(req)}/auth/google/callback`;
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'online',
      prompt: 'select_account',
      state,
    });

    res.json({
      url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    });
  });

  const handleGoogleCallback = asyncRoute(async (req, res) => {
    const baseUrl = getAppBaseUrl(req);
    const sendPopupResult = (payload: Record<string, unknown>, message: string) => {
      const serialized = JSON.stringify(payload).replace(/</g, '\\u003c');
      const targetOrigin = JSON.stringify(baseUrl);
      res.status(200).send(`<!doctype html>
<html>
  <body style="font-family: system-ui, sans-serif; padding: 24px; color: #0f172a;">
    <p>${message}</p>
    <script>
      if (window.opener) {
        window.opener.postMessage(${serialized}, ${targetOrigin});
        window.close();
      } else {
        window.location.href = '/';
      }
    </script>
  </body>
</html>`);
    };

    const oauthError = String(req.query.error ?? '').trim();
    if (oauthError) {
      sendPopupResult(
        { type: 'ECHOSCOPE_GOOGLE_AUTH_ERROR', error: 'Google sign-in was cancelled.' },
        'Google sign-in was cancelled. You can close this window.',
      );
      return;
    }

    const code = String(req.query.code ?? '').trim();
    const state = String(req.query.state ?? '').trim();
    const pending = state ? verifyOAuthState(state) : null;

    if (!code || !pending) {
      sendPopupResult(
        { type: 'ECHOSCOPE_GOOGLE_AUTH_ERROR', error: 'Invalid or expired Google auth session.' },
        'Invalid or expired authentication request. Please try again.',
      );
      return;
    }

    const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
    const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
    const redirectUri = `${baseUrl}/auth/google/callback`;

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      const tokenData = (await tokenRes.json()) as { access_token?: string; error?: string };
      if (!tokenRes.ok || !tokenData.access_token) {
        sendPopupResult(
          { type: 'ECHOSCOPE_GOOGLE_AUTH_ERROR', error: 'Failed to exchange Google authorization code.' },
          'Failed to verify Google authorization. Please try again.',
        );
        return;
      }

      const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const googleUser = (await profileRes.json()) as {
        email?: string;
        email_verified?: boolean;
        name?: string;
      };
      const email = String(googleUser.email ?? '').trim().toLowerCase();
      if (!profileRes.ok || !email || googleUser.email_verified === false) {
        sendPopupResult(
          { type: 'ECHOSCOPE_GOOGLE_AUTH_ERROR', error: 'Could not verify your Google email address.' },
          'Verified Google email required.',
        );
        return;
      }

      const db = getDb();
      let workspace = await db.getUserByEmail(email);
      const now = Date.now();
      const sessionToken = crypto.randomUUID();
      if (!workspace) {
        const userId = `user-${crypto.randomUUID()}`;
        const displayName = String(googleUser.name ?? email.split('@')[0]).trim();
        workspace = {
          profile: {
            userId,
            userName: displayName,
            email,
            deviceType: pending.deviceType,
            deviceModel: pending.deviceModel,
            lastSyncedAt: now,
          },
          authProvider: 'google',
          passwordHash: null,
          cachePinHash: null,
          contacts: [],
          smsLogs: [],
          cache: [],
          recoveryRequests: [],
          lastAnalysis: analyzeContacts([], [], 14, now),
        };
        await db.registerUserAndSession(workspace, sessionToken);
      } else {
        await db.updateLastSynced(workspace.profile.userId, now);
        await db.createSession(sessionToken, workspace.profile.userId);
      }

      setSessionCookie(req, res, sessionToken);
      sendPopupResult(
        { type: 'ECHOSCOPE_GOOGLE_AUTH_SUCCESS', token: sessionToken },
        'Google authentication successful. Returning to Echoscope...',
      );
    } catch {
      sendPopupResult(
        { type: 'ECHOSCOPE_GOOGLE_AUTH_ERROR', error: 'Unexpected error communicating with Google.' },
        'Unable to finish Google authentication.',
      );
    }
  });

  app.get(['/auth/google/callback', '/auth/google/callback/'], handleGoogleCallback);

  app.post(
    '/api/auth/logout',
    asyncRoute(async (req, res) => {
      const db = getDb();
      const auth = await authenticateUser(req, db);
      if (auth) {
        await db.deleteSession(auth.token);
      }
      clearSessionCookie(req, res);
      res.json({ ok: true });
    }),
  );

  app.get(
    '/api/auth/session',
    asyncRoute(async (req, res) => {
      const db = getDb();
      const auth = await authenticateUser(req, db);
      if (!auth) {
        res.json({ authenticated: false, state: null });
        return;
      }
      res.json({ authenticated: true, state: buildUserState(auth.workspace, auth.cacheUnlocked) });
    }),
  );

  app.get(
    '/api/state',
    asyncRoute(async (req, res) => {
      const db = getDb();
      const auth = await authenticateUser(req, db);
      if (!auth) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      res.json(buildUserState(auth.workspace, auth.cacheUnlocked));
    }),
  );

  app.post(
    '/api/import',
    asyncRoute(async (req, res) => {
      const db = getDb();
      const auth = await authenticateUser(req, db);
      if (!auth) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      const rawText = String(req.body?.rawText ?? '').trim();
      if (!rawText) {
        res.status(400).json({ error: 'Upload or paste VCF or CSV contact records first.' });
        return;
      }

      const parsed = parseImportedContacts(rawText, auth.workspace.profile.userId);
      if (parsed.contacts.length === 0) {
        res.status(400).json({
          error:
            'No valid contacts found. Use VCF (BEGIN:VCARD) or CSV lines: Name, Phone, SMSCount, CallCount, DaysAgo.',
        });
        return;
      }

      const merged = mergeImportedContacts(
        auth.workspace.contacts,
        auth.workspace.smsLogs,
        parsed.contacts,
        parsed.smsLogs,
      );
      const now = Date.now();
      const tf = auth.workspace.lastAnalysis?.timeframeDays ?? 14;
      const summary = analyzeContacts(merged.contacts, merged.smsLogs, tf);

      await db.replaceContactsAndSms(
        auth.workspace.profile.userId,
        merged.contacts,
        merged.smsLogs,
        now,
        summary,
      );
      const updated = (await db.getUserById(auth.workspace.profile.userId)) ?? auth.workspace;
      res.json({
        state: buildUserState(updated, auth.cacheUnlocked),
        importedCount: parsed.contacts.length,
      });
    }),
  );

  app.get(
    '/api/export/active.vcf',
    asyncRoute(async (req, res) => {
      const db = getDb();
      const auth = await authenticateUser(req, db);
      if (!auth) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      const vcf = exportContactsToVcf(auth.workspace.contacts);
      res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="active-contacts.vcf"');
      res.send(vcf);
    }),
  );

  app.post(
    '/api/analyze',
    asyncRoute(async (req, res) => {
      const db = getDb();
      const auth = await authenticateUser(req, db);
      if (!auth) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      const timeframeDays = parseTimeframe(req.body?.timeframeDays);
      const summary = analyzeContacts(
        auth.workspace.contacts,
        auth.workspace.smsLogs,
        timeframeDays,
      );
      auth.workspace.lastAnalysis = summary;
      await db.updateLastAnalysis(auth.workspace.profile.userId, summary);
      res.json({ state: buildUserState(auth.workspace, auth.cacheUnlocked), summary });
    }),
  );

  app.post(
    '/api/prune',
    asyncRoute(async (req, res) => {
      const db = getDb();
      const auth = await authenticateUser(req, db);
      if (!auth) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      const timeframeDays = parseTimeframe(req.body?.timeframeDays);
      const { remainingContacts, prunedEntries } = pruneInactiveContacts(
        auth.workspace.contacts,
        auth.workspace.smsLogs,
        timeframeDays,
        auth.workspace.profile,
      );

      if (prunedEntries.length === 0) {
        res.json({ state: buildUserState(auth.workspace, auth.cacheUnlocked), prunedCount: 0 });
        return;
      }

      const remainingIds = new Set(remainingContacts.map((c) => c.id));
      const remainingSms = auth.workspace.smsLogs.filter((m) => remainingIds.has(m.contactId));
      const encryptedEntries = prunedEntries.map(encryptCacheEntry);
      const nextAnalysis = analyzeContacts(remainingContacts, remainingSms, timeframeDays);

      await db.pruneContactsToCache(
        auth.workspace.profile.userId,
        remainingContacts,
        encryptedEntries,
        nextAnalysis,
      );
      const updated = (await db.getUserById(auth.workspace.profile.userId)) ?? auth.workspace;
      res.json({
        state: buildUserState(updated, auth.cacheUnlocked),
        prunedCount: prunedEntries.length,
      });
    }),
  );

  app.post(
    '/api/cache/setup-pin',
    asyncRoute(async (req, res) => {
      if (!cacheSetupPinLimiter.check(req, res)) return;

      const db = getDb();
      const auth = await authenticateUser(req, db);
      if (!auth) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      if (auth.workspace.cachePinHash) {
        const currentPin = String(req.body?.currentPin ?? '').trim();
        if (!currentPin || !verifySecret(currentPin, auth.workspace.cachePinHash)) {
          cacheSetupPinLimiter.recordFailure(req);
          res.status(403).json({ error: 'Enter your current Cache PIN to change it.' });
          return;
        }
      }

      const pin = String(req.body?.pin ?? '').trim();
      if (!PIN_REGEX.test(pin)) {
        res.status(400).json({ error: 'Cache PIN must be 4–8 digits.' });
        return;
      }

      const nextPinHash = hashSecret(pin);
      auth.workspace.cachePinHash = nextPinHash;
      await db.updateCachePinHash(auth.workspace.profile.userId, nextPinHash);
      await db.setSessionCacheUnlockedUntil(auth.token, Date.now() + CACHE_OPEN_MS);
      res.json({ unlocked: true, state: buildUserState(auth.workspace, true) });
    }),
  );

  app.post(
    '/api/cache/unlock',
    asyncRoute(async (req, res) => {
      if (!cacheUnlockLimiter.check(req, res)) return;

      const db = getDb();
      const auth = await authenticateUser(req, db);
      if (!auth) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      if (!auth.workspace.cachePinHash) {
        res.status(400).json({ error: 'Create your Cache PIN first before unlocking.' });
        return;
      }

      const pin = String(req.body?.pin ?? '').trim();
      if (!PIN_REGEX.test(pin)) {
        cacheUnlockLimiter.recordFailure(req);
        res.status(400).json({ error: 'Cache PIN must be 4–8 digits.' });
        return;
      }
      if (!verifySecret(pin, auth.workspace.cachePinHash)) {
        cacheUnlockLimiter.recordFailure(req);
        res.status(403).json({
          error: 'Incorrect Cache PIN. Use DB Recovery if you cannot access your Cache.',
        });
        return;
      }
      await db.setSessionCacheUnlockedUntil(auth.token, Date.now() + CACHE_OPEN_MS);
      res.json({ unlocked: true, state: buildUserState(auth.workspace, true) });
    }),
  );

  app.post(
    '/api/cache/lock',
    asyncRoute(async (req, res) => {
      const db = getDb();
      const auth = await authenticateUser(req, db);
      if (!auth) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      await db.setSessionCacheUnlockedUntil(auth.token, 0);
      res.json({ unlocked: false, state: buildUserState(auth.workspace, false) });
    }),
  );

  app.post(
    '/api/cache/restore',
    asyncRoute(async (req, res) => {
      const db = getDb();
      const auth = await authenticateUser(req, db);
      if (!auth) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      const recoveryRequestId = String(req.body?.recoveryRequestId ?? '').trim();
      const hasUnlockedRecovery = recoveryRequestId
        ? auth.workspace.recoveryRequests.some(
            (r) =>
              r.id === recoveryRequestId &&
              r.ownerUserId === auth.workspace.profile.userId &&
              getRecoveryTiming(r, Date.now()).isUnlocked,
          )
        : false;

      if (!auth.cacheUnlocked && !hasUnlockedRecovery) {
        res.status(403).json({ error: 'Unlock your Cache first before restoring contacts.' });
        return;
      }

      const entryId = String(req.body?.entryId ?? '');
      const encryptedEntry = auth.workspace.cache.find(
        (e) => e.id === entryId && e.ownerUserId === auth.workspace.profile.userId,
      );
      if (!encryptedEntry) {
        res.status(404).json({ error: 'Contact not found in your Cache.' });
        return;
      }

      const entry = decryptCacheEntry(encryptedEntry);
      const now = Date.now();
      const restoredContact = {
        id: `c-restored-${now}`,
        ownerUserId: auth.workspace.profile.userId,
        savedName: entry.savedName,
        phone: entry.phone,
        category: entry.category,
        callCount: Math.max(1, entry.totalInteractionsAtDeletion),
        lastCallAt: now,
        addedAt: entry.deletedAt,
      };

      const tf = auth.workspace.lastAnalysis?.timeframeDays ?? 14;
      const nextAnalysis = analyzeContacts(
        [...auth.workspace.contacts, restoredContact],
        auth.workspace.smsLogs,
        tf,
        now,
      );
      await db.restoreCacheEntryToContact(
        auth.workspace.profile.userId,
        entryId,
        restoredContact,
        nextAnalysis,
      );
      const updated = (await db.getUserById(auth.workspace.profile.userId)) ?? auth.workspace;
      res.json({
        state: buildUserState(updated, auth.cacheUnlocked),
        restoredName: entry.savedName,
      });
    }),
  );

  app.post(
    '/api/recovery-requests',
    asyncRoute(async (req, res) => {
      const db = getDb();
      const auth = await authenticateUser(req, db);
      if (!auth) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      const reason = String(req.body?.reason ?? '').trim();
      if (reason.length < 4) {
        res.status(400).json({ error: 'Please explain why direct Cache access failed.' });
        return;
      }

      const now = Date.now();
      const waitHours = getConfiguredWaitHours();
      const newRequest: RecoveryRequest = {
        id: `req-${now}`,
        ownerUserId: auth.workspace.profile.userId,
        requesterUserName: auth.workspace.profile.userName,
        deviceType: auth.workspace.profile.deviceType,
        deviceModel: auth.workspace.profile.deviceModel,
        reason,
        requestedAt: now,
        waitHoursApplied: waitHours,
        unlockAt: now + waitHours * 60 * 60 * 1000,
        status: 'pending',
      };

      await db.createRecoveryRequest(newRequest);
      const updated = (await db.getUserById(auth.workspace.profile.userId)) ?? auth.workspace;
      res.json({
        request: newRequest,
        state: buildUserState(updated, auth.cacheUnlocked),
      });
    }),
  );

  app.post(
    '/api/recovery-requests/:id/search',
    asyncRoute(async (req, res) => {
      if (!recoverySearchLimiter.check(req, res)) return;

      const db = getDb();
      const auth = await authenticateUser(req, db);
      if (!auth) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      const reqId = req.params.id;
      const recoveryReq = auth.workspace.recoveryRequests.find(
        (r) => r.id === reqId && r.ownerUserId === auth.workspace.profile.userId,
      );
      if (!recoveryReq) {
        res.status(404).json({ error: 'Recovery request not found for your account.' });
        return;
      }

      const timing = getRecoveryTiming(recoveryReq, Date.now());
      if (!timing.isUnlocked) {
        res.status(403).json({
          error: 'Recovery window is still counting down.',
          remainingMs: timing.remainingMs,
          unlockAt: timing.unlockAt,
        });
        return;
      }

      const clue = String(req.body?.clue ?? '').trim();
      if (clue.length < 3) {
        recoverySearchLimiter.recordFailure(req);
        res.status(400).json({
          error: 'Enter at least 3 characters of a saved name or 3+ phone digits.',
        });
        return;
      }

      const decryptedCache = auth.workspace.cache.map(decryptCacheEntry);
      const matches = matchMemoryClue(decryptedCache, clue, auth.workspace.profile.userId);
      const nextStatus: RecoveryRequest['status'] =
        matches.length > 0 ? 'fulfilled' : 'released';
      await db.updateRecoverySearchResult(
        recoveryReq.id,
        auth.workspace.profile.userId,
        clue,
        matches.length,
        nextStatus,
      );
      if (matches.length === 0) {
        recoverySearchLimiter.recordFailure(req);
      }

      const updated = (await db.getUserById(auth.workspace.profile.userId)) ?? auth.workspace;
      res.json({
        matches,
        state: buildUserState(updated, auth.cacheUnlocked),
      });
    }),
  );

  app.get(
    '/api/internal/db',
    asyncRoute(async (req, res) => {
      const configuredSecret = (process.env.DEVELOPER_SECRET || '').trim();
      const provided = String(req.header('x-developer-secret') ?? '').trim();
      if (
        !configuredSecret ||
        configuredSecret.includes('MY_DEVELOPER_SECRET') ||
        provided !== configuredSecret
      ) {
        res.status(403).json({ error: 'Unauthorized developer inspection request.' });
        return;
      }

      const db = getDb();
      const users = await db.listInternalUserSummaries();
      res.json({ users });
    }),
  );

  return app;
}
