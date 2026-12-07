import { ReportDocument, type ReportData } from "./ReportDocument";

// Export HTML autonome : le MÊME composant rendu en HTML statique, avec tokens.css et report.css embarqués.
// Le logo est un SVG inline. Les polices ne sont pas embarquées : le fichier retombe sur les polices du système.
export async function downloadReportHtml(data: ReportData) {
  const [{ renderToStaticMarkup }, tokens, css] = await Promise.all([
    import("react-dom/server"),
    import("../../styles/tokens.css?inline"),
    import("./report.css?inline"),
  ]);
  const body = renderToStaticMarkup(<ReportDocument {...data} />);
  const html = `<!doctype html>
<html lang="fr" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Rapport ${data.incident.id} - ELQORIS</title>
<style>${tokens.default}
body{margin:0;background:var(--bg);font-family:var(--font-body)}
.report-sheet{max-width:210mm;margin:24px auto}
${css.default}</style>
</head>
<body>
<main class="report-sheet">${body}</main>
</body>
</html>
`;
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `rapport-${data.incident.id}.html` });
  a.click();
  URL.revokeObjectURL(url);
}
