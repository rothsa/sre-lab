// Same security headers as `_headers` for the Functions under /private/ (see
// functions/api/_middleware.js for why this is not one root middleware).
import { securityHeadersMiddleware } from "../../worker/src/security-headers.js";

export const onRequest = securityHeadersMiddleware;
