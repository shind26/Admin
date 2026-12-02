/** Existing customer role labels, including accounts updated during mobile handover. */
export const TENANT_ACCOUNT_ROLES = ["KhachThue", "Đại diện hợp đồng", "Thành viên ở cùng"] as const;

export function isTenantAccountRole(role: string | null | undefined): boolean {
  return TENANT_ACCOUNT_ROLES.some(value => value === role);
}
