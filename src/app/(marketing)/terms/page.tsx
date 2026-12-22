import type { Metadata } from "next";
import { getContactDetails } from "@/server/config";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "The rules for using LIBRARY, your private PDF reading room.",
};

const SECTIONS = [
  {
    title: "Using LIBRARY",
    body: [
      "LIBRARY is a private library for PDF books that you own the right to read and store. You need an account to use it. You must give accurate account details and keep your password safe.",
      "You are responsible for everything done through your account. If you think someone else has access to it, change your password and contact the operator.",
    ],
  },
  {
    title: "Your content",
    body: [
      "You keep all rights to the books, notes, highlights and other content you upload or create. You give the operator only the limited permission needed to store and display that content back to you.",
      "Do not upload content that you do not have the right to store, or content that is unlawful. The operator may remove content that breaks these terms or the law.",
    ],
  },
  {
    title: "Acceptable use",
    body: [
      "Do not try to access another person's library, bypass access controls, probe or overload the service, upload malware, or use automation to scrape the service. Do not resell or share access to the service.",
      "Uploads are limited to PDF files, and each file must stay within the stated size limit. Accounts have practical storage and usage limits.",
    ],
  },
  {
    title: "Availability",
    body: [
      "The service is provided on an “as available” basis. The operator may change, pause or stop parts of the service, and may perform maintenance. Keep your own copies of any content that matters to you. Settings offers a full export for this reason.",
    ],
  },
  {
    title: "Ending your account",
    body: [
      "You can delete your account at any time from Settings. Deletion is permanent. The operator may suspend or close an account that breaks these terms or puts the service or other users at risk.",
    ],
  },
  {
    title: "Liability",
    body: [
      "To the extent permitted by law, the operator is not liable for indirect or consequential loss, or for loss of data. Nothing in these terms limits rights that cannot be limited by law.",
    ],
  },
  {
    title: "Changes to these terms",
    body: [
      "The operator may update these terms. The current version always appears on this page with its effective date. If a change is significant, the operator will give notice inside the app.",
    ],
  },
];

export default function TermsPage() {
  const contact = getContactDetails();

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-14 sm:px-8 sm:py-20">
      <p className="eyebrow mb-3">Legal</p>
      <h1 className="font-display text-5xl font-semibold leading-[1.05] tracking-tight text-foreground">Terms of Service</h1>
      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
        Effective date: December 16, 2026. By using LIBRARY you agree to these terms.
      </p>
      <div className="mt-10 grid gap-9">
        {SECTIONS.map((section) => (
          <section key={section.title}>
            <h2 className="font-display text-2xl font-semibold leading-tight text-foreground">{section.title}</h2>
            {section.body.map((paragraph) => (
              <p key={paragraph} className="mt-3 text-sm leading-relaxed text-muted-foreground text-pretty">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
        <section>
          <h2 className="font-display text-2xl font-semibold leading-tight text-foreground">Contact</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Questions about these terms?
            {contact.email ? (
              <>
                {" "}
                Email{" "}
                <a className="font-medium text-primary underline-offset-4 hover:underline" href={`mailto:${contact.email}`}>
                  {contact.email}
                </a>
                .
              </>
            ) : (
              " Use the contact details published by the operator of this site."
            )}
          </p>
        </section>
      </div>
    </div>
  );
}
