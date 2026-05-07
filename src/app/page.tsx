"use client";

import { useState } from "react";
import { SURF_SPOTS } from "@/lib/spots";

type ApiResponse = {
  spot: { id: string; name: string; notes: string };
  generatedAt: string;
  forecast: {
    timezone: string;
    currentHour: {
      waveHeight: number | null;
      wavePeriod: number | null;
      windSpeed: number | null;
      windDirection: number | null;
    };
    rawSnippet: {
      waveHeightRangeM: [number, number];
      windSpeedRangeKmh: [number, number];
      avgWavePeriodS: number;
    };
    roughTrend: "better" | "worse" | "mixed";
  };
  dumbReport: {
    title: string;
    verdict: "go" | "maybe" | "skip";
    report: string;
    whatToBring: string[];
  };
};

function formatNumber(value: number | null, suffix: string): string {
  if (value === null) return "n/a";
  return `${value.toFixed(1)} ${suffix}`;
}

export default function HomePage(): React.JSX.Element {
  const [spotId, setSpotId] = useState(SURF_SPOTS[0]?.id ?? "");
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchReport = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/report?spotId=${encodeURIComponent(spotId)}`);
      if (!response.ok) {
        throw new Error("Could not fetch surf report.");
      }
      const payload = (await response.json()) as ApiResponse;
      setData(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col gap-6 p-6">
      <section className="rounded-xl border border-slate-800 bg-slate-950/60 p-5">
        <h1 className="text-2xl font-bold">Surf Dummy</h1>
        <p className="mt-2 text-sm text-slate-300">
          Real forecast data, translated for mortals. Pick a spot and generate a comical surf report.
        </p>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <select
            value={spotId}
            onChange={(event) => setSpotId(event.target.value)}
            className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
          >
            {SURF_SPOTS.map((spot) => (
              <option key={spot.id} value={spot.id}>
                {spot.name}
              </option>
            ))}
          </select>
          <button
            onClick={fetchReport}
            disabled={loading}
            className="rounded-md bg-cyan-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {loading ? "Reading the ocean..." : "Generate Dummy Report"}
          </button>
        </div>
      </section>

      {error ? (
        <section className="rounded-xl border border-rose-700 bg-rose-950/50 p-4 text-sm text-rose-100">
          {error}
        </section>
      ) : null}

      {data ? (
        <>
          <section className="rounded-xl border border-slate-800 bg-slate-950/60 p-5">
            <h2 className="text-xl font-semibold">{data.dumbReport.title}</h2>
            <p className="mt-2 text-sm text-slate-300">Verdict: {data.dumbReport.verdict.toUpperCase()}</p>
            <p className="mt-3 leading-7 text-slate-100">{data.dumbReport.report}</p>
            <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-slate-300">
              {data.dumbReport.whatToBring.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-950/60 p-5">
            <h3 className="text-lg font-semibold">Nerd Facts</h3>
            <p className="mt-1 text-sm text-slate-400">
              Data timestamp: {new Date(data.generatedAt).toLocaleString()}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
              <p>Current wave height: {formatNumber(data.forecast.currentHour.waveHeight, "m")}</p>
              <p>Current wave period: {formatNumber(data.forecast.currentHour.wavePeriod, "s")}</p>
              <p>Current wind: {formatNumber(data.forecast.currentHour.windSpeed, "km/h")}</p>
              <p>24h trend: {data.forecast.roughTrend}</p>
              <p>
                Wave range (24h): {data.forecast.rawSnippet.waveHeightRangeM[0]}-
                {data.forecast.rawSnippet.waveHeightRangeM[1]} m
              </p>
              <p>
                Wind range (24h): {data.forecast.rawSnippet.windSpeedRangeKmh[0]}-
                {data.forecast.rawSnippet.windSpeedRangeKmh[1]} km/h
              </p>
            </div>
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-400">
            Forecasts are model-based coastal guidance and not a guarantee of spot-specific safety. Always
            check local conditions and hazards.
          </section>
        </>
      ) : null}
    </main>
  );
}
