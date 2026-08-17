"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";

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

const TIGER_COLORS: Record<string, string> = {
  "PTR-T01": "#f97316",
  "PTR-T02": "#3b82f6",
  "PTR-T03": "#10b981",
  "PTR-T04": "#8b5cf6",
  "PTR-T05": "#ef4444",
  "PTR-T06": "#f59e0b",
};

function getColor(tigerId: string): string {
  return TIGER_COLORS[tigerId] || "#94a3b8";
}

interface MapViewProps {
  ranges: HomeRange[];
  onSelect: (range: HomeRange | null) => void;
}

export default function MapView({ ranges, onSelect }: MapViewProps) {
  const mapRef = useRef<L.Map | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [21.78, 79.45],
      zoom: 11,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || ranges.length === 0) return;

    // Clear existing layers (except tile layer)
    map.eachLayer((layer) => {
      if (!(layer instanceof L.TileLayer)) {
        map.removeLayer(layer);
      }
    });

    const bounds: L.LatLng[] = [];

    ranges.forEach((range) => {
      const color = getColor(range.tiger_id);

      // Draw polygon
      if (range.polygon && range.polygon.length >= 3) {
        const latLngs: L.LatLngExpression[] = range.polygon.map(
          (p) => [p[0], p[1]] as L.LatLngExpression
        );

        const polygon = L.polygon(latLngs, {
          color: color,
          fillColor: color,
          fillOpacity: 0.15,
          weight: 2,
          opacity: 0.8,
        }).addTo(map);

        polygon.on("click", () => onSelect(range));

        polygon.bindTooltip(
          `<strong>${range.name}</strong><br/>${range.tiger_id}<br/>${range.area_sq_km} sq km`,
          { sticky: true }
        );

        latLngs.forEach((ll) => {
          bounds.push(L.latLng(ll as [number, number]));
        });
      }

      // Draw centroid marker
      if (range.centroid) {
        const marker = L.circleMarker(
          [range.centroid[0], range.centroid[1]],
          {
            radius: 8,
            fillColor: color,
            color: "#fff",
            weight: 2,
            fillOpacity: 1,
          }
        ).addTo(map);

        marker.bindPopup(
          `<div style="font-family:Inter,sans-serif;font-size:13px;">
            <strong style="font-size:15px;">${range.name}</strong><br/>
            <code>${range.tiger_id}</code> • ${range.sex}<br/>
            <hr style="margin:6px 0;border-color:#e2e8f0"/>
            <b>Area:</b> ${range.area_sq_km} sq km<br/>
            <b>Captures:</b> ${range.total_captures}<br/>
            <b>Stations:</b> ${range.stations_visited.length}<br/>
            <b>Last Seen:</b> ${new Date(range.last_seen).toLocaleDateString()}
          </div>`
        );

        marker.on("click", () => onSelect(range));

        bounds.push(L.latLng(range.centroid[0], range.centroid[1]));
      }
    });

    // Fit bounds
    if (bounds.length > 0) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [30, 30] });
    }
  }, [ranges, onSelect]);

  return (
    <div
      ref={containerRef}
      style={{ width: "100%", height: "100%", minHeight: 500 }}
    />
  );
}
