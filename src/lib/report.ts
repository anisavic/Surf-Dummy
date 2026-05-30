import { fetchForecastSummary } from "@/lib/openMeteo";
import { generateDumbReport } from "@/lib/llm";
import { readCache, writeCache } from "@/lib/cache";
import { getSpotById } from "@/lib/spots";

export type ReportPayload = {
  spot: {
    id: string;
    name: string;
    notes: string;
  };
  generatedAt: string;
  forecast: Awaited<ReturnType<typeof fetchForecastSummary>>;
  dumbReport: Awaited<ReturnType<typeof generateDumbReport>>["report"];
};

const TTL_MS = 20 * 60 * 1000;

export async function buildReport(spotId: string): Promise<ReportPayload> {
  const spot = getSpotById(spotId);
  if (!spot) throw new Error("Unknown spot");

  const cacheKey = `report:v2:${spotId}`;
  const cached = readCache<ReportPayload>(cacheKey);
  if (cached) return cached;

  const forecast = await fetchForecastSummary(spot.lat, spot.lon);
  const { report: dumbReport, usedFallback } = await generateDumbReport(forecast, spot);

  const payload: ReportPayload = {
    spot: {
      id: spot.id,
      name: spot.name,
      notes: spot.notes
    },
    generatedAt: new Date().toISOString(),
    forecast,
    dumbReport
  };

  if (!usedFallback) {
    writeCache(cacheKey, payload, TTL_MS);
  }
  return payload;
}
