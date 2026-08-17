"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import LewaNav from "@/components/LewaNav";
import LewaStamp from "@/components/LewaStamp";
import { getSummary, listTigers } from "@/lib/api";
import { setNavigatedFromHome } from "@/lib/navigationTracker";
import {
  Volume2,
  VolumeX,
  Play,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
} from "lucide-react";

interface Summary {
  tigers_identified: number;
  total_captures: number;
  open_alerts: number;
  pending_review: number;
  blanks_filtered: number;
  saved_mb: number;
  saved_minutes: number;
}

interface LionProfile {
  tiger_id: string;
  name: string;
  sex: string;
  total_captures: number;
  last_seen: string | null;
  last_station: string | null;
}

const LION_DATA: Record<
  string,
  { name: string; pride: string; status: string; pop: string; tag: string }
> = {
  "PTR-T01": {
    name: "Simba",
    pride: "Marsh Pride",
    status: "Vulnerable",
    pop: "Resident Dominant",
    tag: "Core Plains",
  },
  "PTR-T02": {
    name: "Scarface",
    pride: "Ridge Pride",
    status: "Vulnerable",
    pop: "Coalition Patrol",
    tag: "Northern Ridge",
  },
  "PTR-T03": {
    name: "Mufasa",
    pride: "Valley Coalition",
    status: "Protected",
    pop: "Territorial Male",
    tag: "Acacia Basin",
  },
  "PTR-T04": {
    name: "Nala",
    pride: "Valley Pride",
    status: "Vulnerable",
    pop: "Alpha Female",
    tag: "Southern Springs",
  },
  "PTR-T05": {
    name: "Kovu",
    pride: "Plains Nomads",
    status: "Monitored",
    pop: "Sub-adult Male",
    tag: "Buffer Zone",
  },
  "PTR-T06": {
    name: "Sarabi",
    pride: "Acacia Pride",
    status: "Protected",
    pop: "Matriarch",
    tag: "Eastern River",
  },
};

const PANEL_LABELS = [
  { id: "hero", label: "Hero", num: "01" },
  { id: "wildlife", label: "Wildlife", num: "02" },
  { id: "prides", label: "Prides", num: "03" },
  { id: "science", label: "Sanctuary", num: "04" },
];

