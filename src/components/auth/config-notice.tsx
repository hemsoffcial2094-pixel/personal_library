import { AlertCircle, KeyRound } from "lucide-react";
import Link from "next/link";

/** Shown only when Supabase environment variables are missing. Keeps the app from pretending auth works. */
export function ConfigNotice() {
  return (
    <div className="rounded-xl border border-border bg-card p-6 shadow-soft">
      <span className="mb-4 grid size-11 place-items-center rounded-full border border-primary/25 bg-primary/10 text-primary">
        <KeyRound className="size-5" aria-hidden="true" />
      </span>
      <h1 className="font-display text-3xl font-semibold leading-tight">Connect your Supabase project</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Authentication and the library database need a Supabase project. Add these values to{" "}
        <code className="rounded bg-muted px-1.5 py-0.5 text-xs">.env.local</code>, apply the migration in{" "}
        <code className="rounded bg-muted px-1.5 py-0.5 text-xs">supabase/migrations</code>, then restart the server.
      </p>
      <pre className="mt-4 overflow-x-auto rounded-lg border border-border bg-muted/60 p-4 text-xs leading-relaxed text-foreground">
{`NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key>
SUPABASE_SECRET_KEY=<server-only secret key>`}
      </pre>
      <div className="mt-4 flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs leading-relaxed text-muted-foreground">
        <AlertCircle className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <p>
          The secret key is used on the server only, for account deletion. Never give it a{" "}
          <code className="text-foreground">NEXT_PUBLIC_</code> prefix. Full setup steps are in{" "}
          <code className="text-foreground">README.md</code>.
        </p>
      </div>
      <Link href="/" className="mt-5 inline-block text-sm font-medium text-primary underline-offset-4 hover:underline">
        Back to the home page
      </Link>
    </div>
  );
}
