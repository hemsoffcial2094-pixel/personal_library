import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Bookmark,
  FolderOpen,
  Highlighter,
  Lock,
  NotebookPen,
  Search,
  Shield,
  Sparkles,
} from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { PublicFooter } from "@/components/shared/public-footer";
import { Button } from "@/components/ui/button";
import { GalleryCarousel } from "@/components/landing/gallery-carousel";
import { isSupabaseConfigured } from "@/lib/supabase-config";

const FEATURES = [
  {
    icon: BookOpen,
    title: "A reader that gets out of the way",
    text: "Three reading backgrounds, a calm page, keyboard shortcuts and a position it remembers for every book.",
  },
  {
    icon: Highlighter,
    title: "Highlights and margin notes",
    text: "Select text to highlight or underline it. Add a note, a color and tags. Everything stays tied to the page.",
  },
  {
    icon: NotebookPen,
    title: "A notebook for every book",
    text: "Each book has its own notebook. The general notebook is always there for ideas that are not tied to one title.",
  },
  {
    icon: FolderOpen,
    title: "Collections that fit your shelf",
    text: "Group books into collections, mark favorites and move through your library by status or author.",
  },
  {
    icon: BarChart3,
    title: "Reading statistics you can trust",
    text: "Real time, real pages and real streaks from your reading sessions. Daily, weekly and monthly views.",
  },
  {
    icon: Search,
    title: "Search across everything",
    text: "Find books, collections, notes, highlights and bookmarks from one search field.",
  },
];

const STEPS = [
  { number: "01", title: "Create your account", text: "Email and password, with a confirmation link. No social logins and no tracking." },
  { number: "02", title: "Upload your PDFs", text: "Files go straight to a private bucket through a short-lived signed upload. The first page becomes the cover." },
  { number: "03", title: "Read and keep what matters", text: "Read, highlight, write notes and watch your statistics build from real sessions." },
];

export default function LandingPage() {
  const configured = isSupabaseConfigured();

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="dark sticky top-0 z-30 border-b border-white/10 bg-black/70 text-foreground backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <Logo />
          <nav aria-label="Site" className="flex items-center gap-1 sm:gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link href="/privacy">Privacy</Link>
            </Button>
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link href="/terms">Terms</Link>
            </Button>
            {configured ? (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/login">Sign in</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="/register">Create account</Link>
                </Button>
              </>
            ) : (
              <Button asChild variant="outline" size="sm">
                <Link href="/login">Setup</Link>
              </Button>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden border-b border-border">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-40 top-[-6rem] h-[36rem] w-[36rem] rounded-full border border-primary/10"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 top-[-2rem] h-[22rem] w-[22rem] rounded-full border border-primary/10"
          />
          <div className="relative mx-auto grid w-full max-w-6xl items-center gap-14 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[1.1fr_0.9fr]">
            <div>
              <p className="eyebrow mb-5">Private by design</p>
              <h1 className="max-w-2xl font-display text-5xl font-semibold leading-[1.02] tracking-tight text-foreground sm:text-6xl lg:text-7xl">
                Your books. Your notes. <span className="text-primary">One quiet reading room.</span>
              </h1>
              <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground text-pretty sm:text-lg">
                LIBRARY is a private home for your PDF books. Read without distraction, keep every highlight and note
                attached to its page, and see your reading habits clearly.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                {configured ? (
                  <>
                    <Button asChild size="lg">
                      <Link href="/register">
                        Create your library
                        <ArrowRight aria-hidden="true" />
                      </Link>
                    </Button>
                    <Button asChild size="lg" variant="outline">
                      <Link href="/login">Sign in</Link>
                    </Button>
                  </>
                ) : (
                  <Button asChild size="lg">
                    <Link href="/login">
                      View setup steps
                      <ArrowRight aria-hidden="true" />
                    </Link>
                  </Button>
                )}
              </div>
              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted-foreground">
                <li className="flex items-center gap-1.5">
                  <Lock className="size-3.5 text-primary" aria-hidden="true" />
                  Private PDF storage
                </li>
                <li className="flex items-center gap-1.5">
                  <Shield className="size-3.5 text-primary" aria-hidden="true" />
                  Row-level security on every table
                </li>
                <li className="flex items-center gap-1.5">
                  <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
                  Full export and one-click deletion
                </li>
              </ul>
            </div>

            <div className="relative mx-auto h-[360px] w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-black shadow-soft sm:h-[440px] lg:h-[500px]">
              <GalleryCarousel />
            </div>
          </div>
        </section>

        <section className="border-b border-border bg-card/40">
          <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
            <p className="eyebrow mb-3">Everything in one place</p>
            <h2 className="max-w-2xl font-display text-4xl font-semibold leading-tight tracking-tight text-foreground sm:text-5xl">
              Built for deep reading, not for feeds
            </h2>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <article key={feature.title} className="rounded-xl border border-border bg-card p-5">
                    <span className="mb-4 grid size-10 place-items-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
                      <Icon className="size-[18px]" aria-hidden="true" />
                    </span>
                    <h3 className="font-display text-2xl font-semibold leading-tight text-foreground">{feature.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground text-pretty">{feature.text}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section className="border-b border-border">
          <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-3">
            {STEPS.map((step) => (
              <div key={step.number}>
                <p className="font-display text-5xl font-semibold leading-none text-primary/70">{step.number}</p>
                <h3 className="mt-4 font-display text-2xl font-semibold leading-tight text-foreground">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground text-pretty">{step.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
            <div className="grid gap-8 p-7 sm:p-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
              <div>
                <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                  <Bookmark className="size-3.5" aria-hidden="true" />
                  Only you hold the key
                </span>
                <h2 className="font-display text-4xl font-semibold leading-tight tracking-tight text-foreground sm:text-5xl">
                  Your library is yours to keep, export or erase
                </h2>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground text-pretty">
                  Download a complete backup of your books, annotations and history. Or delete your account and every
                  file, permanently, from Settings. No support ticket needed.
                </p>
              </div>
              <div className="grid gap-3">
                {[
                  { icon: Lock, label: "Private bucket, short-lived links" },
                  { icon: Shield, label: "Server-side checks on every action" },
                  { icon: NotebookPen, label: "Markdown export for every notebook" },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.label} className="flex items-center gap-3 rounded-lg border border-border bg-background/60 px-4 py-3">
                      <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
                      <span className="text-sm text-foreground">{item.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
