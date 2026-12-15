import { createBrowserRouter, type RouteObject } from "react-router-dom";
import { AppShell } from "../components/layout/AppShell";
import { PageTransition } from "./PageTransition";
import { RouteError } from "./RouteError";
import { RequireAuth } from "../components/layout/RequireAuth";
import ComingSoon from "../features/ComingSoon";
import ApprovalsPage from "../features/approvals/ApprovalsPage";
import LoginPage from "../features/auth/LoginPage";
import LegalPage from "../features/legal/LegalPage";
import LandingPage from "../features/landing/LandingPage";
import IncidentsPage from "../features/incidents/IncidentsPage";
import IncidentDetailPage from "../features/incidents/detail/IncidentDetailPage";
import PoliciesPage from "../features/policies/PoliciesPage";

export const routes: RouteObject[] = [{ element: <PageTransition />, children: [
  { path: "/", element: <LandingPage />, errorElement: <RouteError /> },
  { path: "/mentions-legales", element: <LegalPage />, errorElement: <RouteError /> },
  { path: "/login", element: <LoginPage />, errorElement: <RouteError /> },
  {
    element: <RequireAuth />,
    errorElement: <RouteError />,
    children: [
      { path: "incidents/:id/report", lazy: async () => ({ Component: (await import("../features/report/ReportPage")).default }) },
      {
        element: <AppShell />,
        children: [
          { path: "incidents", element: <IncidentsPage /> },
          { path: "incidents/:id", element: <IncidentDetailPage /> },
          { path: "approvals", element: <ApprovalsPage /> },
          { path: "policies", element: <PoliciesPage /> },
          // chargé à la demande : Recharts pèse ~450 kB et ne sert qu'ici
          { path: "dashboard", lazy: async () => ({ Component: (await import("../features/dashboard/DashboardPage")).default }) },
          { path: "*", element: <ComingSoon title="Page introuvable" step="—" /> },
        ],
      },
    ],
  },
] }];

export const router = createBrowserRouter(routes);
