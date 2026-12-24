"use client";

import React, { useEffect, useState } from "react";
import { MessageSquareLock, ShieldCheck, MessageSquare, Clock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatRelativeTime } from "@/lib/utils";
import type { FamilyRecord } from "@/lib/types";

export default function ChatActivityPage() {
  const [families, setFamilies] = useState<FamilyRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/families")
      .then((r) => r.json())
      .then((d) => setFamilies(d.families || []))
      .finally(() => setLoading(false));
  }, []);

  const totalMessages = families.reduce((sum, f) => sum + (f.messageCount || 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Chat Operational Activity
        </h1>
        <p className="text-sm text-slate-500">
          Aggregate messaging metrics strictly compliant with FamilyCircle&apos;s private chat
          policy.
        </p>
      </div>

      {/* Explicit Policy Banner */}
      <Card className="border-teal-200 bg-teal-50/60">
        <CardContent className="flex gap-3 p-5">
          <ShieldCheck className="h-6 w-6 shrink-0 text-teal-700 mt-0.5" />
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-teal-950">
              Admin Chat Monitoring Privacy Policy
            </h3>
            <p className="text-sm text-teal-900/80 leading-relaxed">
              Private family messages are enforced at the Firestore &amp; Storage security-rules
              level to be accessible <strong>only to authorized members of that family group</strong>
              . This dashboard never silently reads or exposes message content, photos, or voice
              notes. Only operational counts and activity timestamps are displayed below.
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <div className="text-sm font-medium text-slate-500">Total Messages Across Groups</div>
              <div className="mt-1 text-3xl font-bold text-slate-900">{totalMessages}</div>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <MessageSquare className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <div className="text-sm font-medium text-slate-500">Protected Family Channels</div>
              <div className="mt-1 text-3xl font-bold text-slate-900">{families.length}</div>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <MessageSquareLock className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Activity Summary by Family Group</CardTitle>
          <CardDescription>Message counts and last activity type only (no message content)</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="py-8 text-center text-sm text-slate-500">Loading activity counts...</div>
          ) : families.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">No family groups created yet.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {families.map((fam) => (
                <div
                  key={fam.familyId}
                  className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{fam.familyName}</div>
                    <div className="text-xs text-slate-500">
                      {fam.memberIds.length} authorized member{fam.memberIds.length === 1 ? "" : "s"}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <Badge variant="purple">{fam.messageCount} messages</Badge>
                    {fam.lastActivityType && (
                      <Badge variant="secondary">Last: {fam.lastActivityType}</Badge>
                    )}
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <Clock className="h-3.5 w-3.5" />
                      {fam.lastMessageAt ? formatRelativeTime(fam.lastMessageAt) : "No activity"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
