"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100svh",
          display: "grid",
          placeItems: "center",
          padding: "2rem",
          background: "#0d0c0b",
          color: "#ece5d8",
          fontFamily: "Georgia, 'Times New Roman', serif",
          textAlign: "center",
        }}
      >
        <main style={{ maxWidth: "32rem" }}>
          <p style={{ fontSize: "0.7rem", letterSpacing: "0.18em", textTransform: "uppercase", color: "#c99a58", margin: 0 }}>
            LIBRARY
          </p>
          <h1 style={{ fontSize: "2.5rem", lineHeight: 1.1, margin: "0.75rem 0 0" }}>Something went wrong</h1>
          <p style={{ fontFamily: "system-ui, sans-serif", fontSize: "0.9rem", lineHeight: 1.6, color: "#a79d8e", marginTop: "0.75rem" }}>
            The application could not start this page. Your books and notes are safe. Reload the page to try again.
          </p>
          {error.digest ? (
            <p style={{ fontFamily: "monospace", fontSize: "0.75rem", color: "#a79d8e", marginTop: "0.75rem" }}>
              Reference: {error.digest}
            </p>
          ) : null}
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: "1.5rem",
              padding: "0.65rem 1.25rem",
              borderRadius: "0.5rem",
              border: "none",
              background: "#c99a58",
              color: "#1a1209",
              fontFamily: "system-ui, sans-serif",
              fontSize: "0.875rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Reload
          </button>
        </main>
      </body>
    </html>
  );
}
