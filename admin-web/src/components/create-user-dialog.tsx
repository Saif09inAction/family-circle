"use client";

import React, { useState } from "react";
import { Eye, EyeOff, RefreshCw, Loader2, AlertCircle } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { tryNormalizePhoneE164 } from "@/lib/phone";
import { generateStrongPassword } from "@/lib/utils";
import type { FamilyRecord } from "@/lib/types";

interface CreateUserDialogProps {
  open: boolean;
  onClose: () => void;
  families: FamilyRecord[];
  onCreated: (handoff: {
    name: string;
    userId: string;
    initialPassword: string;
    familyName: string | null;
  }) => void;
}

export function CreateUserDialog({ open, onClose, families, onCreated }: CreateUserDialogProps) {
  const [name, setName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [familyId, setFamilyId] = useState(families[0]?.familyId || "");
  const [profileImage, setProfileImage] = useState("");
  const [role, setRole] = useState<"MEMBER" | "FAMILY_ADMIN">("MEMBER");
  const [accountStatus, setAccountStatus] = useState<"ACTIVE" | "DISABLED">("ACTIVE");
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generatedUserId = phoneNumber.trim() ? tryNormalizePhoneE164(phoneNumber) : "";

  function resetForm() {
    setName("");
    setPhoneNumber("");
    setPassword("");
    setConfirmPassword("");
    setProfileImage("");
    setRole("MEMBER");
    setAccountStatus("ACTIVE");
    setMustChangePassword(false);
    setError(null);
  }

  function handleGenerate() {
    const pw = generateStrongPassword(12);
    setPassword(pw);
    setConfirmPassword(pw);
    setShowPassword(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Initial password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Initial password and confirm password do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phoneNumber: phoneNumber.trim(),
          password,
          familyId: familyId || null,
          role,
          accountStatus,
          mustChangePassword,
          profileImage: profileImage.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create user account.");
      }

      const handoff = {
        name: data.user.name,
        userId: data.user.userId,
        initialPassword: password,
        familyName: data.user.familyName || null,
      };

      resetForm();
      onClose();
      onCreated(handoff);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create user account.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => {
        resetForm();
        onClose();
      }}
      title="Create Family Member Account"
      description="Create an invitation-only account. The normalized phone number automatically becomes the User ID."
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="cu-name">Full Name *</Label>
            <Input
              id="cu-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Mohammed Salmani"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cu-phone">Phone Number *</Label>
            <Input
              id="cu-phone"
              required
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="9876543210 (country code optional)"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cu-userid">Generated User ID</Label>
            <Input
              id="cu-userid"
              readOnly
              disabled
              value={generatedUserId}
              placeholder="Auto-generated from phone"
              className="font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="cu-pw">Initial Password *</Label>
              <button
                type="button"
                onClick={handleGenerate}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                Generate
              </button>
            </div>
            <div className="relative">
              <Input
                id="cu-pw"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 characters"
                className="pr-9"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cu-pw2">Confirm Password *</Label>
            <Input
              id="cu-pw2"
              type={showPassword ? "text" : "password"}
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cu-family">Assign Family Group</Label>
            <Select
              id="cu-family"
              value={familyId}
              onChange={(e) => setFamilyId(e.target.value)}
            >
              <option value="">No family assigned</option>
              {families.map((f) => (
                <option key={f.familyId} value={f.familyId}>
                  {f.familyName}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cu-role">Member Role</Label>
            <Select
              id="cu-role"
              value={role}
              onChange={(e) => setRole(e.target.value as "MEMBER" | "FAMILY_ADMIN")}
            >
              <option value="MEMBER">Family Member</option>
              <option value="FAMILY_ADMIN">Family Admin</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cu-status">Account Status</Label>
            <Select
              id="cu-status"
              value={accountStatus}
              onChange={(e) => setAccountStatus(e.target.value as "ACTIVE" | "DISABLED")}
            >
              <option value="ACTIVE">Active (Ready to login)</option>
              <option value="DISABLED">Disabled</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cu-photo">Profile Picture URL (Optional)</Label>
            <Input
              id="cu-photo"
              type="url"
              value={profileImage}
              onChange={(e) => setProfileImage(e.target.value)}
              placeholder="https://..."
            />
          </div>
        </div>

        <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={mustChangePassword}
            onChange={(e) => setMustChangePassword(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
          />
          <span>
            <span className="font-medium text-slate-900">Require password change on first login</span>
            <span className="block text-xs text-slate-500">
              Recommended for newly created accounts so only the user knows their final password.
            </span>
          </span>
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              resetForm();
              onClose();
            }}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Create Account
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
