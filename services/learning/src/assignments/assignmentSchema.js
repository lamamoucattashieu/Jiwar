import { z } from 'zod';

export const SUBMISSION_TYPES = ['text', 'link', 'workspace'];

export const idParam = z.coerce.number().int().positive();

export const assignmentInput = z.object({
  title: z.string().trim().min(3).max(200),
  instructions: z.string().trim().max(20000).default(''),
  dueAt: z.coerce.date(),
  points: z.number().int().min(1).max(1000).default(100),
  submissionType: z.enum(SUBMISSION_TYPES),
  allowLate: z.boolean().default(true),
  published: z.boolean().default(true),
});

export const submissionInput = z.object({
  body: z.string().trim().max(20000).optional(),
  url: z
    .string()
    .trim()
    .url()
    .max(500)
    .refine((u) => /^https?:\/\//.test(u), 'Use an http or https link')
    .optional(),
  pullId: z.number().int().positive().optional(),
});

export const gradeInput = z.object({
  grade: z.number().int().min(0),
  feedback: z.string().trim().max(4000).default(''),
});

export const announcementInput = z.object({
  title: z.string().trim().min(3).max(200),
  body: z.string().trim().min(1).max(4000),
});

export const eventInput = z
  .object({
    title: z.string().trim().min(3).max(200),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    location: z.string().trim().max(300).default(''),
  })
  .refine((e) => e.endsAt > e.startsAt, { message: 'The end must be after the start', path: ['endsAt'] });

export const calendarQuery = z.object({
  from: z.coerce.date(),
  to: z.coerce.date(),
});
