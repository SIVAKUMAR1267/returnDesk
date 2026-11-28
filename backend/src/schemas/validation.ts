import { z } from 'zod';
import {
  RETURN_REASONS,
  RETURN_RESOLUTIONS,
  RETURN_STATUSES,
  SORTABLE_FIELDS,
} from '../domain/constants';

// --- Reusable field schemas ---

const trimmedNonEmpty = z
  .string()
  .trim()
  .min(1, 'Must not be empty');

const positiveInt = z.coerce
  .number()
  .int('Must be a whole number')
  .positive('Must be greater than zero');

const emptyToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export const uuidParamSchema = z.string().uuid('Must be a valid UUID');

// --- Create request ---

export const createRequestSchema = z.object({
  customerName: trimmedNonEmpty,
  customerEmail: trimmedNonEmpty.email('Must be a valid email'),
  customerPhone: z.string().trim().optional().default(''),
  orderNumber: trimmedNonEmpty,
  itemName: trimmedNonEmpty,
  quantity: positiveInt,
  reason: z.enum(RETURN_REASONS),
});

export type CreateRequestInput = z.infer<typeof createRequestSchema>;

// --- Update request details ---

export const updateRequestSchema = z.object({
  customerName: trimmedNonEmpty.optional(),
  customerEmail: trimmedNonEmpty.email('Must be a valid email').optional(),
  customerPhone: z.string().trim().nullable().optional(),
  orderNumber: trimmedNonEmpty.optional(),
  itemName: trimmedNonEmpty.optional(),
  quantity: positiveInt.optional(),
  reason: z.enum(RETURN_REASONS).optional(),
});

export type UpdateRequestInput = z.infer<typeof updateRequestSchema>;

// --- Transition status ---

export const transitionStatusSchema = z
  .object({
    status: z.enum(RETURN_STATUSES),
    resolution: z.enum(RETURN_RESOLUTIONS).optional(),
    refundAmount: z.coerce
      .number()
      .finite('Must be a valid number')
      .positive('Must be greater than zero')
      .max(99999999.99, 'Refund amount exceeds maximum supported value')
      .optional(),
  })
  .superRefine((data, ctx) => {
    // Non-Approved transitions must not submit resolution or refundAmount
    if (data.status !== 'Approved') {
      if (data.resolution !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['resolution'],
          message: 'Resolution can only be set when approving a request.',
        });
      }
      if (data.refundAmount !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['refundAmount'],
          message: 'Refund amount can only be set when approving a request with Refund.',
        });
      }
      return;
    }

    // When approving, resolution is required
    if (!data.resolution) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['resolution'],
        message: 'Resolution is required when approving a request.',
      });
    }

    // When approving with Refund, refundAmount is required
    if (data.resolution === 'Refund' && !data.refundAmount) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['refundAmount'],
        message: 'Refund amount is required for Refund resolution.',
      });
    }

    // When approving with non-Refund, refundAmount must NOT be provided
    if (
      data.resolution &&
      data.resolution !== 'Refund' &&
      data.refundAmount !== undefined
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['refundAmount'],
        message: 'Refund amount must not be provided for Replacement or Store Credit.',
      });
    }
  });

export type TransitionStatusInput = z.infer<typeof transitionStatusSchema>;

// --- Add note ---

export const addNoteSchema = z.object({
  authorName: trimmedNonEmpty,
  body: trimmedNonEmpty,
});

export type AddNoteInput = z.infer<typeof addNoteSchema>;

// --- List/search query params ---

export const listRequestsSchema = z.object({
  search: z.string().trim().optional().default(''),
  status: z.preprocess(emptyToUndefined, z.enum(RETURN_STATUSES).optional()),
  reason: z.preprocess(emptyToUndefined, z.enum(RETURN_REASONS).optional()),
  sortBy: z.preprocess(
    emptyToUndefined,
    z.enum(SORTABLE_FIELDS).optional().default('createdAt')
  ),
  sortOrder: z.preprocess(
    emptyToUndefined,
    z.enum(['asc', 'desc']).optional().default('desc')
  ),
  page: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().positive().optional().default(1)
  ),
  limit: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).max(100).optional().default(20)
  ),
});

export type ListRequestsInput = z.infer<typeof listRequestsSchema>;
