"use client";

import React, { useState, useEffect } from "react";
import { Loader2, AlertCircle } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import type { FamilyRecord, UserRecord } from "@/lib/types";

interface EditUserDialogProps {
  user: UserRecord | null;
  families: FamilyRecord[];
  onClose: () => void;
  onUpdated: () => void;
}

export function EditUserDialog({ user, families, onClose, onUpdated }: EditUserDialogProps) {
  const [name, setName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [familyId, setFamilyId] = useState("");
  const [role, setRole] = useState<"MEMBER" | "FAMILY_ADMIN" | "SUPER_ADMIN">("MEMBER");
  const [phoneVisibleToFamily, setPhoneVisibleToFamily] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setPhoneNumber(user.phoneNumber);
      setFamilyId(user.familyId || "");
      setRole(user.role);
      setPhoneVisibleToFamily(user.phoneVisibleToFamily);
      setError(null);
    }
  }, [user]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch(`/api/admin/users/${user.uid}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phoneNumber: phoneNumber.trim(),
          familyId: familyId || null,
          role,
          phoneVisibleToFamily,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update user.");
      onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update user.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={Boolean(user)}
      onClose={onClose}
      title="Edit User Account"
      description="Only administrators can change registered phone numbers (User IDs) and family group assignments."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="eu-name">Full Name</Label>
          <Input id="eu-name" required value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="eu-phone">Registered Phone Number / User ID (E.164)</Label>
          <Input
            id="eu-phone"
            required
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
            className="font-mono"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="eu-family">Family Group</Label>
            <Select id="eu-family" value={familyId} onChange={(e) => setFamilyId(e.target.value)}>
              <option value="">Unassigned</option>
              {families.map((f) => (
                <option key={f.familyId} value={f.familyId}>
                  {f.familyName}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="eu-role">Role</Label>
            <Select
              id="eu-role"
              value={role}
              onChange={(e) =>
                setRole(e.target.value as "MEMBER" | "FAMILY_ADMIN" | "SUPER_ADMIN")
              }
            >
              <option value="MEMBER">Member</option>
              <option value="FAMILY_ADMIN">Family Admin</option>
              <option value="SUPER_ADMIN">Super Admin</option>
            </Select>
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={phoneVisibleToFamily}
            onChange={(e) => setPhoneVisibleToFamily(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-teal-700"
          />
          Allow family members to view this user&apos;s phone number on map details
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Save Changes
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
