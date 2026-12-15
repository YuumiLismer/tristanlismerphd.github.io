#!/usr/bin/env python3
"""
garmin_sync.py
==============
Fetch full-season Garmin Connect activities (plus race-day splits for Bromont 80K,
and optionally daily sleep/HRV/RHR) to update:
  - training_analytics.json  (full Jan -> Oct+ PMC, weekly volume/vert, long runs, race metrics)
  - strava_data.json         (year stats & activity heatmap)
  - garmin_data.json         (only when --with-health is passed)

Usage
-----
  cd ~/tristanlismerphd.github.io
  python3 garmin_sync.py                 # prompts interactively for Garmin email/password (+ MFA if enabled)
  python3 garmin_sync.py --with-health   # also sync daily sleep / HRV / resting HR (slower)

Optional env vars (if you prefer not to type them interactively):
  GARMIN_EMAIL
  GARMIN_PASSWORD
"""

from __future__ import annotations

import argparse
import getpass
import json
import math
import os
import sys
from datetime import date, datetime, timedelta
from typing import Any, Optional

try:
    from garminconnect import Garmin, GarminConnectAuthenticationError
except ImportError:
    print("ERROR: garminconnect not installed. Run: pip3 install garminconnect")
    sys.exit(1)

# ── Constants (matching Banister PMC model) ───────────────────────────────────
LTHR = 175
K_ATL = 1 - math.exp(-1 / 7)    # 7-day fatigue decay
K_CTL = 1 - math.exp(-1 / 42)   # 42-day fitness decay
RACE_DATE = date(2026, 10, 17)
RACE_NAME = "Bromont Ultra 80K"
LONG_RUN_MIN_KM = 20.0

TRAIL_KEYS = {"trail_running", "ultra_run"}
ROAD_RUN_KEYS = {"running", "street_running", "track_running", "treadmill_running", "virtual_run"}
RUN_KEYS = TRAIL_KEYS | ROAD_RUN_KEYS

ROAD_RIDE_KEYS = {"cycling", "road_biking", "indoor_cycling", "virtual_ride", "track_cycling"}
GRAVEL_KEYS = {"gravel_cycling", "cyclocross"}
MTB_KEYS = {"mountain_biking"}
RIDE_KEYS = ROAD_RIDE_KEYS | GRAVEL_KEYS | MTB_KEYS


def login() -> Garmin:
    email = os.environ.get("GARMIN_EMAIL", "").strip()
    password = os.environ.get("GARMIN_PASSWORD", "").strip()
    if not email:
        email = input("Garmin Connect email: ").strip()
    if not password:
        password = getpass.getpass("Garmin Connect password: ").strip()
    if not email or not password:
        print("ERROR: Email and password are required.")
        sys.exit(1)

    api = Garmin(
        email=email,
        password=password,
        prompt_mfa=lambda: input("Garmin 2FA / MFA code: ").strip(),
    )
    try:
        api.login()
        print("Logged in to Garmin Connect.")
    except GarminConnectAuthenticationError as exc:
        print(f"ERROR: Garmin authentication failed — {exc}")
        sys.exit(1)
    return api


def parse_local_dt(act: dict[str, Any]) -> datetime:
    raw = (act.get("startTimeLocal") or act.get("startTimeGMT") or "").strip()
    raw = raw.replace("Z", "")
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S.%f", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d"):
        try:
            return datetime.strptime(raw, fmt)
        except ValueError:
            continue
    return datetime.fromisoformat(raw)


def type_key(act: dict[str, Any]) -> str:
    at = act.get("activityType") or {}
    if isinstance(at, dict):
        return str(at.get("typeKey") or "").lower()
    return str(at).lower()


def hr_tss(duration_s: float, avg_hr: Optional[float]) -> float:
    if not duration_s or duration_s <= 0:
        return 0.0
    if avg_hr and avg_hr > 0:
        return (duration_s / 3600.0) * ((avg_hr / LTHR) ** 2) * 100.0
    return (duration_s / 3600.0) * 60.0


