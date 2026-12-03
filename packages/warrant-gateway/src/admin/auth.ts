/** Server-side authorization boundary for every administrative endpoint. */
import { createHash, timingSafeEqual } from "node:crypto";
import { Request, Response, NextFunction } from "express";

export function requireAdminCredential(req: Request, res: Response, next: NextFunction): void {
  const token = process.env.WARRANT_ADMIN_TOKEN;
  if (!token || token.length < 32) {
    if (process.env.NODE_ENV !== "production" && process.env.WARRANT_DEMO_ADMIN_MODE === "1") {
      next();
      return;
    }
    res.status(503).json({ error: "Admin API is not configured" });
    return;
  }

  const header = req.header("authorization") || "";
  const supplied = header.startsWith("Bearer ") ? header.slice(7) : "";
  const expectedHash = createHash("sha256").update(token).digest();
  const suppliedHash = createHash("sha256").update(supplied).digest();
  if (!supplied || !timingSafeEqual(expectedHash, suppliedHash)) {
    res.status(401).json({ error: "Admin authentication required" });
    return;
  }
  next();
}
