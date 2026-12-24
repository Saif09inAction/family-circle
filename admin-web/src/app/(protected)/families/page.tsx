"use client";

import React, { useEffect, useState } from "react";
import {
  Home,
  Plus,
  Pencil,
  Trash2,
  UserPlus,
  UserMinus,
  Shield,
  ShieldOff,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Dialog } from "@/components/ui/dialog";
import { formatRelativeTime, isTimestampRecent } from "@/lib/utils";
import type { FamilyRecord, UserRecord } from "@/lib/types";

export default function FamiliesPage() {
  const [families, setFamilies] = useState<FamilyRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);

  const [editingFamily, setEditingFamily] = useState<FamilyRecord | null>(null);
  const [editName, setEditName] = useState("");

  const [managingFamily, setManagingFamily] = useState<FamilyRecord | null>(null);
  const [selectedUserId, setSelectedUserId] = useState("");

  async function loadAll() {
    setLoading(true);
    setError(null);
    try {
      const [fRes, uRes] = await Promise.all([
        fetch("/api/admin/families"),
        fetch("/api/admin/users"),
      ]);
      if (!fRes.ok) throw new Error("Failed to load family groups.");
      const fData = await fRes.json();
      setFamilies(fData.families || []);
      if (uRes.ok) {
        const uData = await uRes.json();
        setUsers(uData.users || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load families.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/families", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ familyName: newName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create family group.");
      setNewName("");
      setCreateOpen(false);
      loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to create family.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRename(e: React.FormEvent) {
    e.preventDefault();
    if (!editingFamily) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/families/${editingFamily.familyId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ familyName: editName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to rename family.");
      setEditingFamily(null);
      loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to rename family.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(family: FamilyRecord) {
    if (!confirm(`Delete family group "${family.familyName}"?`)) return;
    const res = await fetch(`/api/admin/families/${family.familyId}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || "Unable to delete family group.");
      return;
    }
    loadAll();
  }

  async function handleMemberAction(
    familyId: string,
    uid: string,
    action: "ADD" | "REMOVE" | "PROMOTE_ADMIN" | "DEMOTE_ADMIN"
  ) {
    const res = await fetch(`/api/admin/families/${familyId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uid, action }),
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || "Failed to update membership.");
      return;
    }
    setSelectedUserId("");
    await loadAll();
  }

  const activeManaging = managingFamily
    ? families.find((f) => f.familyId === managingFamily.familyId) || managingFamily
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Family Groups</h1>
          <p className="text-sm text-slate-500">
            Organize members into isolated private circles for live map tracking and family chat.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadAll} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Create Family Group
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading family groups...</div>
      ) : families.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <Home className="h-10 w-10 text-slate-300 mb-3" />
            <h3 className="text-base font-semibold text-slate-900">No family groups yet</h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              Create your first family group (e.g. Salmani Family) before assigning members.
            </p>
            <Button className="mt-4" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Create Family Group
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {families.map((family) => {
            const members = users.filter((u) => family.memberIds.includes(u.uid));
            const onlineCount = members.filter(
              (m) => m.isOnline || isTimestampRecent(m.lastSeen, 5)
            ).length;

            return (
              <Card key={family.familyId} className="flex flex-col">
                <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-lg">
                      <Home className="h-4 w-4 text-teal-700" />
                      {family.familyName}
                    </CardTitle>
                    <CardDescription className="mt-1">
                      {members.length} member{members.length === 1 ? "" : "s"} · {onlineCount} online
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        setEditingFamily(family);
                        setEditName(family.familyName);
                      }}
                    >
                      <Pencil className="h-4 w-4 text-slate-500" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(family)}>
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="flex flex-1 flex-col justify-between gap-4">
                  <div className="space-y-2">
                    {members.length === 0 ? (
                      <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
                        No members assigned yet.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {members.slice(0, 5).map((m) => (
                          <div key={m.uid} className="flex items-center justify-between text-sm">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Avatar
                                src={m.profileImage}
                                name={m.name}
                                size="sm"
                                online={m.isOnline || isTimestampRecent(m.lastSeen, 5)}
                              />
                              <div className="min-w-0">
                                <div className="truncate font-medium text-slate-900">{m.name}</div>
                                <div className="text-[11px] text-slate-400">
                                  Active {formatRelativeTime(m.lastSeen)}
                                </div>
                              </div>
                            </div>
                            {family.adminIds.includes(m.uid) && (
                              <Badge variant="default">Admin</Badge>
                            )}
                          </div>
                        ))}
                        {members.length > 5 && (
                          <div className="text-xs text-slate-500">
                            +{members.length - 5} more members
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                    <div className="text-xs text-slate-500">
                      {family.messageCount} messages logged
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setManagingFamily(family)}
                    >
                      Manage Members
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Family Dialog */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Family Group"
        description="Members inside a family group can share live locations, SOS alerts, and private chat."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="fam-name">Family Name</Label>
            <Input
              id="fam-name"
              required
              minLength={2}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Salmani Family"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Group
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Rename Family Dialog */}
      <Dialog
        open={Boolean(editingFamily)}
        onClose={() => setEditingFamily(null)}
        title="Edit Family Name"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRename} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="edit-fam-name">Family Name</Label>
            <Input
              id="edit-fam-name"
              required
              minLength={2}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEditingFamily(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Name
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Manage Members Dialog */}
      <Dialog
        open={Boolean(activeManaging)}
        onClose={() => setManagingFamily(null)}
        title={activeManaging ? `Members · ${activeManaging.familyName}` : "Members"}
        description="Add or remove users and designate family administrators."
        maxWidth="max-w-lg"
      >
        {activeManaging && (
          <div className="space-y-5">
            <div className="flex gap-2">
              <Select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="flex-1"
              >
                <option value="">Select user to add...</option>
                {users
                  .filter(
                    (u) => u.role !== "SUPER_ADMIN" && !activeManaging.memberIds.includes(u.uid)
                  )
                  .map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.name} ({u.phoneNumber}){u.familyName ? ` — in ${u.familyName}` : ""}
                    </option>
                  ))}
              </Select>
              <Button
                disabled={!selectedUserId}
                onClick={() =>
                  handleMemberAction(activeManaging.familyId, selectedUserId, "ADD")
                }
              >
                <UserPlus className="h-4 w-4" />
                Add
              </Button>
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {users.filter((u) => activeManaging.memberIds.includes(u.uid)).length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">
                  No members in this group yet.
                </div>
              ) : (
                users
                  .filter((u) => activeManaging.memberIds.includes(u.uid))
                  .map((m) => {
                    const isFamAdmin = activeManaging.adminIds.includes(m.uid);
                    return (
                      <div key={m.uid} className="flex items-center justify-between gap-2 p-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar src={m.profileImage} name={m.name} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate font-medium text-slate-900">{m.name}</span>
                              {isFamAdmin && <Badge variant="default">Family Admin</Badge>}
                            </div>
                            <div className="font-mono text-xs text-slate-500">{m.phoneNumber}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            title={isFamAdmin ? "Remove admin role" : "Promote to family admin"}
                            onClick={() =>
                              handleMemberAction(
                                activeManaging.familyId,
                                m.uid,
                                isFamAdmin ? "DEMOTE_ADMIN" : "PROMOTE_ADMIN"
                              )
                            }
                          >
                            {isFamAdmin ? (
                              <ShieldOff className="h-4 w-4 text-amber-600" />
                            ) : (
                              <Shield className="h-4 w-4 text-teal-700" />
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Remove from family"
                            onClick={() =>
                              handleMemberAction(activeManaging.familyId, m.uid, "REMOVE")
                            }
                          >
                            <UserMinus className="h-4 w-4 text-red-600" />
                          </Button>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
