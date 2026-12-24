"use client";

import React, { useState } from "react";
import { RefreshCw, Loader2, Eye, EyeOff, AlertCircle } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { generateStrongPassword } from "@/lib/utils";
import type { UserRecord } from "@/lib/types";

interface ResetPasswordDialogProps {
  user: UserRecord | null;
  onClose: () => void;
  onResetComplete: (handoff: { name: string; userId: string; initialPassword: string }) => void;
}

export function ResetPasswordDialog({ user, onClose, onResetComplete }: ResetPasswordDialogProps) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [requireChange, setRequireChange] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleGenerate() {
    const pw = generateStrongPassword(12);
    setNewPassword(pw);
    setConfirmPassword(pw);
    setShowPassword(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setError(null);

    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/users/${user.uid}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newPassword,
          requireChangeOnNextLogin: requireChange,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reset password.");

      const handoff = {
        name: user.name,
        userId: user.userId,
        initialPassword: newPassword,
      };
      setNewPassword("");
      setConfirmPassword("");
      onClose();
      onResetComplete(handoff);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reset password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={Boolean(user)}
      onClose={() => {
        setNewPassword("");
        setConfirmPassword("");
        setError(null);
        onClose();
      }}
      title="Reset User Password"
      description={
        user ? `Assign a temporary password for ${user.name} (${user.userId}). Existing sessions will be revoked.` : ""
      }
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="rp-pw">New Password</Label>
            <button
              type="button"
              onClick={handleGenerate}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              Generate Strong
            </button>
          </div>
          <div className="relative">
            <Input
              id="rp-pw"
              type={showPassword ? "text" : "password"}
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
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
          <Label htmlFor="rp-pw2">Confirm New Password</Label>
          <Input
            id="rp-pw2"
            type={showPassword ? "text" : "password"}
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={requireChange}
            onChange={(e) => setRequireChange(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-teal-700"
          />
          Require user to change password on next login
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Reset Password
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
