import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getCurrentUser, logout } from "../api/generated/auth/auth";
import type { LoginResponse, User, UserRole } from "../api/generated/model";
import { AUTH_MODE, TOKEN_KEY, UNAUTHORIZED_EVENT } from "../api/mutator";

const USER_KEY = "elq_user";

type Auth = {
  user: User | null;
  /** Rôle exposé pour le gating RBAC (F5 : qui approuve). Le contrôle réel reste côté backend. */
  role: UserRole | null;
  signIn: (res: LoginResponse) => void;
  signOut: () => void;
};

const AuthContext = createContext<Auth | null>(null);

function readUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw && (AUTH_MODE === "cookie" || localStorage.getItem(TOKEN_KEY)) ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [user, setUser] = useState<User | null>(readUser);

  const signOut = useCallback(() => {
    if (AUTH_MODE === "cookie") logout().catch(() => {}); // seul le serveur peut effacer un cookie httpOnly
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setUser(null);
    qc.clear(); // aucune donnée de la session précédente ne survit
  }, [qc]);

  const signIn = useCallback((res: LoginResponse) => {
    if (AUTH_MODE === "bearer") localStorage.setItem(TOKEN_KEY, res.access_token); // cookie : le jeton httpOnly n'est jamais lisible par le JS
    localStorage.setItem(USER_KEY, JSON.stringify(res.user));
    setUser(res.user);
  }, []);

  // JWT refusé (expiré, révoqué) sur n'importe quel appel : session fermée
  useEffect(() => {
    window.addEventListener(UNAUTHORIZED_EVENT, signOut);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, signOut);
  }, [signOut]);

  // au rechargement, on réaffiche vite l'utilisateur stocké puis on rafraîchit son rôle depuis l'API
  useEffect(() => {
    if (AUTH_MODE === "bearer" && !localStorage.getItem(TOKEN_KEY)) return;
    getCurrentUser()
      .then((r) => {
        localStorage.setItem(USER_KEY, JSON.stringify(r.data));
        setUser(r.data);
      })
      .catch(() => {}); // un 401 est géré par l'événement ci-dessus
  }, []);

  const value = useMemo(() => ({ user, role: user?.role ?? null, signIn, signOut }), [user, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé dans <AuthProvider>");
  return ctx;
}
