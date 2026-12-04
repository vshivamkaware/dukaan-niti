import type { Firestore } from 'firebase-admin/firestore';
import type {
  BusinessMember,
  BusinessRole,
  PlatformRole,
  PlatformRoleRecord,
} from '@dukaan-niti/domain';
import { DomainHttpError } from './errors.js';

export interface AuthActor {
  uid: string;
  email?: string;
  phoneE164?: string;
  displayName?: string;
}

export interface CallableAuthContext {
  uid: string;
  token?: {
    email?: string;
    phone_number?: string;
    name?: string;
  };
}

export function requireAuthActor(auth: CallableAuthContext | undefined | null): AuthActor {
  if (!auth || !auth.uid) {
    throw new DomainHttpError('unauthenticated', 'Authentication is required');
  }
  return {
    uid: auth.uid,
    email: typeof auth.token?.email === 'string' ? auth.token.email.toLowerCase() : undefined,
    phoneE164: typeof auth.token?.phone_number === 'string' ? auth.token.phone_number : undefined,
    displayName: typeof auth.token?.name === 'string' ? auth.token.name : undefined,
  };
}

export async function requireBusinessMember(
  db: Firestore,
  businessId: string,
  uid: string,
  allowedRoles?: readonly BusinessRole[],
): Promise<BusinessMember> {
  const memberSnap = await db.doc(`businesses/${businessId}/members/${uid}`).get();
  if (!memberSnap.exists) {
    throw new DomainHttpError('permission-denied', 'Active business membership required');
  }
  const member = memberSnap.data() as BusinessMember;
  if (member.status !== 'active') {
    throw new DomainHttpError('permission-denied', 'Business membership is not active');
  }
  if (allowedRoles && !allowedRoles.includes(member.role)) {
    throw new DomainHttpError('permission-denied', 'Insufficient role permissions for this action');
  }
  return member;
}

export async function requirePlatformRole(
  db: Firestore,
  uid: string,
  allowedRoles?: readonly PlatformRole[],
): Promise<PlatformRoleRecord> {
  const roleSnap = await db.doc(`platformRoles/${uid}`).get();
  if (!roleSnap.exists) {
    throw new DomainHttpError('permission-denied', 'Platform operator authorization required');
  }
  const record = roleSnap.data() as PlatformRoleRecord;
  if (record.status !== 'active') {
    throw new DomainHttpError('permission-denied', 'Platform operator role is not active');
  }
  if (allowedRoles && !allowedRoles.includes(record.role)) {
    throw new DomainHttpError('permission-denied', 'Insufficient platform operator permissions');
  }
  return record;
}
