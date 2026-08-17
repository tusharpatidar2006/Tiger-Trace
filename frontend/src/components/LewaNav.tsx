"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Upload } from "lucide-react";
import VideoUploadModal from "./VideoUploadModal";

export default function LewaNav() {
  const [scrolled, setScrolled] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 60);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <>
      <header className={`lewa-nav ${scrolled ? "scrolled" : ""}`}>
        {/* Left side */}
        <div className="lewa-nav-left">
          <a href="identification" className="btn-brush">
            IDENTIFY LION
          </a>
          <button
            onClick={() => setModalOpen(true)}
            className="btn-pill-light"
            style={{ padding: "6px 14px", fontSize: "10px" }}
          >
            <Upload size={12} /> UPLOAD VIDEO
          </button>
          <a href="#wildlife" className="lewa-nav-link active">
            WILDLIFE
          </a>
        </div>

        {/* Center Wordmark */}
        <Link href="/" className="lewa-nav-logo">
          <h1>LionSpot</h1>
          <p>WHISKER SPOT BIOMETRICS · AI</p>
        </Link>

        {/* Right side */}
        <div className="lewa-nav-right">
          <a href="#science" className="lewa-nav-link">
            OUR SCIENCE
          </a>
          <Link href="/map" className="lewa-nav-link">
            TERRITORY
          </Link>
          <Link href="/alerts" className="lewa-nav-link">
            ALERTS
          </Link>
          <Link href="/triage" className="lewa-nav-link">
            TRIAGE
          </Link>
        </div>
      </header>

      {/* Video Upload Modal */}
      <VideoUploadModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onVideoUploaded={() => {
          // Force reload or event dispatch
          window.location.reload();
        }}
      />
    </>
  );
}