def compute_pmc(
    activities: list[dict[str, Any]],
    display_start: date,
    display_end: date,
) -> list[dict[str, Any]]:
    day_tss: dict[str, float] = {}
    for act in activities:
        dt = parse_local_dt(act)
        ds = dt.strftime("%Y-%m-%d")
        dur = float(act.get("movingDuration") or act.get("duration") or 0.0)
        hr = act.get("averageHR")
        day_tss[ds] = day_tss.get(ds, 0.0) + hr_tss(dur, hr)

    if not day_tss:
        return []

    earliest = min(datetime.strptime(d, "%Y-%m-%d").date() for d in day_tss)
    sim_start = min(earliest, display_start)

    pmc: list[dict[str, Any]] = []
    atl, ctl = 0.0, 0.0
    cur = sim_start
    while cur <= display_end:
        ds = cur.strftime("%Y-%m-%d")
        tss = day_tss.get(ds, 0.0)
        atl = atl + (tss - atl) * K_ATL
        ctl = ctl + (tss - ctl) * K_CTL
        if cur >= display_start:
            pmc.append({
                "date": ds,
                "tss": round(tss, 1),
                "atl": round(atl, 1),
                "ctl": round(ctl, 1),
                "tsb": round(ctl - atl, 1),
            })
        cur += timedelta(days=1)
    return pmc


def compute_weekly(activities_2026: list[dict[str, Any]]) -> list[dict[str, Any]]:
    weeks: dict[str, dict[str, Any]] = {}
    for act in activities_2026:
        dt = parse_local_dt(act)
        wk = (dt - timedelta(days=dt.weekday())).strftime("%Y-%m-%d")
        tk = type_key(act)
        dk = float(act.get("distance") or 0.0) / 1000.0
        el = float(act.get("elevationGain") or 0.0)
        dur = float(act.get("movingDuration") or act.get("duration") or 0.0)
        hr = act.get("averageHR")
        tss = hr_tss(dur, hr)

        if wk not in weeks:
            weeks[wk] = {
                "week": wk,
                "trail_run_km": 0.0,
                "road_run_km": 0.0,
                "road_ride_km": 0.0,
                "gravel_km": 0.0,
                "mtb_km": 0.0,
                "vert_m": 0.0,
                "tss": 0.0,
                "long_run": 0.0,
            }
        w = weeks[wk]
        w["tss"] += tss
        w["vert_m"] += el
        if tk in TRAIL_KEYS:
            w["trail_run_km"] += dk
            w["long_run"] = max(w["long_run"], dk)
        elif tk in ROAD_RUN_KEYS:
            w["road_run_km"] += dk
            w["long_run"] = max(w["long_run"], dk)
        elif tk in ROAD_RIDE_KEYS:
            w["road_ride_km"] += dk
        elif tk in GRAVEL_KEYS:
            w["gravel_km"] += dk
        elif tk in MTB_KEYS:
            w["mtb_km"] += dk

    return [
        {
            "week": v["week"],
            "trail_run_km": round(v["trail_run_km"], 1),
            "road_run_km": round(v["road_run_km"], 1),
            "road_ride_km": round(v["road_ride_km"], 1),
            "gravel_km": round(v["gravel_km"], 1),
            "mtb_km": round(v["mtb_km"], 1),
            "vert_m": round(v["vert_m"], 0),
            "tss": round(v["tss"], 0),
            "long_run": round(v["long_run"], 1),
        }
        for v in sorted(weeks.values(), key=lambda x: x["week"])
    ]


