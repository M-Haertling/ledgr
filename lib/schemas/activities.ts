import { z } from './z';
import { ActivityUpdateSchema } from './activity-updates';
import { TransactionSummarySchema } from './transactions';
import { ACTIVITY_STATUSES, DEFAULT_ACTIVITY_STATUS, normalizeActivityStatus } from '@/lib/utils/activityStatus';

// Accepts the legacy `TODO` spelling on input and stores `To do`.
const StatusEnum = z.preprocess(
  (v) => (typeof v === 'string' ? normalizeActivityStatus(v) : v),
  z.enum(ACTIVITY_STATUSES),
);

export const ActivitySchema = z.object({
  id: z.number().int().openapi({ example: 1 }),
  name: z.string().openapi({ example: 'Summer Vacation 2026' }),
  description: z.string().nullable().openapi({ example: 'Trip to the Pacific Northwest' }),
  status: StatusEnum.openapi({ example: 'Planning' }),
  type: z.string().nullable().openapi({ example: 'Travel' }),
  budget: z.number().positive().nullable().openapi({ example: 3000 }),
  createdAt: z.string().datetime(),
}).openapi('Activity');

export const CreateActivityBody = z.object({
  name: z.string().min(1).openapi({ example: 'Summer Vacation 2026' }),
  description: z.string().nullable().optional().openapi({ example: 'Trip to the Pacific Northwest' }),
  status: StatusEnum.optional().default(DEFAULT_ACTIVITY_STATUS),
  type: z.string().nullable().optional(),
  budget: z.number().positive().nullable().optional(),
}).openapi('CreateActivityBody');

export const UpdateActivityBody = z.object({
  name: z.string().min(1).openapi({ example: 'Summer Vacation 2026' }),
  description: z.string().nullable().optional(),
  status: StatusEnum.optional(),
  type: z.string().nullable().optional(),
  budget: z.number().positive().nullable().optional(),
}).openapi('UpdateActivityBody');

export const ActivityUpdateWithTransactionsSchema = ActivityUpdateSchema.extend({
  transactions: z.array(TransactionSummarySchema),
}).openapi('ActivityUpdateWithTransactions');

export const ActivityDetailSchema = ActivitySchema.extend({
  updates: z.array(ActivityUpdateWithTransactionsSchema),
}).openapi('ActivityDetail');
