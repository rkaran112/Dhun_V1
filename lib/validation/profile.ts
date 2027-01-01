import { z } from "zod";

// Profiles live at /[username], so a username equal to one of the app's own
// top-level routes would produce a profile nobody can open.
const RESERVED_USERNAMES = new Set([
  "api",
  "archives",
  "diagnostics",
  "log",
  "logbook",
  "mainframe",
]);

// Assigned on first sign-in. Letting someone claim another account's default
// name would make that account's profile creation fail.
const DEFAULT_USERNAME_PATTERN = /^u_[0-9a-f]{12}$/;

export function defaultUsername(userId: string): string {
  return `u_${userId.replace(/-/g, "").slice(0, 12)}`;
}

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Username must be at least 3 characters")
  .max(20, "Username cannot exceed 20 characters")
  .regex(/^[a-z0-9_]+$/, "Use only letters, numbers and underscores")
  .refine(
    (value) =>
      !RESERVED_USERNAMES.has(value) && !DEFAULT_USERNAME_PATTERN.test(value),
    { message: "That username is reserved" },
  );
