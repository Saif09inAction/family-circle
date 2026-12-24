"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { onAuthStateChanged, signOut as firebaseSignOut, User } from "firebase/auth";
import { getFirebaseClient } from "@/lib/firebase-client";

interface AdminUser {
  uid: string;
  email: string | null;
  name: string;
  role: string;
}

interface AuthContextValue {
  firebaseUser: User | null;
  admin: AdminUser | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshAdmin: (user: User) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshAdmin = useCallback(async (user: User): Promise<boolean> => {
    try {
      const tokenResult = await user.getIdTokenResult(true);
      const role = tokenResult.claims.role as string | undefined;
      if (role !== "SUPER_ADMIN") {
        setAdmin(null);
        return false;
      }
      setAdmin({
        uid: user.uid,
        email: user.email,
        name: user.displayName || user.email || "Administrator",
        role,
      });
      return true;
    } catch {
      setAdmin(null);
      return false;
    }
  }, []);

  useEffect(() => {
    const { auth } = getFirebaseClient();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await refreshAdmin(user);
      } else {
        setAdmin(null);
      }
      setLoading(false);
    });
    return () => unsub();
  }, [refreshAdmin]);

  const signOut = useCallback(async () => {
    const { auth } = getFirebaseClient();
    await fetch("/api/auth/session", { method: "DELETE" }).catch(() => undefined);
    await firebaseSignOut(auth);
    setAdmin(null);
    setFirebaseUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ firebaseUser, admin, loading, signOut, refreshAdmin }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
