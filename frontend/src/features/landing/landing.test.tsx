import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderApp } from "../../test/render";

describe("landing publique", () => {
  it("accessible sans session : un seul h1, CTA vers /login, repères sémantiques", () => {
    renderApp("/");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
    for (const l of screen.getAllByRole("link", { name: /Accéder à la plateforme|Demander une démo|Voir une démo/ })) expect(l).toHaveAttribute("href", "/login");
    expect(document.title).toContain("ELQORIS");
  });
  it("déjà connecté : les CTA mènent à la vue par défaut", () => {
    renderApp("/", "analyste");
    for (const l of screen.getAllByRole("link", { name: /Accéder à la plateforme|Demander une démo|Voir une démo/ })) expect(l).toHaveAttribute("href", "/incidents");
  });
});
