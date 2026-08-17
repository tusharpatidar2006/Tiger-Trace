"""
🔮 Conflict Prediction Engine
Predicts where tiger-human conflicts are likely to occur in the next 7 days
by projecting each tiger's recent movement trajectory forward and computing
proximity to village-adjacent zones.

No complex ML required — uses linear vector extrapolation of centroid movement.
"""
import math
from datetime import datetime, timedelta
from sqlalchemy.orm import Session
from database import Tiger, Capture


# ── Pench Reserve boundaries & village coordinates ─────────────────────────
CORE_LAT_MIN, CORE_LAT_MAX = 21.72, 21.88
CORE_LON_MIN, CORE_LON_MAX = 79.35, 79.52

# Known villages / settlement centroids near Pench buffer
VILLAGE_LOCATIONS = [
    {"name": "Khapa", "lat": 21.695, "lon": 79.385, "population": "medium"},
    {"name": "Turia Gate", "lat": 21.735, "lon": 79.345, "population": "large"},
    {"name": "Sillari Gate", "lat": 21.865, "lon": 79.520, "population": "large"},
    {"name": "Rawanwadi", "lat": 21.715, "lon": 79.500, "population": "small"},
    {"name": "Jam", "lat": 21.705, "lon": 79.460, "population": "medium"},
    {"name": "Kolitmara", "lat": 21.890, "lon": 79.475, "population": "small"},
]

VILLAGE_ADJACENT_STATIONS = {"ST-03", "ST-04", "ST-06", "ST-07", "ST-08", "ST-09"}


