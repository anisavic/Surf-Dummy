#!/usr/bin/env python3
"""
Spike script:
1) Fetch Open-Meteo marine + wind forecast for one coordinate.
2) Trim to a compact summary.
3) Send to LLM for comical "dumbed-down" surf report.
"""

from __future__ import annotations

import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path


def _project_root() -> Path:
    return Path(__file__).resolve().parent.parent


def load_dotenv_files() -> None:
    """
    Load `.env` then `.env.local` from the project root into os.environ.
    Python does not read Next.js env files automatically (unlike `next dev`).
    """
    root = _project_root()
    for name in (".env", ".env.local"):
        path = root / name
        if not path.is_file():
            continue
        text = path.read_text(encoding="utf-8")
        if text.startswith("\ufeff"):
            text = text.lstrip("\ufeff")
        for raw_line in text.splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#"):
                continue
            if line.startswith("export "):
                line = line.removeprefix("export ").strip()
            if "=" not in line:
                continue
            key, _, value = line.partition("=")
            key = key.strip()
            value = value.strip()
            if not key:
                continue
            if (value.startswith('"') and value.endswith('"')) or (
                value.startswith("'") and value.endswith("'")
            ):
                value = value[1:-1]
            value = re.sub(r"\\n", "\n", value)
            # Later files and later lines win (matches typical dotenv behavior).
            os.environ[key] = value

SPOT = {
    "name": "Malibu First Point",
    "lat": 34.0259,
    "lon": -118.7798,
    "notes": "Longboard wave. Better with cleaner lines."
}

SYSTEM_PROMPT = """
You are Surf Dummy, a comical surf translator.
Use the provided numbers only.
Output short JSON with keys:
- title
- verdict (go|maybe|skip)
- report
- whatToBring (array of strings)
Tone: funny, plain-English, non-expert, not mean.
"""



def fetch_json(url: str, headers: dict[str, str] | None = None) -> dict:
    request = urllib.request.Request(url, headers=headers or {})
    with urllib.request.urlopen(request, timeout=20) as response:
        return json.loads(response.read().decode("utf-8"))


def build_summary() -> dict:
    lat = SPOT["lat"]
    lon = SPOT["lon"]
    marine_url = (
        "https://marine-api.open-meteo.com/v1/marine?"
        + urllib.parse.urlencode(
            {
                "latitude": lat,
                "longitude": lon,
                "hourly": "wave_height,wave_period,wave_direction",
                "length_unit": "imperial",
                "timezone": "auto",
                "forecast_days": 2,
            }
        )
    )
    weather_url = (
        "https://api.open-meteo.com/v1/forecast?"
        + urllib.parse.urlencode(
            {
                "latitude": lat,
                "longitude": lon,
                "hourly": "wind_speed_10m,wind_direction_10m",
                "wind_speed_unit": "kn",
                "timezone": "auto",
                "forecast_days": 2,
            }
        )
    )
    marine = fetch_json(marine_url)
    weather = fetch_json(weather_url)

    times = marine["hourly"]["time"]
    now_index = 0
    now = datetime.now()
    for index, value in enumerate(times):
        dt = datetime.fromisoformat(value)
        if dt >= now:
            now_index = index
            break

    next_count = 18
    start = now_index
    end = now_index + next_count
    trimmed = {
        "timezone": marine["timezone"],
        "spot": SPOT,
        "current": {
            "time": times[start],
            "wave_height_ft": marine["hourly"]["wave_height"][start],
            "wave_period_s": marine["hourly"]["wave_period"][start],
            "wave_direction_deg": marine["hourly"]["wave_direction"][start],
            "wind_speed_kn": weather["hourly"]["wind_speed_10m"][start],
            "wind_direction_deg": weather["hourly"]["wind_direction_10m"][start],
        },
        "next_18_hours": [],
    }
    for i in range(start, min(end, len(times))):
        trimmed["next_18_hours"].append(
            {
                "time": times[i],
                "wave_height_ft": marine["hourly"]["wave_height"][i],
                "wave_period_s": marine["hourly"]["wave_period"][i],
                "wind_speed_kn": weather["hourly"]["wind_speed_10m"][i],
            }
        )
    return trimmed


def generate_report(summary: dict) -> dict:
    api_key = os.getenv("OPENAI_API_KEY")
    model = os.getenv("OPENAI_MODEL", "gpt-4.1-mini")

    if not api_key:
        return {
            "title": "Missing API key",
            "verdict": "maybe",
            "report": "Set OPENAI_API_KEY before running the script.",
            "whatToBring": ["An API key", "Patience", "A snack"],
        }

    body = {
        "model": model,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": json.dumps(summary)},
        ],
        "temperature": 0.8,
    }

    try:
        payload = json.dumps(body).encode("utf-8")
        request = urllib.request.Request(
            "https://api.openai.com/v1/chat/completions",
            data=payload,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
            },
        )
        with urllib.request.urlopen(request, timeout=30) as response:
            response_body = json.loads(response.read().decode("utf-8"))
        content = response_body["choices"][0]["message"]["content"]
        return json.loads(content)
    except (urllib.error.URLError, KeyError, IndexError, json.JSONDecodeError) as error:
        return {
            "title": "LLM error",
            "verdict": "maybe",
            "report": f"Could not generate report: {error}",
            "whatToBring": ["Fallback forecast app", "Patience"],
        }


def main() -> int:
    load_dotenv_files()
    try:
        summary = build_summary()
        report = generate_report(summary)
    except Exception as error:  # noqa: BLE001
        print(f"Spike failed: {error}", file=sys.stderr)
        return 1

    print("=== TRIMMED FORECAST SUMMARY ===")
    print(json.dumps(summary, indent=2))
    print("\n=== DUMB REPORT ===")
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
