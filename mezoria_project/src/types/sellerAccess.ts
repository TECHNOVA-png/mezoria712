/**
 * Proposed seller-tenant authorization vocabulary.
 *
 * This is a frontend/domain contract only. It does not grant access and must
 * never replace Supabase RLS or server-side checks.
 */
export type StoreStatus = 'draft' | 'in_review' | 'published' | 'suspended' | 'archived';
export type StoreMemberRole = 'owner' | 'manager' | 'catalog_editor' | 'designer' | 'analyst' | 'support_readonly';

export type StoreCapability =
  | 'store.read'
  | 'store.update'
  | 'store.publish'
  | 'members.read'
  | 'members.invite'
  | 'members.revoke'
  | 'catalog.read'
  | 'catalog.write'
  | 'theme.read'
  | 'theme.apply'
  | 'orders.read'
  | 'orders.fulfil'
  | 'customers.read'
  | 'analytics.read'
  | 'billing.read'
  | 'billing.manage'
  | 'payouts.read'
  | 'payouts.request'
  | 'domain.manage';

const ROLE_CAPABILITIES: Record<StoreMemberRole, readonly StoreCapability[]> = {
  owner: [
    'store.read', 'store.update', 'store.publish',
    'members.read', 'members.invite', 'members.revoke',
    'catalog.read', 'catalog.write', 'theme.read', 'theme.apply',
    'orders.read', 'orders.fulfil', 'customers.read', 'analytics.read',
    'billing.read', 'billing.manage', 'payouts.read', 'payouts.request',
    'domain.manage',
  ],
  manager: [
    'store.read', 'store.update', 'store.publish',
    'members.read', 'members.invite',
    'catalog.read', 'catalog.write', 'theme.read', 'theme.apply',
    'orders.read', 'orders.fulfil', 'customers.read', 'analytics.read',
    'billing.read', 'payouts.read',
  ],
  catalog_editor: ['store.read', 'catalog.read', 'catalog.write', 'theme.read'],
  designer: ['store.read', 'theme.read', 'theme.apply'],
  analyst: ['store.read', 'catalog.read', 'orders.read', 'analytics.read'],
  support_readonly: ['store.read', 'orders.read'],
};

const ACTIVE_STORE_STATUSES: readonly StoreStatus[] = ['draft', 'in_review', 'published'];

/**
 * Fail-closed UI/domain helper. Call only after the server has independently
 * verified the authenticated user's active membership in this exact store.
 */
export function hasStoreCapability(
  role: StoreMemberRole | null | undefined,
  capability: StoreCapability,
  storeStatus: StoreStatus,
  membershipActive: boolean,
): boolean {
  if (!role || !membershipActive || !ACTIVE_STORE_STATUSES.includes(storeStatus)) return false;
  return ROLE_CAPABILITIES[role]?.includes(capability) ?? false;
}

/** Return a copy so consumers cannot mutate the canonical role map. */
export function getStoreRoleCapabilities(role: StoreMemberRole): StoreCapability[] {
  return [...ROLE_CAPABILITIES[role]];
}
