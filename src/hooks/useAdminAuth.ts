import { useCallback, useEffect, useState } from 'react';

export type UserRole = 'admin' | 'staff';

export interface AdminUser {
  username: string;
  role: UserRole;
  displayName?: string;
}

export interface StaffAccount {
  id: string;
  username: string;
  displayName: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthStatusState {
  configured: boolean;
  envManaged: boolean;
  usernameHint: string;
  staffCount: number;
  authenticated: boolean;
  rememberMe: boolean;
  admin: AdminUser | null;
}

export interface AuthActionResult {
  ok: boolean;
  error?: string;
}

const AUTH_JSON_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'AmarDokan',
};

export function useAdminAuth() {
  const [loading, setLoading] = useState(true);
  const [staffList, setStaffList] = useState<StaffAccount[]>([]);
  const [status, setStatus] = useState<AuthStatusState>({
    configured: true,
    envManaged: false,
    usernameHint: 'admin',
    staffCount: 0,
    authenticated: false,
    rememberMe: true,
    admin: null,
  });

  const refreshStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status', {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new Error('Status check failed');
      }
      const data = (await res.json()) as AuthStatusState;
      setStatus(data);
    } catch {
      setStatus((prev) => ({
        ...prev,
        authenticated: false,
        admin: null,
      }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const fetchStaffAccounts = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/staff', {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) {
        setStaffList([]);
        return;
      }
      const data = (await res.json()) as { staff?: StaffAccount[] };
      setStaffList(Array.isArray(data.staff) ? data.staff : []);
    } catch {
      setStaffList([]);
    }
  }, []);

  const setupAdmin = useCallback(
    async (username: string, password: string, rememberMe = true): Promise<AuthActionResult> => {
      try {
        const res = await fetch('/api/auth/setup', {
          method: 'POST',
          credentials: 'include',
          headers: AUTH_JSON_HEADERS,
          body: JSON.stringify({ username, password, rememberMe }),
        });
        const data = (await res.json()) as {
          authenticated?: boolean;
          rememberMe?: boolean;
          admin?: AdminUser;
          error?: string;
        };
        if (!res.ok || !data.authenticated || !data.admin) {
          return { ok: false, error: data.error || 'Setup failed' };
        }
        setStatus((prev) => ({
          ...prev,
          configured: true,
          envManaged: false,
          usernameHint: data.admin!.username,
          authenticated: true,
          rememberMe: Boolean(data.rememberMe ?? rememberMe),
          admin: data.admin!,
        }));
        return { ok: true };
      } catch {
        return { ok: false, error: 'Unable to reach server' };
      }
    },
    []
  );

  const login = useCallback(
    async (
      username: string,
      password: string,
      rememberMe = true,
      loginAs: UserRole = 'admin'
    ): Promise<AuthActionResult> => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          credentials: 'include',
          headers: AUTH_JSON_HEADERS,
          body: JSON.stringify({ username, password, rememberMe, loginAs }),
        });
        const data = (await res.json()) as {
          authenticated?: boolean;
          rememberMe?: boolean;
          admin?: AdminUser;
          error?: string;
        };
        if (!res.ok || !data.authenticated || !data.admin) {
          return { ok: false, error: data.error || 'Invalid credentials' };
        }
        setStatus((prev) => ({
          ...prev,
          configured: true,
          usernameHint:
            data.admin!.role === 'admin' ? data.admin!.username : prev.usernameHint,
          authenticated: true,
          rememberMe: Boolean(data.rememberMe ?? rememberMe),
          admin: data.admin!,
        }));
        return { ok: true };
      } catch {
        return { ok: false, error: 'Unable to reach server' };
      }
    },
    []
  );

  const changePassword = useCallback(
    async (
      currentPassword: string,
      newPassword: string,
      newUsername?: string
    ): Promise<AuthActionResult> => {
      try {
        const res = await fetch('/api/auth/change-password', {
          method: 'POST',
          credentials: 'include',
          headers: AUTH_JSON_HEADERS,
          body: JSON.stringify({ currentPassword, newPassword, newUsername }),
        });
        const data = (await res.json()) as {
          authenticated?: boolean;
          rememberMe?: boolean;
          admin?: AdminUser;
          error?: string;
        };
        if (!res.ok || !data.authenticated || !data.admin) {
          return { ok: false, error: data.error || 'Failed to update password' };
        }
        setStatus((prev) => ({
          ...prev,
          usernameHint: data.admin!.username,
          rememberMe: Boolean(data.rememberMe ?? prev.rememberMe),
          admin: data.admin!,
        }));
        return { ok: true };
      } catch {
        return { ok: false, error: 'Unable to reach server' };
      }
    },
    []
  );

  const createStaffAccount = useCallback(
    async (displayName: string, username: string, password: string): Promise<AuthActionResult> => {
      try {
        const res = await fetch('/api/auth/staff', {
          method: 'POST',
          credentials: 'include',
          headers: AUTH_JSON_HEADERS,
          body: JSON.stringify({ displayName, username, password }),
        });
        const data = (await res.json()) as { staff?: StaffAccount; error?: string };
        if (!res.ok || !data.staff) {
          return { ok: false, error: data.error || 'Failed to create staff account' };
        }
        setStaffList((prev) => [data.staff!, ...prev]);
        setStatus((prev) => ({ ...prev, staffCount: prev.staffCount + 1 }));
        return { ok: true };
      } catch {
        return { ok: false, error: 'Unable to reach server' };
      }
    },
    []
  );

  const resetStaffPassword = useCallback(
    async (id: string, password: string): Promise<AuthActionResult> => {
      try {
        const res = await fetch(`/api/auth/staff/${encodeURIComponent(id)}/reset-password`, {
          method: 'POST',
          credentials: 'include',
          headers: AUTH_JSON_HEADERS,
          body: JSON.stringify({ password }),
        });
        const data = (await res.json()) as { staff?: StaffAccount; error?: string };
        if (!res.ok || !data.staff) {
          return { ok: false, error: data.error || 'Failed to reset password' };
        }
        setStaffList((prev) => prev.map((s) => (s.id === id ? data.staff! : s)));
        return { ok: true };
      } catch {
        return { ok: false, error: 'Unable to reach server' };
      }
    },
    []
  );

  const toggleStaffActive = useCallback(async (id: string): Promise<AuthActionResult> => {
    try {
      const res = await fetch(`/api/auth/staff/${encodeURIComponent(id)}/toggle`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'AmarDokan' },
      });
      const data = (await res.json()) as { staff?: StaffAccount; error?: string };
      if (!res.ok || !data.staff) {
        return { ok: false, error: data.error || 'Failed to update staff status' };
      }
      setStaffList((prev) => {
        const next = prev.map((s) => (s.id === id ? data.staff! : s));
        setStatus((st) => ({ ...st, staffCount: next.filter((x) => x.active).length }));
        return next;
      });
      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to reach server' };
    }
  }, []);

  const deleteStaffAccount = useCallback(async (id: string): Promise<AuthActionResult> => {
    try {
      const res = await fetch(`/api/auth/staff/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'X-Requested-With': 'AmarDokan' },
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        return { ok: false, error: data.error || 'Failed to delete staff account' };
      }
      setStaffList((prev) => {
        const next = prev.filter((s) => s.id !== id);
        setStatus((st) => ({ ...st, staffCount: next.filter((x) => x.active).length }));
        return next;
      });
      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to reach server' };
    }
  }, []);

  const logout = useCallback(async () => {
    setStaffList([]);
    setStatus((prev) => ({
      ...prev,
      authenticated: false,
      admin: null,
    }));
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'AmarDokan' },
      });
    } catch {
      // Ignore network errors on logout after clearing local session state
    }
  }, []);

  return {
    loading,
    configured: status.configured,
    envManaged: status.envManaged,
    usernameHint: status.usernameHint,
    staffCount: status.staffCount,
    authenticated: status.authenticated,
    rememberMe: status.rememberMe,
    admin: status.admin,
    role: status.admin?.role || ('admin' as UserRole),
    staffList,
    setupAdmin,
    login,
    changePassword,
    fetchStaffAccounts,
    createStaffAccount,
    resetStaffPassword,
    toggleStaffActive,
    deleteStaffAccount,
    logout,
  };
}