def compute_long_runs(activities_2026: list[dict[str, Any]]) -> list[dict[str, Any]]:
    runs = []
    for act in activities_2026:
        tk = type_key(act)
        dk = float(act.get("distance") or 0.0) / 1000.0
        if tk not in RUN_KEYS or dk < LONG_RUN_MIN_KM:
            continue
        dt = parse_local_dt(act)
        dur = float(act.get("movingDuration") or act.get("duration") or 0.0)
        elapsed = float(act.get("duration") or dur)
        hr = float(act.get("averageHR") or 0.0)
        tss = hr_tss(dur, hr if hr > 0 else None)
        pace = (dur / 60.0) / dk if dk > 0 else 0.0
        runs.append({
            "date": dt.strftime("%Y-%m-%d"),
            "name": act.get("activityName") or "Run",
            "type": tk,
            "distance_km": round(dk, 2),
            "elevation_m": round(float(act.get("elevationGain") or 0.0), 0),
            "elevation_loss_m": round(float(act.get("elevationLoss") or 0.0), 0),
            "moving_time_s": round(dur, 0),
            "elapsed_time_s": round(elapsed, 0),
            "pace_min_km": round(pace, 2),
            "hr": round(hr, 1),
            "max_hr": round(float(act.get("maxHR") or 0.0), 0),
            "tss": round(tss, 1),
        })
    return sorted(runs, key=lambda r: r["date"])


def extract_race_details(api: Garmin, activities_2026: list[dict[str, Any]]) -> Optional[dict[str, Any]]:
    # Find longest run near Oct 17, 2026 (or >= 70 km)
    candidates = []
    for act in activities_2026:
        dt = parse_local_dt(act).date()
        dk = float(act.get("distance") or 0.0) / 1000.0
        if abs((dt - RACE_DATE).days) <= 3 and dk >= 50.0:
            candidates.append((dk, act))
    if not candidates:
        for act in activities_2026:
            dk = float(act.get("distance") or 0.0) / 1000.0
            if type_key(act) in RUN_KEYS and dk >= 70.0:
                candidates.append((dk, act))
    if not candidates:
        return None

    _, race = max(candidates, key=lambda item: item[0])
    act_id = race.get("activityId")
    dur = float(race.get("duration") or 0.0)
    mov = float(race.get("movingDuration") or dur)
    dk = float(race.get("distance") or 0.0) / 1000.0
    hr = race.get("averageHR")

    splits_out = []
    if act_id:
        try:
            raw_splits = api.get_activity_splits(act_id) or {}
            laps = raw_splits.get("lapDTOs") or []
            for lap in laps:
                ldk = float(lap.get("distance") or 0.0) / 1000.0
                ldur = float(lap.get("duration") or 0.0)
                if ldk <= 0:
                    continue
                splits_out.append({
                    "lap": lap.get("lapIndex"),
                    "distance_km": round(ldk, 2),
                    "duration_s": round(ldur, 1),
                    "pace_min_km": round((ldur / 60.0) / ldk, 2),
                    "elevation_gain_m": round(float(lap.get("elevationGain") or 0.0), 1),
                    "elevation_loss_m": round(float(lap.get("elevationLoss") or 0.0), 1),
                    "avg_hr": round(float(lap.get("averageHR") or 0.0), 1),
                })
        except Exception as exc:
            print(f"  Note: could not fetch lap splits ({exc})")

    return {
        "activity_id": act_id,
        "date": parse_local_dt(race).strftime("%Y-%m-%d"),
        "name": race.get("activityName") or RACE_NAME,
        "distance_km": round(dk, 2),
        "elapsed_time_s": round(dur, 0),
        "moving_time_s": round(mov, 0),
        "elevation_gain_m": round(float(race.get("elevationGain") or 0.0), 0),
        "elevation_loss_m": round(float(race.get("elevationLoss") or 0.0), 0),
        "avg_hr": round(float(hr or 0.0), 1),
        "max_hr": round(float(race.get("maxHR") or 0.0), 0),
        "calories": round(float(race.get("calories") or 0.0), 0),
        "tss": round(hr_tss(mov, hr), 1),
        "splits": splits_out,
    }


