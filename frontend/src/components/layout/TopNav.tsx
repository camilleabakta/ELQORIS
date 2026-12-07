import { useAuth } from "../../app/auth";
import { useTheme } from "../../lib/theme";
import { roleLabel } from "../../lib/roles";
import { Button } from "../ui/Button";
import { LogoutIcon, MenuIcon, MoonIcon, SunIcon } from "../ui/icons";
import { Logo } from "./Logo";

const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

export function TopNav({ menuOpen, menuId, onMenu }: { menuOpen: boolean; menuId: string; onMenu: () => void }) {
  const { theme, toggle } = useTheme();
  const { user, signOut } = useAuth();
  return (
    <header className="flex h-14 items-center justify-between gap-3 border-b border-line bg-panel px-4 sm:px-6">
      <div className="flex items-center gap-3">
        <Button className="lg:hidden" aria-label="Menu" aria-expanded={menuOpen} aria-controls={menuId} onClick={onMenu}>
          <MenuIcon />
        </Button>
        <span className="lg:hidden"><Logo /></span>
      </div>
      <div className="flex items-center gap-3">
        <Button onClick={toggle} aria-label={theme === "dark" ? "Passer au thème clair" : "Passer au thème sombre"}>
          {theme === "dark" ? <SunIcon /> : <MoonIcon />}
        </Button>
        {user && (
          <div className="flex items-center gap-2 text-sm">
            <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full border border-line font-mono text-xs">{initials(user.display_name)}</span>
            <span className="hidden sm:block">
              <span className="block leading-tight">{user.display_name}</span>
              <span className="block text-xs leading-tight text-fg-2">{roleLabel[user.role]}</span>
            </span>
          </div>
        )}
        <Button onClick={signOut} aria-label="Se déconnecter">
          <LogoutIcon />
          <span className="hidden sm:inline">Se déconnecter</span>
        </Button>
      </div>
    </header>
  );
}
