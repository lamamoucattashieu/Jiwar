import { z } from 'zod';

const email = z.string().trim().toLowerCase().email().max(254);
// Long beats complex: at least 10 characters, and not just letters or just digits.
const password = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(200)
  .refine((p) => /[a-zA-Z]/.test(p) && /[^a-zA-Z]/.test(p), 'Mix letters with numbers or symbols');
const name = z.string().trim().min(2).max(100);

// Anyone may sign up as a trainee or a business. Instructors and admins are invited.
export const signupInput = z
  .object({
    role: z.enum(['trainee', 'company']),
    name,
    email,
    password,
    company: z.string().trim().min(2).max(120).optional(),
    acceptTerms: z.literal(true, { message: 'Please accept the terms and privacy notice' }),
  })
  .refine((v) => v.role !== 'company' || v.company, {
    message: 'Enter the business name',
    path: ['company'],
  });

export const loginInput = z.object({ email, password: z.string().min(1).max(200) });
export const refreshInput = z.object({ refreshToken: z.string().min(20).max(200) });
export const demoLoginInput = z.object({ userId: z.string().min(1).max(50) });
export const changePasswordInput = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: password,
});
export const inviteInput = z.object({ email, role: z.enum(['instructor', 'admin']) });
export const acceptInviteInput = z.object({ token: z.string().min(20).max(200), name, password });
export const resetPasswordInput = z.object({ token: z.string().min(20).max(200), password });
export const tokenParam = z.string().min(20).max(200);
export const statusInput = z.object({ status: z.enum(['active', 'suspended']) });
export const userIdParam = z.string().min(1).max(50);
export const listUsersQuery = z.object({
  role: z.enum(['trainee', 'instructor', 'company', 'admin']).optional(),
  status: z.enum(['active', 'pending', 'suspended']).optional(),
});
