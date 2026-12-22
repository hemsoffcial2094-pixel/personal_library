import "server-only";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/server/supabase/server";
import type { Profile } from "@/types";

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
}

interface ClaimsShape {
  sub?: string;
  email?: string;
  user_metadata?: {
    display_name?: string;
    name?: string;
  };
}

/** Verify the current user with Supabase Auth. Uses getClaims, not getSession. */
export async function getVerifiedUser(supabase: SupabaseClient): Promise<AuthUser | null> {
  try {
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data?.claims) return null;
    const claims = data.claims as unknown as ClaimsShape;
    if (!claims.sub) return null;
    return {
      id: claims.sub,
      email: claims.email ?? "",
      displayName: claims.user_metadata?.display_name || claims.user_metadata?.name || "",
    };
  } catch {
    return null;
  }
}

export async function getProfileById(supabase: SupabaseClient, userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Profile | null) ?? null;
}

/** Return the profile, creating it if a signup trigger was not applied for an older user. */
export async function ensureProfile(supabase: SupabaseClient, user: AuthUser): Promise<Profile> {
  const existing = await getProfileById(supabase, user.id);
  if (existing) return existing;

  const fallbackName = (user.displayName || user.email.split("@")[0] || "Reader").slice(0, 80);
  const { error } = await supabase
    .from("profiles")
    .upsert({ id: user.id, display_name: fallbackName }, { onConflict: "id" });
  if (error) throw new Error(error.message);

  const created = await getProfileById(supabase, user.id);
  if (!created) throw new Error("Could not create your profile.");
  return created;
}

export async function getAuthenticatedContext(): Promise<{
  supabase: SupabaseClient;
  user: AuthUser;
} | null> {
  const supabase = await createClient();
  const user = await getVerifiedUser(supabase);
  if (!user) return null;
  return { supabase, user };
}

/** For protected Server Components and layouts. Redirects unauthenticated visitors to login. */
export async function requireUser(): Promise<{
  supabase: SupabaseClient;
  user: AuthUser;
}> {
  const context = await getAuthenticatedContext();
  if (!context) redirect("/login");
  return context;
}

/** For pages inside the main application shell. Requires a completed onboarding. */
export async function requireOnboardedUser(): Promise<{
  supabase: SupabaseClient;
  user: AuthUser;
  profile: Profile;
}> {
  const { supabase, user } = await requireUser();
  const profile = await getProfileById(supabase, user.id);
  if (!profile || !profile.onboarding_completed) redirect("/onboarding");
  return { supabase, user, profile };
}
