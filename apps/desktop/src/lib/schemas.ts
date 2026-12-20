import { z } from "zod";

// limits mirror src-tauri/src/accounts.rs and services/api; keep them in step.
const email = z.string().trim().max(254).pipe(z.email("Enter a valid email address"));

export const registerSchema = z
  .object({
    name: z.string().trim().min(1, "Enter your name").max(100, "Name is too long"),
    email,
    password: z.string().min(8, "Use at least 8 characters").max(128, "Use at most 128 characters"),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password"),
});

export const resetSchema = z.object({ email });

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) result[String(issue.path[0])] ??= issue.message;
  return result;
}

const pin = z.string().regex(/^\d{4,6}$/, "Use 4 to 6 numbers");

export const pinSchema = z.object({ pin });

export const newPinSchema = z
  .object({ pin, confirmPin: z.string() })
  .refine((v) => v.pin === v.confirmPin, { path: ["confirmPin"], message: "PINs do not match" });

export const resetPinSchema = z.object({ password: z.string().min(1, "Enter your password"), pin });

export const profileSchema = z.object({
  nickname: z.string().trim().min(1, "Enter a nickname").max(20, "Use at most 20 characters"),
  age: z.coerce.number().int("Use a whole number").min(4, "Ages 4 to 12").max(12, "Ages 4 to 12"),
  avatar: z.string().min(1, "Choose a picture"),
  ageGroup: z.enum(["", "explorer", "builder", "innovator"]).transform((v) => v || null),
});
