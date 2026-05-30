export type ForecastHour = {
  time: string;
  waveHeight: number | null;
  wavePeriod: number | null;
  waveDirection: number | null;
  windSpeed: number | null;
  windDirection: number | null;
};

export type ForecastSummary = {
  timezone: string;
  generatedAt: string;
  currentHour: ForecastHour;
  next24Hours: ForecastHour[];
  roughTrend: "better" | "worse" | "mixed";
  rawSnippet: {
    waveHeightRangeFt: [number, number];
    windSpeedRangeKn: [number, number];
    avgWavePeriodS: number;
  };
};

type OpenMeteoMarineResponse = {
  timezone: string;
  hourly: {
    time: string[];
    wave_height: number[];
    wave_period: number[];
    wave_direction: number[];
  };
  hourly_units?: {
    wave_height?: string;
  };
};

type OpenMeteoWeatherResponse = {
  hourly: {
    time: string[];
    wind_speed_10m: number[];
    wind_direction_10m: number[];
  };
  hourly_units?: {
    wind_speed_10m?: string;
  };
};

const round = (value: number, digits = 1): number =>
  Number(value.toFixed(digits));

function scoreHour(hour: ForecastHour): number {
  const height = hour.waveHeight ?? 0;
  const period = hour.wavePeriod ?? 0;
  const wind = hour.windSpeed ?? 0;

  // Naive score for comparison only.
  return period * 0.9 + height * 1.2 - wind * 0.08;
}

function summarizeTrend(hours: ForecastHour[]): "better" | "worse" | "mixed" {
  if (hours.length < 6) return "mixed";

  const firstWindow = hours.slice(0, 3);
  const secondWindow = hours.slice(Math.floor(hours.length / 2), Math.floor(hours.length / 2) + 3);

  const firstScore =
    firstWindow.reduce((sum, hour) => sum + scoreHour(hour), 0) / firstWindow.length;
  const secondScore =
    secondWindow.reduce((sum, hour) => sum + scoreHour(hour), 0) / secondWindow.length;

  if (secondScore - firstScore > 0.8) return "better";
  if (firstScore - secondScore > 0.8) return "worse";
  return "mixed";
}

function minMax(values: Array<number | null>): [number, number] {
  const valid = values.filter((value): value is number => value !== null);
  if (valid.length === 0) return [0, 0];
  return [Math.min(...valid), Math.max(...valid)];
}

export async function fetchForecastSummary(lat: number, lon: number): Promise<ForecastSummary> {
  const marineUrl =
    "https://marine-api.open-meteo.com/v1/marine" +
    `?latitude=${lat}&longitude=${lon}` +
    "&hourly=wave_height,wave_period,wave_direction" +
    "&length_unit=imperial" +
    "&timezone=auto&forecast_days=2";

  const weatherUrl =
    "https://api.open-meteo.com/v1/forecast" +
    `?latitude=${lat}&longitude=${lon}` +
    "&hourly=wind_speed_10m,wind_direction_10m" +
    "&wind_speed_unit=kn" +
    "&timezone=auto&forecast_days=2";

  const [marineRes, weatherRes] = await Promise.all([fetch(marineUrl), fetch(weatherUrl)]);

  if (!marineRes.ok) {
    throw new Error(`Marine API request failed with ${marineRes.status}`);
  }
  if (!weatherRes.ok) {
    throw new Error(`Weather API request failed with ${weatherRes.status}`);
  }

  const marineData = (await marineRes.json()) as OpenMeteoMarineResponse;
  const weatherData = (await weatherRes.json()) as OpenMeteoWeatherResponse;

  if (process.env.NODE_ENV === "development") {
    const waveUnit = marineData.hourly_units?.wave_height;
    const windUnit = weatherData.hourly_units?.wind_speed_10m;
    if (waveUnit && waveUnit !== "ft") {
      console.warn(`[surf-dummy] Unexpected wave_height unit: ${waveUnit} (expected ft)`);
    }
    if (windUnit && windUnit !== "kn") {
      console.warn(`[surf-dummy] Unexpected wind_speed_10m unit: ${windUnit} (expected kn)`);
    }
  }

  const weatherIndexByTime = new Map<string, number>();
  weatherData.hourly.time.forEach((time, index) => {
    weatherIndexByTime.set(time, index);
  });

  const hours: ForecastHour[] = marineData.hourly.time.map((time, index) => {
    const weatherIndex = weatherIndexByTime.get(time);
    const windSpeed =
      weatherIndex !== undefined ? weatherData.hourly.wind_speed_10m[weatherIndex] : null;
    const windDirection =
      weatherIndex !== undefined ? weatherData.hourly.wind_direction_10m[weatherIndex] : null;

    return {
      time,
      waveHeight: marineData.hourly.wave_height[index] ?? null,
      wavePeriod: marineData.hourly.wave_period[index] ?? null,
      waveDirection: marineData.hourly.wave_direction[index] ?? null,
      windSpeed,
      windDirection
    };
  });

  const now = Date.now();
  const currentIndex = Math.max(
    0,
    hours.findIndex((hour) => new Date(hour.time).getTime() >= now)
  );

  const currentHour = hours[currentIndex] ?? hours[0];
  const next24Hours = hours.slice(currentIndex, currentIndex + 24);
  const roughTrend = summarizeTrend(next24Hours);

  const [minHeight, maxHeight] = minMax(next24Hours.map((hour) => hour.waveHeight));
  const [minWind, maxWind] = minMax(next24Hours.map((hour) => hour.windSpeed));
  const avgWavePeriod =
    next24Hours.reduce((sum, hour) => sum + (hour.wavePeriod ?? 0), 0) /
    Math.max(next24Hours.length, 1);

  return {
    timezone: marineData.timezone,
    generatedAt: new Date().toISOString(),
    currentHour,
    next24Hours,
    roughTrend,
    rawSnippet: {
      waveHeightRangeFt: [round(minHeight), round(maxHeight)],
      windSpeedRangeKn: [round(minWind), round(maxWind)],
      avgWavePeriodS: round(avgWavePeriod)
    }
  };
}
