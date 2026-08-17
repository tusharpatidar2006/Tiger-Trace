"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import LewaNav from "@/components/LewaNav";
import { getHomeRanges, getOverlaps, getExportGeospatialUrl } from "@/lib/api";
import { getNavigatedFromHome } from "@/lib/navigationTracker";
import { Move, ZoomIn, Download, Compass, Layers } from "lucide-react";

const MapView = dynamic(() => import("@/components/MapView"), {
  ssr: false,
  loading: () => (
    <div
      style={{
        height: "calc(100vh - 90px)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--lewa-cream)",
        color: "var(--lewa-muted)",
        gap: 16,
      }}
    >
      <div
        style={{
          width: "40px",
          height: "40px",
          borderRadius: "50%",
          border: "3px solid var(--lewa-border)",
          borderTopColor: "var(--lewa-terracotta)",
          animation: "spin 0.8s linear infinite",
        }}
      />
      <p style={{ fontFamily: "var(--font-serif)", fontStyle: "italic", fontSize: "18px" }}>
        Loading territory coordinates…
      </p>
    </div>
  ),
});

interface HomeRange {
  tiger_id: string;
  name: string;
  sex: string;
  total_captures: number;
  centroid: [number, number];
  polygon: Array<[number, number]>;
  area_sq_km: number;
  area_method: string;
  stations_visited: string[];
  zone_breakdown: Record<string, number>;
  last_seen: string;
}

interface Overlap {
  tiger_a: string;
  tiger_b: string;
  overlap_area_sq_km: number;
}

const TIGER_CLASSIFICATIONS: Array<{ id: string; name: string; color: string; border: string }> = [
  { id: "PTR-T01", name: "Choti Tara", color: "#F97316", border: "#EA580C" },
  { id: "PTR-T02", name: "Baagh Raja", color: "#3B82F6", border: "#2563EB" },
  { id: "PTR-T03", name: "Kanha", color: "#10B981", border: "#059669" },
  { id: "PTR-T04", name: "Sundari", color: "#A855F7", border: "#9333EA" },
  { id: "PTR-T05", name: "Shiv", color: "#F59E0B", border: "#D97706" },
  { id: "PTR-T06", name: "Pari", color: "#EF4444", border: "#DC2626" },
];