export default function HomePage() {
  const [isMuted, setIsMuted] = useState(true);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [lions, setLions] = useState<LionProfile[]>([]);
  const [selectedLion, setSelectedLion] = useState<string>("PTR-T01");
  const [activePanel, setActivePanel] = useState<number>(0);
  const [isMobile, setIsMobile] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const isLockedRef = useRef<boolean>(false);
  const activePanelRef = useRef<number>(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  activePanelRef.current = activePanel;

  // Check mobile screens
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth <= 768);
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  useEffect(() => {
    setNavigatedFromHome(true);
    getSummary().then(setSummary).catch(console.error);
    listTigers().then(setLions).catch(console.error);
  }, []);

  const navigateToPanel = useCallback((index: number) => {
    if (index < 0 || index >= PANEL_LABELS.length) return;
    if (isLockedRef.current) return;

    isLockedRef.current = true;
    setActivePanel(index);

    // Update location hash silently
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `#${PANEL_LABELS[index].id}`);
    }

    // Lock duration matches CSS transition (900ms)
    setTimeout(() => {
      isLockedRef.current = false;
    }, 950);
  }, []);

  // Listen to hash on mount
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash) {
      const hash = window.location.hash.replace("#", "");
      const foundIndex = PANEL_LABELS.findIndex((p) => p.id === hash);
      if (foundIndex !== -1) {
        setActivePanel(foundIndex);
      }
    }
  }, []);

  // Intercept Wheel Event
  useEffect(() => {
    if (isMobile) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (isLockedRef.current) return;

      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(delta) < 15) return;

      if (delta > 0 && activePanelRef.current < PANEL_LABELS.length - 1) {
        navigateToPanel(activePanelRef.current + 1);
      } else if (delta < 0 && activePanelRef.current > 0) {
        navigateToPanel(activePanelRef.current - 1);
      }
    };

    window.addEventListener("wheel", handleWheel, { passive: false });
    return () => window.removeEventListener("wheel", handleWheel);
  }, [isMobile, navigateToPanel]);

  // Intercept Touch Events
  useEffect(() => {
    if (isMobile) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        touchStartRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
        };
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!touchStartRef.current || isLockedRef.current) return;

      const diffX = touchStartRef.current.x - e.touches[0].clientX;
      const diffY = touchStartRef.current.y - e.touches[0].clientY;
      const primaryDiff = Math.abs(diffY) >= Math.abs(diffX) ? diffY : diffX;

      if (Math.abs(primaryDiff) > 35) {
        e.preventDefault();
        if (primaryDiff > 0 && activePanelRef.current < PANEL_LABELS.length - 1) {
          navigateToPanel(activePanelRef.current + 1);
        } else if (primaryDiff < 0 && activePanelRef.current > 0) {
          navigateToPanel(activePanelRef.current - 1);
        }
        touchStartRef.current = null;
      }
    };

    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: false });
    return () => {
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
    };
  }, [isMobile, navigateToPanel]);

  // Intercept Keyboard Navigation
  useEffect(() => {
    if (isMobile) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isLockedRef.current) return;

      if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key)) {
        if (activePanelRef.current < PANEL_LABELS.length - 1) {
          e.preventDefault();
          navigateToPanel(activePanelRef.current + 1);
        }
      } else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) {
        if (activePanelRef.current > 0) {
          e.preventDefault();
          navigateToPanel(activePanelRef.current - 1);
        }
      } else if (e.key === "Home") {
        e.preventDefault();
        navigateToPanel(0);
      } else if (e.key === "End") {
        e.preventDefault();
        navigateToPanel(PANEL_LABELS.length - 1);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isMobile, navigateToPanel]);

  const toggleSound = () => {
    if (videoRef.current) {
      videoRef.current.muted = !isMuted;
      setIsMuted(!isMuted);
    }
  };

  return (
    <div className="slideshow-viewport">
      {/* Top Navbar */}
      <LewaNav forceScrolled={activePanel > 0} />

      {/* Sliding Track */}
      <div
        className="slideshow-track"
        style={{
          transform: isMobile ? "none" : `translateX(-${activePanel * 100}vw)`,
        }}
      >
        {/* PANEL 0: HERO */}
        <div className="slideshow-panel" id="hero">
          <section className="lewa-hero" style={{ height: "100%" }}>
            <video
              ref={videoRef}
              src="/hero.mp4"
              autoPlay
              loop
              muted={isMuted}
              playsInline
              className="lewa-hero-video"
            />
            <div className="lewa-hero-overlay" />

            <div className="lewa-hero-content">
              <h1 className="lewa-title-hero">
                Their land, <br />
                <span className="font-italic">your adventure.</span>
              </h1>
            </div>

            {/* Watch Film Button (Bottom Left) */}
            <div
              style={{
                position: "absolute",
                bottom: "36px",
                left: "5vw",
                zIndex: 10,
                display: "flex",
                alignItems: "center",
                gap: "12px",
              }}
            >
              <div
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "50%",
                  background: "var(--lewa-terracotta)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#fff",
                }}
              >
                <Play size={14} fill="#fff" />
              </div>
              <span
                style={{
                  color: "#fff",
                  fontSize: "11px",
                  fontWeight: 700,
                  letterSpacing: "2px",
                  textTransform: "uppercase",
                }}
              >
                WATCH THE FILM
              </span>
            </div>

            {/* Center Scroll to Explore Indicator (Bottom Center) */}
            <button
              onClick={() => navigateToPanel(1)}
              className="lewa-hero-stamp-wrap"
              style={{ background: "none", border: "none", cursor: "pointer" }}
            >
              <div
                className="scroll-indicator-bounce"
                style={{
                  width: "48px",
                  height: "48px",
                  borderRadius: "50%",
                  border: "1px solid rgba(255,255,255,0.4)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: "rgba(255,255,255,0.1)",
                  backdropFilter: "blur(4px)",
                }}
              >
                <ChevronDown size={24} style={{ color: "#fff" }} />
              </div>
              <span
                style={{
                  fontSize: "10px",
                  letterSpacing: "3px",
                  textTransform: "uppercase",
                  borderBottom: "1px solid rgba(255,255,255,0.5)",
                  paddingBottom: "2px",
                }}
              >
                SCROLL TO EXPLORE ↓
              </span>
            </button>
          </section>
        </div>

        {/* PANEL 1: WILDLIFE AT LIONSPOT */}
        <div className="slideshow-panel" id="wildlife">
          <section
            className="lewa-split-section"
            style={{ background: "var(--lewa-cream)" }}
          >
            {/* Left Column */}
            <div className="lewa-split-left">
              <div className="lewa-split-content">
                <h2 className="lewa-title-section" style={{ marginBottom: "28px" }}>
                  Wildlife <br />
                  <span className="font-italic">at </span>
                  <span className="text-outline brush-underline">LionSpot</span>
                </h2>

                <blockquote
                  style={{
                    fontFamily: "var(--font-serif)",
                    fontSize: "19px",
                    lineHeight: "1.5",
                    color: "var(--lewa-charcoal)",
                    marginBottom: "24px",
                    fontStyle: "italic",
                  }}
                >
                  &ldquo;Always leave space for wildlife&rdquo; was our founding
                  mantra. And that philosophy has been the genesis of the LionSpot
                  Conservation Sanctuary.
                </blockquote>

                <p
                  style={{
                    color: "var(--lewa-body)",
                    lineHeight: "1.75",
                    marginBottom: "32px",
                  }}
                >
                  We are a dedicated haven for apex predator prides. Powered by
                  automated computer vision and deep whisker spot biometric
                  embeddings, we track, identify, and protect African lion prides
                  without intrusive collars.
                </p>

                <Link
                  href="/identification"
                  className="btn-brush"
                  style={{ width: "fit-content" }}
                >
                  START IDENTIFYING →
                </Link>
              </div>

              <div style={{ marginTop: "48px" }}>
                <LewaStamp />
              </div>
            </div>

            {/* Right Column (Deckle-framed Wildlife Photo) */}
            <div className="lewa-split-right" style={{ alignItems: "center" }}>
              <div className="deckle-frame" style={{ maxWidth: "560px", width: "100%" }}>
                <img
                  src="https://images.unsplash.com/photo-1546182990-dffeafbe841d?auto=format&fit=crop&w=1200&q=80"
                  alt="Wildlife at LionSpot"
                  style={{ height: "480px" }}
                />
              </div>

              {/* Circular SCROLL indicator badge */}
              <div
                style={{
                  position: "absolute",
                  left: "4vw",
                  top: "50%",
                  transform: "translateY(-50%)",
                }}
              >
                <div className="lewa-circle-btn">02 / 04</div>
              </div>
            </div>
          </section>
        </div>

        {/* PANEL 2: BIG FIVE & PRIDES */}
        <div className="slideshow-panel" id="prides">
          <section
            className="lewa-split-section"
            style={{ background: "var(--lewa-ivory)" }}
          >
            {/* Left Column (Wildlife imagery) */}
            <div className="lewa-split-left" style={{ alignItems: "center" }}>
              <div className="deckle-frame" style={{ maxWidth: "540px", width: "100%" }}>
                <img
                  src="https://images.unsplash.com/photo-1534567153574-2b12153a87f0?auto=format&fit=crop&w=1200&q=80"
                  alt="Savanna Predators"
                  style={{ height: "540px" }}
                />
              </div>
              <div style={{ marginTop: "32px" }}>
                <LewaStamp />
              </div>
            </div>

            {/* Right Column (Big Five & Pride Chips) */}
            <div className="lewa-split-right">
              <div className="lewa-split-content">
                <h2 className="lewa-title-md" style={{ marginBottom: "20px" }}>
                  <span className="brush-underline">Big Five</span> country
                </h2>

                <p
                  style={{
                    color: "var(--lewa-body)",
                    lineHeight: "1.7",
                    marginBottom: "32px",
                  }}
                >
                  Whilst we are proud to truly be one of the few destinations where
                  seeing the Big Five is possible, our AI pipeline focuses
                  specifically on individual lion whisker spot patterns, facial
                  biometrics, and scar mapping.
                </p>

                {/* Circular Profile Chips */}
                <div className="pride-chips-container">
                  {Object.entries(LION_DATA)
                    .slice(0, 3)
                    .map(([id, lion]) => (
                      <div
                        key={id}
                        className="pride-chip-item"
                        onClick={() => setSelectedLion(id)}
                        style={{
                          cursor: "pointer",
                          opacity: selectedLion === id ? 1 : 0.75,
                          transition: "opacity 0.3s ease",
                        }}
                      >
                        <div className="pride-chip-avatar">
                          <div className="pride-chip-plus">+</div>
                          <img
                            src={
                              id === "PTR-T01"
                                ? "https://images.unsplash.com/photo-1614027164847-1b28cfe1df60?auto=format&fit=crop&w=400&q=80"
                                : id === "PTR-T02"
                                ? "https://images.unsplash.com/photo-1534188753412-3e26d0d618d6?auto=format&fit=crop&w=400&q=80"
                                : "https://images.unsplash.com/photo-1575550959106-5a7defe28b56?auto=format&fit=crop&w=400&q=80"
                            }
                            alt={lion.name}
                          />
                        </div>

                        <div className="pride-chip-info">
                          <h4>{lion.name}</h4>
                          <div className="pride-chip-stats">
                            <div>
                              <span>PRIDE:</span> {lion.pride}
                            </div>
                            <div>
                              <span>STATUS:</span> {lion.status}
                            </div>
                            <div>
                              <span>TERRITORY:</span> {lion.tag}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>

                <div style={{ marginTop: "32px" }}>
                  <Link href="/map" className="btn-pill-light">
                    EXPLORE ALL PRIDES ON MAP →
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* PANEL 3: SANCTUARY & LIVE STATS */}
        <div className="slideshow-panel" id="science">
          <section
            className="lewa-split-section"
            style={{ background: "var(--lewa-cream)" }}
          >
            {/* Left Column */}
            <div className="lewa-split-left">
              <div className="lewa-split-content">
                <h2 className="lewa-title-md" style={{ marginBottom: "24px" }}>
                  LionSpot, a premier conservation territory recognized for{" "}
                  <span className="font-italic">biodiversity.</span>
                </h2>

                <p
                  style={{
                    color: "var(--lewa-body)",
                    lineHeight: "1.75",
                    marginBottom: "20px",
                  }}
                >
                  The LionSpot Conservancy spans vast savanna acreage elevated for
                  rich wildlife corridors. From river valleys to open grassland,
                  LionSpot harbors flourishing lion prides and diverse wildlife.
                </p>

                <p
                  style={{
                    color: "var(--lewa-muted)",
                    fontSize: "14px",
                    lineHeight: "1.7",
                    marginBottom: "32px",
                  }}
                >
                  These ecosystems support continuous camera trap arrays, automated
                  triage, and intelligent anomaly alerting.
                </p>

                {/* Live Stats */}
                {summary && (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "16px",
                      background: "#fff",
                      padding: "24px",
                      borderRadius: "8px",
                      boxShadow: "0 4px 20px rgba(28,23,18,0.06)",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontFamily: "var(--font-serif)",
                          fontSize: "32px",
                          color: "var(--lewa-terracotta)",
                        }}
                      >
                        {summary.tigers_identified}
                      </div>
                      <div
                        style={{
                          fontSize: "10px",
                          letterSpacing: "1.5px",
                          textTransform: "uppercase",
                          color: "var(--lewa-muted)",
                        }}
                      >
                        Resident Lions Tracked
                      </div>
                    </div>

                    <div>
                      <div
                        style={{
                          fontFamily: "var(--font-serif)",
                          fontSize: "32px",
                          color: "var(--lewa-charcoal)",
                        }}
                      >
                        {summary.total_captures.toLocaleString()}
                      </div>
                      <div
                        style={{
                          fontSize: "10px",
                          letterSpacing: "1.5px",
                          textTransform: "uppercase",
                          color: "var(--lewa-muted)",
                        }}
                      >
                        Camera Trap Captures
                      </div>
                    </div>

                    <div>
                      <div
                        style={{
                          fontFamily: "var(--font-serif)",
                          fontSize: "32px",
                          color: "var(--lewa-amber)",
                        }}
                      >
                        {summary.blanks_filtered}
                      </div>
                      <div
                        style={{
                          fontSize: "10px",
                          letterSpacing: "1.5px",
                          textTransform: "uppercase",
                          color: "var(--lewa-muted)",
                        }}
                      >
                        Empty Blanks Filtered
                      </div>
                    </div>

                    <div>
                      <div
                        style={{
                          fontFamily: "var(--font-serif)",
                          fontSize: "32px",
                          color: "var(--lewa-charcoal)",
                        }}
                      >
                        {summary.saved_mb} MB
                      </div>
                      <div
                        style={{
                          fontSize: "10px",
                          letterSpacing: "1.5px",
                          textTransform: "uppercase",
                          color: "var(--lewa-muted)",
                        }}
                      >
                        Bandwidth Saved
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column (Wildlife landscape photo) */}
            <div className="lewa-split-right" style={{ padding: "0" }}>
              <img
                src="https://images.unsplash.com/photo-1557050543-4d5f4e07ef46?auto=format&fit=crop&w=1400&q=80"
                alt="LionSpot Biodiversity"
                style={{
                  width: "100%",
                  height: "100%",
                  minHeight: "600px",
                  objectFit: "cover",
                }}
              />
            </div>
          </section>
        </div>
      </div>

      {/* Floating Navigation Dots (Panel Selectors) */}
      {!isMobile && (
        <div className="slideshow-nav-dots">
          {PANEL_LABELS.map((panel, idx) => (
            <button
              key={panel.id}
              onClick={() => navigateToPanel(idx)}
              className={`slideshow-dot ${activePanel === idx ? "active" : ""}`}
              title={`Jump to ${panel.label}`}
            >
              <span className="slideshow-dot-number">{panel.num}</span>
              <span>{panel.label.toUpperCase()}</span>
            </button>
          ))}
        </div>
      )}

      {/* Floating Side Arrows */}
      {!isMobile && activePanel > 0 && (
        <button
          onClick={() => navigateToPanel(activePanel - 1)}
          className="slideshow-arrow slideshow-arrow-left"
          title="Previous Panel"
        >
          <ChevronLeft size={22} />
        </button>
      )}
      {!isMobile && activePanel < PANEL_LABELS.length - 1 && (
        <button
          onClick={() => navigateToPanel(activePanel + 1)}
          className="slideshow-arrow slideshow-arrow-right"
          title="Next Panel"
        >
          <ChevronRight size={22} />
        </button>
      )}

      {/* Bottom Left Social Icons */}
      <div className="lewa-socials">
        <span style={{ cursor: "pointer", fontWeight: 700 }}>FB</span>
        <span style={{ cursor: "pointer", fontWeight: 700 }}>IG</span>
        <span style={{ cursor: "pointer", fontWeight: 700 }}>X</span>
        <span style={{ cursor: "pointer", fontWeight: 700 }}>YT</span>
      </div>

      {/* Bottom Right Audio Toggle */}
      <button
        onClick={toggleSound}
        className="lewa-sound-toggle"
        title={isMuted ? "Unmute Ambient Sound" : "Mute Sound"}
      >
        {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
      </button>
    </div>
  );
}
