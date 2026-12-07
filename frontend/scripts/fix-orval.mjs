// orval 7.x (httpClient "fetch") passe `signal` à la place de `{ signal }` dans les queryFn : on corrige après génération.
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
for (const f of walk("src/api/generated").filter((f) => f.endsWith(".ts"))) {
  const src = readFileSync(f, "utf8");
  const out = src.replace(/(\(\{ signal \}\) => \w+\([^\n]*?), signal\)/g, "$1, { signal })");
  if (out !== src) writeFileSync(f, out);
}
