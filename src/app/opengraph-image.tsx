import { ImageResponse } from "next/og";

export const alt = "LIBRARY — Your private reading room";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          padding: "72px 80px",
          background: "#0d0c0b",
          color: "#ece5d8",
          fontFamily: "Georgia, serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div style={{ width: "12px", height: "44px", background: "#c99a58", borderRadius: "2px" }} />
          <div style={{ display: "flex", fontSize: "28px", letterSpacing: "10px", color: "#c99a58" }}>LIBRARY</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <div style={{ display: "flex", fontSize: "68px", lineHeight: 1.05, fontWeight: 600 }}>
            Your books. Your notes.
          </div>
          <div style={{ display: "flex", fontSize: "68px", lineHeight: 1.05, fontWeight: 600, color: "#c99a58" }}>
            One quiet reading room.
          </div>
        </div>
        <div style={{ display: "flex", fontSize: "26px", color: "#a79d8e", fontFamily: "sans-serif" }}>
          Private PDF library, highlights, notes and reading statistics.
        </div>
      </div>
    ),
    { ...size },
  );
}
