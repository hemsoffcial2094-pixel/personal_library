import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getContactDetails } from "@/server/config";

export const metadata: Metadata = {
  title: "Contact",
  description: "How to reach the operator of LIBRARY.",
};

export default function ContactPage() {
  const contact = getContactDetails();
  if (!contact.email && !contact.phone) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-14 sm:px-8 sm:py-20">
      <p className="eyebrow mb-3">Support</p>
      <h1 className="font-display text-5xl font-semibold leading-[1.05] tracking-tight text-foreground">Contact us</h1>
      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
        For account questions, privacy requests or help with the reader, use the details below.
      </p>
      <dl className="mt-8 grid gap-4 rounded-xl border border-border bg-card p-6 text-sm">
        {contact.email ? (
          <div className="grid gap-1">
            <dt className="eyebrow">Email</dt>
            <dd>
              <a className="font-medium text-primary underline-offset-4 hover:underline" href={`mailto:${contact.email}`}>
                {contact.email}
              </a>
            </dd>
          </div>
        ) : null}
        {contact.phone ? (
          <div className="grid gap-1">
            <dt className="eyebrow">Phone</dt>
            <dd className="text-foreground">{contact.phone}</dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}
