"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Menu, Siren, ShieldAlert } from "lucide-react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { getFirebaseClient } from "@/lib/firebase-client";
import { useAuth } from "@/components/auth-provider";
import { Sidebar } from "@/components/sidebar";
import Link from "next/link";

export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const { admin, loading, firebaseUser } = useAuth();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeSosCount, setActiveSosCount] = useState(0);

  useEffect(() => {
    if (!loading && (!firebaseUser || !admin)) {
      router.replace("/login");
    }
  }, [loading, firebaseUser, admin, router]);

  useEffect(() => {
    if (!admin) return;
    const { db } = getFirebaseClient();
    const q = query(collection(db, "sos_alerts"), where("status", "==", "ACTIVE"));
    const unsub = onSnapshot(
      q,
      (snap) => setActiveSosCount(snap.size),
      () => undefined
    );
    return () => unsub();
  }, [admin]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-teal-700 border-t-transparent" />
          <p className="text-sm text-slate-500">Verifying administrator session...</p>
        </div>
      </div>
    );
  }

  if (!admin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-sm rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-red-500 mb-3" />
          <h2 className="text-lg font-semibold text-slate-900">Access Restricted</h2>
          <p className="mt-1 text-sm text-slate-500">Redirecting to administrator sign in...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeSosCount={activeSosCount}
      />
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Topbar */}
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-sm font-medium text-slate-500 hidden sm:block">
              Private Family Safety Administration
            </div>
          </div>

          <div className="flex items-center gap-3">
            {activeSosCount > 0 && (
              <Link
                href="/sos"
                className="inline-flex items-center gap-2 rounded-full bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-red-700 animate-pulse"
              >
                <Siren className="h-3.5 w-3.5" />
                {activeSosCount} Active SOS Alert{activeSosCount > 1 ? "s" : ""}
              </Link>
            )}
          </div>
        </header>

        {/* Main Scrollable Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
