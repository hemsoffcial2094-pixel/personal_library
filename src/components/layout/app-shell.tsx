"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  BookOpen,
  Bookmark,
  FolderOpen,
  History,
  Home,
  Highlighter,
  LibraryBig,
  LogOut,
  Mail,
  Menu,
  NotebookPen,
  Search,
  Settings,
  Upload,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Logo } from "@/components/shared/logo";
import { UploadDialog } from "@/components/books/upload-dialog";
import { QuickNoteDialog } from "@/components/notes/quick-note-dialog";
import { signOutAction } from "@/server/actions/auth";
import type { CollectionWithCount, Profile } from "@/types";
import { initials } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/books", label: "My Books", icon: LibraryBig },
  { href: "/reading", label: "Currently Reading", icon: BookOpen },
  { href: "/collections", label: "Collections", icon: FolderOpen },
  { href: "/bookmarks", label: "Bookmarks", icon: Bookmark },
  { href: "/highlights", label: "Highlights", icon: Highlighter },
  { href: "/notes", label: "My Notes", icon: NotebookPen },
  { href: "/history", label: "Reading History", icon: History },
  { href: "/statistics", label: "Reading Statistics", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <ul className="grid gap-1">
      {[...NAV_ITEMS, { href: "/contact", label: "Contact", icon: Mail }].map(({ href, label, icon: Icon }) => {
        const active = isActivePath(pathname, href);
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium ${active ? "bg-primary/12 text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}
            >
              <Icon className="size-[18px]" aria-hidden="true" />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function TopNav({ collections }: { collections: CollectionWithCount[] }) {
  const pathname = usePathname();
  const main = NAV_ITEMS.slice(0, 5);
  const more = [...NAV_ITEMS.slice(5), { href: "/contact", label: "Contact", icon: Mail }];
  const pill = (active: boolean) =>
    `whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? "bg-white/15 text-white" : "text-white/65 hover:text-white"}`;
  return (
    <nav aria-label="Primary navigation" className="mx-auto hidden items-center rounded-full border border-white/10 bg-white/5 p-1 lg:flex">
      {main.map((item) => (
        <Link key={item.href} href={item.href} aria-current={isActivePath(pathname, item.href) ? "page" : undefined} className={pill(isActivePath(pathname, item.href))}>
          {item.label}
        </Link>
      ))}
      <DropdownMenu>
        <DropdownMenuTrigger className={pill(more.some((item) => isActivePath(pathname, item.href)))}>More</DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {more.map(({ href, label, icon: Icon }) => (
            <DropdownMenuItem key={href} asChild>
              <Link href={href} aria-current={isActivePath(pathname, href) ? "page" : undefined}>
                <Icon aria-hidden="true" />
                {label}
              </Link>
            </DropdownMenuItem>
          ))}
          {collections.length > 0 ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Your collections</DropdownMenuLabel>
              {collections.slice(0, 5).map((collection) => (
                <DropdownMenuItem key={collection.id} asChild>
                  <Link href={`/collections/${collection.id}`}>{collection.name}</Link>
                </DropdownMenuItem>
              ))}
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}

export function AppShell({
  profile,
  email,
  collections,
  notebookId,
  maxUploadMb,
  children,
}: {
  profile: Profile;
  email: string;
  collections: CollectionWithCount[];
  notebookId: string;
  maxUploadMb: number;
  children: ReactNode;
}) {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [quickNoteOpen, setQuickNoteOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const displayName = profile.display_name || email.split("@")[0] || "Reader";
  const avatarText = initials(displayName);
  const collectionOptions = collections.map((collection) => ({ id: collection.id, name: collection.name }));

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const result = await signOutAction();
      if (!result.ok) {
        toast.error("Could not sign out", { description: result.error ?? "Try again." });
        setSigningOut(false);
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      toast.error("Could not sign out", { description: "Check your connection and try again." });
      setSigningOut(false);
    }
  }

  function openUploadFromMobile() {
    setMobileOpen(false);
    setUploadOpen(true);
  }

  function openQuickNoteFromMobile() {
    setMobileOpen(false);
    setQuickNoteOpen(true);
  }

  return (
    <div className="min-h-svh bg-background">
      <div className="flex min-h-svh min-w-0 flex-col">
        <header className="dark sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-white/10 bg-black/75 px-4 text-foreground backdrop-blur-xl sm:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
          >
            <Menu aria-hidden="true" />
          </Button>

          <div className="min-w-0">
            <Logo href="/dashboard" compact className="sm:hidden lg:inline-flex xl:hidden" />
            <Logo href="/dashboard" className="hidden sm:inline-flex lg:hidden xl:inline-flex" />
          </div>

          <TopNav collections={collections} />

          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
            <Button asChild variant="ghost" size="icon">
              <Link href="/search" aria-label="Search your library">
                <Search aria-hidden="true" />
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="hidden gap-1.5 sm:inline-flex"
              onClick={() => setQuickNoteOpen(true)}
              aria-label="Quick note"
            >
              <NotebookPen aria-hidden="true" />
              <span className="hidden xl:inline">Quick note</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="hidden gap-1.5 sm:inline-flex"
              onClick={() => setUploadOpen(true)}
              aria-label="Upload PDF"
            >
              <Upload aria-hidden="true" />
              <span className="hidden xl:inline">Upload</span>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Open account menu" title="Account">
                  <span className="grid size-8 place-items-center rounded-full border border-primary/30 bg-primary/12 text-xs font-semibold text-primary">
                    {avatarText}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="flex flex-col gap-0.5 py-2">
                  <span className="truncate text-sm font-medium text-foreground">{displayName}</span>
                  <span className="truncate text-xs font-normal text-muted-foreground">{email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/settings">
                    <User aria-hidden="true" />
                    Profile settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/notes">
                    <NotebookPen aria-hidden="true" />
                    My notes
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  disabled={signingOut}
                  onSelect={(event) => {
                    event.preventDefault();
                    void handleSignOut();
                  }}
                >
                  <LogOut aria-hidden="true" />
                  {signingOut ? "Signing out…" : "Sign out"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-[1440px] min-w-0 flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {children}
        </main>
      </div>

      {/* Mobile navigation sheet */}
      <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogContent
          showCloseButton={false}
          className="left-0 top-0 flex h-dvh max-h-dvh w-[min(20rem,86vw)] max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-0 border-r border-border bg-card p-0 data-[state=open]:slide-in-from-left data-[state=closed]:slide-out-to-left"
        >
          <DialogTitle className="sr-only">Navigation</DialogTitle>
          <DialogDescription className="sr-only">Move between sections of LIBRARY.</DialogDescription>
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
            <Logo href="/dashboard" onClick={() => setMobileOpen(false)} />
            <DialogClose asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Close navigation menu">
                <X aria-hidden="true" />
              </Button>
            </DialogClose>
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-2 border-b border-border p-4">
            <Button variant="outline" size="sm" onClick={openUploadFromMobile} className="w-full">
              <Upload aria-hidden="true" />
              Upload PDF
            </Button>
            <Button variant="warm" size="sm" onClick={openQuickNoteFromMobile} className="w-full">
              <NotebookPen aria-hidden="true" />
              Quick note
            </Button>
          </div>
          <nav aria-label="Mobile navigation" className="min-h-0 flex-1 overflow-y-auto p-3">
            <NavLinks onNavigate={() => setMobileOpen(false)} />
          </nav>
          <div className="shrink-0 border-t border-border p-4">
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full border border-primary/30 bg-primary/12 text-xs font-semibold text-primary">
                {avatarText}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{displayName}</p>
                <p className="truncate text-xs text-muted-foreground">{email}</p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href="/settings" onClick={() => setMobileOpen(false)}>
                  <Settings aria-hidden="true" />
                  Settings
                </Link>
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void handleSignOut()} disabled={signingOut}>
                <LogOut aria-hidden="true" />
                {signingOut ? "Signing out…" : "Sign out"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Controlled dialogs shared by the top bar and mobile sheet */}
      <UploadDialog
        collections={collectionOptions}
        maxUploadMb={maxUploadMb}
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        hideTrigger
      />
      <QuickNoteDialog
        notebookId={notebookId}
        open={quickNoteOpen}
        onOpenChange={setQuickNoteOpen}
        hideTrigger
      />
    </div>
  );
}
