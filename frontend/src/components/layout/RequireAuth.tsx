import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../app/auth";

// Toute route sauf /login passe par ici. Le deep-link demandé est conservé pour après la connexion.
export function RequireAuth() {
  const { user } = useAuth();
  const { pathname, search } = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: pathname + search }} />;
  return <Outlet />;
}
