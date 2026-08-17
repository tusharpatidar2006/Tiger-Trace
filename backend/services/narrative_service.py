"""
📖 Tiger Life Story — Narrative Intelligence Report Generator
Auto-generates natural-language intelligence briefs for each tiger,
turning raw database metrics into readable case-file paragraphs
that a Forest Officer or non-technical judge can immediately understand.
"""
from datetime import datetime, timedelta
import math
from sqlalchemy.orm import Session
from database import Tiger, Capture, Alert


CORE_LAT_MIN, CORE_LAT_MAX = 21.72, 21.88
CORE_LON_MIN, CORE_LON_MAX = 79.35, 79.52
VILLAGE_ADJACENT_STATIONS = {"ST-03", "ST-04", "ST-06", "ST-07", "ST-08", "ST-09"}


def _haversine(lat1, lon1, lat2, lon2) -> float:
    R = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2) ** 2
    return round(R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


def _sex_pronoun(sex: str) -> tuple[str, str, str]:
    """Returns (subject, object, possessive) pronouns."""
    if sex and sex.lower() == "female":
        return ("She", "her", "Her")
    elif sex and sex.lower() == "male":
        return ("He", "him", "His")
    return ("They", "them", "Their")


def _zone_label(zone: str) -> str:
    labels = {"core": "core zone", "buffer": "buffer zone", "village_adjacent": "village-adjacent zone"}
    return labels.get(zone, zone or "unknown zone")


def generate_narratives(db: Session) -> list[dict]:
    """Generate narrative intelligence reports for all tigers."""
    now = datetime.utcnow()
    tigers = db.query(Tiger).all()
    reports = []

    for tiger in tigers:
        all_caps = (
            db.query(Capture)
            .filter(Capture.tiger_id == tiger.tiger_id)
            .order_by(Capture.timestamp)
            .all()
        )
        if not all_caps:
            reports.append({
                "tiger_id": tiger.tiger_id,
                "name": tiger.name,
                "title": f"Intelligence Brief — {tiger.name} ({tiger.tiger_id})",
                "severity": "low",
                "narrative": f"No capture data is available for {tiger.name} ({tiger.tiger_id}). This individual has been enrolled but has not yet been recorded by any camera trap station.",
                "recommended_action": f"Verify enrollment status and check camera trap coverage in expected habitat.",
                "key_facts": [],
            })
            continue

        subj, obj, poss = _sex_pronoun(tiger.sex)
        recent_window = timedelta(days=30)
        recent = [c for c in all_caps if c.timestamp >= now - recent_window]
        historical = [c for c in all_caps if c.timestamp < now - recent_window]

        # Basic stats
        total_captures = len(all_caps)
        unique_stations = list({c.station_id for c in all_caps})
        last_capture = all_caps[-1]
        days_since_last = (now - last_capture.timestamp).days
        first_capture = all_caps[0]
        monitoring_span_days = (now - first_capture.timestamp).days

        # Zone breakdown
        zone_counts = {}
        for c in all_caps:
            z = c.zone or ("core" if CORE_LAT_MIN <= c.latitude <= CORE_LAT_MAX and CORE_LON_MIN <= c.longitude <= CORE_LON_MAX else "buffer")
            if c.station_id in VILLAGE_ADJACENT_STATIONS:
                z = "village_adjacent"
            zone_counts[z] = zone_counts.get(z, 0) + 1

        primary_zone = max(zone_counts, key=zone_counts.get) if zone_counts else "core"

        # Open alerts
        open_alerts = db.query(Alert).filter(
            Alert.tiger_id == tiger.tiger_id, Alert.resolved == False
        ).all()
        alert_types = [a.alert_type for a in open_alerts]

        # ── Build Narrative ─────────────────────────────────────────────

        # Paragraph 1: Identity & Baseline
        sex_label = tiger.sex.lower() if tiger.sex else "individual"
        para1 = (
            f"{tiger.name} is a {sex_label} tiger enrolled at Pench Tiger Reserve "
            f"with ID {tiger.tiger_id}. {subj} has been monitored for approximately "
            f"{monitoring_span_days} days, during which {subj.lower()} has been captured "
            f"{total_captures} times across {len(unique_stations)} unique camera trap stations. "
            f"{poss} primary habitat is the {_zone_label(primary_zone)}."
        )

        # Paragraph 2: Recent Activity
        if recent:
            recent_stations = list({c.station_id for c in recent})
            recent_zones = {}
            for c in recent:
                z = c.zone or "core"
                if c.station_id in VILLAGE_ADJACENT_STATIONS:
                    z = "village_adjacent"
                recent_zones[z] = recent_zones.get(z, 0) + 1

            para2 = (
                f"In the last 30 days, {tiger.name} has been captured {len(recent)} times "
                f"at {len(recent_stations)} station(s): {', '.join(recent_stations)}. "
            )

            if "village_adjacent" in recent_zones:
                para2 += (
                    f"⚠ Notably, {recent_zones['village_adjacent']} of these captures were "
                    f"in village-adjacent zones, indicating potential human-wildlife interaction risk. "
                )
        else:
            para2 = (
                f"In the last 30 days, {tiger.name} has NOT been captured by any camera trap. "
                f"{subj} was last seen {days_since_last} days ago at station {last_capture.station_id}. "
            )

        # Paragraph 3: Deviation Analysis
        para3_parts = []
        severity = "low"

        if "absence" in alert_types:
            para3_parts.append(
                f"PROLONGED ABSENCE: {tiger.name} has not been detected for {days_since_last} days, "
                f"which exceeds {poss.lower()} normal inter-capture interval. This could indicate "
                f"migration, injury, poaching, or a camera coverage gap."
            )
            severity = "high"

        if "range_shift" in alert_types:
            if historical and recent:
                hist_lat = sum(c.latitude for c in historical) / len(historical)
                hist_lon = sum(c.longitude for c in historical) / len(historical)
                rec_lat = sum(c.latitude for c in recent) / len(recent)
                rec_lon = sum(c.longitude for c in recent) / len(recent)
                shift_km = _haversine(hist_lat, hist_lon, rec_lat, rec_lon)
                para3_parts.append(
                    f"RANGE SHIFT: {poss} activity centroid has shifted by {shift_km} km "
                    f"compared to {poss.lower()} historical baseline. {poss} territory is expanding or relocating."
                )
            severity = max(severity, "high", key=lambda x: {"low": 0, "medium": 1, "high": 2}[x])

        if "village_proximity" in alert_types or "zone_transition" in alert_types:
            para3_parts.append(
                f"VILLAGE PROXIMITY: {tiger.name} has been detected near human settlements. "
                f"This is a high-priority situation requiring immediate patrol deployment "
                f"to prevent potential human-wildlife conflict."
            )
            severity = "high"

        if "new_station" in alert_types:
            # Find which stations are new
            hist_stations = {c.station_id for c in historical}
            new_stn = [c.station_id for c in recent if c.station_id not in hist_stations]
            if new_stn:
                para3_parts.append(
                    f"NEW TERRITORY: {tiger.name} was detected for the first time at "
                    f"station(s) {', '.join(set(new_stn))}. This represents a territorial expansion "
                    f"beyond {poss.lower()} established home range."
                )
                if severity == "low":
                    severity = "medium"

        if not para3_parts:
            para3 = (
                f"No significant behavioral deviations have been detected for {tiger.name}. "
                f"{poss} movement patterns, territory usage, and capture frequency are all within "
                f"expected parameters."
            )
        else:
            para3 = " ".join(para3_parts)

        # Paragraph 4: Recommended Action
        if severity == "high":
            action = (
                f"IMMEDIATE ACTION REQUIRED: Deploy patrol team to {last_capture.station_id} corridor. "
                f"Check for prey availability decline in {tiger.name}'s core range. "
                f"Increase camera trap density along detected movement path. "
                f"Coordinate with village panchayats near buffer zones if village proximity is flagged."
            )
        elif severity == "medium":
            action = (
                f"MONITORING RECOMMENDED: Increase surveillance frequency at newly visited stations. "
                f"Review camera trap footage manually for health indicators (body condition, limping). "
                f"Consider deploying additional camera traps along {tiger.name}'s expanded range."
            )
        else:
            action = (
                f"ROUTINE: Continue standard monitoring protocols. {tiger.name}'s behavior is stable. "
                f"No additional field intervention required at this time."
            )

        # Key facts sidebar
        key_facts = [
            {"label": "Total Captures", "value": str(total_captures)},
            {"label": "Stations Visited", "value": str(len(unique_stations))},
            {"label": "Days Since Last Seen", "value": str(days_since_last)},
            {"label": "Primary Zone", "value": _zone_label(primary_zone).title()},
            {"label": "Monitoring Duration", "value": f"{monitoring_span_days} days"},
            {"label": "Last Station", "value": last_capture.station_id},
            {"label": "Active Alerts", "value": str(len(open_alerts))},
            {"label": "Recent (30d) Captures", "value": str(len(recent))},
        ]

        full_narrative = f"{para1}\n\n{para2}\n\n{para3}"

        reports.append({
            "tiger_id": tiger.tiger_id,
            "name": tiger.name,
            "sex": tiger.sex,
            "title": f"Intelligence Brief — {tiger.name} ({tiger.tiger_id})",
            "severity": severity,
            "narrative": full_narrative,
            "recommended_action": action,
            "key_facts": key_facts,
            "generated_at": now.isoformat(),
        })

    return reports


def generate_single_narrative(tiger_id: str, db: Session) -> dict | None:
    """Generate narrative for a specific tiger."""
    all_reports = generate_narratives(db)
    for r in all_reports:
        if r["tiger_id"] == tiger_id:
            return r
    return None
