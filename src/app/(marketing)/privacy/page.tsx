import type { Metadata } from "next";
import { getContactDetails } from "@/server/config";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How LIBRARY stores, protects and deletes your books, notes and reading data.",
};

const SECTIONS = [
  {
    title: "What we store",
    body: [
      "LIBRARY stores the account details you give us (email address and display name), the PDF books you upload, and the content you create: collections, bookmarks, highlights, margin notes, notebook entries, reading progress, reading sessions and reading goals.",
      "We also keep a small audit log of sensitive account actions, such as creating or deleting a book, collection or notebook. This log is tied to your account and is deleted with it.",
    ],
  },
  {
    title: "Where your data lives",
    body: [
      "Your data is stored in a Supabase project controlled by the operator of this site. Your PDF files and cover images live in a private Storage bucket. They are never served from a public URL. The app creates short-lived signed links only for you, after it verifies your session.",
      "Every database table uses row-level security. The database itself rejects any read or write that does not belong to the signed-in user, even if a client is modified.",
    ],
  },
  {
    title: "How we use your data",
    body: [
      "We use your data only to run your library: to show your books, open the reader, remember your position, show your annotations, and calculate your reading history and statistics.",
      "We do not sell your data. We do not use your books or notes for advertising. We do not train models on your content.",
    ],
  },
  {
    title: "Who can see your data",
    body: [
      "Only you can see your books, notes and statistics. The site operator can access the underlying database and storage through server credentials for maintenance. The service-role key is kept on the server and is never sent to a browser.",
      "Error reports, when Sentry is enabled, are sent with a random account identifier only. We do not attach your email, book text, notes or file contents.",
    ],
  },
  {
    title: "Export and deletion",
    body: [
      "You can download a full JSON backup of your account, plus a Markdown export of each notebook, from Settings. The backup includes short-lived links to your PDF files.",
      "You can delete any book, collection, notebook or annotation at any time. Deleting your account from Settings permanently removes your files from Storage and your account from the authentication service. Database rows are removed by cascade. This action cannot be undone.",
    ],
  },
  {
    title: "Cookies and local storage",
    body: [
      "We use cookies only to keep you signed in and to remember whether your sidebar is collapsed. Your color theme is stored in your browser. We do not use advertising or tracking cookies.",
    ],
  },
  {
    title: "Third-party services",
    body: [
      "Authentication and storage are provided by Supabase. Error monitoring may be provided by Sentry if the site operator enables it. Fonts are self-hosted by the application.",
    ],
  },
  {
    title: "Changes to this policy",
    body: [
      "If this policy changes, the updated text appears on this page with a new effective date. Important changes about data use will be announced inside the app.",
    ],
  },
];

export default function PrivacyPage() {
  const contact = getContactDetails();

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-14 sm:px-8 sm:py-20">
      <p className="eyebrow mb-3">Legal</p>
      <h1 className="font-display text-5xl font-semibold leading-[1.05] tracking-tight text-foreground">Privacy Policy</h1>
      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
        Effective date: December 16, 2026. This policy explains what LIBRARY stores, why it stores it and how you can remove it.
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
            Questions about your data or this policy?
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
