import { describe, expect, it } from "vitest";
import { actionMessage, ApiError, fieldsFromBody, kindFromStatus, shouldRetry } from "./errors";

describe("classement des erreurs", () => {
  it.each([
    [401, true, "unauthorized"], [403, true, "forbidden"], [409, true, "conflict"], [422, true, "validation"],
    [404, true, "not_found"], [404, false, "unavailable"], [501, false, "unavailable"], [502, false, "unavailable"],
    [500, true, "server"], [418, true, "unknown"],
  ] as const)("%i (JSON: %s) → %s", (status, json, kind) => expect(kindFromStatus(status, json)).toBe(kind));

  it("422 FastAPI : un message par champ", () => {
    expect(fieldsFromBody({ detail: [{ loc: ["body", "justification"], msg: "Trop courte" }, { loc: ["body", "justification"], msg: "autre" }] })).toEqual({ justification: "Trop courte" });
    expect(fieldsFromBody({ detail: "texte" })).toEqual({});
  });
  it("actions : 422 liste les champs, 409 dit que l'écran est à jour, 403 reste explicite", () => {
    expect(actionMessage(new ApiError(422, "validation", { justification: "Trop courte" }), "Échec.")).toContain("Trop courte");
    expect(actionMessage(new ApiError(409, "conflict"), "Échec.", "La file est à jour.")).toContain("La file est à jour.");
    expect(actionMessage(new ApiError(403, "forbidden"), "Échec.")).toContain("non autorisée");
    expect(actionMessage(new ApiError(500, "server"), "Échec.")).not.toMatch(/500|server/);
  });
  it("relance : une seule fois, et seulement réseau / délai / 5xx", () => {
    expect(shouldRetry(0, new ApiError(0, "network"))).toBe(true);
    expect(shouldRetry(0, new ApiError(500, "server"))).toBe(true);
    expect(shouldRetry(1, new ApiError(0, "network"))).toBe(false);
    for (const [s, k] of [[401, "unauthorized"], [403, "forbidden"], [404, "not_found"], [409, "conflict"]] as const) expect(shouldRetry(0, new ApiError(s, k))).toBe(false);
  });
});
