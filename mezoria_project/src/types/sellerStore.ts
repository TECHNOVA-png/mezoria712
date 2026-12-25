/**
 * Seller-store tenancy contracts. These are domain shapes and pure helpers,
 * not persistence or authorization. Supabase RLS/RPC checks remain mandatory.
 */
import type { StoreMemberRole, StoreStatus } from './sellerAccess';

export type StoreId = string & { readonly __brand: 'StoreId' };
export type UserId = string & { readonly __brand: 'UserId' };

export type StoreRecord = {
  id: StoreId;
  ownerUserId: UserId;
  slug: string;
  name: string;
  status: StoreStatus;
  createdAt: string;
  updatedAt: string;
};

export type StoreMembershipRecord = {
  storeId: StoreId;
  userId: UserId;
  role: StoreMemberRole;
  active: boolean;
  joinedAt: string | null;
};

export type StoreInvitationStatus = 'pending' | 'accepted' | 'revoked' | 'expired';

export type StoreInvitationRecord = {
  id: string;
  storeId: StoreId;
  email: string;
  role: Exclude<StoreMemberRole, 'owner'>;
  tokenHash: string;
  status: StoreInvitationStatus;
  expiresAt: string;
  createdAt: string;
  createdBy: UserId;
};

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])?$/;
const RESERVED_SLUGS = new Set([
  'admin', 'api', 'app', 'auth', 'checkout', 'dashboard', 'help',
  'login', 'logout', 'seller-studio', 'shop', 'support', 'themes',
  'website-builder',
]);

/** Canonicalize user input before checking or reserving a slug. */
export function normalizeStoreSlug(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
}

/** Client-side UX validation only; the database must enforce uniqueness atomically. */
export function isValidStoreSlug(input: string): boolean {
  const slug = normalizeStoreSlug(input);
  return slug === input && SLUG_PATTERN.test(slug) && !RESERVED_SLUGS.has(slug);
}

export function canTransitionStoreStatus(from: StoreStatus, to: StoreStatus): boolean {
  const allowed: Record<StoreStatus, readonly StoreStatus[]> = {
    draft: ['in_review', 'archived'],
    in_review: ['draft', 'published', 'suspended', 'archived'],
    published: ['suspended', 'archived'],
    suspended: ['in_review', 'archived'],
    archived: [],
  };
  return allowed[from].includes(to);
}

/** Expiry is evaluated against an injected clock to keep tests deterministic. */
export function isInvitationUsable(
  invitation: Pick<StoreInvitationRecord, 'status' | 'expiresAt' | 'tokenHash'>,
  now: Date,
): boolean {
  if (invitation.status !== 'pending' || !invitation.tokenHash.trim()) return false;
  const expiry = Date.parse(invitation.expiresAt);
  return Number.isFinite(expiry) && expiry > now.getTime();
}
