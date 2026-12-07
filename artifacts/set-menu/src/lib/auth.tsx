import { createContext, useContext, useState, useEffect, useCallback } from "react";

export interface Branch {
  id: number;
  name: string;
  nameEn?: string | null;
  kind: string;
  cityId: number;
  logoUrl?: string | null;
  approvalStatus: string;
  startDate?: string | null;
  subscriptionStatus: string;
  subscriptionEndsAt: string;
  createdAt?: string;
  rating?: string;
  ratingCount?: number;
  cityNameAr?: string;
  cityEn?: string | null;
  rejectionReason?: string | null;
  commercialRegImageUrl?: string | null;
  pendingInvoiceCount?: number;
  requiresReApproval?: boolean | null;
}

interface AuthUser {
  id: number;
  name: string;
  branches: Branch[];
}

const ACTIVE_BRANCH_KEY = "setmenu_active_branch_id";

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  loadError: boolean;
  activeBranchId: number | null;
  setActiveBranchId: (id: number) => void;
  clearActiveBranch: () => void;
  login: (email: string, password: string) => Promise<{ error?: string; code?: string }>;
  logout: () => Promise<void>;
  refetch: () => Promise<void>;
  updateBranchSubscription: (id: number, fields: Pick<Branch, "subscriptionStatus" | "subscriptionEndsAt">) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [activeBranchId, setActiveBranchIdState] = useState<number | null>(() => {
    const saved = localStorage.getItem(ACTIVE_BRANCH_KEY);
    return saved ? parseInt(saved, 10) : null;
  });

  const setActiveBranchId = useCallback((id: number) => {
    localStorage.setItem(ACTIVE_BRANCH_KEY, String(id));
    setActiveBranchIdState(id);
  }, []);

  const clearActiveBranch = useCallback(() => {
    localStorage.removeItem(ACTIVE_BRANCH_KEY);
    setActiveBranchIdState(null);
  }, []);

  const updateBranchSubscription = useCallback((id: number, fields: Pick<Branch, "subscriptionStatus" | "subscriptionEndsAt">) => {
    setUser((current) => current ? {
      ...current, branches: current.branches.map((branch) => branch.id === id ? { ...branch, ...fields } : branch),
    } : current);
  }, []);

  const fetchMe = useCallback(async () => {
    setLoadError(false);
    try {
      const res = await fetch("/api/auth/me", { credentials: "include" });
      if (res.ok) {
        const data = await res.json() as AuthUser;
        setUser(data);
        // Validate saved branch still belongs to this account
        const saved = localStorage.getItem(ACTIVE_BRANCH_KEY);
        const savedId = saved ? parseInt(saved, 10) : null;
        const hasValid = savedId !== null && data.branches.some((b) => b.id === savedId);
        if (!hasValid) {
          localStorage.removeItem(ACTIVE_BRANCH_KEY);
          setActiveBranchIdState(null);
        }
      } else if (res.status === 401 || res.status === 403) {
        setUser(null);
        setActiveBranchIdState(null);
        localStorage.removeItem(ACTIVE_BRANCH_KEY);
      } else {
        setLoadError(true);
      }
    } catch {
      // Losing the network is not evidence that the session ended.
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void fetchMe(); }, [fetchMe]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email, password }),
    });
    if (res.ok) {
      const data = await res.json() as AuthUser;
      setUser(data);
      // Always start at the main dashboard — never auto-select a branch
      localStorage.removeItem(ACTIVE_BRANCH_KEY);
      setActiveBranchIdState(null);
      return {};
    }
    const err = await res.json() as { error?: string; code?: string };
    return { error: err.error ?? "خطأ في تسجيل الدخول", code: err.code };
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    setUser(null);
    setActiveBranchIdState(null);
    localStorage.removeItem(ACTIVE_BRANCH_KEY);
  }, []);

  return (
    <AuthContext.Provider value={{
      user, loading, loadError, activeBranchId,
      setActiveBranchId, clearActiveBranch,
      login, logout, refetch: fetchMe, updateBranchSubscription,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
