import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import db from './db';

export const ADMIN_COOKIE_NAME = 'admin_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 天

function getAuthSecret(): string {
    const row = db.prepare("SELECT value FROM settings WHERE key = 'auth_secret'").get() as
        | { value: string }
        | undefined;
    if (row?.value) {
        return row.value;
    }
    const secret = crypto.randomBytes(32).toString('hex');
    db.prepare(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    ).run('auth_secret', secret);
    return secret;
}

export function getAdminPassword(): string {
    const row = db.prepare("SELECT value FROM settings WHERE key = 'admin_password'").get() as
        | { value: string }
        | undefined;
    return row?.value || 'admin';
}

function getPasswordFingerprint(password: string): string {
    return crypto.createHash('sha256').update(password, 'utf8').digest('hex').slice(0, 16);
}

export function createAdminSessionToken(passwordOverride?: string): string {
    const secret = getAuthSecret();
    const password = passwordOverride ?? getAdminPassword();
    const issuedAt = Math.floor(Date.now() / 1000);
    const payload = `v1.${issuedAt}.${getPasswordFingerprint(password)}`;
    const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
    return `${payload}.${sig}`;
}

export function verifyAdminSessionToken(token?: string | null): boolean {
    if (!token) return false;
    const parts = token.split('.');
    if (parts.length !== 4) return false;

    const [version, issuedStr, fp, sig] = parts;
    if (version !== 'v1') return false;

    const issuedAt = Number(issuedStr);
    if (!Number.isFinite(issuedAt)) return false;

    const now = Math.floor(Date.now() / 1000);
    if (now - issuedAt > SESSION_TTL_SECONDS || issuedAt > now + 300) {
        return false;
    }

    const expectedFp = getPasswordFingerprint(getAdminPassword());
    if (fp !== expectedFp) {
        return false;
    }

    const secret = getAuthSecret();
    const payload = `${version}.${issuedStr}.${fp}`;
    const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');

    const sigBuf = Buffer.from(sig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expectedBuf.length) return false;

    return crypto.timingSafeEqual(sigBuf, expectedBuf);
}

function extractCookieValue(cookieHeader: string | null, name: string): string | null {
    if (!cookieHeader) return null;
    const pairs = cookieHeader.split(';');
    for (const pair of pairs) {
        const idx = pair.indexOf('=');
        if (idx === -1) continue;
        const k = pair.slice(0, idx).trim();
        if (k === name) {
            return decodeURIComponent(pair.slice(idx + 1).trim());
        }
    }
    return null;
}

export function isAdminAuthenticated(request: Request): boolean {
    const token = extractCookieValue(request.headers.get('cookie'), ADMIN_COOKIE_NAME);
    return verifyAdminSessionToken(token);
}

export function requireAdmin(request: Request): NextResponse | null {
    if (!isAdminAuthenticated(request)) {
        return NextResponse.json({ error: '未授权访问，请先登录后台' }, { status: 401 });
    }
    return null;
}

export function shouldUseSecureCookie(request?: Request): boolean {
    if (!request) return false;
    const forwardedProto = request.headers.get('x-forwarded-proto');
    if (forwardedProto) {
        return forwardedProto.split(',')[0].trim() === 'https';
    }
    try {
        return new URL(request.url).protocol === 'https:';
    } catch {
        return false;
    }
}

export function attachAdminSessionCookie(
    response: NextResponse,
    request?: Request,
    passwordOverride?: string,
) {
    const token = createAdminSessionToken(passwordOverride);
    response.cookies.set(ADMIN_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: SESSION_TTL_SECONDS,
        secure: shouldUseSecureCookie(request),
    });
    // 清理旧版明文 Cookie
    response.cookies.delete('admin_auth');
}

export function clearAdminSessionCookie(response: NextResponse) {
    response.cookies.delete(ADMIN_COOKIE_NAME);
    response.cookies.delete('admin_auth');
}
