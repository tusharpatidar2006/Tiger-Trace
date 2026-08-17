"use client";

export default function LewaStamp() {
  return (
    <div className="lewa-stamp">
      <svg className="rotating" viewBox="0 0 110 110">
        <defs>
          <path
            id="stamp-circle-path"
            d="M 55, 55 m -45, 0 a 45,45 0 1,1 90,0 a 45,45 0 1,1 -90,0"
          />
        </defs>
        <text
          style={{
            fontSize: "8.5px",
            fill: "var(--lewa-terracotta)",
            letterSpacing: "3px",
            fontFamily: "var(--font-sans)",
            fontWeight: 700,
            textTransform: "uppercase",
          }}
        >
          <textPath href="#stamp-circle-path">
            · SCROLL TO EXPLORE · LIONSPOT BIOMETRICS ·
          </textPath>
        </text>
      </svg>

      {/* Lion / Whisker Spot icon in the center */}
      <div className="lewa-stamp-center">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <circle cx="8.5" cy="10.5" r="1.2" fill="currentColor" />
          <circle cx="15.5" cy="10.5" r="1.2" fill="currentColor" />
          <path d="M9 15c1 1 5 1 6 0" />
          <path d="M4 11h3" />
          <path d="M4 14h3" />
          <path d="M17 11h3" />
          <path d="M17 14h3" />
        </svg>
      </div>
    </div>
  );
}
