import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

const JWT = process.env.SUPABASE_JWT_SECRET!;
if (!JWT) console.warn("[auth] SUPABASE_JWT_SECRET is missing!");

export interface AuthedRequest extends Request {
  user?: { sub?: string; uid?: string; [k: string]: any };
}

export function requireUser(req: AuthedRequest, res: Response, next: NextFunction) {
  const auth = req.headers.authorization || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ ok: false, error: "Missing bearer token" });
  try {
    const decoded = jwt.verify(token, JWT) as any;
    req.user = decoded;
    return next();
  } catch {
    return res.status(401).json({ ok: false, error: "Invalid token" });
  }
}
