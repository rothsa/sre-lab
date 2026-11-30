// `_headers` does not apply to Pages Functions, so the Functions under /api/ get the same
// security headers here. Kept per directory rather than at functions/_middleware.js on purpose:
// a root middleware makes the generated _routes.json "/*", which would run a Function in front
// of every static page.
import { securityHeadersMiddleware } from "../../worker/src/security-headers.js";

export const onRequest = securityHeadersMiddleware;
