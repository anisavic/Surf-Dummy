import type { ForecastSummary } from "@/lib/openMeteo";
import type { SurfSpot } from "@/lib/spots";

export type DumbReport = {
  title: string;
  verdict: "go" | "maybe" | "skip";
  report: string;
  whatToBring: string[];
};

export type DumbReportResult = {
  report: DumbReport;
  /** When true, do not cache the response (avoids locking in a bad report for 20 minutes). */
  usedFallback: boolean;
};


const SYSTEM_PROMPT = `
You are Surf Dummy, a funny surf reporter translating forecast numbers into plain English.
Rules:
- Wave height is in feet, wind speed is in knots, wave period is in seconds. Use those units if you mention numbers.
- Tone is playful and comical, and demeaning towards the user. 
- Ground every claim in the provided data only.
- Keep it concise and skimmable for beginners.
- Return JSON with keys: title, verdict, report, whatToBring.
- verdict must be one of: go, maybe, skip.
- Output ONLY raw JSON. No markdown, no code fences, no commentary before or after the JSON.
`;




function fallbackReport(spotName: string, hint?: string): DumbReport {
  const suffix =
    process.env.NODE_ENV === "development" && hint
      ? ` (Dev hint: ${hint})`
      : "";
  return {
    title: `${spotName}: Brain-Off Surf Check`,
    verdict: "maybe",
    report:
      "The report generator wiped out. Conditions are probably doing ocean things, so check a live cam before you paddle out." +
      suffix,
    whatToBring: ["A backup plan", "Water", "A friend who reads real forecasts"]
  };
}

function extractJsonPayload(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenceMatch?.[1]) {
    return fenceMatch[1].trim();
  }
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start !== -1 && end !== -1 && end > start) {
    return trimmed.slice(start, end + 1);
  }
  return trimmed;
}

function isValidVerdict(value: unknown): value is DumbReport["verdict"] {
  return value === "go" || value === "maybe" || value === "skip";
}

function normalizeVerdict(value: unknown): DumbReport["verdict"] | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === "go" || normalized === "maybe" || normalized === "skip") {
    return normalized;
  }
  if (normalized === "yes" || normalized === "send it") return "go";
  if (normalized === "no" || normalized === "hold") return "skip";
  return null;
}

function normalizeList(value: unknown): string[] | null {
  if (Array.isArray(value)) {
    const items = value
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean);
    return items.length > 0 ? items : null;
  }
  if (typeof value === "string") {
    const items = value
      .split(/[,\n]/)
      .map((item) => item.trim())
      .filter(Boolean);
    return items.length > 0 ? items : null;
  }
  return null;
}

function normalizeParsedReport(input: unknown): DumbReport | null {
  if (!input || typeof input !== "object") return null;
  const obj = input as Record<string, unknown>;

  const title =
    typeof obj.title === "string"
      ? obj.title.trim()
      : typeof obj.headline === "string"
        ? obj.headline.trim()
        : "";
  const report =
    typeof obj.report === "string"
      ? obj.report.trim()
      : typeof obj.summary === "string"
        ? obj.summary.trim()
        : typeof obj.body === "string"
          ? obj.body.trim()
          : "";
  const verdict = normalizeVerdict(obj.verdict ?? obj.rating ?? obj.recommendation);
  const whatToBring = normalizeList(
    obj.whatToBring ?? obj.what_to_bring ?? obj.gear ?? obj.whatToPack
  );

  if (!title || !report || !verdict || !whatToBring) {
    return null;
  }

  return {
    title,
    report,
    verdict,
    whatToBring
  };
}

export async function generateDumbReport(
  forecast: ForecastSummary,
  spot: SurfSpot
): Promise<DumbReportResult> {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL ?? "gpt-4.1-mini";

  if (!apiKey) {
    return {
      report: {
        title: `${spot.name}: Key Missing Edition`,
        verdict: "maybe",
        report:
          "No LLM key configured, so this is the manual mode report: waves exist, wind exists, and decisions are now your responsibility.",
        whatToBring: ["A charged phone", "Low expectations", "A snack"]
      },
      usedFallback: true
    };
  }

  const body = {
    model,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: JSON.stringify({
          spot,
          forecast
        })
      }
    ],
    temperature: 0.8
  };

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const errorText = await response.text();
    let message = `${response.status} ${response.statusText}`;
    try {
      const parsed = JSON.parse(errorText) as { error?: { message?: string } };
      if (parsed.error?.message) {
        message = parsed.error.message;
      }
    } catch {
      if (errorText) {
        message = errorText.slice(0, 200);
      }
    }
    if (process.env.NODE_ENV === "development") {
      console.error("[surf-dummy] OpenAI chat/completions failed:", message);
    }
    return {
      report: fallbackReport(spot.name, message),
      usedFallback: true
    };
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content;
  if (!text) {
    if (process.env.NODE_ENV === "development") {
      console.error("[surf-dummy] OpenAI returned empty message content.");
    }
    return { report: fallbackReport(spot.name, "empty model content"), usedFallback: true };
  }

  try {
    const payload = extractJsonPayload(text);
    const parsed = JSON.parse(payload) as unknown;
    const normalized = normalizeParsedReport(parsed);
    if (!normalized) {
      if (process.env.NODE_ENV === "development") {
        console.error("[surf-dummy] Parsed JSON missing required fields.", parsed);
      }
      return { report: fallbackReport(spot.name, "invalid JSON shape"), usedFallback: true };
    }
    if (process.env.NODE_ENV === "development" && !isValidVerdict((parsed as DumbReport).verdict)) {
      console.error("[surf-dummy] Normalized non-standard verdict shape.");
    }
    return { report: normalized, usedFallback: false };
  } catch (error) {
    if (process.env.NODE_ENV === "development") {
      console.error("[surf-dummy] Failed to parse model JSON:", error);
    }
    return { report: fallbackReport(spot.name, "JSON parse error"), usedFallback: true };
  }
}
