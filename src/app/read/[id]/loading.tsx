export default function ReaderLoading() {
  return (
    <div className="grid min-h-svh place-items-center bg-background px-6 text-center" aria-busy="true" aria-label="Opening reader">
      <div>
        <div className="mx-auto size-10 animate-spin rounded-full border-2 border-border border-t-primary" aria-hidden="true" />
        <p className="mt-4 text-sm text-muted-foreground">Opening your book…</p>
      </div>
    </div>
  );
}
