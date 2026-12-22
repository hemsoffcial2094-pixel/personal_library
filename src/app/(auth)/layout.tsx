import Link from "next/link";
import { BookOpen, Highlighter, Lock } from "lucide-react";
import { Logo } from "@/components/shared/logo";

const HIGHLIGHTS = [
  { icon: Lock, title: "Private by default", text: "Your PDFs live in a private bucket, not on a public URL." },
  { icon: BookOpen, title: "A reader that stays out of the way", text: "Warm, quiet pages; bookmarks, zoom and shortcuts when you need them." },
  { icon: Highlighter, title: "Notes that stay attached", text: "Highlights, margin notes and a research notebook connected to every page." },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-border bg-card p-10 lg:flex xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 top-1/4 h-[28rem] w-[28rem] rounded-full border border-primary/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 top-1/3 h-[18rem] w-[18rem] rounded-full border border-primary/10"
        />
        <Logo />
        <div className="relative max-w-xl">
          <p className="eyebrow mb-5">A private reading room</p>
          <blockquote className="font-display text-4xl font-medium leading-[1.12] tracking-tight text-foreground xl:text-5xl">
            “A room without books is like a body without a soul.”
          </blockquote>
          <p className="mt-5 text-sm text-muted-foreground">Marcus Tullius Cicero</p>
        </div>
        <ul className="relative grid gap-4">
          {HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.title} className="flex items-start gap-3.5">
                <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{item.text}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="flex min-h-svh min-w-0 flex-col px-5 py-6 sm:px-8 sm:py-8">
        <div className="lg:hidden">
          <Logo />
        </div>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-md">{children}</div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>© 2026 LIBRARY</span>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="underline-offset-4 hover:text-foreground hover:underline">
              Privacy Policy
            </Link>
            <Link href="/terms" className="underline-offset-4 hover:text-foreground hover:underline">
              Terms of Service
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
