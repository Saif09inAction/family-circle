"use client";

import React from "react";
import { Shield, Server, Lock, CheckCircle2, AlertCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useAuth } from "@/components/auth-provider";
import { isFirebaseConfigured } from "@/lib/firebase-client";

export default function SettingsPage() {
  const { admin } = useAuth();
  const firebaseReady = isFirebaseConfigured();
  const mapsReady = Boolean(
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY &&
      process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY !== "your_google_maps_js_api_key"
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Admin Settings</h1>
        <p className="text-sm text-slate-500">
          Administrator profile, integration status, and platform security controls.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-teal-700" />
              Current Administrator
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <span className="text-slate-500">Name</span>
              <span className="font-medium text-slate-900">{admin?.name}</span>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <span className="text-slate-500">Email</span>
              <span className="font-mono text-xs text-slate-900">{admin?.email}</span>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <span className="text-slate-500">Role Claim</span>
              <span className="font-semibold text-teal-700">{admin?.role}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Session Storage</span>
              <span className="text-slate-900">HttpOnly Secure Cookie + Verified JWT</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Server className="h-5 w-5 text-teal-700" />
              Integration Status
            </CardTitle>
            <CardDescription>Client environment configuration checks</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5">
              <span>Firebase Client Config</span>
              {firebaseReady ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> Configured
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                  <AlertCircle className="h-4 w-4" /> Needs .env.local
                </span>
              )}
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5">
              <span>Google Maps JS API Key</span>
              {mapsReady ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> Configured
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                  <AlertCircle className="h-4 w-4" /> Optional Fallback
                </span>
              )}
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5">
              <span>Admin Password Storage</span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <Lock className="h-4 w-4" /> Firebase Auth Only
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
