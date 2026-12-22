import Link from "next/link";
import { getContactDetails } from "@/server/config";
import { APP_NAME } from "@/lib/constants";

export function PublicFooter() {
  const contact = getContactDetails();
  const hasContact = Boolean(contact.email || contact.phone);

  return (
    <footer className="border-t border-border bg-card/40">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-10 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <p className="font-display text-xl font-semibold tracking-[0.22em] text-foreground">{APP_NAME}</p>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
            A private reading room for your PDF books, notes and ideas.
          </p>
        </div>
        <div>
          <p className="eyebrow mb-3">Explore</p>
          <ul className="grid gap-2 text-sm text-muted-foreground">
            <li>
              <Link href="/" className="underline-offset-4 hover:text-foreground hover:underline">
                Home
              </Link>
            </li>
            <li>
              <Link href="/login" className="underline-offset-4 hover:text-foreground hover:underline">
                Sign in
              </Link>
            </li>
            <li>
              <Link href="/register" className="underline-offset-4 hover:text-foreground hover:underline">
                Create an account
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="eyebrow mb-3">Legal</p>
          <ul className="grid gap-2 text-sm text-muted-foreground">
            <li>
              <Link href="/privacy" className="underline-offset-4 hover:text-foreground hover:underline">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link href="/terms" className="underline-offset-4 hover:text-foreground hover:underline">
                Terms of Service
              </Link>
            </li>
            {hasContact ? (
              <li>
                <Link href="/contact" className="underline-offset-4 hover:text-foreground hover:underline">
                  Contact
                </Link>
              </li>
            ) : null}
          </ul>
        </div>
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-5 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span>© 2026 {APP_NAME}. All rights reserved.</span>
          {hasContact ? (
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              {contact.email ? <a className="underline-offset-4 hover:underline" href={`mailto:${contact.email}`}>{contact.email}</a> : null}
              {contact.phone ? <span>{contact.phone}</span> : null}
            </span>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
