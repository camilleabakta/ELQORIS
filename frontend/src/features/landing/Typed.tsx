import { useEffect, useState } from "react";

/** Mots tapés puis effacés en boucle (effet « machine à écrire »). Mouvement réduit : liste statique. */
export function Typed({ words, reduce }: { words: string[]; reduce: boolean }) {
  const [text, setText] = useState("");
  const [i, setI] = useState(0);
  const [erasing, setErasing] = useState(false);

  useEffect(() => {
    if (reduce) return;
    const w = words[i % words.length];
    let t: ReturnType<typeof setTimeout>;
    if (!erasing && text === w) t = setTimeout(() => setErasing(true), 1100);
    else if (erasing && text === "") { setErasing(false); setI((n) => n + 1); }
    else t = setTimeout(() => setText(erasing ? w.slice(0, text.length - 1) : w.slice(0, text.length + 1)), erasing ? 40 : 75);
    return () => clearTimeout(t);
  }, [text, erasing, i, words, reduce]);

  if (reduce) return <span>{words.join(" / ")}</span>;
  return (
    <>
      <span className="sr-only">{words.join(", ")}</span>
      <span aria-hidden>{text}<span className="text-accent"> /</span></span>
    </>
  );
}
