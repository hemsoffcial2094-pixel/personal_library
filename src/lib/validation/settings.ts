import { z } from "zod";
import { passwordSchema } from "@/lib/validation/auth";

export function isValidTimeZone(value: string): boolean {
  if (!value || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export const timezoneSchema = z
  .string()
  .trim()
  .min(1, "Choose a timezone.")
  .max(64, "Timezone name is too long.")
  .refine(isValidTimeZone, "Choose a valid timezone, for example Asia/Kolkata.");

export const readingThemeSchema = z.enum(["paper", "sepia", "ink"], { message: "Choose a reading theme." });

export const profileSettingsSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Use at least 2 characters.")
    .max(80, "Use no more than 80 characters."),
  dailyGoalMinutes: z
    .number()
    .int("Use a whole number of minutes.")
    .min(5, "Use at least 5 minutes.")
    .max(600, "Use no more than 600 minutes."),
  readingTheme: readingThemeSchema,
  timezone: timezoneSchema,
});
export type ProfileSettingsValues = z.infer<typeof profileSettingsSchema>;

export const onboardingSchema = profileSettingsSchema;
export type OnboardingValues = z.infer<typeof onboardingSchema>;

export const passwordUpdateSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your password."),
  })
  .superRefine((values, ctx) => {
    if (values.password !== values.confirmPassword) {
      ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "Passwords do not match." });
    }
  });
export type PasswordUpdateValues = z.infer<typeof passwordUpdateSchema>;

export const readingGoalFormSchema = z.object({
  goalType: z.enum(["daily_pages", "weekly_minutes"], { message: "Choose a goal type." }),
  targetValue: z
    .number()
    .int("Use a whole number.")
    .min(1, "Use at least 1.")
    .max(100000, "Use a smaller target."),
});
export type ReadingGoalFormValues = z.infer<typeof readingGoalFormSchema>;

export const deleteAccountSchema = z
  .object({
    email: z.string().trim().min(1, "Enter your email address."),
    confirmation: z.string().trim().min(1, "Type your email address to confirm."),
    password: z.string().min(1, "Enter your password."),
  })
  .superRefine((values, ctx) => {
    if (values.confirmation.toLowerCase() !== values.email.toLowerCase()) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmation"],
        message: "The email address does not match your account.",
      });
    }
  });
export type DeleteAccountValues = z.infer<typeof deleteAccountSchema>;