def compute_year_stats(activities_2026: list[dict[str, Any]]) -> dict[str, Any]:
    s = {
        "run_km": 0.0, "ride_km": 0.0, "other_km": 0.0,
        "run_time_hrs": 0.0, "ride_time_hrs": 0.0, "other_time_hrs": 0.0,
        "run_elevation": 0.0, "ride_elevation": 0.0,
        "run_count": 0, "ride_count": 0, "other_count": 0,
    }
    for act in activities_2026:
        tk = type_key(act)
        dk = float(act.get("distance") or 0.0) / 1000.0
        el = float(act.get("elevationGain") or 0.0)
        hrs = float(act.get("movingDuration") or act.get("duration") or 0.0) / 3600.0
        if tk in RUN_KEYS:
            s["run_km"] += dk
            s["run_time_hrs"] += hrs
            s["run_elevation"] += el
            s["run_count"] += 1
        elif tk in RIDE_KEYS:
            s["ride_km"] += dk
            s["ride_time_hrs"] += hrs
            s["ride_elevation"] += el
            s["ride_count"] += 1
        else:
            s["other_km"] += dk
            s["other_time_hrs"] += hrs
            s["other_count"] += 1
    return {k: (round(v, 1) if isinstance(v, float) else v) for k, v in s.items()}


def sync_health(api: Garmin, start: date, end: date, pmc_tss: dict[str, float]) -> None:
    sleep_rows, hrv_rows, rhr_rows = [], [], []
    days = (end - start).days + 1
    print(f"\nFetching daily health metrics ({days} days: {start} -> {end})...")
    for i in range(days):
        d = start + timedelta(days=i)
        try:
            raw = api.get_sleep_data(d.isoformat()) or {}
            dto = raw.get("dailySleepDTO") or {}
            scores = dto.get("sleepScores") or {}
            score = (
                (scores.get("overall") or {}).get("value")
                or scores.get("totalScore")
                or dto.get("sleepScore")
            )
            if score is not None:
                dur_s = dto.get("sleepTimeSeconds") or dto.get("sleepDuration")
                prev_ds = (d - timedelta(days=1)).isoformat()
                sleep_rows.append({
                    "date": d.isoformat(),
                    "score": int(score),
                    "duration_hrs": round(dur_s / 3600.0, 2) if dur_s else None,
                    "prev_tss": pmc_tss.get(prev_ds, 0.0),
                })
        except Exception:
            pass

        try:
            raw_h = api.get_hrv_data(d.isoformat()) or {}
            summ = raw_h.get("hrvSummary") or {}
            val = summ.get("lastNight5MinHigh") or summ.get("lastNight") or summ.get("weeklyAvg")
            if val is not None:
                hrv_rows.append({"date": d.isoformat(), "hrv_ms": round(float(val), 1)})
        except Exception:
            pass

        try:
            st = api.get_stats(d.isoformat()) or {}
            rhr = st.get("restingHeartRate")
            if rhr is not None:
                rhr_rows.append({"date": d.isoformat(), "bpm": int(rhr)})
        except Exception:
            pass

    out = {
        "generated": end.isoformat(),
        "sleep": sleep_rows,
        "hrv": hrv_rows,
        "resting_hr": rhr_rows,
    }
    with open("garmin_data.json", "w") as f:
        json.dump(out, f, indent=2)
    print(f"Saved garmin_data.json ({len(sleep_rows)} sleep, {len(hrv_rows)} HRV, {len(rhr_rows)} RHR)")


