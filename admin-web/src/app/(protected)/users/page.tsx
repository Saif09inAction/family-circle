"use client";

import React, { useEffect, useState, useMemo } from "react";
import {
  UserPlus,
  Search,
  KeyRound,
  Pencil,
  Trash2,
  Power,
  Eye,
  MapPin,
  MapPinOff,
  RefreshCw,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Dialog } from "@/components/ui/dialog";
import { CreateUserDialog } from "@/components/create-user-dialog";
import { EditUserDialog } from "@/components/edit-user-dialog";
import { ResetPasswordDialog } from "@/components/reset-password-dialog";
import { CredentialHandoffDialog } from "@/components/credential-handoff-dialog";
import { formatRelativeTime, formatDateTime, isTimestampRecent } from "@/lib/utils";
import type { FamilyRecord, UserRecord } from "@/lib/types";

export default function UsersPage() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [families, setFamilies] = useState<FamilyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [familyFilter, setFamilyFilter] = useState("ALL");
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [viewingUser, setViewingUser] = useState<UserRecord | null>(null);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [resetUser, setResetUser] = useState<UserRecord | null>(null);
  const [handoff, setHandoff] = useState<{
    name: string;
    userId: string;
    initialPassword: string;
    familyName?: string | null;
    mode: "created" | "reset";
  } | null>(null);

  async function loadAll() {
    setLoading(true);
    setError(null);
    try {
      const [uRes, fRes] = await Promise.all([
        fetch("/api/admin/users"),
        fetch("/api/admin/families"),
      ]);
      if (!uRes.ok) throw new Error("Failed to load users.");
      const uData = await uRes.json();
      setUsers(uData.users || []);
      if (fRes.ok) {
        const fData = await fRes.json();
        setFamilies(fData.families || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load users.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const matchFamily =
        familyFilter === "ALL" ||
        (familyFilter === "UNASSIGNED" ? !u.familyId : u.familyId === familyFilter);
      if (!matchFamily) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.phoneNumber.toLowerCase().includes(q) ||
        u.userId.toLowerCase().includes(q) ||
        (u.familyName || "").toLowerCase().includes(q)
      );
    });
  }, [users, search, familyFilter]);

  async function toggleStatus(user: UserRecord) {
    const nextStatus = user.accountStatus === "DISABLED" ? "ACTIVE" : "DISABLED";
    if (!confirm(`${nextStatus === "DISABLED" ? "Deactivate" : "Activate"} account for ${user.name}?`)) {
      return;
    }
    const res = await fetch(`/api/admin/users/${user.uid}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accountStatus: nextStatus }),
    });
    if (res.ok) {
      loadAll();
    } else {
      const d = await res.json();
      alert(d.error || "Failed to update account status.");
    }
  }

  async function deleteUser(user: UserRecord) {
    if (
      !confirm(
        `Permanently delete ${user.name} (${user.userId})? This removes their login and location record.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/admin/users/${user.uid}`, { method: "DELETE" });
    if (res.ok) {
      loadAll();
    } else {
      const d = await res.json();
      alert(d.error || "Failed to delete user.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">User Management</h1>
          <p className="text-sm text-slate-500">
            Create invitation-only accounts, reset passwords, and manage family assignments.
            Passwords are never stored or displayed.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadAll} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <UserPlus className="h-4 w-4" />
            Create User
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Search & Filters */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, phone number, User ID, or family..."
              className="pl-9"
            />
          </div>
          <Select
            value={familyFilter}
            onChange={(e) => setFamilyFilter(e.target.value)}
            className="sm:w-56"
          >
            <option value="ALL">All Family Groups</option>
            <option value="UNASSIGNED">Unassigned</option>
            {families.map((f) => (
              <option key={f.familyId} value={f.familyId}>
                {f.familyName}
              </option>
            ))}
          </Select>
        </CardContent>
      </Card>

      {/* Users Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Phone / User ID</th>
                <th className="px-4 py-3">Family Group</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Location Sharing</th>
                <th className="px-4 py-3">Last Active</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                    Loading registered users...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                    No users found matching your filters.
                  </td>
                </tr>
              ) : (
                filtered.map((user) => {
                  const online = user.isOnline || isTimestampRecent(user.lastSeen, 5);
                  return (
                    <tr key={user.uid} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar src={user.profileImage} name={user.name} online={online} />
                          <div>
                            <div className="font-semibold text-slate-900">{user.name}</div>
                            <div className="text-xs text-slate-500">
                              {user.role === "SUPER_ADMIN"
                                ? "Super Admin"
                                : user.role === "FAMILY_ADMIN"
                                ? "Family Admin"
                                : "Member"}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">
                        <div>{user.phoneNumber}</div>
                        <div className="text-slate-400">ID: {user.userId}</div>
                      </td>
                      <td className="px-4 py-3">
                        {user.familyName ? (
                          <Badge variant="purple">{user.familyName}</Badge>
                        ) : (
                          <span className="text-xs text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {user.accountStatus === "ACTIVE" ? (
                          <Badge variant="success">Active</Badge>
                        ) : user.accountStatus === "PENDING_PASSWORD_CHANGE" ? (
                          <Badge variant="warning">Pending Password</Badge>
                        ) : (
                          <Badge variant="danger">Disabled</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {user.locationSharingEnabled ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <MapPin className="h-3.5 w-3.5" />
                            Enabled
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                            <MapPinOff className="h-3.5 w-3.5" />
                            Paused
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatRelativeTime(user.lastSeen)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            title="View user"
                            onClick={() => setViewingUser(user)}
                          >
                            <Eye className="h-4 w-4 text-slate-600" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Edit user"
                            onClick={() => setEditingUser(user)}
                          >
                            <Pencil className="h-4 w-4 text-slate-600" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Reset password"
                            onClick={() => setResetUser(user)}
                          >
                            <KeyRound className="h-4 w-4 text-amber-600" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title={user.accountStatus === "DISABLED" ? "Activate" : "Deactivate"}
                            onClick={() => toggleStatus(user)}
                          >
                            <Power
                              className={`h-4 w-4 ${
                                user.accountStatus === "DISABLED"
                                  ? "text-emerald-600"
                                  : "text-orange-600"
                              }`}
                            />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Delete user"
                            onClick={() => deleteUser(user)}
                          >
                            <Trash2 className="h-4 w-4 text-red-600" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* View User Details Modal */}
      <Dialog
        open={Boolean(viewingUser)}
        onClose={() => setViewingUser(null)}
        title="User Account Details"
      >
        {viewingUser && (
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <Avatar src={viewingUser.profileImage} name={viewingUser.name} size="lg" />
              <div>
                <h3 className="text-lg font-bold text-slate-900">{viewingUser.name}</h3>
                <p className="font-mono text-sm text-slate-500">{viewingUser.userId}</p>
                <div className="mt-1 flex gap-2">
                  <Badge variant="default">{viewingUser.role}</Badge>
                  <Badge
                    variant={
                      viewingUser.accountStatus === "ACTIVE"
                        ? "success"
                        : viewingUser.accountStatus === "DISABLED"
                        ? "danger"
                        : "warning"
                    }
                  >
                    {viewingUser.accountStatus}
                  </Badge>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <div>
                <div className="text-xs text-slate-500">Family Group</div>
                <div className="font-medium text-slate-900">
                  {viewingUser.familyName || "Unassigned"}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Location Sharing</div>
                <div className="font-medium text-slate-900">
                  {viewingUser.locationSharingEnabled ? "Enabled" : "Paused by user"}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Created At</div>
                <div className="font-medium text-slate-900">
                  {formatDateTime(viewingUser.createdAt)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Last Password Change</div>
                <div className="font-medium text-slate-900">
                  {formatDateTime(viewingUser.lastPasswordChangeAt)}
                </div>
              </div>
            </div>

            {viewingUser.permissionStatus && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Reported Device Permissions
                </h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {[
                    ["Foreground Location", viewingUser.permissionStatus.foregroundLocation],
                    ["Background Location", viewingUser.permissionStatus.backgroundLocation],
                    ["Precise Location", viewingUser.permissionStatus.preciseLocation],
                    ["Notifications", viewingUser.permissionStatus.notifications],
                    ["Camera", viewingUser.permissionStatus.camera],
                    ["Microphone", viewingUser.permissionStatus.microphone],
                    ["Photos & Media", viewingUser.permissionStatus.photosMedia],
                    ["Battery Unrestricted", viewingUser.permissionStatus.batteryOptimizationIgnored],
                  ].map(([label, enabled]) => (
                    <div
                      key={label as string}
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2"
                    >
                      <span className="text-slate-600">{label}</span>
                      <span
                        className={`font-semibold ${
                          enabled ? "text-emerald-600" : "text-red-600"
                        }`}
                      >
                        {enabled ? "ON" : "OFF"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Dialog>

      <CreateUserDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        families={families}
        onCreated={(info) => {
          setHandoff({ ...info, mode: "created" });
          loadAll();
        }}
      />

      <EditUserDialog
        user={editingUser}
        families={families}
        onClose={() => setEditingUser(null)}
        onUpdated={loadAll}
      />

      <ResetPasswordDialog
        user={resetUser}
        onClose={() => setResetUser(null)}
        onResetComplete={(info) => {
          setHandoff({ ...info, mode: "reset" });
          loadAll();
        }}
      />

      {handoff && (
        <CredentialHandoffDialog
          open={Boolean(handoff)}
          onClose={() => setHandoff(null)}
          name={handoff.name}
          userId={handoff.userId}
          initialPassword={handoff.initialPassword}
          familyName={handoff.familyName}
          mode={handoff.mode}
        />
      )}
    </div>
  );
}
