/**
 * Redis cache key factories and TTL constants.
 * All cache keys use a structured namespace: `ghanapay:{scope}:{id}`
 */

export const REDIS_CLIENT = 'REDIS_CLIENT';

export const CACHE_TTL = {
  /** Wallet balance & limits — invalidated on every transaction */
  WALLET: 60,
  /** Per-user analytics summary — refreshed every 5 minutes */
  ANALYTICS_SUMMARY: 300,
  /** Spending trends / category breakdown — heavy queries, 10-min TTL */
  ANALYTICS_TRENDS: 600,
  /** Admin-level analytics — 2-minute TTL */
  ANALYTICS_ADMIN: 120,
  /** Unread notification count — 30s TTL, invalidated on new notification */
  NOTIFICATION_COUNT: 30,
  /** Last 10 transactions per user for fraud checks — 60s TTL */
  FRAUD_RECENT_TXS: 60,
  /** Fraud risk score per user — 60s TTL */
  FRAUD_SCORE: 60,
  /** OTP code in Redis (mirrors DB) — 10 min */
  OTP: 600,
  /** User profile — 5 min */
  USER_PROFILE: 300,
} as const;

export const CACHE_KEYS = {
  wallet: (userId: string) => `ghanapay:wallet:${userId}`,
  analyticsSummary: (userId: string) => `ghanapay:analytics:summary:${userId}`,
  analyticsTrends: (userId: string, period: string) => `ghanapay:analytics:trends:${userId}:${period}`,
  analyticsCategory: (userId: string, period: string) => `ghanapay:analytics:category:${userId}:${period}`,
  analyticsAdmin: (scope: string) => `ghanapay:analytics:admin:${scope}`,
  notificationCount: (userId: string) => `ghanapay:notifications:count:${userId}`,
  fraudRecentTxs: (userId: string) => `ghanapay:fraud:recent-txs:${userId}`,
  fraudScore: (userId: string) => `ghanapay:fraud:score:${userId}`,
  otp: (phone: string) => `ghanapay:otp:${phone}`,
  userProfile: (userId: string) => `ghanapay:user:profile:${userId}`,
} as const;

/** Queue names — single source of truth */
export const QUEUE_NAMES = {
  NOTIFICATION: 'notification-queue',
  MAIL: 'mail-queue',
  TRANSACTION: 'transaction-queue',
  ANALYTICS: 'analytics-queue',
} as const;

/** RabbitMQ event patterns */
export const EVENT_PATTERNS = {
  TRANSACTION_COMPLETED: 'transaction.completed',
  FRAUD_ALERT: 'fraud.alert',
  USER_REGISTERED: 'user.registered',
  BULK_BATCH_PROCESSED: 'bulk.batch.processed',
} as const;

/** RabbitMQ queue/exchange names */
export const RABBITMQ_QUEUES = {
  TRANSACTION_EVENTS: 'ghanapay.transaction.events',
  FRAUD_EVENTS: 'ghanapay.fraud.events',
  USER_EVENTS: 'ghanapay.user.events',
} as const;

export const EVENTS_CLIENT = 'EVENTS_CLIENT';
