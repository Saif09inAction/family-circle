"use client";

import React, { useEffect, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import {
  MapPin,
  MapPinOff,
  Battery,
  Navigation,
  Clock,
  ExternalLink,
  AlertTriangle,
  Wifi,
} from "lucide-react";
import { getFirebaseClient } from "@/lib/firebase-client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { formatRelativeTime, formatDateTime, isTimestampRecent } from "@/lib/utils";
import type { LocationRecord, UserRecord } from "@/lib/types";

interface CombinedMember {
  user: UserRecord;
  location: LocationRecord | null;
}

export default function LiveMapPage() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [locations, setLocations] = useState<Record<string, LocationRecord>>({});
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const mapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim().replace(/^["']|["']$/g, "");
  const hasMapsKey = Boolean(mapsApiKey && mapsApiKey !== "your_google_maps_js_api_key");

  useEffect(() => {
    fetch("/api/admin/users")
      .then((r) => r.json())
      .then((d) => setUsers((d.users || []).filter((u: UserRecord) => u.role !== "SUPER_ADMIN")))
      .finally(() => setLoading(false));

    const { db } = getFirebaseClient();
    const unsub = onSnapshot(
      collection(db, "locations"),
      (snap) => {
        const next: Record<string, LocationRecord> = {};
        snap.docs.forEach((doc) => {
          const d = doc.data();
          next[doc.id] = {
            userId: doc.id,
            displayUserId: d.displayUserId || doc.id,
            familyId: d.familyId || null,
            latitude: d.latitude,
            longitude: d.longitude,
            accuracy: d.accuracy ?? null,
            batteryPercentage: d.batteryPercentage ?? null,
            address: d.address || null,
            sharingEnabled: Boolean(d.sharingEnabled),
            isEmergency: Boolean(d.isEmergency),
            updatedAt: d.updatedAt?.toDate ? d.updatedAt.toDate().toISOString() : null,
          };
        });
        setLocations(next);
      },
      () => undefined
    );
    return () => unsub();
  }, []);

  const combined: CombinedMember[] = users.map((u) => ({
    user: u,
    location: locations[u.uid] || null,
  }));

  const selected = combined.find((c) => c.user.uid === selectedUid) || null;

  function getStatus(item: CombinedMember): "LIVE" | "PAUSED" | "STALE" | "NO_DATA" {
    if (!item.user.locationSharingEnabled || (item.location && !item.location.sharingEnabled)) {
      return "PAUSED";
    }
    if (!item.location) return "NO_DATA";
    if (isTimestampRecent(item.location.updatedAt, 5)) return "LIVE";
    return "STALE";
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Live Location Monitoring
        </h1>
        <p className="text-sm text-slate-500">
          Real-time safety overview. Respects user location-sharing controls — paused or stale
          locations are never presented as live.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Member List Panel */}
        <Card className="lg:col-span-1 max-h-[680px] flex flex-col overflow-hidden">
          <div className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-900">
            Family Members ({combined.length})
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {loading ? (
              <div className="p-6 text-center text-sm text-slate-500">Loading locations...</div>
            ) : combined.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">No members registered yet.</div>
            ) : (
              combined.map((item) => {
                const status = getStatus(item);
                const online = item.user.isOnline || isTimestampRecent(item.user.lastSeen, 5);
                return (
                  <button
                    key={item.user.uid}
                    type="button"
                    onClick={() => setSelectedUid(item.user.uid)}
                    className={`w-full text-left p-3.5 transition-colors hover:bg-slate-50 cursor-pointer ${
                      selectedUid === item.user.uid ? "bg-teal-50/70" : ""
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <Avatar src={item.user.profileImage} name={item.user.name} online={online} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-sm text-slate-900">
                            {item.user.name}
                          </span>
                          {status === "LIVE" ? (
                            <Badge variant="success">Live</Badge>
                          ) : status === "PAUSED" ? (
                            <Badge variant="secondary">Paused</Badge>
                          ) : status === "STALE" ? (
                            <Badge variant="warning">Last Known</Badge>
                          ) : (
                            <Badge variant="secondary">No Data</Badge>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {item.user.familyName || "Unassigned"}
                        </div>
                        <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {item.location ? formatRelativeTime(item.location.updatedAt) : "Never"}
                          </span>
                          {item.location?.batteryPercentage != null && (
                            <span className="inline-flex items-center gap-1">
                              <Battery className="h-3 w-3" />
                              {item.location.batteryPercentage}%
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Map Display Panel */}
        <Card className="lg:col-span-2 overflow-hidden flex flex-col min-h-[540px]">
          {hasMapsKey && selected?.location ? (
            <div className="relative flex-1 min-h-[420px]">
              <iframe
                title="Live Member Map"
                className="h-full w-full min-h-[420px] border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                src={`https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(
                  mapsApiKey!
                )}&q=${selected.location.latitude},${selected.location.longitude}&zoom=15`}
              />
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-teal-50/40 p-8 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 mb-4">
                {selected && getStatus(selected) === "PAUSED" ? (
                  <MapPinOff className="h-8 w-8 text-slate-400" />
                ) : (
                  <MapPin className="h-8 w-8 text-teal-700" />
                )}
              </div>
              <h3 className="text-lg font-semibold text-slate-900">
                {selected ? selected.user.name : "Select a family member"}
              </h3>
              <p className="mt-1 max-w-md text-sm text-slate-500">
                {!hasMapsKey
                  ? "Add NEXT_PUBLIC_GOOGLE_MAPS_API_KEY in admin-web/.env.local to embed the interactive Google Map. Live Firestore coordinate updates remain active below."
                  : selected?.location
                  ? `Showing coordinates ${selected.location.latitude.toFixed(5)}, ${selected.location.longitude.toFixed(5)}`
                  : "No GPS coordinates have been shared by this user yet."}
              </p>

              {/* Coordinate pins overview */}
              <div className="mt-6 grid w-full max-w-lg grid-cols-1 gap-2 sm:grid-cols-2">
                {combined
                  .filter((c) => c.location)
                  .slice(0, 6)
                  .map((c) => {
                    const st = getStatus(c);
                    return (
                      <button
                        key={c.user.uid}
                        type="button"
                        onClick={() => setSelectedUid(c.user.uid)}
                        className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs shadow-xs hover:border-teal-400 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-slate-900">
                            {c.user.name}
                          </div>
                          <div className="font-mono text-[10px] text-slate-500">
                            {c.location!.latitude.toFixed(4)}, {c.location!.longitude.toFixed(4)}
                          </div>
                        </div>
                        <span
                          className={`ml-2 h-2.5 w-2.5 shrink-0 rounded-full ${
                            st === "LIVE"
                              ? "bg-emerald-500"
                              : st === "STALE"
                              ? "bg-amber-400"
                              : "bg-slate-300"
                          }`}
                        />
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Selected Member Detail Bar */}
          {selected && (
            <CardContent className="border-t border-slate-200 bg-white p-4">
              {getStatus(selected) === "PAUSED" && (
                <div className="mb-3 flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  Location sharing is currently paused by this user. Showing last known location
                  only (never treated as live).
                </div>
              )}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{selected.user.name}</span>
                    <span className="font-mono text-xs text-slate-500">
                      {selected.user.phoneNumber}
                    </span>
                    <Badge variant={selected.user.isOnline ? "success" : "secondary"}>
                      <Wifi className="h-3 w-3" />
                      {selected.user.isOnline ? "Online" : "Offline"}
                    </Badge>
                  </div>
                  {selected.location ? (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span>
                        Coords:{" "}
                        <strong className="font-mono">
                          {selected.location.latitude.toFixed(5)},{" "}
                          {selected.location.longitude.toFixed(5)}
                        </strong>
                      </span>
                      {selected.location.address && <span>{selected.location.address}</span>}
                      <span>Updated: {formatDateTime(selected.location.updatedAt)}</span>
                      {selected.location.batteryPercentage != null && (
                        <span>Battery: {selected.location.batteryPercentage}%</span>
                      )}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500">
                      No location recorded for this user.
                    </div>
                  )}
                </div>

                {selected.location && (
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${selected.location.latitude},${selected.location.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Button size="sm">
                      <Navigation className="h-4 w-4" />
                      Open in Maps
                      <ExternalLink className="h-3 w-3" />
                    </Button>
                  </a>
                )}
              </div>
            </CardContent>
          )}
        </Card>
      </div>
    </div>
  );
}