def _haversine(lat1, lon1, lat2, lon2) -> float:
    R = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2) ** 2
    return round(R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


def _compute_movement_vector(captures_ordered: list, window_days: int = 14):
    """
    Compute the movement direction vector from centroid of older captures
    to centroid of recent captures within the window.
    Returns (delta_lat_per_day, delta_lon_per_day, speed_km_per_day).
    """
    now = datetime.utcnow()
    cutoff_recent = now - timedelta(days=window_days)
    cutoff_older = now - timedelta(days=window_days * 2)

    recent = [c for c in captures_ordered if c.timestamp >= cutoff_recent]
    older = [c for c in captures_ordered if cutoff_older <= c.timestamp < cutoff_recent]

    if not recent or not older:
        return None, None, 0.0

    rec_lat = sum(c.latitude for c in recent) / len(recent)
    rec_lon = sum(c.longitude for c in recent) / len(recent)
    old_lat = sum(c.latitude for c in older) / len(older)
    old_lon = sum(c.longitude for c in older) / len(older)

    dist_km = _haversine(old_lat, old_lon, rec_lat, rec_lon)
    delta_lat = (rec_lat - old_lat) / window_days
    delta_lon = (rec_lon - old_lon) / window_days
    speed = dist_km / window_days if window_days > 0 else 0

    return delta_lat, delta_lon, speed


def compute_conflict_predictions(db: Session) -> dict:
    """
    For each tiger, project 7-day movement and compute conflict risk
    with nearby villages. Returns risk zones and per-tiger predictions.
    """
    now = datetime.utcnow()
    tigers = db.query(Tiger).all()
    prediction_horizon_days = 7

    tiger_predictions = []
    risk_zones = []  # For heatmap rendering

    for tiger in tigers:
        all_caps = (
            db.query(Capture)
            .filter(Capture.tiger_id == tiger.tiger_id)
            .order_by(Capture.timestamp)
            .all()
        )
        if len(all_caps) < 3:
            continue

        # Current position (most recent centroid)
        recent_5 = all_caps[-5:]
        current_lat = sum(c.latitude for c in recent_5) / len(recent_5)
        current_lon = sum(c.longitude for c in recent_5) / len(recent_5)

        # Movement vector
        delta_lat, delta_lon, speed_km_per_day = _compute_movement_vector(all_caps)

        if delta_lat is None:
            # Stationary tiger — use current position only
            projected_lat = current_lat
            projected_lon = current_lon
            movement_label = "stationary"
        else:
            projected_lat = current_lat + delta_lat * prediction_horizon_days
            projected_lon = current_lon + delta_lon * prediction_horizon_days
            movement_label = "moving"

        # Determine direction of movement
        if delta_lat is not None:
            angle = math.degrees(math.atan2(delta_lon, delta_lat))
            if angle < 0:
                angle += 360
            dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]
            direction = dirs[int((angle + 22.5) / 45) % 8]
        else:
            direction = "stationary"

        # Compute conflict risk with each village
        village_risks = []
        max_risk = 0.0
        closest_village = None

        for village in VILLAGE_LOCATIONS:
            # Distance from projected position to village
            proj_dist = _haversine(projected_lat, projected_lon, village["lat"], village["lon"])
            # Distance from current position to village
            curr_dist = _haversine(current_lat, current_lon, village["lat"], village["lon"])

            # Risk = inverse distance, scaled 0-100
            # Within 2km = extreme risk, 5km = high, 10km = medium, >15km = low
            if proj_dist <= 0.5:
                risk = 100.0
            elif proj_dist <= 2:
                risk = 95 - (proj_dist - 0.5) * 10
            elif proj_dist <= 5:
                risk = 80 - (proj_dist - 2) * 10
            elif proj_dist <= 10:
                risk = 50 - (proj_dist - 5) * 6
            elif proj_dist <= 15:
                risk = 20 - (proj_dist - 10) * 3
            else:
                risk = max(0, 5 - (proj_dist - 15) * 0.5)

            # Approaching bonus: if tiger is moving TOWARD the village
            if curr_dist > proj_dist:
                risk = min(100, risk * 1.25)

            risk = round(risk, 1)

            village_risks.append({
                "village_name": village["name"],
                "village_lat": village["lat"],
                "village_lon": village["lon"],
                "current_distance_km": curr_dist,
                "projected_distance_km": proj_dist,
                "approaching": curr_dist > proj_dist,
                "risk_score": risk,
            })

            if risk > max_risk:
                max_risk = risk
                closest_village = village["name"]

        # Overall conflict risk for this tiger
        if max_risk >= 70:
            risk_level = "high"
        elif max_risk >= 40:
            risk_level = "medium"
        else:
            risk_level = "low"

        # Add risk zone for heatmap (circles around projected position)
        risk_zones.append({
            "tiger_id": tiger.tiger_id,
            "name": tiger.name,
            "center": [projected_lat, projected_lon],
            "current_position": [current_lat, current_lon],
            "radius_km": max(1, speed_km_per_day * prediction_horizon_days) if speed_km_per_day else 3,
            "risk_level": risk_level,
            "risk_score": max_risk,
        })

        tiger_predictions.append({
            "tiger_id": tiger.tiger_id,
            "name": tiger.name,
            "current_position": [round(current_lat, 5), round(current_lon, 5)],
            "projected_position": [round(projected_lat, 5), round(projected_lon, 5)],
            "movement_direction": direction,
            "speed_km_per_day": round(speed_km_per_day, 2) if speed_km_per_day else 0,
            "movement_status": movement_label,
            "overall_risk_level": risk_level,
            "max_risk_score": max_risk,
            "closest_village_at_risk": closest_village,
            "village_risks": sorted(village_risks, key=lambda x: x["risk_score"], reverse=True),
        })

    # Global conflict hotspots (aggregate risk across all tigers per village)
    village_aggregate_risk = {}
    for pred in tiger_predictions:
        for vr in pred["village_risks"]:
            name = vr["village_name"]
            if name not in village_aggregate_risk:
                village_aggregate_risk[name] = {
                    "village_name": name,
                    "lat": vr["village_lat"],
                    "lon": vr["village_lon"],
                    "max_risk": 0,
                    "contributing_tigers": [],
                }
            if vr["risk_score"] > village_aggregate_risk[name]["max_risk"]:
                village_aggregate_risk[name]["max_risk"] = vr["risk_score"]
            if vr["risk_score"] >= 30:
                village_aggregate_risk[name]["contributing_tigers"].append({
                    "tiger_id": pred["tiger_id"],
                    "name": pred["name"],
                    "risk_score": vr["risk_score"],
                    "approaching": vr["approaching"],
                })

    hotspots = sorted(village_aggregate_risk.values(), key=lambda x: x["max_risk"], reverse=True)

    return {
        "prediction_horizon_days": prediction_horizon_days,
        "generated_at": now.isoformat(),
        "tiger_predictions": tiger_predictions,
        "risk_zones": risk_zones,
        "village_hotspots": hotspots,
        "villages": VILLAGE_LOCATIONS,
    }
