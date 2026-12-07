import { setupServer } from "msw/node";
import { handlers } from "../mock/handlers";

// Les mêmes handlers que le mode démo : un seul faux backend, déterministe (données seedées, MOCK_NOW fixe).
export const server = setupServer(...handlers);
