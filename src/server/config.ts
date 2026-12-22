import "server-only";
import {
  DEFAULT_MAX_UPLOAD_MB,
  DEFAULT_SIGNED_URL_TTL_SECONDS,
  HARD_MAX_UPLOAD_MB,
} from "@/lib/constants";

function intFromEnv(name: string, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt(process.env[name] ?? "", 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function getMaxUploadMb(): number {
  return intFromEnv("MAX_UPLOAD_MB", DEFAULT_MAX_UPLOAD_MB, 1, HARD_MAX_UPLOAD_MB);
}

export function getMaxUploadBytes(): number {
  return getMaxUploadMb() * 1024 * 1024;
}

export function getSignedUrlTtlSeconds(): number {
  return intFromEnv("SIGNED_URL_TTL_SECONDS", DEFAULT_SIGNED_URL_TTL_SECONDS, 30, 3600);
}

export function getAdminSecretKey(): string | null {
  return process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null;
}

export function isAdminConfigured(): boolean {
  return Boolean(getAdminSecretKey());
}

export function getSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_URL?.trim();
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

export function getContactDetails(): { email: string | null; phone: string | null } {
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || null;
  const phone = process.env.NEXT_PUBLIC_CONTACT_PHONE?.trim() || null;
  return { email, phone };
}
