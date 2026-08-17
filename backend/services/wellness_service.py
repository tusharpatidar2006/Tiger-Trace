"""
🌡️ Tiger Wellness Score Engine
Computes a single 0-100 composite health/wellbeing index per tiger.

Scoring Formula (weighted composite):
  - Capture Regularity  : 25%  → 100 if seen within expected interval
  - Territory Stability  : 25%  → 100 if home range unchanged
  - Zone Safety          : 20%  → 100 if core-only, 60 if buffer, 20 if village-adjacent
  - Absence Duration     : 15%  → 100 if recently seen, 0 if absent > 2× normal
  - Movement Consistency : 15%  → 100 if consistent pattern, drops with erratic new-station visits
"""
import math
from datetime import datetime, timedelta
from sqlalchemy.orm import Session
from database import Tiger, Capture, Alert


# ── Pench Reserve zone boundaries ──────────────────────────────────────────
CORE_LAT_MIN, CORE_LAT_MAX = 21.72, 21.88
CORE_LON_MIN, CORE_LON_MAX = 79.35, 79.52
VILLAGE_ADJACENT_STATIONS = {"ST-03", "ST-04", "ST-06", "ST-07", "ST-08", "ST-09"}


def _classify_zone(lat: float, lon: float) -> str:
    if CORE_LAT_MIN <= lat <= CORE_LAT_MAX and CORE_LON_MIN <= lon <= CORE_LON_MAX:
        return "core"
    return "buffer"


def _haversine(lat1, lon1, lat2, lon2) -> float:
    R = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2) ** 2
    return round(R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


def compute_wellness_scores(db: Session) -> list[dict]:
    """
    Compute a 0-100 wellness score for every registered tiger.
    Returns a sorted list (worst first) for dashboard display.
    """
    now = datetime.utcnow()
    tigers = db.query(Tiger).all()
    results = []

    for tiger in tigers:
        all_caps = (
            db.query(Capture)
            .filter(Capture.tiger_id == tiger.tiger_id)
            .order_by(Capture.timestamp)
            .all()
        )
        if not all_caps:
            results.append(_build_result(tiger, 0, {
                "regularity": 0, "stability": 0, "safety": 0,
                "absence": 0, "consistency": 0
            }, "No capture data", "critical", []))
            continue

        recent_window = timedelta(days=30)
        recent = [c for c in all_caps if c.timestamp >= now - recent_window]
        historical = [c for c in all_caps if c.timestamp < now - recent_window]

        # ── Factor 1: Capture Regularity (25%) ──────────────────────────
        # How often is this tiger being seen relative to its own baseline?
        dates = sorted(c.timestamp for c in all_caps)
        if len(dates) >= 2:
            total_span = (dates[-1] - dates[0]).days or 1
            avg_interval = total_span / (len(dates) - 1)
            days_since_last = (now - dates[-1]).days
            if avg_interval > 0:
                ratio = days_since_last / avg_interval
                regularity_score = max(0, min(100, 100 - (ratio - 1) * 40))
            else:
                regularity_score = 100 if days_since_last < 30 else 50
        else:
            days_since_last = (now - dates[0]).days
            regularity_score = max(0, 100 - days_since_last * 2)

        # ── Factor 2: Territory Stability (25%) ─────────────────────────
        # Has the tiger's centroid shifted significantly?
        if historical and recent:
            hist_lat = sum(c.latitude for c in historical) / len(historical)
            hist_lon = sum(c.longitude for c in historical) / len(historical)
            rec_lat = sum(c.latitude for c in recent) / len(recent)
            rec_lon = sum(c.longitude for c in recent) / len(recent)
            shift_km = _haversine(hist_lat, hist_lon, rec_lat, rec_lon)
            # 0 shift = 100, 10km shift = 50, 20km+ shift = 0
            stability_score = max(0, min(100, 100 - shift_km * 5))
        else:
            stability_score = 80  # No comparison baseline → assume stable

        # ── Factor 3: Zone Safety (20%) ─────────────────────────────────
        # What zone is the tiger most recently active in?
        recent_for_zone = recent if recent else all_caps[-5:]
        zone_counts = {"core": 0, "buffer": 0, "village_adjacent": 0}
        for c in recent_for_zone:
            z = c.zone or _classify_zone(c.latitude, c.longitude)
            if c.station_id in VILLAGE_ADJACENT_STATIONS:
                z = "village_adjacent"
            zone_counts[z] = zone_counts.get(z, 0) + 1
        total_zone = sum(zone_counts.values()) or 1
        safety_score = (
            (zone_counts["core"] / total_zone) * 100 +
            (zone_counts["buffer"] / total_zone) * 60 +
            (zone_counts["village_adjacent"] / total_zone) * 20
        )

        # ── Factor 4: Absence Duration (15%) ────────────────────────────
        days_absent = (now - dates[-1]).days
        if days_absent <= 7:
            absence_score = 100
        elif days_absent <= 30:
            absence_score = max(0, 100 - (days_absent - 7) * 3.5)
        elif days_absent <= 90:
            absence_score = max(0, 20 - (days_absent - 30) * 0.33)
        else:
            absence_score = 0

        # ── Factor 5: Movement Consistency (15%) ────────────────────────
        # How many new stations has this tiger visited in the recent period
        # compared to its historical pattern?
        hist_stations = {c.station_id for c in historical}
        new_stations_count = sum(1 for c in recent if c.station_id not in hist_stations) if historical else 0
        if len(recent) > 0 and historical:
            new_station_ratio = new_stations_count / len(recent)
            consistency_score = max(0, 100 - new_station_ratio * 200)
        else:
            consistency_score = 85  # No comparison data

        # ── Weighted Composite ──────────────────────────────────────────
        composite = (
            regularity_score * 0.25 +
            stability_score * 0.25 +
            safety_score * 0.20 +
            absence_score * 0.15 +
            consistency_score * 0.15
        )
        composite = round(max(0, min(100, composite)), 1)

        # Determine status label & factors
        if composite >= 75:
            status = "healthy"
            label = "Healthy & Stable"
        elif composite >= 50:
            status = "monitoring"
            label = "Under Monitoring"
        elif composite >= 25:
            status = "at_risk"
            label = "⚠️ At Risk"
        else:
            status = "critical"
            label = "🚨 Critical"

        # Active unresolved alerts for this tiger
        open_alerts = (
            db.query(Alert)
            .filter(Alert.tiger_id == tiger.tiger_id, Alert.resolved == False)
            .all()
        )
        alert_summaries = [
            {"type": a.alert_type, "severity": a.severity, "message": a.message}
            for a in open_alerts
        ]

        factors = {
            "regularity": round(regularity_score, 1),
            "stability": round(stability_score, 1),
            "safety": round(safety_score, 1),
            "absence": round(absence_score, 1),
            "consistency": round(consistency_score, 1),
        }

        results.append(_build_result(tiger, composite, factors, label, status, alert_summaries))

    # Sort: worst first so critical tigers are at the top
    results.sort(key=lambda x: x["score"])
    return results


def _build_result(tiger, score, factors, label, status, alerts):
    return {
        "tiger_id": tiger.tiger_id,
        "name": tiger.name,
        "sex": tiger.sex,
        "score": score,
        "status": status,
        "label": label,
        "factors": factors,
        "open_alerts": alerts,
    }
