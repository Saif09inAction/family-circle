"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  Wifi,
  MapPin,
  MapPinOff,
  Siren,
  MessageSquare,
  ArrowRight,
  Clock,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatRelativeTime } from "@/lib/utils";
import type { AuditLogRecord, DashboardStats } from "@/lib/types";

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const [statsRes, logsRes] = await Promise.all([
        fetch("/api/admin/stats"),
        fetch("/api/admin/audit-logs"),
      ]);
      if (!statsRes.ok) throw new Error("Failed to load summary metrics.");
      const statsData = await statsRes.json();
      setStats(statsData);

      if (logsRes.ok) {
        const logsData = await logsRes.json();
        setLogs(logsData.logs || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load dashboard data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const cards = [
    {
      label: "Total Registered Users",
      value: stats?.totalUsers ?? "—",
      icon: Users,
      color: "text-teal-700 bg-teal-50",
      href: "/users",
    },
    {
      label: "Currently Online",
      value: stats?.onlineUsers ?? "—",
      icon: Wifi,
      color: "text-emerald-700 bg-emerald-50",
      href: "/map",
    },
    {
      label: "Sharing Live Location",
      value: stats?.sharingLiveLocation ?? "—",
      icon: MapPin,
      color: "text-sky-700 bg-sky-50",
      href: "/map",
    },
    {
      label: "Location Permission Off",
      value: stats?.disabledLocationPermission ?? "—",
      icon: MapPinOff,
      color: "text-amber-700 bg-amber-50",
      href: "/users",
    },
    {
      label: "Active SOS Alerts",
      value: stats?.activeSosAlerts ?? "—",
      icon: Siren,
      color:
        (stats?.activeSosAlerts ?? 0) > 0
          ? "text-red-700 bg-red-100 ring-1 ring-red-300"
          : "text-red-600 bg-red-50",
      href: "/sos",
    },
    {
      label: "Total Family Messages",
      value: stats?.totalMessages ?? "—",
      icon: MessageSquare,
      color: "text-indigo-700 bg-indigo-50",
      href: "/chat-activity",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Admin Overview</h1>
          <p className="text-sm text-slate-500">
            Live safety telemetry and account activity across {stats?.totalFamilies ?? 0} family
            group{stats?.totalFamilies === 1 ? "" : "s"}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Link href="/users">
            <Button size="sm">Manage Users</Button>
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.label} href={card.href}>
              <Card className="transition-all hover:border-teal-300 hover:shadow-sm cursor-pointer">
                <CardContent className="flex items-center justify-between p-5">
                  <div>
                    <p className="text-sm font-medium text-slate-500">{card.label}</p>
                    <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
                      {loading ? "…" : card.value}
                    </p>
                  </div>
                  <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${card.color}`}>
                    <Icon className="h-6 w-6" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Recent Activity & Privacy Policy Notice */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Administrative & Safety Activity</CardTitle>
              <CardDescription>Audit log of user management, family changes, and SOS events</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {logs.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
                No activity recorded yet. Create a family group or user account to get started.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {logs.slice(0, 12).map((log) => (
                  <div key={log.logId} className="flex items-start justify-between gap-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            log.targetType === "SOS"
                              ? "danger"
                              : log.targetType === "USER"
                              ? "default"
                              : "purple"
                          }
                        >
                          {log.action.replace(/_/g, " ")}
                        </Badge>
                        <span className="truncate text-xs text-slate-500">by {log.actorName}</span>
                      </div>
                      <p className="mt-1 text-sm text-slate-800">{log.summary}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1 text-xs text-slate-400">
                      <Clock className="h-3.5 w-3.5" />
                      {formatRelativeTime(log.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-teal-700" />
              Privacy & Security Posture
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-slate-600">
            <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-100">
              <p className="font-semibold text-slate-900">Invitation-Only Access</p>
              <p className="mt-1 text-xs text-slate-500">
                Public signup is disabled. Every account is created by an authorized administrator
                using a normalized E.164 phone number as User ID.
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-100">
              <p className="font-semibold text-slate-900">Zero Plaintext Passwords</p>
              <p className="mt-1 text-xs text-slate-500">
                Initial and reset passwords are sent strictly to Firebase Auth via Admin SDK and
                are never stored in Firestore or displayed again.
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-100">
              <p className="font-semibold text-slate-900">Private Family Chat</p>
              <p className="mt-1 text-xs text-slate-500">
                This dashboard displays aggregate message counts only. Private message content is
                accessible solely to members of that family group.
              </p>
            </div>
            <Link
              href="/chat-activity"
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              View chat monitoring policy
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
