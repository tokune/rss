import type { Context, Next } from 'hono';
import type { Env } from '@/types';

const AUTH_COOKIE_NAME = 'folo_auth';
const AUTH_TOKEN_TTL = 30 * 24 * 60 * 60; // 30 days in seconds
const LOCKOUT_DURATION = 60 * 60; // 1 hour in seconds
const MAX_FAILED_ATTEMPTS = 5;

// Simple hash function for token generation
async function hashPassword(password: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password + salt);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

async function generateToken(): Promise<string> {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return Array.from(array, b => b.toString(16).padStart(2, '0')).join('');
}

interface LockoutInfo {
  attempts: number;
  lockedUntil: number | null;
}

async function getLockoutInfo(kv: KVNamespace, ip: string): Promise<LockoutInfo> {
  const data = await kv.get(`lockout:${ip}`);
  if (!data) {
    return { attempts: 0, lockedUntil: null };
  }
  return JSON.parse(data);
}

async function setLockoutInfo(kv: KVNamespace, ip: string, info: LockoutInfo): Promise<void> {
  await kv.put(`lockout:${ip}`, JSON.stringify(info), {
    expirationTtl: LOCKOUT_DURATION,
  });
}

async function clearLockout(kv: KVNamespace, ip: string): Promise<void> {
  await kv.delete(`lockout:${ip}`);
}

function getClientIP(c: Context): string {
  return c.req.header('CF-Connecting-IP') ||
    c.req.header('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown';
}

export async function verifyPassword(
  kv: KVNamespace,
  password: string,
  storedHash: string,
  salt: string
): Promise<boolean> {
  const hash = await hashPassword(password, salt);
  return hash === storedHash;
}

export async function login(
  c: Context<{ Bindings: Env }>,
  password: string,
  configuredPassword: string,
  salt: string
): Promise<{ success: boolean; error?: string; token?: string }> {
  const ip = getClientIP(c);
  const kv = c.env.KV;

  // Check if locked out
  const lockoutInfo = await getLockoutInfo(kv, ip);
  if (lockoutInfo.lockedUntil && Date.now() < lockoutInfo.lockedUntil) {
    const remainingMinutes = Math.ceil((lockoutInfo.lockedUntil - Date.now()) / 60000);
    return {
      success: false,
      error: `Too many failed attempts. Try again in ${remainingMinutes} minutes.`
    };
  }

  // Verify password
  const passwordHash = await hashPassword(configuredPassword, salt);
  const inputHash = await hashPassword(password, salt);

  if (inputHash !== passwordHash) {
    // Increment failed attempts
    const newAttempts = lockoutInfo.attempts + 1;

    if (newAttempts >= MAX_FAILED_ATTEMPTS) {
      await setLockoutInfo(kv, ip, {
        attempts: newAttempts,
        lockedUntil: Date.now() + (LOCKOUT_DURATION * 1000),
      });
      return {
        success: false,
        error: `Too many failed attempts. Locked for 1 hour.`
      };
    }

    await setLockoutInfo(kv, ip, {
      attempts: newAttempts,
      lockedUntil: null,
    });

    return {
      success: false,
      error: `Invalid password. ${MAX_FAILED_ATTEMPTS - newAttempts} attempts remaining.`
    };
  }

  // Success - clear lockout and generate token
  await clearLockout(kv, ip);

  const token = await generateToken();
  await kv.put(`auth:${token}`, JSON.stringify({
    createdAt: Date.now(),
    ip,
  }), {
    expirationTtl: AUTH_TOKEN_TTL,
  });

  return { success: true, token };
}

export async function validateToken(kv: KVNamespace, token: string): Promise<boolean> {
  if (!token) return false;
  const data = await kv.get(`auth:${token}`);
  return data !== null;
}

export async function logout(kv: KVNamespace, token: string): Promise<void> {
  if (token) {
    await kv.delete(`auth:${token}`);
  }
}

export function authMiddleware(configuredPassword: string) {
  return async (c: Context<{ Bindings: Env }>, next: Next) => {
    // Skip auth for login endpoint and health check
    const path = c.req.path;
    if (path === '/api/auth/login' || path === '/api/auth/status' || path === '/') {
      return next();
    }

    // If no password configured, skip auth
    if (!configuredPassword) {
      return next();
    }

    // Allow cron self-invocation via X-Cron-Secret header
    const cronSecret = c.req.header('X-Cron-Secret');
    if (cronSecret) {
      if (cronSecret === configuredPassword) {
        return next();
      } else {
        console.warn('Auth failed: X-Cron-Secret header present but does not match configured password');
      }
    }

    // Check for auth token in cookie or header
    const cookieHeader = c.req.header('Cookie') || '';
    const cookies = Object.fromEntries(
      cookieHeader.split(';').map(c => {
        const [key, ...val] = c.trim().split('=');
        return [key, val.join('=')];
      })
    );

    const token = cookies[AUTH_COOKIE_NAME] || c.req.header('Authorization')?.replace('Bearer ', '');

    if (!token || !(await validateToken(c.env.KV, token))) {
      return c.json({ error: 'Unauthorized', requiresAuth: true }, 401);
    }

    return next();
  };
}

export { AUTH_COOKIE_NAME, AUTH_TOKEN_TTL };
