import type { UserRole } from "../api/generated/model";

export const roleLabel: Record<UserRole, string> = { admin: "Administrateur", analyst: "Analyste" };

/** Affichage seulement : le contrôle réel de qui peut décider est côté backend (l'API peut répondre 403). */
export const canDecideApprovals = (role: UserRole | null) => role === "admin";
export const canManagePolicies = (role: UserRole | null) => role === "admin";
