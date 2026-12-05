import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

type UserRole = 'admin' | 'staff';

interface StoredAdminCredential {
  username: string;
  salt: string;
  hash: string;
  generation: number;
  createdAt: string;
  updatedAt: string;
}

interface StoredStaffCredential {
  id: string;
  username: string;
  displayName: string;
  salt: string;
  hash: string;
  generation: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

interface SessionTokenPayload {
  sub: string;
  role: UserRole;
  sid?: string;
  gen: number;
  rem: boolean;
  jti: string;
  iat: number;
  exp: number;
}

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const AUTH_DATA_DIR = path.resolve(ROOT_DIR, '.data');
const AUTH_FILE_PATH = path.resolve(AUTH_DATA_DIR, 'admin-auth.json');
const STAFF_FILE_PATH = path.resolve(AUTH_DATA_DIR, 'staff-auth.json');
const SESSION_SECRET_PATH = path.resolve(AUTH_DATA_DIR, 'session-secret');
const SESSION_COOKIE_NAME = 'amardokan_session';

const ENV_ADMIN_USERNAME = (process.env.ADMIN_USERNAME || '').trim() || 'admin';
const ENV_ADMIN_PASSCODE = (process.env.ADMIN_PASSCODE || '').trim();
const ENV_SESSION_SECRET = (process.env.SESSION_SECRET || '').trim();

function loadOrCreateSessionSecret(): string {
  if (ENV_SESSION_SECRET) return ENV_SESSION_SECRET;
  try {
    if (fs.existsSync(SESSION_SECRET_PATH)) {
      const stored = fs.readFileSync(SESSION_SECRET_PATH, 'utf8').trim();
      if (stored.length >= 32) return stored;
    }
  } catch {
    // Fall through to generate a fresh runtime secret
  }
  const freshSecret = crypto.randomBytes(32).toString('hex');
  try {
    fs.mkdirSync(AUTH_DATA_DIR, { recursive: true, mode: 0o700 });
    fs.writeFileSync(SESSION_SECRET_PATH, freshSecret, { encoding: 'utf8', mode: 0o600 });
  } catch {
    // Non-fatal if filesystem is read-only; secret stays in memory
  }
  return freshSecret;
}

const SESSION_SECRET = loadOrCreateSessionSecret();

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours for non-remembered session
const REMEMBER_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days when "Save login" is checked
const REMEMBER_MAX_AGE_SEC = 30 * 24 * 60 * 60;
const MAX_FAILED_ATTEMPTS = 10;
const RATE_WINDOW_MS = 5 * 60 * 1000; // 5 minutes

const failedAttempts = new Map<string, { count: number; resetAt: number }>();
const revokedTokens = new Map<string, number>();

let cachedStoredCredential: StoredAdminCredential | null = loadStoredCredentialFromDisk();
let cachedStaffCredentials: StoredStaffCredential[] = loadStaffCredentialsFromDisk();

function loadStoredCredentialFromDisk(): StoredAdminCredential | null {
  try {
    if (!fs.existsSync(AUTH_FILE_PATH)) return null;
    const raw = fs.readFileSync(AUTH_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as StoredAdminCredential;
    if (
      parsed &&
      typeof parsed.username === 'string' &&
      typeof parsed.salt === 'string' &&
      typeof parsed.hash === 'string' &&
      typeof parsed.generation === 'number'
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function saveStoredCredentialToDisk(cred: StoredAdminCredential): void {
  fs.mkdirSync(AUTH_DATA_DIR, { recursive: true, mode: 0o700 });
  const tmpPath = path.resolve(AUTH_DATA_DIR, `admin-auth.${process.pid}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(cred, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, AUTH_FILE_PATH);
  cachedStoredCredential = cred;
}

function loadStaffCredentialsFromDisk(): StoredStaffCredential[] {
  try {
    if (!fs.existsSync(STAFF_FILE_PATH)) return [];
    const raw = fs.readFileSync(STAFF_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as StoredStaffCredential[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s) =>
        s &&
        typeof s.id === 'string' &&
        typeof s.username === 'string' &&
        typeof s.salt === 'string' &&
        typeof s.hash === 'string' &&
        typeof s.generation === 'number'
    );
  } catch {
    return [];
  }
}

function saveStaffCredentialsToDisk(list: StoredStaffCredential[]): void {
  fs.mkdirSync(AUTH_DATA_DIR, { recursive: true, mode: 0o700 });
  const tmpPath = path.resolve(AUTH_DATA_DIR, `staff-auth.${process.pid}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(list, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, STAFF_FILE_PATH);
  cachedStaffCredentials = list;
}

function sanitizeStaffPublic(s: StoredStaffCredential) {
  return {
    id: s.id,
    username: s.username,
    displayName: s.displayName,
    active: s.active,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

function safeEqualStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashPasswordScrypt(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyScryptPassword(password: string, salt: string, expectedHexHash: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHexHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function pruneRevokedTokens(): void {
  const now = Date.now();
  for (const [jti, exp] of revokedTokens.entries()) {
    if (exp <= now) {
      revokedTokens.delete(jti);
    }
  }
}

function signSessionToken(params: {
  username: string;
  role: UserRole;
  sid?: string;
  generation: number;
  rememberMe: boolean;
}): string {
  const now = Date.now();
  const ttl = params.rememberMe ? REMEMBER_TTL_MS : SESSION_TTL_MS;
  const payload: SessionTokenPayload = {
    sub: params.username,
    role: params.role,
    ...(params.sid ? { sid: params.sid } : {}),
    gen: params.generation,
    rem: params.rememberMe,
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + ttl,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return proto.split(',').some((p) => p.trim() === 'https');
}

function setSessionCookie(req: Request, res: Response, token: string, rememberMe: boolean): void {
  const parts = [`${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`, 'Path=/', 'HttpOnly'];
  if (rememberMe) {
    parts.push(`Max-Age=${REMEMBER_MAX_AGE_SEC}`);
  }
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function verifyCsrfOrigin(req: Request): boolean {
  const xrw = String(req.headers['x-requested-with'] || '');
  if (xrw !== 'AmarDokan' && xrw !== 'XMLHttpRequest') {
    return false;
  }
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.trim()) {
    try {
      const originUrl = new URL(origin);
      const originHost = originUrl.host.toLowerCase();
      const forwardedHost = String(req.headers['x-forwarded-host'] || '')
        .split(',')[0]
        .trim()
        .toLowerCase();
      const directHost = String(req.headers.host || '').trim().toLowerCase();
      const expectedHost = forwardedHost || directHost;
      const isProxyLocalRewrite =
        !forwardedHost && (directHost.startsWith('localhost:') || directHost.startsWith('127.0.0.1:'));
      if (expectedHost && !isProxyLocalRewrite && originHost !== expectedHost) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

function getActiveGenerationAndUsername(): { configured: boolean; envManaged: boolean; username: string; generation: number } {
  if (cachedStoredCredential) {
    return {
      configured: true,
      envManaged: false,
      username: cachedStoredCredential.username,
      generation: cachedStoredCredential.generation,
    };
  }
  if (ENV_ADMIN_PASSCODE) {
    return {
      configured: true,
      envManaged: false,
      username: ENV_ADMIN_USERNAME,
      generation: 0,
    };
  }
  return {
    configured: false,
    envManaged: false,
    username: 'admin',
    generation: -1,
  };
}

function verifyTokenString(token?: string | null): SessionTokenPayload | null {
  if (!token) return null;
  const trimmed = token.trim();
  const dotIdx = trimmed.indexOf('.');
  if (dotIdx <= 0) return null;

  const payloadB64 = trimmed.slice(0, dotIdx);
  const sigB64 = trimmed.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest();

  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sigB64, 'base64url');
  } catch {
    return null;
  }

  if (providedSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(providedSig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as SessionTokenPayload;
    if (
      !parsed ||
      (parsed.role !== 'admin' && parsed.role !== 'staff') ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.jti !== 'string'
    ) {
      return null;
    }
    if (parsed.exp <= Date.now()) return null;
    pruneRevokedTokens();
    if (revokedTokens.has(parsed.jti)) return null;

    if (parsed.role === 'admin') {
      const active = getActiveGenerationAndUsername();
      if (!active.configured) return null;
      if (parsed.gen !== active.generation || !safeEqualStrings(parsed.sub, active.username)) {
        return null;
      }
      return parsed;
    }

    // Staff session verification
    const staff = cachedStaffCredentials.find((s) =>
      parsed.sid ? s.id === parsed.sid : safeEqualStrings(s.username, parsed.sub)
    );
    if (!staff || !staff.active) return null;
    if (parsed.gen !== staff.generation || !safeEqualStrings(parsed.sub, staff.username)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function verifyRequestSession(req: Request): SessionTokenPayload | null {
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    const verifiedCookie = verifyTokenString(cookieToken);
    if (verifiedCookie) return verifiedCookie;
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return verifyTokenString(authHeader.slice(7));
  }
  return null;
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'local';
}

function isRateLimited(ip: string): boolean {
  const entry = failedAttempts.get(ip);
  if (!entry) return false;
  if (entry.resetAt <= Date.now()) {
    failedAttempts.delete(ip);
    return false;
  }
  return entry.count >= MAX_FAILED_ATTEMPTS;
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const existing = failedAttempts.get(ip);
  if (!existing || existing.resetAt <= now) {
    failedAttempts.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

function clearFailedAttempts(ip: string): void {
  failedAttempts.delete(ip);
}

function validateUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 2 || trimmed.length > 40) return null;
  if (/[\x00-\x1f\x7f]/.test(trimmed)) return null;
  return trimmed;
}

function validatePassword(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  if (raw.length < 6 || raw.length > 128) return null;
  return raw;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function computeCrc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipArchive(entries: Array<{ name: string; data: Buffer; mtime: Date }>): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const compressed = zlib.deflateRawSync(entry.data);
    const crc = computeCrc32(entry.data);
    const d = entry.mtime;
    const dosTime =
      ((d.getHours() & 0x1f) << 11) |
      ((d.getMinutes() & 0x3f) << 5) |
      ((d.getSeconds() >> 1) & 0x1f);
    const dosDate =
      (((Math.max(1980, d.getFullYear()) - 1980) & 0x7f) << 9) |
      (((d.getMonth() + 1) & 0x0f) << 5) |
      (d.getDate() & 0x1f);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(entry.data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(entry.data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    localChunks.push(localHeader, nameBuf, compressed);
    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralBuffer = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralBuffer, eocd]);
}

const SOURCE_ROOT_FILES = [
  '.env.example',
  '.gitignore',
  'bun.lock',
  'favicon.ico',
  'index.html',
  'metadata.json',
  'package.json',
  'server.ts',
  'tsconfig.json',
  'vite.config.ts',
];

const SOURCE_DIRS = ['src', 'public'];

function collectSafeProjectFiles(): Array<{ name: string; data: Buffer; mtime: Date }> {
  const collected: Array<{ name: string; data: Buffer; mtime: Date }> = [];
  const rootPrefix = ROOT_DIR + path.sep;
  let totalBytes = 0;

  const pushFileIfSafe = (absPath: string, relArchivePath: string) => {
    const resolved = path.resolve(absPath);
    if (!resolved.startsWith(rootPrefix)) return;
    let st: fs.Stats;
    try {
      st = fs.lstatSync(resolved);
    } catch {
      return;
    }
    if (!st.isFile() || st.isSymbolicLink()) return;
    if (st.size > 10 * 1024 * 1024 || totalBytes + st.size > 30 * 1024 * 1024) return;
    totalBytes += st.size;
    collected.push({
      name: `amardokan-web-app/${relArchivePath.replace(/\\/g, '/')}`,
      data: fs.readFileSync(resolved),
      mtime: st.mtime,
    });
  };

  for (const fileName of SOURCE_ROOT_FILES) {
    pushFileIfSafe(path.join(ROOT_DIR, fileName), fileName);
  }

  const walkDir = (absDir: string, relDir: string) => {
    let items: fs.Dirent[];
    try {
      items = fs.readdirSync(absDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const item of items) {
      if (item.name.startsWith('.') || item.name === 'node_modules' || item.name === 'dist') {
        continue;
      }
      const nextAbs = path.join(absDir, item.name);
      const nextRel = path.posix.join(relDir, item.name);
      if (item.isSymbolicLink()) continue;
      if (item.isDirectory()) {
        walkDir(nextAbs, nextRel);
      } else if (item.isFile()) {
        pushFileIfSafe(nextAbs, nextRel);
      }
    }
  };

  for (const dirName of SOURCE_DIRS) {
    const dirAbs = path.resolve(ROOT_DIR, dirName);
    if (dirAbs.startsWith(rootPrefix) && fs.existsSync(dirAbs)) {
      walkDir(dirAbs, dirName);
    }
  }

  return collected;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));
  app.use('/api/auth', (_req: Request, res: Response, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/auth/status', (req: Request, res: Response) => {
    const active = getActiveGenerationAndUsername();
    const session = verifyRequestSession(req);
    let displayName: string | undefined;
    if (session?.role === 'staff') {
      const staff = cachedStaffCredentials.find((s) =>
        session.sid ? s.id === session.sid : safeEqualStrings(s.username, session.sub)
      );
      displayName = staff?.displayName;
    }
    res.json({
      configured: active.configured,
      envManaged: active.envManaged,
      usernameHint: active.configured ? active.username : 'admin',
      staffCount: cachedStaffCredentials.filter((s) => s.active).length,
      authenticated: Boolean(session),
      rememberMe: Boolean(session?.rem),
      admin: session
        ? {
            username: session.sub,
            role: session.role,
            ...(displayName ? { displayName } : {}),
          }
        : null,
    });
  });

  app.post('/api/auth/setup', (req: Request, res: Response) => {
    if (!verifyCsrfOrigin(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    if (ENV_ADMIN_PASSCODE || cachedStoredCredential) {
      res.status(409).json({ error: 'Admin account is already configured.' });
      return;
    }

    const username = validateUsername(req.body?.username);
    const password = validatePassword(req.body?.password);
    const rememberMe = req.body?.rememberMe !== false;

    if (!username) {
      res.status(400).json({ error: 'Username must be between 2 and 40 characters.' });
      return;
    }
    if (!password) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(password, salt);

    const cred: StoredAdminCredential = {
      username,
      salt,
      hash,
      generation: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    saveStoredCredentialToDisk(cred);
    const token = signSessionToken({
      username: cred.username,
      role: 'admin',
      generation: cred.generation,
      rememberMe,
    });
    setSessionCookie(req, res, token, rememberMe);

    res.status(201).json({
      authenticated: true,
      rememberMe,
      admin: { username: cred.username, role: 'admin' as const },
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    if (!verifyCsrfOrigin(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({ error: 'Too many failed login attempts. Please wait a few minutes.' });
      return;
    }

    const active = getActiveGenerationAndUsername();
    if (!active.configured) {
      res.status(409).json({ error: 'Admin account has not been set up yet.' });
      return;
    }

    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const rememberMe = req.body?.rememberMe !== false;
    const loginAs: 'admin' | 'staff' | 'auto' =
      req.body?.loginAs === 'staff' ? 'staff' : req.body?.loginAs === 'admin' ? 'admin' : 'auto';

    if (!rawUsername || !rawPassword) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    if (loginAs === 'admin' || loginAs === 'auto') {
      let adminValid = false;
      if (cachedStoredCredential) {
        const userMatch = safeEqualStrings(rawUsername, cachedStoredCredential.username);
        const passMatch = verifyScryptPassword(
          rawPassword,
          cachedStoredCredential.salt,
          cachedStoredCredential.hash
        );
        adminValid = userMatch && passMatch;
      } else if (ENV_ADMIN_PASSCODE) {
        const userMatch = safeEqualStrings(rawUsername, ENV_ADMIN_USERNAME);
        const passMatch = safeEqualStrings(rawPassword, ENV_ADMIN_PASSCODE);
        adminValid = userMatch && passMatch;
      }

      if (adminValid) {
        clearFailedAttempts(ip);
        const token = signSessionToken({
          username: active.username,
          role: 'admin',
          generation: active.generation,
          rememberMe,
        });
        setSessionCookie(req, res, token, rememberMe);
        res.json({
          authenticated: true,
          rememberMe,
          admin: { username: active.username, role: 'admin' as const },
        });
        return;
      }
    }

    if (loginAs === 'staff' || loginAs === 'auto') {
      const matchedStaff = cachedStaffCredentials.find((s) =>
        safeEqualStrings(rawUsername.toLowerCase(), s.username.toLowerCase())
      );
      if (matchedStaff) {
        const passOk = verifyScryptPassword(rawPassword, matchedStaff.salt, matchedStaff.hash);
        if (passOk && !matchedStaff.active) {
          res.status(403).json({
            error: 'This staff account is currently disabled by the admin.',
          });
          return;
        }
        if (passOk && matchedStaff.active) {
          clearFailedAttempts(ip);
          const token = signSessionToken({
            username: matchedStaff.username,
            role: 'staff',
            sid: matchedStaff.id,
            generation: matchedStaff.generation,
            rememberMe,
          });
          setSessionCookie(req, res, token, rememberMe);
          res.json({
            authenticated: true,
            rememberMe,
            admin: {
              username: matchedStaff.username,
              displayName: matchedStaff.displayName,
              role: 'staff' as const,
            },
          });
          return;
        }
      }
    }

    recordFailedAttempt(ip);
    res.status(401).json({ error: 'Invalid username or password.' });
  });

  app.post('/api/auth/change-password', (req: Request, res: Response) => {
    if (!verifyCsrfOrigin(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (session.role !== 'admin') {
      res.status(403).json({ error: 'Only admin can change admin credentials.' });
      return;
    }

    if (!cachedStoredCredential && !ENV_ADMIN_PASSCODE) {
      res.status(409).json({
        error: 'Admin account has not been set up yet.',
      });
      return;
    }

    const baseUsername = cachedStoredCredential ? cachedStoredCredential.username : ENV_ADMIN_USERNAME;
    const baseGeneration = cachedStoredCredential ? cachedStoredCredential.generation : 0;
    const baseCreatedAt = cachedStoredCredential ? cachedStoredCredential.createdAt : new Date().toISOString();

    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = validatePassword(req.body?.newPassword);
    const nextUsername = req.body?.newUsername !== undefined
      ? validateUsername(req.body.newUsername)
      : baseUsername;

    if (!currentPassword) {
      res.status(400).json({ error: 'Current password is required.' });
      return;
    }
    if (!newPassword) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
      return;
    }
    if (!nextUsername) {
      res.status(400).json({ error: 'Username must be between 2 and 40 characters.' });
      return;
    }
    const collidesWithStaff = cachedStaffCredentials.some(
      (s) => s.username.toLowerCase() === nextUsername.toLowerCase()
    );
    if (collidesWithStaff) {
      res.status(409).json({ error: 'This username is already used by a staff account.' });
      return;
    }

    const currentOk = cachedStoredCredential
      ? verifyScryptPassword(currentPassword, cachedStoredCredential.salt, cachedStoredCredential.hash)
      : safeEqualStrings(currentPassword, ENV_ADMIN_PASSCODE);

    if (!currentOk) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(newPassword, salt);
    const updatedCred: StoredAdminCredential = {
      username: nextUsername,
      salt,
      hash,
      generation: baseGeneration + 1,
      createdAt: baseCreatedAt,
      updatedAt: new Date().toISOString(),
    };

    revokedTokens.set(session.jti, session.exp);
    saveStoredCredentialToDisk(updatedCred);

    const rememberMe = Boolean(session.rem);
    const newToken = signSessionToken({
      username: updatedCred.username,
      role: 'admin',
      generation: updatedCred.generation,
      rememberMe,
    });
    setSessionCookie(req, res, newToken, rememberMe);
    res.json({
      authenticated: true,
      rememberMe,
      admin: { username: updatedCred.username, role: 'admin' as const },
    });
  });

  // Admin-only Staff Account Management Endpoints
  app.get('/api/auth/staff', (req: Request, res: Response) => {
    const session = verifyRequestSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    res.json({ staff: cachedStaffCredentials.map(sanitizeStaffPublic) });
  });

  app.post('/api/auth/staff', (req: Request, res: Response) => {
    if (!verifyCsrfOrigin(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    const session = verifyRequestSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }

    const username = validateUsername(req.body?.username);
    const password = validatePassword(req.body?.password);
    const rawDisplayName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';

    if (!username) {
      res.status(400).json({ error: 'Staff username must be between 2 and 40 characters.' });
      return;
    }
    if (!password) {
      res.status(400).json({ error: 'Staff password must be between 6 and 128 characters.' });
      return;
    }

    const activeAdmin = getActiveGenerationAndUsername();
    if (username.toLowerCase() === activeAdmin.username.toLowerCase()) {
      res.status(409).json({ error: 'Staff username cannot match the admin username.' });
      return;
    }
    if (cachedStaffCredentials.some((s) => s.username.toLowerCase() === username.toLowerCase())) {
      res.status(409).json({ error: 'A staff account with this username already exists.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(password, salt);

    const nextStaff: StoredStaffCredential = {
      id: `stf_${crypto.randomUUID().slice(0, 8)}`,
      username,
      displayName: rawDisplayName || username,
      salt,
      hash,
      generation: 1,
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const nextList = [nextStaff, ...cachedStaffCredentials];
    saveStaffCredentialsToDisk(nextList);

    res.status(201).json({
      staff: sanitizeStaffPublic(nextStaff),
    });
  });

  app.post('/api/auth/staff/:id/reset-password', (req: Request, res: Response) => {
    if (!verifyCsrfOrigin(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    const session = verifyRequestSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }

    const password = validatePassword(req.body?.password);
    if (!password) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    const targetIdx = cachedStaffCredentials.findIndex((s) => s.id === req.params.id);
    if (targetIdx < 0) {
      res.status(404).json({ error: 'Staff account not found.' });
      return;
    }

    const current = cachedStaffCredentials[targetIdx];
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(password, salt);
    const updated: StoredStaffCredential = {
      ...current,
      salt,
      hash,
      generation: current.generation + 1,
      updatedAt: new Date().toISOString(),
    };

    const nextList = [...cachedStaffCredentials];
    nextList[targetIdx] = updated;
    saveStaffCredentialsToDisk(nextList);
    res.json({ staff: sanitizeStaffPublic(updated) });
  });

  app.post('/api/auth/staff/:id/toggle', (req: Request, res: Response) => {
    if (!verifyCsrfOrigin(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    const session = verifyRequestSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }

    const targetIdx = cachedStaffCredentials.findIndex((s) => s.id === req.params.id);
    if (targetIdx < 0) {
      res.status(404).json({ error: 'Staff account not found.' });
      return;
    }

    const current = cachedStaffCredentials[targetIdx];
    const updated: StoredStaffCredential = {
      ...current,
      active: !current.active,
      generation: current.generation + 1,
      updatedAt: new Date().toISOString(),
    };

    const nextList = [...cachedStaffCredentials];
    nextList[targetIdx] = updated;
    saveStaffCredentialsToDisk(nextList);
    res.json({ staff: sanitizeStaffPublic(updated) });
  });

  app.delete('/api/auth/staff/:id', (req: Request, res: Response) => {
    if (!verifyCsrfOrigin(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    const session = verifyRequestSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }

    const exists = cachedStaffCredentials.some((s) => s.id === req.params.id);
    if (!exists) {
      res.status(404).json({ error: 'Staff account not found.' });
      return;
    }

    const nextList = cachedStaffCredentials.filter((s) => s.id !== req.params.id);
    saveStaffCredentialsToDisk(nextList);
    res.json({ ok: true });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    if (!verifyCsrfOrigin(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    const session = verifyRequestSession(req);
    if (session) {
      revokedTokens.set(session.jti, session.exp);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/admin/download-source', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = verifyRequestSession(req);
    if (!session || session.role !== 'admin') {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    const files = collectSafeProjectFiles();
    const zipBuffer = buildZipArchive(files);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="amardokan-web-app.zip"');
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.send(zipBuffer);
  });

  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`AmarDokan server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