export default function MapPage() {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);
  const [ranges, setRanges] = useState<HomeRange[]>([]);
  const [overlaps, setOverlaps] = useState<Overlap[]>([]);
  const [selectedTigerIds, setSelectedTigerIds] = useState<string[]>([
    "PTR-T01",
    "PTR-T02",
    "PTR-T03",
    "PTR-T04",
    "PTR-T05",
    "PTR-T06",
  ]);
  const [selectedRange, setSelectedRange] = useState<HomeRange | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(true);

  useEffect(() => {
    Promise.all([getHomeRanges(), getOverlaps()])
      .then(([r, o]) => {
        setRanges(r);
        setOverlaps(o);
      })
      .catch(console.error);
  }, []);

  const toggleTiger = (id: string) => {
    if (selectedTigerIds.includes(id)) {
      if (selectedTigerIds.length === 1) return; // keep at least 1
      setSelectedTigerIds(selectedTigerIds.filter((tId) => tId !== id));
    } else {
      setSelectedTigerIds([...selectedTigerIds, id]);
    }
  };

  const toggleAll = () => {
    if (selectedTigerIds.length === TIGER_CLASSIFICATIONS.length) {
      setSelectedTigerIds(["PTR-T01"]);
    } else {
      setSelectedTigerIds(TIGER_CLASSIFICATIONS.map((t) => t.id));
    }
  };

  const displayedRanges = ranges.filter((r) => selectedTigerIds.includes(r.tiger_id));

  // Bulletproof Blob-based CSV Export
  const handleExportCSV = () => {
    try {
      const headers = [
        "Tiger ID",
        "Name",
        "Sex",
        "Area (sq km)",
        "Centroid Lat",
        "Centroid Lon",
        "Total Captures",
        "Stations Visited",
        "Last Seen",
      ];

      const dataRows = (ranges.length > 0 ? ranges : []).map((r) => [
        `"${r.tiger_id}"`,
        `"${r.name}"`,
        `"${r.sex}"`,
        r.area_sq_km,
        r.centroid ? r.centroid[0] : "",
        r.centroid ? r.centroid[1] : "",
        r.total_captures,
        r.stations_visited ? r.stations_visited.length : 0,
        `"${r.last_seen}"`,
      ]);

      const csvLines = [headers.join(","), ...dataRows.map((row) => row.join(","))];
      const csvString = csvLines.join("\r\n");

      const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
      const blobUrl = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = blobUrl;
      link.setAttribute("download", "Pench_Tiger_Territory_Data.csv");
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error("Client CSV export error, redirecting to API endpoint", err);
      window.location.href = getExportGeospatialUrl();
    }
  };

  return (
    <>
      <LewaNav forceScrolled={true} />

      <main
        style={{
          position: "relative",
          width: "100%",
          height: "calc(100vh - 90px)",
          marginTop: "90px",
          background: "var(--lewa-cream)",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Harmonious Luxury Header Bar */}
        <div
          style={{
            background: "linear-gradient(135deg, #1C1712 0%, #2A231C 100%)",
            color: "#EFEAE1",
            padding: "14px 28px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "16px",
            borderBottom: "1px solid rgba(239, 234, 225, 0.12)",
            zIndex: 30,
            boxShadow: "0 6px 24px rgba(28, 23, 18, 0.25)",
          }}
        >
          {/* Left: Section Label & Tiger Species Badges */}
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "20px" }}>
            <div
              style={{
                fontSize: "11px",
                fontWeight: 700,
                letterSpacing: "2px",
                textTransform: "uppercase",
                color: "var(--lewa-amber)",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <Layers size={15} style={{ color: "var(--lewa-amber)" }} />
              SPECIES CLASSES ON MAP
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
              {TIGER_CLASSIFICATIONS.map((tiger) => {
                const isSelected = selectedTigerIds.includes(tiger.id);
                return (
                  <button
                    key={tiger.id}
                    onClick={() => toggleTiger(tiger.id)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "6px 14px",
                      borderRadius: "24px",
                      background: isSelected ? "rgba(255, 255, 255, 0.08)" : "rgba(255, 255, 255, 0.03)",
                      border: `1px solid ${isSelected ? tiger.color : "rgba(255, 255, 255, 0.12)"}`,
                      color: isSelected ? "#FFFFFF" : "#A3998E",
                      fontSize: "12px",
                      fontWeight: 600,
                      cursor: "pointer",
                      transition: "all 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
                      boxShadow: isSelected ? `0 2px 10px ${tiger.color}35` : "none",
                    }}
                  >
                    {/* Glowing colored dot */}
                    <span
                      style={{
                        width: "8px",
                        height: "8px",
                        borderRadius: "50%",
                        background: isSelected ? tiger.color : "#7A7067",
                        boxShadow: isSelected ? `0 0 8px ${tiger.color}` : "none",
                        transition: "all 0.25s ease",
                      }}
                    />
                    <span>{tiger.name}</span>
                  </button>
                );
              })}

              <button
                onClick={toggleAll}
                style={{
                  fontSize: "11px",
                  fontWeight: 600,
                  letterSpacing: "1px",
                  color: "#A3998E",
                  background: "transparent",
                  border: "1px dashed rgba(255, 255, 255, 0.2)",
                  padding: "6px 14px",
                  borderRadius: "24px",
                  cursor: "pointer",
                  marginLeft: "4px",
                  transition: "all 0.2s ease",
                }}
              >
                {selectedTigerIds.length === TIGER_CLASSIFICATIONS.length ? "DESELECT ALL" : "SELECT ALL"}
              </button>
            </div>
          </div>

          {/* Right: Export CSV Button */}
          <div>
            <button
              onClick={handleExportCSV}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "10px 22px",
                borderRadius: "30px",
                background: "var(--lewa-terracotta)",
                color: "#FFFFFF",
                border: "none",
                fontSize: "11px",
                fontWeight: 700,
                letterSpacing: "1.5px",
                textTransform: "uppercase",
                cursor: "pointer",
                boxShadow: "0 4px 16px rgba(184, 71, 40, 0.4)",
                transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
              }}
            >
              <Download size={15} />
              EXPORT CSV
            </button>
          </div>
        </div>

        {/* Map Container */}
        <div style={{ position: "relative", flex: 1, width: "100%" }}>
          {/* Onboarding Overlay */}
          {showOnboarding && (
            <div
              onClick={() => setShowOnboarding(false)}
              style={{
                position: "absolute",
                inset: 0,
                zIndex: 20,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "rgba(28, 23, 18, 0.88)",
                backdropFilter: "blur(6px)",
                color: "#fff",
                cursor: "pointer",
                transition: "opacity 0.6s ease",
              }}
            >
              <div style={{ display: "flex", gap: "60px", alignItems: "center", textAlign: "center" }}>
                <div>
                  <Move size={36} style={{ color: "var(--lewa-terracotta)", margin: "0 auto 12px" }} />
                  <div style={{ fontSize: "11px", letterSpacing: "2px", textTransform: "uppercase" }}>
                    Click &amp; Drag to Explore
                  </div>
                </div>

                <div style={{ width: "1px", height: "60px", background: "rgba(255,255,255,0.2)" }} />

                <div>
                  <ZoomIn size={36} style={{ color: "var(--lewa-terracotta)", margin: "0 auto 12px" }} />
                  <div style={{ fontSize: "11px", letterSpacing: "2px", textTransform: "uppercase" }}>
                    Scroll to Zoom In &amp; Out
                  </div>
                </div>
              </div>

              <div
                style={{
                  position: "absolute",
                  bottom: "32px",
                  fontSize: "10px",
                  letterSpacing: "3px",
                  textTransform: "uppercase",
                  opacity: 0.6,
                }}
              >
                CLICK ANYWHERE TO DISMISS
              </div>
            </div>
          )}

          {/* Floating Summary & Details Panel */}
          <div
            style={{
              position: "absolute",
              top: "20px",
              right: "20px",
              zIndex: 15,
              background: "rgba(255, 255, 255, 0.95)",
              backdropFilter: "blur(10px)",
              borderRadius: "8px",
              padding: "20px",
              minWidth: "250px",
              boxShadow: "0 8px 32px rgba(28,23,18,0.12)",
              border: "1px solid var(--lewa-border)",
            }}
          >
            <div
              style={{
                fontSize: "10px",
                letterSpacing: "2px",
                textTransform: "uppercase",
                color: "var(--lewa-muted)",
                fontWeight: 700,
                marginBottom: "8px",
              }}
            >
              Pench Tiger Reserve Summary
            </div>

            <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--lewa-charcoal)" }}>
              Active Classes: {displayedRanges.length} / {ranges.length} Tigers
            </div>

            {overlaps.length > 0 && (
              <div style={{ marginTop: "16px" }}>
                <div
                  style={{
                    fontSize: "10px",
                    letterSpacing: "2px",
                    textTransform: "uppercase",
                    color: "var(--lewa-terracotta)",
                    fontWeight: 700,
                    marginBottom: "6px",
                  }}
                >
                  Territory Overlaps
                </div>
                <div style={{ fontSize: "12px", color: "var(--lewa-body)", lineHeight: "1.5" }}>
                  {overlaps.map((o, i) => (
                    <div key={i} style={{ marginBottom: "4px" }}>
                      <strong>{o.tiger_a}</strong> ↔ <strong>{o.tiger_b}</strong> ({o.overlap_area_sq_km} km²)
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedRange && (
              <div
                style={{
                  marginTop: "16px",
                  paddingTop: "12px",
                  borderTop: "1px solid var(--lewa-border)",
                  fontSize: "12px",
                }}
              >
                <div style={{ fontFamily: "var(--font-serif)", fontWeight: 700, fontSize: "16px" }}>
                  {selectedRange.name} ({selectedRange.tiger_id})
                </div>
                <div style={{ color: "var(--lewa-muted)", marginTop: "2px" }}>
                  Sex: {selectedRange.sex}
                </div>
                <div style={{ color: "var(--lewa-muted)" }}>
                  Territory: {selectedRange.area_sq_km} sq km
                </div>
                <div style={{ color: "var(--lewa-muted)" }}>
                  Centroid: {selectedRange.centroid[0]}, {selectedRange.centroid[1]}
                </div>
                <div style={{ color: "var(--lewa-muted)" }}>
                  Captures: {selectedRange.total_captures}
                </div>
                <div style={{ color: "var(--lewa-muted)" }}>
                  Stations: {selectedRange.stations_visited.length}
                </div>
              </div>
            )}
          </div>

          <MapView
            ranges={displayedRanges}
            onSelect={(r) => setSelectedRange(r)}
          />
        </div>
      </main>
    </>
  );
}
