"use server";

import { createHash, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { getRuntimeServerSupabaseConfig } from "@/lib/supabase-env";
import type { StaffRole } from "@/lib/types";

export interface SessionData {
  authenticated: boolean;
  staffId: string;
  name: string;
  role: StaffRole;
}

export interface LoginResult {
  success: boolean;
  error?: string;
  locked?: boolean;
  retryAfterSeconds?: number;
  remainingAttempts?: number;
  maxAttempts?: number;
  role?: StaffRole;
  session?: SessionData;
}

export interface LoginAttemptStatus {
  locked: boolean;
  retryAfterSeconds: number;
  remainingAttempts: number;
  maxAttempts: number;
}

const MAX_LOGIN_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 minutes
const MAX_TRACKED_KEYS = 2000;
const MAX_INPUT_LENGTH = 128;

interface AttemptRecord {
  count: number;
  firstAttemptAt: number;
  lockedUntil: number | null;
}

const globalForRateLimit = globalThis as unknown as {
  __bcasLoginAttempts?: Map<string, AttemptRecord>;
};

function getAttemptStore(): Map<string, AttemptRecord> {
  if (!globalForRateLimit.__bcasLoginAttempts) {
    globalForRateLimit.__bcasLoginAttempts = new Map<string, AttemptRecord>();
  }
  return globalForRateLimit.__bcasLoginAttempts;
}

function pruneAttemptStore(store: Map<string, AttemptRecord>, now: number): void {
  if (store.size < 200) return;
  for (const [key, record] of store.entries()) {
    const lockExpired = !record.lockedUntil || record.lockedUntil <= now;
    const windowExpired = now - record.firstAttemptAt > ATTEMPT_WINDOW_MS;
    if (lockExpired && windowExpired) {
      store.delete(key);
    }
  }
  if (store.size > MAX_TRACKED_KEYS) {
    const excess = store.size - MAX_TRACKED_KEYS;
    let removed = 0;
    for (const key of store.keys()) {
      store.delete(key);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

async function getClientIp(): Promise<string> {
  const headerStore = await headers();
  const cfIp = headerStore.get("cf-connecting-ip");
  if (cfIp && cfIp.trim()) return cfIp.trim().slice(0, 64);

  const forwarded = headerStore.get("x-forwarded-for");
  if (forwarded && forwarded.trim()) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }

  const realIp = headerStore.get("x-real-ip");
  if (realIp && realIp.trim()) return realIp.trim().slice(0, 64);

  return "local";
}

function buildAttemptKeys(clientIp: string, normalizedStaffId?: string): string[] {
  const keys = [`ip:${clientIp}`];
  if (normalizedStaffId) {
    keys.push(`staff:${normalizedStaffId}`);
  }
  return keys;
}

function inspectAttemptKeys(keys: string[], now: number): LoginAttemptStatus {
  const store = getAttemptStore();
  let maxLockedUntil = 0;
  let maxCount = 0;

  for (const key of keys) {
    const rec = store.get(key);
    if (!rec) continue;

    if (rec.lockedUntil && rec.lockedUntil > now) {
      if (rec.lockedUntil > maxLockedUntil) {
        maxLockedUntil = rec.lockedUntil;
      }
      continue;
    }

    // Lock expired or rolling window elapsed -> reset stale record
    if (
      (rec.lockedUntil && rec.lockedUntil <= now) ||
      now - rec.firstAttemptAt > ATTEMPT_WINDOW_MS
    ) {
      store.delete(key);
      continue;
    }

    if (rec.count > maxCount) {
      maxCount = rec.count;
    }
  }

  if (maxLockedUntil > now) {
    return {
      locked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((maxLockedUntil - now) / 1000)),
      remainingAttempts: 0,
      maxAttempts: MAX_LOGIN_ATTEMPTS,
    };
  }

  return {
    locked: false,
    retryAfterSeconds: 0,
    remainingAttempts: Math.max(0, MAX_LOGIN_ATTEMPTS - maxCount),
    maxAttempts: MAX_LOGIN_ATTEMPTS,
  };
}

function recordFailedAttempt(keys: string[], now: number): LoginAttemptStatus {
  const store = getAttemptStore();
  pruneAttemptStore(store, now);

  let lockedUntil: number | null = null;
  let highestCount = 0;

  for (const key of keys) {
    const existing = store.get(key);
    const windowActive =
      existing &&
      (!existing.lockedUntil || existing.lockedUntil <= now) &&
      now - existing.firstAttemptAt <= ATTEMPT_WINDOW_MS &&
      existing.count < MAX_LOGIN_ATTEMPTS;

    const nextCount = windowActive ? existing.count + 1 : 1;
    const firstAttemptAt = windowActive ? existing.firstAttemptAt : now;
    const nextLockedUntil =
      nextCount >= MAX_LOGIN_ATTEMPTS ? now + LOCKOUT_DURATION_MS : null;

    store.set(key, {
      count: nextCount,
      firstAttemptAt,
      lockedUntil: nextLockedUntil,
    });

    if (nextCount > highestCount) highestCount = nextCount;
    if (nextLockedUntil && (!lockedUntil || nextLockedUntil > lockedUntil)) {
      lockedUntil = nextLockedUntil;
    }
  }

  if (lockedUntil && lockedUntil > now) {
    return {
      locked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((lockedUntil - now) / 1000)),
      remainingAttempts: 0,
      maxAttempts: MAX_LOGIN_ATTEMPTS,
    };
  }

  return {
    locked: false,
    retryAfterSeconds: 0,
    remainingAttempts: Math.max(0, MAX_LOGIN_ATTEMPTS - highestCount),
    maxAttempts: MAX_LOGIN_ATTEMPTS,
  };
}

function clearAttemptKeys(keys: string[]): void {
  const store = getAttemptStore();
  for (const key of keys) {
    store.delete(key);
  }
}

function safeComparePassword(stored: string, provided: string): boolean {
  const storedDigest = createHash("sha256").update(stored, "utf8").digest();
  const providedDigest = createHash("sha256").update(provided, "utf8").digest();
  return timingSafeEqual(storedDigest, providedDigest);
}

async function isHttpsRequest(): Promise<boolean> {
  if (process.env.NODE_ENV === "production") return true;
  const headerStore = await headers();
  const proto = headerStore.get("x-forwarded-proto");
  const origin = headerStore.get("origin");
  return proto === "https" || (origin?.startsWith("https://") ?? false);
}

export async function getLoginAttemptStatus(
  staffId?: string
): Promise<LoginAttemptStatus> {
  const clientIp = await getClientIp();
  const normalizedStaffId =
    typeof staffId === "string" ? staffId.trim().toLowerCase().slice(0, MAX_INPUT_LENGTH) : "";
  const keys = buildAttemptKeys(clientIp, normalizedStaffId || undefined);
  return inspectAttemptKeys(keys, Date.now());
}

export async function login(
  staffId: string,
  password: string
): Promise<LoginResult> {
  if (typeof staffId !== "string" || typeof password !== "string") {
    return { success: false, error: "Invalid login request." };
  }

  const trimmedStaffId = staffId.trim();
  if (
    !trimmedStaffId ||
    !password ||
    trimmedStaffId.length > MAX_INPUT_LENGTH ||
    password.length > MAX_INPUT_LENGTH
  ) {
    return {
      success: false,
      error: "Please enter a valid staff ID and password.",
    };
  }

  const { url: supabaseUrl, key: supabaseKey } = getRuntimeServerSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return {
      success: false,
      error:
        "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in your environment variables.",
    };
  }

  const now = Date.now();
  const clientIp = await getClientIp();
  const attemptKeys = buildAttemptKeys(clientIp, trimmedStaffId.toLowerCase());
  const currentStatus = inspectAttemptKeys(attemptKeys, now);

  if (currentStatus.locked) {
    return {
      success: false,
      locked: true,
      retryAfterSeconds: currentStatus.retryAfterSeconds,
      remainingAttempts: 0,
      maxAttempts: MAX_LOGIN_ATTEMPTS,
      error:
        "Too many failed login attempts. Please wait before trying again.",
    };
  }

  // Check against staff table
  const { getStaffByUserId } = await import("@/lib/supabase/staff");
  let staff = null;
  try {
    staff = await getStaffByUserId(trimmedStaffId);
  } catch {
    const failed = recordFailedAttempt(attemptKeys, Date.now());
    return {
      success: false,
      locked: failed.locked,
      retryAfterSeconds: failed.retryAfterSeconds,
      remainingAttempts: failed.remainingAttempts,
      maxAttempts: failed.maxAttempts,
      error: failed.locked
        ? "Too many failed login attempts. Please wait before trying again."
        : "Invalid staff ID or password.",
    };
  }

  if (staff && staff.is_active) {
    const storedPassword = staff.password_hash
      ? Buffer.from(staff.password_hash, "base64").toString("utf-8")
      : null;

    if (!storedPassword || !safeComparePassword(storedPassword, password)) {
      const failed = recordFailedAttempt(attemptKeys, Date.now());
      return {
        success: false,
        locked: failed.locked,
        retryAfterSeconds: failed.retryAfterSeconds,
        remainingAttempts: failed.remainingAttempts,
        maxAttempts: failed.maxAttempts,
        error: failed.locked
          ? "Too many failed login attempts. Please wait before trying again."
          : "Invalid staff ID or password.",
      };
    }

    // Clear failed login counters upon legitimate authentication
    clearAttemptKeys(attemptKeys);

    const sessionData: SessionData = {
      authenticated: true,
      staffId: staff.staff_id,
      name: staff.name,
      role: staff.role,
    };

    const isHttps = await isHttpsRequest();
    const cookieStore = await cookies();
    cookieStore.set("librarian_session", JSON.stringify(sessionData), {
      httpOnly: true,
      secure: isHttps,
      sameSite: isHttps ? "none" : "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return { success: true, role: staff.role, session: sessionData };
  }

  const failed = recordFailedAttempt(attemptKeys, Date.now());
  return {
    success: false,
    locked: failed.locked,
    retryAfterSeconds: failed.retryAfterSeconds,
    remainingAttempts: failed.remainingAttempts,
    maxAttempts: failed.maxAttempts,
    error: failed.locked
      ? "Too many failed login attempts. Please wait before trying again."
      : "Invalid staff ID or password.",
  };
}

export async function logout() {
  const isHttps = await isHttpsRequest();
  const cookieStore = await cookies();
  cookieStore.set("librarian_session", "", {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? "none" : "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function getSession(): Promise<SessionData | null> {
  const cookieStore = await cookies();
  const session = cookieStore.get("librarian_session");

  if (!session?.value) return null;

  try {
    const data = JSON.parse(session.value) as SessionData;
    if (data.authenticated) return data;
    return null;
  } catch {
    return null;
  }
}

export async function hasPermission(requiredRole: StaffRole): Promise<boolean> {
  const session = await getSession();
  if (!session) return false;

  const roleHierarchy: Record<StaffRole, number> = {
    "Admin": 3,
    "Librarian": 2,
    "Staff": 1,
  };

  return roleHierarchy[session.role] >= roleHierarchy[requiredRole];
}

export async function isAdmin(): Promise<boolean> {
  const session = await getSession();
  return session?.role === "Admin";
}
