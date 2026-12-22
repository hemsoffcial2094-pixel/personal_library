import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sanitizeAuditMetadata } from "@/lib/security";
import { reportServerError } from "@/server/logger";

export interface AuditEvent {
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Write an audit row for the signed-in user. The database derives the user id
 * from the verified JWT, so the caller cannot spoof it.
 */
export async function logAuditEvent(supabase: SupabaseClient, event: AuditEvent): Promise<void> {
  try {
    const { error } = await supabase.rpc("log_audit", {
      p_action: event.action,
      p_resource_type: event.resourceType,
      p_resource_id: event.resourceId ?? null,
      p_metadata: sanitizeAuditMetadata(event.metadata),
    });
    if (error) reportServerError("audit.log", error);
  } catch (error) {
    reportServerError("audit.log", error);
  }
}

/**
 * Write a pre-authentication or system security event. Stored with a null
 * user id and hashed identifiers only.
 */
export async function logSecurityEvent(supabase: SupabaseClient, event: AuditEvent): Promise<void> {
  try {
    const { error } = await supabase.rpc("log_security_event", {
      p_action: event.action,
      p_resource_type: event.resourceType,
      p_resource_id: event.resourceId ?? null,
      p_metadata: sanitizeAuditMetadata(event.metadata),
    });
    if (error) reportServerError("audit.logSecurity", error);
  } catch (error) {
    reportServerError("audit.logSecurity", error);
  }
}
