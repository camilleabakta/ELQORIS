import { Link } from "react-router-dom";
import { errorCopy } from "../../api/errors";
import { Button } from "./Button";

type Props = {
  error: unknown;
  /** « les incidents », « l'incident INC-… » : sert aux titres */
  what: string;
  onRetry?: () => void;
  /** lien de repli quand réessayer n'a pas de sens (404, 403) */
  back?: { to: string; label: string };
  className?: string;
};

// Une seule présentation d'erreur de chargement pour tous les écrans.
export function ErrorState({ error, what, onRetry, back, className = "" }: Props) {
  const c = errorCopy(error, what);
  return (
    <div role="alert" className={`rounded-lg border border-line bg-panel p-8 text-center ${className}`}>
      <p className="font-medium">{c.title}</p>
      <p className="mx-auto mt-1 max-w-[46ch] text-sm text-fg-2">{c.detail}</p>
      {c.retryable && onRetry ? (
        <Button variant="primary" className="mt-4" onClick={onRetry}>Réessayer</Button>
      ) : back ? (
        <Link to={back.to} className="mt-4 inline-flex min-h-9 items-center rounded-md bg-brand px-3 text-sm font-semibold text-on-brand">{back.label}</Link>
      ) : null}
    </div>
  );
}
