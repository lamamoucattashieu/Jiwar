import { z } from 'zod';

export const idParam = z.coerce.number().int().positive();
export const progressInput = z.object({ done: z.boolean() });
