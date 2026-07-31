export enum Permission {
  // User Management
  USERS_READ = 'users:read',
  USERS_WRITE = 'users:write',
  USERS_DELETE = 'users:delete',

  // Wallet & Transactions
  WALLET_READ = 'wallet:read',
  TRANSACTIONS_CREATE = 'transactions:create',
  TRANSACTIONS_READ = 'transactions:read',
  BULK_TRANSFER = 'bulk_transfer:execute',

  // Analytics & Statements
  ANALYTICS_VIEW = 'analytics:view',
  STATEMENTS_GENERATE = 'statements:generate',

  // Fraud & Security
  FRAUD_VIEW = 'fraud:view',
  FRAUD_MANAGE = 'fraud:manage',

  // Admin System Operations
  ADMIN_ACCESS = 'admin:access',
  ADMIN_ALL = 'admin:all',
}

/**
 * Mapping of user roles to default permissions.
 */
export const ROLE_PERMISSIONS_MAP: Record<string, Permission[]> = {
  admin: [
    Permission.USERS_READ,
    Permission.USERS_WRITE,
    Permission.USERS_DELETE,
    Permission.WALLET_READ,
    Permission.TRANSACTIONS_CREATE,
    Permission.TRANSACTIONS_READ,
    Permission.BULK_TRANSFER,
    Permission.ANALYTICS_VIEW,
    Permission.STATEMENTS_GENERATE,
    Permission.FRAUD_VIEW,
    Permission.FRAUD_MANAGE,
    Permission.ADMIN_ACCESS,
    Permission.ADMIN_ALL,
  ],
  user: [
    Permission.USERS_READ,
    Permission.WALLET_READ,
    Permission.TRANSACTIONS_CREATE,
    Permission.TRANSACTIONS_READ,
    Permission.BULK_TRANSFER,
    Permission.ANALYTICS_VIEW,
    Permission.STATEMENTS_GENERATE,
  ],
  agent: [
    Permission.USERS_READ,
    Permission.WALLET_READ,
    Permission.TRANSACTIONS_CREATE,
    Permission.TRANSACTIONS_READ,
    Permission.ANALYTICS_VIEW,
  ],
};
