import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router-dom";
import type { User } from "../api/generated/model";
import { routes } from "../app/router";
import { makeQueryClient, Providers } from "../app/providers";

export const USERS = {
  admin: { token: "mock-jwt-admin", user: { username: "admin", display_name: "Karim Haddad", role: "admin" } as User },
  analyste: { token: "mock-jwt-analyste", user: { username: "analyste", display_name: "Sarah Martin", role: "analyst" } as User },
};

export function signInAs(who: keyof typeof USERS) {
  localStorage.setItem("elq_token", USERS[who].token);
  localStorage.setItem("elq_user", JSON.stringify(USERS[who].user));
}

/** L'application complète (vraies routes) sur une URL donnée ; `as` = session déjà ouverte. */
export function renderApp(path: string, as?: keyof typeof USERS) {
  if (as) signInAs(as);
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const client = makeQueryClient();
  return { router, client, user: userEvent.setup(), ...render(<Providers client={client}><RouterProvider router={router} /></Providers>) };
}

/** Un composant isolé (liens et hooks de routeur disponibles). */
export function renderUi(ui: ReactElement, path = "/") {
  return { user: userEvent.setup(), ...render(<Providers client={makeQueryClient()}><MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter></Providers>) };
}
