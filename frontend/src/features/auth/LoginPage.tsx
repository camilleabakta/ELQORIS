import { motion } from "framer-motion";
import { useId, useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { actionMessage, errorKind } from "../../api/errors";
import { useLogin } from "../../api/generated/auth/auth";
import { USE_MOCK } from "../../api/mutator";
import { useAuth } from "../../app/auth";
import { Link } from "react-router-dom";
import { Logo } from "../../components/layout/Logo";
import { Button } from "../../components/ui/Button";
import { dur, easeOut } from "../../lib/motion";
import { HeroObject } from "../landing/HeroObject";
import { Slash } from "../landing/parts";

// Redirection interne seulement : un chemin absolu local, jamais une URL externe.
const safeTarget = (from: unknown) => (typeof from === "string" && /^\/(?!\/)/.test(from) && !from.startsWith("/login") ? from : "/incidents");

const inputCls = "h-11 w-full border border-line bg-panel px-3 text-fg placeholder:text-fg-2 hover:border-fg-2 aria-[invalid=true]:border-fg";

export default function LoginPage() {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();
  const target = safeTarget((useLocation().state as { from?: string } | null)?.from);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const errId = useId();
  const login = useLogin();

  if (user) return <Navigate to={target} replace />;

  const error = login.isError
    ? errorKind(login.error) === "unauthorized"
      ? "Identifiant ou mot de passe incorrect. Vérifiez votre saisie, puis réessayez."
      : actionMessage(login.error, "La connexion a échoué.")
    : undefined;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    login.mutate(
      { data: { username: username.trim(), password } },
      { onSuccess: (res) => { signIn(res.data); navigate(target, { replace: true }); } },
    );
  };

  return (
    <div data-theme="dark" className="lp-root grid min-h-screen bg-bg text-fg lg:grid-cols-[1.15fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-line p-12 lg:flex">
        <div aria-hidden className="grid-bg pointer-events-none absolute inset-0" />
        <Link to="/" aria-label="ELQORIS, accueil" className="relative w-fit"><Logo lockup /></Link>
        <HeroObject className="pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[85%] -translate-x-1/2 -translate-y-[45%]" />
        <div className="relative">
          <p aria-hidden className="font-display text-[clamp(2rem,3.6vw,3.25rem)] font-light uppercase leading-[1.05]"><span className="lp-dim block">De l'alerte<Slash /></span><span className="block">À la réponse<Slash /></span></p>
          <p className="lp-2 mt-5 max-w-sm leading-relaxed">Détection, analyse et réponse aux incidents de sécurité, Cloud et on-premise.</p>
        </div>
      </section>

      <main className="flex items-center justify-center px-6 py-12">
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: dur.slow, ease: easeOut }}
          className="w-full max-w-sm"
        >
          <Link to="/" aria-label="ELQORIS, accueil" className="mb-8 block w-fit lg:hidden"><Logo /></Link>
          <h1 className="font-display text-4xl font-light uppercase leading-none">Connexion</h1>
          <p className="mt-2 lp-2 text-sm">Accédez à la plateforme avec votre compte.</p>

          <form onSubmit={submit} className="mt-8 flex flex-col gap-5" noValidate>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="username" className="text-sm font-medium">Identifiant</label>
              <input
                id="username" name="username" autoComplete="username" autoFocus required
                value={username} onChange={(e) => setUsername(e.target.value)}
                aria-invalid={login.isError || undefined} aria-describedby={error ? errId : undefined}
                className={inputCls}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="password" className="text-sm font-medium">Mot de passe</label>
              <input
                id="password" name="password" type="password" autoComplete="current-password" required
                value={password} onChange={(e) => setPassword(e.target.value)}
                aria-invalid={login.isError || undefined} aria-describedby={error ? errId : undefined}
                className={inputCls}
              />
            </div>

            {error && <p id={errId} role="alert" className="border-l-4 border-accent bg-panel px-3 py-2 text-sm">{error}</p>}

            <Button type="submit" variant="primary" className="min-h-11 w-full !rounded-none font-display uppercase tracking-[0.08em]" disabled={login.isPending || !username || !password}>
              {login.isPending ? "Connexion en cours…" : "Se connecter"}
            </Button>
          </form>

          {USE_MOCK && (
            <div className="mt-8 border-t border-line pt-4 text-xs text-fg-2">
              <p className="font-medium text-fg">Comptes de démonstration</p>
              <p className="mt-1.5">Administrateur : <span className="font-mono">admin</span> / <span className="font-mono">admin-demo</span></p>
              <p className="mt-0.5">Analyste : <span className="font-mono">analyste</span> / <span className="font-mono">analyste-demo</span></p>
            </div>
          )}
        </motion.div>
      </main>
    </div>
  );
}
