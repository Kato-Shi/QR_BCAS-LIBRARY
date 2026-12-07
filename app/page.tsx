"use client";

import { useState, useEffect, useSyncExternalStore } from "react";
import Image from "next/image";
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldAlert,
  UserRound,
} from "lucide-react";
import { getLoginAttemptStatus, login } from "@/app/auth/actions";
import { useRouter } from "next/navigation";
import {
  clearLastActivity,
  LOGOUT_REASON_KEY,
} from "@/hooks/use-idle-logout";
import { saveClientSession, readClientSession } from "@/lib/client-session";
import libraryPhoto from "@/public/assets/aistudio/b6d2ef03-c00f-4734-90fc-5739936b8031_6ab6b600.jpg";
import bcasLogo from "@/public/assets/aistudio/pngfind.com-kiss-logo-png-5961706_26a4cb6e.png";

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export default function BCASLibraryLogin() {
  const [showPassword, setShowPassword] = useState(false);
  const [staffId, setStaffId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);
  const [lockoutSecondsLeft, setLockoutSecondsLeft] = useState(0);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const isLocked = lockoutSecondsLeft > 0;

  useEffect(() => {
    if (readClientSession()) {
      router.replace("/user");
      return;
    }

    let cancelled = false;
    getLoginAttemptStatus()
      .then((status) => {
        if (cancelled) return;
        if (status.locked && status.retryAfterSeconds > 0) {
          setLockoutSecondsLeft(status.retryAfterSeconds);
          setRemainingAttempts(0);
          setError(
            "Too many failed login attempts. Please wait before trying again."
          );
        } else if (status.remainingAttempts < status.maxAttempts) {
          setRemainingAttempts(status.remainingAttempts);
        }
      })
      .catch(() => {
        // Ignore transient status lookup errors
      });

    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
    if (lockoutSecondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setLockoutSecondsLeft((prev) => {
        if (prev <= 1) {
          setError(null);
          setRemainingAttempts(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSecondsLeft]);

  const loggedOutForIdle = useSyncExternalStore(
    () => () => {},
    () => {
      try {
        return sessionStorage.getItem(LOGOUT_REASON_KEY) === "idle";
      } catch {
        return false;
      }
    },
    () => false
  );
  const [idleNoticeDismissed, setIdleNoticeDismissed] = useState(false);
  const idleNotice =
    loggedOutForIdle && !idleNoticeDismissed && !error && !isLocked
      ? "You were signed out due to inactivity. Please sign in again."
      : null;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isLocked) return;

    setError(null);
    setIdleNoticeDismissed(true);
    try {
      sessionStorage.removeItem(LOGOUT_REASON_KEY);
    } catch {}
    setLoading(true);
    try {
      const result = await login(staffId, password);
      if (result.success) {
        if (result.session) {
          saveClientSession(result.session);
        }
        clearLastActivity();
        setRemainingAttempts(null);
        setLockoutSecondsLeft(0);
        router.push("/user");
      } else {
        setError(result.error ?? "Login failed.");
        if (result.locked && result.retryAfterSeconds) {
          setLockoutSecondsLeft(result.retryAfterSeconds);
          setRemainingAttempts(0);
        } else if (typeof result.remainingAttempts === "number") {
          setRemainingAttempts(result.remainingAttempts);
        }
      }
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="relative isolate min-h-dvh w-full flex items-center justify-center overflow-hidden p-4 sm:p-6 bg-slate-950">
      {/* Full-bleed BCAS Library interior backdrop */}
      <Image
        src={libraryPhoto}
        alt="BCAS Library interior"
        fill
        sizes="100vw"
        priority
        placeholder="blur"
        referrerPolicy="no-referrer"
        className="object-cover object-center -z-20"
      />
      {/* Calibrated dark emerald/slate vignette keeps the photo clear while ensuring AAA card readability */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-gradient-to-br from-slate-950/75 via-slate-950/50 to-emerald-950/75"
      />

      <section className="animate-fade-in-up w-full max-w-[420px] rounded-3xl border border-white/20 bg-slate-950/50 p-7 sm:p-9 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.65)] backdrop-blur-xl backdrop-saturate-150">
        {/* Centered BCAS Crest & Institutional Title */}
        <div className="flex flex-col items-center text-center">
          <div className="rounded-full p-1.5 bg-white/10 ring-1 ring-white/25 shadow-lg shadow-black/30">
            <Image
              src={bcasLogo}
              alt="Batangas College of Arts and Sciences logo"
              width={72}
              height={72}
              priority
              referrerPolicy="no-referrer"
              className="h-[72px] w-[72px] rounded-full object-contain"
            />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">
            BCAS Library
          </h1>
          <p className="mt-1 text-sm text-white/75">
            Batangas College of Arts and Sciences
          </p>
        </div>

        <hr className="my-6 border-white/15" />

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="staffId"
              className="block text-xs font-semibold uppercase tracking-wider text-white/80 mb-1.5"
            >
              Staff ID
            </label>
            <div className="relative">
              <UserRound
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/55"
                aria-hidden="true"
              />
              <input
                id="staffId"
                name="staffId"
                type="text"
                autoComplete="username"
                autoFocus
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
                placeholder="Enter your staff ID"
                disabled={loading || isLocked}
                required
                className="h-12 w-full pl-10 pr-3.5 rounded-xl border border-white/20 bg-slate-950/35 text-sm text-white placeholder:text-white/45 transition-colors duration-150 hover:border-white/35 focus:outline-none focus:ring-2 focus:ring-emerald-400/40 focus:border-emerald-400 focus:bg-slate-950/50 disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-semibold uppercase tracking-wider text-white/80 mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/55"
                aria-hidden="true"
              />
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                disabled={loading || isLocked}
                required
                className="h-12 w-full pl-10 pr-12 rounded-xl border border-white/20 bg-slate-950/35 text-sm text-white placeholder:text-white/45 transition-colors duration-150 hover:border-white/35 focus:outline-none focus:ring-2 focus:ring-emerald-400/40 focus:border-emerald-400 focus:bg-slate-950/50 disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                disabled={loading || isLocked}
                className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-lg text-white/65 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 transition-colors disabled:opacity-50"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {isLocked ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-amber-300/40 bg-amber-500/20 px-3.5 py-2.5 text-sm text-amber-100"
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-medium">Login temporarily locked</p>
                <p className="text-xs text-amber-100/85 mt-0.5">
                  Too many failed attempts. Try again in{" "}
                  <span className="font-mono font-semibold">
                    {formatCountdown(lockoutSecondsLeft)}
                  </span>
                  .
                </p>
              </div>
            </div>
          ) : error ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-300/40 bg-red-500/20 px-3.5 py-2.5 text-sm text-red-100"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p>{error}</p>
                {remainingAttempts !== null && remainingAttempts > 0 && (
                  <p className="text-xs text-red-100/80 mt-0.5">
                    {remainingAttempts}{" "}
                    {remainingAttempts === 1 ? "attempt" : "attempts"} remaining
                    before temporary lockout.
                  </p>
                )}
              </div>
            </div>
          ) : null}

          {idleNotice && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-amber-300/40 bg-amber-500/20 px-3.5 py-2.5 text-sm text-amber-100"
            >
              <Clock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{idleNotice}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || isLocked}
            className="group mt-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:bg-emerald-600 text-white text-sm font-semibold shadow-lg shadow-emerald-950/50 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Signing in...</span>
              </>
            ) : isLocked ? (
              <>
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>Locked ({formatCountdown(lockoutSecondsLeft)})</span>
              </>
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight
                  className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </>
            )}
          </button>
        </form>
      </section>
    </main>
  );
}
