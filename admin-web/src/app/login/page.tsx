"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
} from "firebase/auth";
import { Shield, Eye, EyeOff, AlertCircle, CheckCircle2, Loader2, Lock } from "lucide-react";
import { getFirebaseClient, isFirebaseConfigured } from "@/lib/firebase-client";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

export default function AdminLoginPage() {
  const router = useRouter();
  const { refreshAdmin } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetMode, setResetMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const configured = isFirebaseConfigured();

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const { auth } = getFirebaseClient();
      await setPersistence(
        auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence
      );

      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const idToken = await cred.user.getIdToken(true);

      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken, rememberMe }),
      });

      const data = await res.json();
      if (!res.ok) {
        await auth.signOut();
        throw new Error(data.error || "Administrator access denied.");
      }

      const isAdmin = await refreshAdmin(cred.user);
      if (!isAdmin) {
        await auth.signOut();
        throw new Error("Access restricted to authorized administrators only.");
      }

      router.replace("/dashboard");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to sign in.";
      if (msg.includes("auth/invalid-credential") || msg.includes("auth/wrong-password")) {
        setError("Invalid email or password. Please verify your credentials.");
      } else if (msg.includes("auth/too-many-requests")) {
        setError("Too many failed attempts. Please wait a few minutes and try again.");
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { auth } = getFirebaseClient();
      await sendPasswordResetEmail(auth, email.trim());
      setResetSent(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to send password reset email. Check the email address."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-slate-950">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between bg-gradient-to-br from-teal-900 via-teal-950 to-slate-950 p-12 text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-500/20 ring-1 ring-teal-400/30">
            <Shield className="h-6 w-6 text-teal-300" />
          </div>
          <div>
            <div className="text-xl font-bold tracking-tight">FamilyCircle</div>
            <div className="text-xs font-medium text-teal-300/80 uppercase tracking-widest">
              Admin Console
            </div>
          </div>
        </div>

        <div className="max-w-md space-y-6">
          <h1 className="text-4xl font-bold leading-tight tracking-tight">
            Private, invitation-only family safety management.
          </h1>
          <p className="text-base text-teal-100/75 leading-relaxed">
            Manage family member accounts, monitor real-time safety locations with full respect for
            user sharing controls, and respond rapidly to SOS emergency alerts.
          </p>
          <div className="grid grid-cols-2 gap-4 pt-4">
            <div className="rounded-xl bg-white/5 p-4 ring-1 ring-white/10">
              <div className="text-sm font-semibold text-white">Role-Based Access</div>
              <div className="mt-1 text-xs text-teal-100/70">
                Server-verified admin claims and session cookies.
              </div>
            </div>
            <div className="rounded-xl bg-white/5 p-4 ring-1 ring-white/10">
              <div className="text-sm font-semibold text-white">Privacy First</div>
              <div className="mt-1 text-xs text-teal-100/70">
                No plaintext passwords. Private chat stays inside families.
              </div>
            </div>
          </div>
        </div>

        <div className="text-xs text-teal-200/50">
          FamilyCircle Security Platform · Authorized Personnel Only
        </div>
      </div>

      {/* Right Login Form */}
      <div className="flex w-full lg:w-1/2 items-center justify-center bg-slate-50 p-6 sm:p-12">
        <div className="w-full max-w-md space-y-7">
          <div className="lg:hidden flex items-center gap-3 justify-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white">
              <Shield className="h-5 w-5" />
            </div>
            <span className="text-xl font-bold text-slate-900">FamilyCircle Admin</span>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
            <div className="mb-6">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-700 ring-1 ring-teal-600/20 mb-3">
                <Lock className="h-3.5 w-3.5" />
                Restricted Admin Access
              </div>
              <h2 className="text-2xl font-bold text-slate-900">
                {resetMode ? "Reset admin password" : "Sign in to Admin Console"}
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                {resetMode
                  ? "Enter your administrator email to receive a password reset link."
                  : "Normal family member accounts cannot access this dashboard."}
              </p>
            </div>

            {!configured && (
              <div className="mb-5 flex gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                <div>
                  Firebase environment variables are not configured yet. Copy{" "}
                  <code className="font-mono font-semibold">.env.example</code> to{" "}
                  <code className="font-mono font-semibold">.env.local</code> with your Firebase
                  project keys before signing in.
                </div>
              </div>
            )}

            {error && (
              <div className="mb-5 flex gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {resetSent && resetMode ? (
              <div className="space-y-4">
                <div className="flex gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                  <span>
                    Password reset email sent to <strong>{email}</strong>. Check your inbox and
                    follow the instructions.
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    setResetMode(false);
                    setResetSent(false);
                  }}
                >
                  Back to sign in
                </Button>
              </div>
            ) : resetMode ? (
              <form onSubmit={handleForgotPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="reset-email">Administrator Email</Label>
                  <Input
                    id="reset-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@familycircle.app"
                    autoComplete="email"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Send Reset Link
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    setResetMode(false);
                    setError(null);
                  }}
                  className="w-full text-center text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Back to sign in
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="email">Admin Email</Label>
                  <Input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@familycircle.app"
                    autoComplete="email"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password">Password</Label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetMode(true);
                        setError(null);
                      }}
                      className="text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  Remember me on this device
                </label>

                <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Verifying credentials...
                    </>
                  ) : (
                    "Sign in"
                  )}
                </Button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
