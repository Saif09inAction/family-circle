"use client";

import React, { useState } from "react";
import { Copy, Check, ShieldAlert, KeyRound } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface CredentialHandoffDialogProps {
  open: boolean;
  onClose: () => void;
  name: string;
  userId: string;
  initialPassword: string;
  familyName?: string | null;
  mode: "created" | "reset";
}

export function CredentialHandoffDialog({
  open,
  onClose,
  name,
  userId,
  initialPassword,
  familyName,
  mode,
}: CredentialHandoffDialogProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  async function copy(label: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 2000);
  }

  const shareText = [
    `FamilyCircle Login Credentials`,
    `Name: ${name}`,
    familyName ? `Family Group: ${familyName}` : null,
    `User ID (Phone): ${userId}`,
    `${mode === "created" ? "Initial" : "Temporary"} Password: ${initialPassword}`,
    ``,
    `Please sign in on the FamilyCircle Android app and change your password immediately.`,
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={mode === "created" ? "Account Created Successfully" : "Password Reset Complete"}
      description="Share these credentials securely with the user. For security, this password will not be shown again."
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
          <span>
            This is a <strong>one-time view</strong>. Once you close this window, the password is
            cleared from memory and cannot be retrieved from the database.
          </span>
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-slate-500">Full Name</div>
              <div className="text-sm font-semibold text-slate-900">{name}</div>
            </div>
            {familyName && (
              <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-medium text-teal-800">
                {familyName}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-500">User ID (Phone Number)</div>
              <div className="font-mono text-sm font-semibold text-slate-900">{userId}</div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => copy("userId", userId)}
            >
              {copiedField === "userId" ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Copy
            </Button>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-xs font-medium text-slate-500">
                <KeyRound className="h-3 w-3" />
                {mode === "created" ? "Initial Password" : "New Temporary Password"}
              </div>
              <div className="font-mono text-sm font-semibold text-slate-900 break-all">
                {initialPassword}
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => copy("password", initialPassword)}
            >
              {copiedField === "password" ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Copy
            </Button>
          </div>
        </div>

        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => copy("all", shareText)}
          >
            {copiedField === "all" ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" />
                Copied All
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copy Secure Summary
              </>
            )}
          </Button>
          <Button type="button" className="flex-1" onClick={onClose}>
            Done & Clear
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
