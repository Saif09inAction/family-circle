"use client";

import React, { useEffect, useState } from "react";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import {
  Siren,
  Navigation,
  Phone,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  ExternalLink,
} from "lucide-react";
import { getFirebaseClient } from "@/lib/firebase-client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { formatDateTime, formatRelativeTime } from "@/lib/utils";
import type { SosAlertRecord } from "@/lib/types";

export default function SosAlertsPage() {
  const [alerts, setAlerts] = useState<SosAlertRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [resolvingAlert, setResolvingAlert] = useState<SosAlertRecord | null>(null);
  const [resolutionNote, setResolutionNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const { db } = getFirebaseClient();
    const q = query(collection(db, "sos_alerts"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: SosAlertRecord[] = snap.docs.map((doc) => {
          const d = doc.data();
          return {
            alertId: doc.id,
            senderId: d.senderId || "",
            senderName: d.senderName || "Family Member",
            senderPhone: d.senderPhone || "",
            familyId: d.familyId || "",
            latitude: Number(d.latitude ?? 0),
            longitude: Number(d.longitude ?? 0),
            accuracy: d.accuracy ?? null,
            address: d.address || null,
            message: d.message || "Emergency SOS triggered",
            status: d.status || "ACTIVE",
            createdAt: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : null,
            resolvedAt: d.resolvedAt?.toDate ? d.resolvedAt.toDate().toISOString() : null,
            resolvedBy: d.resolvedBy || null,
            resolutionNote: d.resolutionNote || null,
          };
        });
        setAlerts(list);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, []);

  async function confirmResolve(e: React.FormEvent) {
    e.preventDefault();
    if (!resolvingAlert) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/sos/${resolvingAlert.alertId}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolutionNote: resolutionNote.trim() || undefined }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Failed to resolve alert.");
      }
      setResolvingAlert(null);
      setResolutionNote("");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to resolve SOS alert.");
    } finally {
      setSubmitting(false);
    }
  }

  const activeAlerts = alerts.filter((a) => a.status === "ACTIVE");
  const pastAlerts = alerts.filter((a) => a.status !== "ACTIVE");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Emergency Management</h1>
        <p className="text-sm text-slate-500">
          Real-time monitoring of SOS alerts with direct navigation, contact actions, and audit
          history.
        </p>
      </div>

      {/* Active Alerts */}
      <div className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-red-700">
          <Siren className="h-4 w-4" />
          Active SOS Alerts ({activeAlerts.length})
        </h2>

        {loading ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-slate-500">
              Listening for emergency alerts...
            </CardContent>
          </Card>
        ) : activeAlerts.length === 0 ? (
          <Card className="border-emerald-200 bg-emerald-50/50">
            <CardContent className="flex items-center gap-3 py-6">
              <ShieldCheck className="h-8 w-8 text-emerald-600" />
              <div>
                <div className="font-semibold text-emerald-900">All clear — No active SOS alerts</div>
                <div className="text-xs text-emerald-700">
                  Administrators and family members will receive high-priority push notifications
                  immediately if an SOS is triggered.
                </div>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {activeAlerts.map((alert) => (
              <Card
                key={alert.alertId}
                className="border-red-300 bg-red-50/60 shadow-sm ring-1 ring-red-200"
              >
                <CardContent className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="danger">
                        <Siren className="h-3 w-3 animate-pulse" />
                        ACTIVE SOS
                      </Badge>
                      <span className="text-lg font-bold text-slate-900">{alert.senderName}</span>
                      <span className="font-mono text-xs text-slate-600">{alert.senderPhone}</span>
                    </div>
                    <p className="text-sm font-medium text-red-900">{alert.message}</p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-red-600" />
                        <span className="font-mono">
                          {alert.latitude.toFixed(5)}, {alert.longitude.toFixed(5)}
                        </span>
                      </span>
                      {alert.address && <span>{alert.address}</span>}
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        Triggered {formatRelativeTime(alert.createdAt)} ({formatDateTime(alert.createdAt)})
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${alert.latitude},${alert.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Button variant="outline" size="sm">
                        <Navigation className="h-4 w-4" />
                        Navigate
                        <ExternalLink className="h-3 w-3" />
                      </Button>
                    </a>
                    {alert.senderPhone && (
                      <a href={`tel:${alert.senderPhone}`}>
                        <Button variant="outline" size="sm">
                          <Phone className="h-4 w-4" />
                          Contact
                        </Button>
                      </a>
                    )}
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => setResolvingAlert(alert)}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Mark Resolved
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* History */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
          Emergency History ({pastAlerts.length})
        </h2>
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Message</th>
                  <th className="px-4 py-3">Coordinates</th>
                  <th className="px-4 py-3">Triggered</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pastAlerts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                      No past SOS alerts recorded.
                    </td>
                  </tr>
                ) : (
                  pastAlerts.map((alert) => (
                    <tr key={alert.alertId} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{alert.senderName}</div>
                        <div className="font-mono text-xs text-slate-500">{alert.senderPhone}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <div>{alert.message}</div>
                        {alert.resolutionNote && (
                          <div className="text-xs text-slate-500 mt-0.5">
                            Note: {alert.resolutionNote}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {alert.latitude.toFixed(4)}, {alert.longitude.toFixed(4)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDateTime(alert.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={alert.status === "RESOLVED" ? "success" : "secondary"}>
                          {alert.status}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Confirm Resolution Dialog */}
      <Dialog
        open={Boolean(resolvingAlert)}
        onClose={() => setResolvingAlert(null)}
        title="Confirm SOS Resolution"
        description={
          resolvingAlert
            ? `Confirm that ${resolvingAlert.senderName} is safe before closing this emergency alert.`
            : ""
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={confirmResolve} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="res-note">Resolution Note (Optional)</Label>
            <Input
              id="res-note"
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
              placeholder="e.g. Confirmed safe by phone call"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setResolvingAlert(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              Confirm Resolved
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
