import { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { DecodedIdToken } from 'firebase-admin/auth';
import { getOrCreateUser, recordAuditLog } from '../db/repository.ts';

export interface AuthUserRecord {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  role: string;
  plan: string;
  aiRequestsUsed: number;
  jobsProcessed: number;
  storageBytesUsed: number;
  teamName: string | null;
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  userRecord?: AuthUserRecord;
}

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  const configured = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  // Owner email from workspace context plus optional ADMIN_EMAILS env
  return normalized === 'aquinanil79@gmail.com' || configured.includes(normalized);
}

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.split('Bearer ')[1];
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    req.userRecord = await getOrCreateUser(
      decoded.uid,
      decoded.email || `${decoded.uid}@users.pdfnova.local`,
      decoded.name || '',
      isAdminEmail(decoded.email) ? 'admin' : undefined
    );
  } catch {
    // Optional auth leaves anonymous session if token is invalid/expired
  }
  next();
};

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    req.userRecord = await getOrCreateUser(
      decoded.uid,
      decoded.email || `${decoded.uid}@users.pdfnova.local`,
      decoded.name || '',
      isAdminEmail(decoded.email) ? 'admin' : undefined
    );
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    await recordAuditLog('security', 'auth_token_invalid', '', 'Rejected invalid or expired bearer token').catch(() => {});
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.user || !req.userRecord) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.userRecord.role !== 'admin' && !isAdminEmail(req.user.email)) {
    await recordAuditLog(
      'security',
      'admin_access_denied',
      req.user.uid,
      `Unauthorized admin access attempt by ${req.user.email || req.user.uid}`
    ).catch(() => {});
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  next();
};