def main() -> None:
    parser = argparse.ArgumentParser(description="Sync Garmin Connect activities & PMC to JSON")
    parser.add_argument("--year", type=int, default=2026, help="Season year (default: 2026)")
    parser.add_argument("--with-health", action="store_true", help="Also fetch daily sleep/HRV/RHR")
    args = parser.parse_args()

    api = login()

    # Warm up 42-day CTL from Nov 1 of the prior year through today (or end of season)
    warmup_start = date(args.year - 1, 11, 1)
    season_start = date(args.year, 1, 1)
    today = date.today()
    fetch_end = max(today, RACE_DATE + timedelta(days=14))

    print(f"Fetching Garmin activities from {warmup_start} to {fetch_end}...")
    all_acts = api.get_activities_by_date(warmup_start.isoformat(), fetch_end.isoformat()) or []
    print(f"Fetched {len(all_acts)} total activities.")

    acts_year = [a for a in all_acts if parse_local_dt(a).year == args.year]
    print(f"  {len(acts_year)} activities in {args.year}.")

    # Compute PMC through max(today, Oct 31) so the full build + taper + race spike + recovery show
    pmc_end = min(today, date(args.year, 12, 31))
    pmc = compute_pmc(all_acts, display_start=season_start, display_end=pmc_end)

    race_day_str = RACE_DATE.isoformat()
    pre_race_str = (RACE_DATE - timedelta(days=1)).isoformat()
    pre_race_pmc = next((p for p in pmc if p["date"] == pre_race_str), None)
    race_day_pmc = next((p for p in pmc if p["date"] == race_day_str), None)
    peak_ctl = max((p["ctl"] for p in pmc if p["date"] < race_day_str), default=0.0)
    latest_pmc = pmc[-1] if pmc else {"ctl": 0.0, "atl": 0.0, "tsb": 0.0}

    race_details = extract_race_details(api, acts_year)
    weekly = compute_weekly(acts_year)
    long_runs = compute_long_runs(acts_year)
    y_stats = compute_year_stats(acts_year)

    training_data = {
        "source": "garmin",
        "generated": today.isoformat(),
        "lthr": LTHR,
        "race_date": race_day_str,
        "race_name": RACE_NAME,
        "peak_ctl": round(peak_ctl, 1),
        "pre_race": pre_race_pmc,
        "race_day_pmc": race_day_pmc,
        "race_activity": race_details,
        "current": {
            "ctl": latest_pmc["ctl"],
            "atl": latest_pmc["atl"],
            "tsb": latest_pmc["tsb"],
        },
        "weeks_to_race": 0,
        "pmc": pmc,
        "weekly": weekly,
        "long_runs": long_runs,
    }

    with open("training_analytics.json", "w") as f:
        json.dump(training_data, f, indent=2)
    with open("training_data.js", "w") as f:
        f.write("window.TRAINING_ANALYTICS = " + json.dumps(training_data, separators=(",", ":")) + ";\n")
    print(f"Saved training_analytics.json & training_data.js ({len(pmc)} PMC days, {len(weekly)} weeks, {len(long_runs)} long runs)")

    if race_details:
        print(
            f"Found race activity: {race_details['name']} ({race_details['date']}) — "
            f"{race_details['distance_km']} km, {race_details['elevation_gain_m']:.0f} m D+, "
            f"avg HR {race_details['avg_hr']} bpm, TSS {race_details['tss']}"
        )

    heatmap_rows = [
        {
            "date": parse_local_dt(a).strftime("%Y-%m-%d"),
            "type": type_key(a),
            "distance_km": round(float(a.get("distance") or 0.0) / 1000.0, 1),
        }
        for a in acts_year
    ]
    strava_compat = {
        "updated_at": datetime.now().isoformat(),
        "year": args.year,
        "year_stats": y_stats,
        "heatmap": heatmap_rows,
    }
    with open("strava_data.json", "w") as f:
        json.dump(strava_compat, f, indent=2)
    print(f"Saved strava_data.json ({y_stats['run_km']} km run, {y_stats['run_elevation']:.0f} m run D+)")

    if args.with_health:
        tss_map = {p["date"]: p["tss"] for p in pmc}
        sync_health(api, season_start, pmc_end, tss_map)


if __name__ == "__main__":
    main()
