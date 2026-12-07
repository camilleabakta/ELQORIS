import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { TopNav } from "./TopNav";

export function AppShell() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]); // referme le menu mobile après navigation

  return (
    <div className="min-h-screen lg:flex">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:m-2 focus:rounded-md focus:bg-brand focus:px-3 focus:py-2 focus:text-on-brand">
        Aller au contenu
      </a>
      <Sidebar open={open} id="menu-principal" />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopNav menuOpen={open} menuId="menu-principal" onMenu={() => setOpen((o) => !o)} />
        <main id="contenu" className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
