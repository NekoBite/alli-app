export const ADMIN_ROLES = ['super', 'admin', 'readonly'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export type Permission =
  | 'view'
  | 'edit_profile'
  | 'send_signin'
  | 'change_rates'
  | 'manage_accounts'
  | 'adjust_balances'
  // From the live back office (ALLIAPP-Current, services/staff.js):
  | 'view_finance' //        dashboard, commissions, settings history
  | 'manage_members' //      suspend and restore members
  | 'process_withdrawals' // approve and reject withdrawals
  | 'edit_commission' //     membership price, duration, run credits, ALLI RUN commission levels, extra runs
  | 'edit_settings' //       maintenance, invite-only sign-up, withdrawal rules
  | 'view_wallet' //         payout wallet, withdrawal queue, deposits, treasury
  | 'view_audit' //          audit log export
  | 'treasury'; //           request or cancel a treasury change

/** Human labels, for the back office's staff page. */
export const PERMISSION_LABELS: Record<Permission, string> = {
  view: 'View members and the back office',
  edit_profile: 'Rename members',
  send_signin: 'Send a member a sign-in code',
  change_rates: 'Change Garden / Market / Card rates and the Gold unlock',
  manage_accounts: 'Create accounts and manage staff',
  adjust_balances: 'Adjust stars, run credits and USDT balances',
  view_finance: 'View finance, commissions and reports',
  manage_members: 'Suspend and restore members',
  process_withdrawals: 'Approve and reject withdrawals',
  edit_commission: 'Edit membership price and ALLI RUN commission levels',
  edit_settings: 'Edit system settings (maintenance, sign-up, withdrawal rules)',
  view_wallet: 'View the payout wallet and treasury',
  view_audit: 'Export the audit log',
  treasury: 'Change the treasury address',
};

/**
 * Who may do what. Anything not listed is refused: a new permission is reachable by nobody until
 * someone adds it here on purpose.
 */
export const ROLE_PERMISSIONS: Record<AdminRole, readonly Permission[]> = {
  readonly: ['view'],
  admin: ['view', 'edit_profile', 'send_signin'],
  super: Object.keys(PERMISSION_LABELS) as Permission[],
};

/**
 * What a super admin may additionally grant an `admin`, one by one, as the live back office does.
 * Staff management, balance adjustments and the treasury stay super-only.
 */
export const GRANTABLE: readonly Permission[] = [
  'change_rates', 'view_finance', 'manage_members', 'process_withdrawals', 'edit_commission', 'edit_settings', 'view_wallet', 'view_audit',
];

/** A role's permissions plus an admin's individual grants. Grants never apply to readonly or to nobody. */
export function permissionsOf(role: AdminRole | null | undefined, grants: unknown = []): Permission[] {
  if (!role) return [];
  const base = [...ROLE_PERMISSIONS[role]];
  if (role !== 'admin' || !Array.isArray(grants)) return base;
  for (const g of grants) if (GRANTABLE.includes(g as Permission) && !base.includes(g as Permission)) base.push(g as Permission);
  return base;
}

export function can(role: AdminRole | null | undefined, permission: Permission, grants: unknown = []): boolean {
  return permissionsOf(role, grants).includes(permission);
}
