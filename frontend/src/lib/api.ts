const API_BASE = "http://localhost:8000";

async function fetchAPI<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      ...options?.headers,
    },
  });
  if (!res.ok) {
    throw new Error(`API error: ${res.status} ${res.statusText}`);
  }
  return res.json();
}

// Dashboard
export async function getSummary() {
  return fetchAPI<{
    tigers_identified: number;
    total_captures: number;
    open_alerts: number;
    pending_review: number;
    blanks_filtered: number;
    saved_mb: number;
    saved_minutes: number;
  }>("/api/summary");
}

// Triage
export async function runTriage() {
  return fetchAPI<{
    total_images: number;
    blanks_removed: number;
    retained: number;
    saved_mb: number;
    saved_minutes: number;
    log: Array<{ file: string; status: string; confidence: number }>;
    alert_summary?: unknown;
  }>("/api/triage/run", { method: "POST" });
}

export async function getTriageHistory() {
  return fetchAPI<
    Array<{
      id: number;
      run_at: string;
      total_images: number;
      blanks_removed: number;
      retained: number;
      saved_mb: number;
      saved_minutes: number;
    }>
  >("/api/triage/history");
}

// Identification
export async function identifyTiger(file: File) {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_BASE}/api/identify`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

export async function listTigers() {
  return fetchAPI<
    Array<{
      tiger_id: string;
      name: string;
      sex: string;
      total_captures: number;
      last_seen: string | null;
      last_station: string | null;
    }>
  >("/api/tigers");
}

export async function getTiger(tigerId: string) {
  return fetchAPI<{
    tiger_id: string;
    name: string;
    sex: string;
    total_captures: number;
    captures: Array<{
      station_id: string;
      timestamp: string;
      zone: string;
      image: string;
      lat: number;
      lon: number;
      confidence: number;
    }>;
  }>(`/api/tigers/${tigerId}`);
}

export async function getReviewQueue() {
  return fetchAPI<
    Array<{
      id: number;
      image_path: string;
      station_id: string;
      timestamp: string;
      top_match_id: string;
      top_match_confidence: number;
      alt_match_id: string;
      alt_match_confidence: number;
    }>
  >("/api/review-queue");
}

export async function resolveReview(itemId: number, action: string, tigerId?: string) {
  const params = new URLSearchParams({ action });
  if (tigerId) params.append("tiger_id", tigerId);
  return fetchAPI(`/api/review-queue/${itemId}/resolve?${params}`, { method: "POST" });
}

// Geospatial
export async function getHomeRanges() {
  return fetchAPI<
    Array<{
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
    }>
  >("/api/geospatial/home-ranges");
}

export async function getOverlaps() {
  return fetchAPI<
    Array<{
      tiger_a: string;
      tiger_b: string;
      overlap_area_sq_km: number;
    }>
  >("/api/geospatial/overlaps");
}

// Alerts
export async function getAlerts() {
  return fetchAPI<
    Array<{
      id: number;
      tiger_id: string;
      alert_type: string;
      severity: string;
      message: string;
      evidence: Record<string, unknown>;
      confidence: number;
      created_at: string;
      resolved: boolean;
    }>
  >("/api/alerts");
}

export async function resolveAlert(alertId: number) {
  return fetchAPI(`/api/alerts/${alertId}/resolve`, { method: "POST" });
}

export async function runAlertEngine() {
  return fetchAPI("/api/alerts/run", { method: "POST" });
}

export function getExportAlertsUrl() {
  return `${API_BASE}/api/export/alerts`;
}

export function getExportGeospatialUrl() {
  return `${API_BASE}/api/export/geospatial`;
}

export async function uploadVideo(file: File) {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_BASE}/api/upload-video`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) throw new Error(`Video upload error: ${res.statusText}`);
  return res.json();
}

// ── Unique Feature 1: Tiger Wellness Scores ─────────────────────────────

export interface WellnessScore {
  tiger_id: string;
  name: string;
  sex: string;
  score: number;
  status: string;
  label: string;
  factors: {
    regularity: number;
    stability: number;
    safety: number;
    absence: number;
    consistency: number;
  };
  open_alerts: Array<{ type: string; severity: string; message: string }>;
}

export async function getWellnessScores() {
  return fetchAPI<WellnessScore[]>("/api/wellness-scores");
}

// ── Unique Feature 2: Narrative Intelligence Reports ────────────────────

export interface NarrativeReport {
  tiger_id: string;
  name: string;
  sex: string;
  title: string;
  severity: string;
  narrative: string;
  recommended_action: string;
  key_facts: Array<{ label: string; value: string }>;
  generated_at: string;
}

export async function getNarratives() {
  return fetchAPI<NarrativeReport[]>("/api/narratives");
}

export async function getNarrative(tigerId: string) {
  return fetchAPI<NarrativeReport>(`/api/narratives/${tigerId}`);
}

// ── Unique Feature 3: Conflict Prediction Engine ────────────────────────

export interface ConflictPrediction {
  prediction_horizon_days: number;
  generated_at: string;
  tiger_predictions: Array<{
    tiger_id: string;
    name: string;
    current_position: [number, number];
    projected_position: [number, number];
    movement_direction: string;
    speed_km_per_day: number;
    movement_status: string;
    overall_risk_level: string;
    max_risk_score: number;
    closest_village_at_risk: string | null;
    village_risks: Array<{
      village_name: string;
      village_lat: number;
      village_lon: number;
      current_distance_km: number;
      projected_distance_km: number;
      approaching: boolean;
      risk_score: number;
    }>;
  }>;
  risk_zones: Array<{
    tiger_id: string;
    name: string;
    center: [number, number];
    current_position: [number, number];
    radius_km: number;
    risk_level: string;
    risk_score: number;
  }>;
  village_hotspots: Array<{
    village_name: string;
    lat: number;
    lon: number;
    max_risk: number;
    contributing_tigers: Array<{
      tiger_id: string;
      name: string;
      risk_score: number;
      approaching: boolean;
    }>;
  }>;
  villages: Array<{
    name: string;
    lat: number;
    lon: number;
    population: string;
  }>;
}

export async function getConflictPredictions() {
  return fetchAPI<ConflictPrediction>("/api/predictions/conflict");
}
