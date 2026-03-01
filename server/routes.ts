import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";

const INVALID_API_KEY_VALUES = new Set(["your_api_key_here", "changeme", "replace_me"]);
const OPEN_WEATHER_CURRENT_URL = "https://api.openweathermap.org/data/2.5/weather";
const OPEN_WEATHER_FORECAST_URL = "https://api.openweathermap.org/data/2.5/forecast";
const DEFAULT_DISEASE_MIN_CONFIDENCE = 45;
const DEFAULT_PLANT_MIN_CONFIDENCE = 55;
const DISEASE_TREATMENT_CACHE = new Map<string, string>();

type TreatmentSource = "api" | "cache" | "ai" | "default";

function normalizeDiseaseKey(diseaseName: string): string {
  return diseaseName.trim().toLowerCase().replace(/\s+/g, " ");
}

function stripBase64Prefix(image: string): string {
  const base64Marker = ";base64,";
  const markerIndex = image.indexOf(base64Marker);
  if (markerIndex === -1) {
    return image.trim();
  }
  return image.slice(markerIndex + base64Marker.length).trim();
}

function formatTreatment(treatment: unknown): string {
  if (!treatment) return "";
  const isNoise = (text: string) => {
    const normalized = text.trim();
    if (normalized.length < 8) return true;
    if (/^[a-z]{2}\s+[a-f0-9]{8,}$/i.test(normalized)) return true;
    if (/^[a-f0-9]{12,}$/i.test(normalized)) return true;
    return false;
  };

  const clean = (text: string) => (isNoise(text) ? "" : text.trim());

  if (typeof treatment === "string") return treatment;
  if (
    typeof treatment === "object" &&
    treatment !== null &&
    ("prevention" in treatment || "biological" in treatment || "chemical" in treatment)
  ) {
    const block = treatment as {
      prevention?: unknown;
      biological?: unknown;
      chemical?: unknown;
    };
    const lines = [
      typeof block.prevention === "string" && block.prevention.trim().length > 0
        ? `Prevention: ${clean(block.prevention)}`
        : null,
      typeof block.biological === "string" && block.biological.trim().length > 0
        ? `Biological: ${clean(block.biological)}`
        : null,
      typeof block.chemical === "string" && block.chemical.trim().length > 0
        ? `Chemical: ${clean(block.chemical)}`
        : null,
    ].filter((line): line is string => line !== null);
    if (lines.length > 0) {
      return lines.join(" ");
    }
  }
  if (Array.isArray(treatment) && treatment.every((item) => typeof item === "string")) {
    return treatment.map(clean).filter((v) => v.length > 0).join(" ");
  }
  if (typeof treatment === "object" && treatment !== null) {
    const values = Object.values(treatment)
      .flatMap((value) => (Array.isArray(value) ? value : [value]))
      .filter((value): value is string => typeof value === "string" && clean(value).length > 0)
      .map((value) => clean(value));
    if (values.length > 0) {
      return values.join(" ");
    }
  }
  return "";
}

function collectTextValues(value: unknown): string[] {
  if (typeof value === "string" && value.trim().length > 0) {
    const normalized = value.trim();
    if (/^[a-z]{2}\s+[a-f0-9]{8,}$/i.test(normalized) || /^[a-f0-9]{12,}$/i.test(normalized)) {
      return [];
    }
    return [normalized];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item) => collectTextValues(item));
  }
  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).flatMap((item) => collectTextValues(item));
  }
  return [];
}

function buildTreatmentFromSuggestion(suggestion: Record<string, any>, payload: Record<string, any>): string {
  const details = (suggestion?.details ?? {}) as Record<string, unknown>;
  const treatmentText = formatTreatment(details.treatment);
  if (treatmentText.trim().length > 0) return treatmentText;

  const scopedCandidates: unknown[] = [
    details,
    suggestion?.treatment,
    suggestion?.management,
    payload?.result?.disease?.treatment,
    payload?.result?.health?.disease?.treatment,
    payload?.result?.health_assessment?.disease?.treatment,
    payload?.disease?.treatment,
  ];
  for (const candidate of scopedCandidates) {
    const text = formatTreatment(candidate);
    if (text.trim().length > 0) return text;
  }

  const lines = [
    typeof details.prevention === "string" && details.prevention.trim().length > 0
      ? `Prevention: ${details.prevention.trim()}`
      : null,
    typeof details.biological === "string" && details.biological.trim().length > 0
      ? `Biological: ${details.biological.trim()}`
      : null,
    typeof details.chemical === "string" && details.chemical.trim().length > 0
      ? `Chemical: ${details.chemical.trim()}`
      : null,
    typeof details.description === "string" && details.description.trim().length > 0
      ? `About disease: ${details.description.trim()}`
      : null,
    typeof details.cause === "string" && details.cause.trim().length > 0
      ? `Likely cause: ${details.cause.trim()}`
      : null,
  ].filter((line): line is string => line !== null);

  if (lines.length > 0) {
    return lines.join(" ");
  }

  const fullPayloadText = collectTextValues(payload)
    .filter((text) => {
      const t = text.toLowerCase();
      return t.includes("treatment") || t.includes("prevention") || t.includes("spray") || t.includes("fungicide");
    })
    .slice(0, 4);
  if (fullPayloadText.length > 0) {
    return fullPayloadText.join(" ");
  }

  return "";
}

function extractHealthSignal(payload: Record<string, any>): { healthy: boolean; probability: number } | null {
  const candidates: unknown[] = [
    payload?.result?.is_healthy,
    payload?.result?.health?.is_healthy,
    payload?.result?.health_assessment?.is_healthy,
    payload?.health_assessment?.result?.is_healthy,
    payload?.is_healthy,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "boolean") {
      return { healthy: candidate, probability: candidate ? 100 : 0 };
    }
    if (typeof candidate === "object" && candidate !== null) {
      const block = candidate as { binary?: unknown; probability?: unknown };
      if (typeof block.binary === "boolean") {
        const raw = typeof block.probability === "number" ? block.probability : block.binary ? 1 : 0;
        const probability = raw <= 1 ? raw * 100 : raw;
        return { healthy: block.binary, probability };
      }
    }
  }
  return null;
}

function extractPlantSignal(payload: Record<string, any>): { isPlant: boolean; probability: number } | null {
  const candidates: unknown[] = [
    payload?.result?.is_plant,
    payload?.is_plant,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "boolean") {
      return { isPlant: candidate, probability: candidate ? 100 : 0 };
    }
    if (typeof candidate === "object" && candidate !== null) {
      const block = candidate as { binary?: unknown; probability?: unknown };
      if (typeof block.binary === "boolean") {
        const raw = typeof block.probability === "number" ? block.probability : block.binary ? 1 : 0;
        const probability = raw <= 1 ? raw * 100 : raw;
        return { isPlant: block.binary, probability };
      }
    }
  }
  return null;
}

function parseDiseaseResponse(
  payload: unknown,
  minDiseaseConfidence: number,
): { disease: string; confidence: number; treatment: string; healthy: boolean; treatmentSource: TreatmentSource } | null {
  const data = payload as Record<string, any>;
  const healthSignal = extractHealthSignal(data);
  const plantSignal = extractPlantSignal(data);
  if (plantSignal && (!plantSignal.isPlant || plantSignal.probability < getMinPlantConfidence())) {
    return {
      disease: "No clear plant leaf detected",
      confidence: plantSignal.probability,
      treatment: "Upload a close, well-lit image focused on a single leaf for reliable disease analysis.",
      healthy: true,
      treatmentSource: "default",
    };
  }
  const candidateLists: unknown[] = [
    data?.result?.disease?.suggestions,
    data?.result?.health?.disease?.suggestions,
    data?.result?.health_assessment?.disease?.suggestions,
    data?.health_assessment?.result?.disease?.suggestions,
    data?.disease?.suggestions,
  ];

  const suggestions = candidateLists.find((list) => Array.isArray(list)) as Array<Record<string, any>> | undefined;
  if (!suggestions || suggestions.length === 0) {
    if (healthSignal?.healthy) {
      return {
        disease: "No harmful disease detected",
        confidence: healthSignal.probability,
        treatment: "Keep monitoring the crop and continue preventive care practices.",
        healthy: true,
        treatmentSource: "default",
      };
    }
    return null;
  }

  const bestSuggestion = [...suggestions].sort((a, b) => {
    const aScore =
      typeof a.probability === "number"
        ? a.probability
        : typeof a.confidence === "number"
          ? a.confidence
          : typeof a.score === "number"
            ? a.score
            : 0;
    const bScore =
      typeof b.probability === "number"
        ? b.probability
        : typeof b.confidence === "number"
          ? b.confidence
          : typeof b.score === "number"
            ? b.score
            : 0;
    return bScore - aScore;
  })[0];

  const rawConfidence =
    typeof bestSuggestion.probability === "number"
      ? bestSuggestion.probability
      : typeof bestSuggestion.confidence === "number"
        ? bestSuggestion.confidence
        : typeof bestSuggestion.score === "number"
          ? bestSuggestion.score
          : 0;
  const confidence = rawConfidence <= 1 ? rawConfidence * 100 : rawConfidence;
  const diseaseName =
    bestSuggestion.name ||
    bestSuggestion.label ||
    bestSuggestion.details?.local_name ||
    "Uncertain disease";
  const isNonHarmful = bestSuggestion.is_harmful === false || bestSuggestion.details?.is_harmful === false;

  if (isNonHarmful || (confidence > 0 && confidence < minDiseaseConfidence && healthSignal?.healthy)) {
    return {
      disease: "No clear harmful disease detected",
      confidence,
      treatment: "Model confidence is low or non-harmful. Retest with a clear close-up if symptoms continue.",
      healthy: true,
      treatmentSource: "default",
    };
  }

  const normalizedDisease = normalizeDiseaseKey(String(diseaseName));
  const cachedTreatment = DISEASE_TREATMENT_CACHE.get(normalizedDisease);
  if (cachedTreatment) {
    return {
      disease: String(diseaseName),
      confidence,
      treatment: cachedTreatment,
      healthy: false,
      treatmentSource: "cache",
    };
  }

  const apiTreatment = buildTreatmentFromSuggestion(bestSuggestion, data).trim();
  if (apiTreatment.length > 0) {
    DISEASE_TREATMENT_CACHE.set(normalizedDisease, apiTreatment);
    return {
      disease: String(diseaseName),
      confidence,
      treatment: apiTreatment,
      healthy: false,
      treatmentSource: "api",
    };
  }

  return {
    disease: String(diseaseName),
    confidence,
    treatment: "",
    healthy: false,
    treatmentSource: "default",
  };
}

function getMinDiseaseConfidence(): number {
  const parsed = Number(process.env.DISEASE_MIN_CONFIDENCE ?? DEFAULT_DISEASE_MIN_CONFIDENCE);
  if (!Number.isFinite(parsed)) return DEFAULT_DISEASE_MIN_CONFIDENCE;
  return Math.min(100, Math.max(0, parsed));
}

function getMinPlantConfidence(): number {
  const parsed = Number(process.env.PLANT_MIN_CONFIDENCE ?? DEFAULT_PLANT_MIN_CONFIDENCE);
  if (!Number.isFinite(parsed)) return DEFAULT_PLANT_MIN_CONFIDENCE;
  return Math.min(100, Math.max(0, parsed));
}

function isAiTreatmentFallbackEnabled(): boolean {
  const raw = process.env.AI_TREATMENT_FALLBACK_ENABLED?.trim().toLowerCase();
  if (!raw) return true;
  return raw === "true" || raw === "1" || raw === "yes";
}

async function generateAiTreatmentFallback(diseaseName: string): Promise<string | null> {
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
  if (!geminiApiKey || !isAiTreatmentFallbackEnabled()) return null;
  const configuredModel = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  const modelCandidates = [configuredModel, "gemini-2.0-flash", "gemini-1.5-flash-latest"];

  const prompt = [
    "You are an agricultural assistant.",
    `Provide practical field guidance for this plant issue: ${diseaseName}.`,
    "Return strict JSON only:",
    '{"treatment":"short treatment summary","remedies":["remedy 1","remedy 2","remedy 3"]}',
    "Rules: keep remedies safe, non-prescriptive, and concise.",
  ].join("\n");

  for (const model of modelCandidates) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiApiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
        }),
      },
    );

    if (!res.ok) continue;
    const payload = (await res.json()) as any;
    const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof text !== "string" || text.trim().length === 0) continue;

    try {
      const parsed = JSON.parse(text) as { treatment?: unknown; remedies?: unknown };
      const treatment = typeof parsed.treatment === "string" ? parsed.treatment.trim() : "";
      const remedies =
        Array.isArray(parsed.remedies)
          ? parsed.remedies.filter((r): r is string => typeof r === "string" && r.trim().length > 0).slice(0, 5)
          : [];
      if (!treatment && remedies.length === 0) continue;
      const remediesText = remedies.map((r, i) => `${i + 1}. ${r.trim()}`).join(" ");
      return `${treatment}${remediesText ? ` Remedies: ${remediesText}` : ""}`.trim();
    } catch {
      continue;
    }
  }
  return null;
}

function resolveDiseaseApiKeys(): string[] {
  const fromCsv = (process.env.KINDWISE_API_KEYS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value.length > 0);

  const candidates = [
    process.env.KINDWISE_API_KEY,
    process.env.KINDWISE_API_KEY_BACKUP,
    ...fromCsv,
    process.env.PLANT_ID_API_KEY,
  ]
    .map((value) => value?.trim())
    .filter((value): value is string => typeof value === "string" && value.length > 0)
    .filter((value) => !INVALID_API_KEY_VALUES.has(value.toLowerCase()));

  return [...new Set(candidates)];
}

function resolveDiseaseApiUrl(): string {
  const explicitUrl = process.env.DISEASE_API_URL?.trim();
  if (explicitUrl) return explicitUrl;
  if (
    process.env.KINDWISE_API_KEY?.trim() ||
    process.env.KINDWISE_API_KEY_BACKUP?.trim() ||
    process.env.KINDWISE_API_KEYS?.trim()
  ) {
    return "https://crop.kindwise.com/api/v1/identification";
  }
  return "https://plant.id/api/v3/identification";
}

function buildDiseaseRequestBody(encodedImage: string, apiUrl: string): Record<string, unknown> {
  if (apiUrl.includes("crop.kindwise.com")) {
    return {
      images: [encodedImage],
    };
  }

  return {
    images: [encodedImage],
    health: "only",
    disease_model: "full",
    classification_level: "species",
  };
}

function resolveOpenWeatherApiKey(): string | null {
  const candidates = [process.env.OPENWEATHER_API_KEY, process.env.WEATHER_API_KEY]
    .map((value) => value?.trim())
    .filter((value): value is string => typeof value === "string" && value.length > 0);
  return candidates[0] ?? null;
}

function getSeason(date = new Date()): string {
  const month = date.getMonth() + 1;
  if (month === 12 || month <= 2) return "Winter";
  if (month <= 5) return "Summer";
  if (month <= 9) return "Monsoon";
  return "Post-Monsoon";
}

function formatRainForecast(rainChancePercent: number, next24hRainMm: number): string {
  if (rainChancePercent >= 65 || next24hRainMm >= 12) return "High chance of rain in next 24h";
  if (rainChancePercent >= 35 || next24hRainMm >= 3) return "Moderate chance of rain in next 24h";
  return "Low chance of rain in next 24h";
}

async function fetchOpenWeather(lat?: number, lon?: number, city?: string) {
  const apiKey = resolveOpenWeatherApiKey();
  if (!apiKey) {
    throw new Error("OpenWeather API key missing. Set OPENWEATHER_API_KEY in .env.");
  }

  const params = new URLSearchParams({ appid: apiKey, units: "metric" });
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    params.set("lat", String(lat));
    params.set("lon", String(lon));
  } else if (city && city.trim().length > 0) {
    params.set("q", city.trim());
  } else {
    throw new Error("Provide lat/lon or city for weather lookup.");
  }

  const [currentRes, forecastRes] = await Promise.all([
    fetch(`${OPEN_WEATHER_CURRENT_URL}?${params.toString()}`),
    fetch(`${OPEN_WEATHER_FORECAST_URL}?${params.toString()}`),
  ]);

  if (!currentRes.ok || !forecastRes.ok) {
    const [currentErr, forecastErr] = await Promise.all([currentRes.text(), forecastRes.text()]);
    throw new Error(
      `OpenWeather request failed (${currentRes.status}/${forecastRes.status}): ${currentErr.slice(0, 120)} ${forecastErr.slice(0, 120)}`,
    );
  }

  const [current, forecast] = await Promise.all([currentRes.json(), forecastRes.json()]);
  const slots = Array.isArray(forecast?.list) ? forecast.list.slice(0, 8) : [];
  const rainChance =
    slots.length > 0
      ? slots.reduce((sum: number, item: any) => sum + (typeof item?.pop === "number" ? item.pop : 0), 0) / slots.length
      : 0;
  const next24hRainMm = slots.reduce(
    (sum: number, item: any) => sum + (typeof item?.rain?.["3h"] === "number" ? item.rain["3h"] : 0),
    0,
  );

  const temp = typeof current?.main?.temp === "number" ? current.main.temp : 0;
  const humidity = typeof current?.main?.humidity === "number" ? current.main.humidity : 0;
  const condition = current?.weather?.[0]?.main ?? "Unknown";
  const place = current?.name ? String(current.name) : "Local Farm";
  const country = current?.sys?.country ? String(current.sys.country) : "";

  return {
    temp: Math.round(temp),
    humidity: Math.round(humidity),
    condition,
    location: country ? `${place}, ${country}` : place,
    rainChancePercent: Math.round(rainChance * 100),
    rainForecast: formatRainForecast(Math.round(rainChance * 100), next24hRainMm),
  };
}

type SoilTypeId = "clay" | "sandy" | "black" | "red" | "loamy" | "laterite";
type SuggestionMode = "basic" | "advanced";

type SoilTypeMeta = {
  id: SoilTypeId;
  label: string;
  icon: string;
  characteristics: string[];
  bestCrops: string[];
};

const SOIL_TYPES: SoilTypeMeta[] = [
  {
    id: "clay",
    label: "Clay Soil",
    icon: "🟤",
    characteristics: ["Heavy and dense", "Holds water strongly", "Poor drainage"],
    bestCrops: ["Rice", "Wheat", "Sugarcane", "Broccoli", "Cabbage", "Cauliflower"],
  },
  {
    id: "sandy",
    label: "Sandy Soil",
    icon: "🟡",
    characteristics: ["Large particles", "Drains quickly", "Low nutrients"],
    bestCrops: ["Carrot", "Potato", "Groundnut", "Watermelon", "Onion", "Muskmelon"],
  },
  {
    id: "black",
    label: "Black Soil (Regur)",
    icon: "⚫",
    characteristics: ["Rich in minerals", "Retains moisture", "Common in Deccan region"],
    bestCrops: ["Cotton", "Soybean", "Sunflower", "Tobacco", "Sorghum", "Pigeonpea"],
  },
  {
    id: "red",
    label: "Red Soil",
    icon: "🔴",
    characteristics: ["Iron rich", "Low organic matter", "Moderate water retention"],
    bestCrops: ["Millets", "Pulses", "Groundnut", "Cotton", "Castor", "Sesame"],
  },
  {
    id: "loamy",
    label: "Loamy Soil",
    icon: "🟫",
    characteristics: ["Balanced mix of sand, clay and silt", "Fertile and well drained", "Good aeration"],
    bestCrops: ["Wheat", "Sugarcane", "Tomato", "Maize", "Vegetables", "Banana"],
  },
  {
    id: "laterite",
    label: "Laterite Soil",
    icon: "🪨",
    characteristics: ["Acidic profile", "Leached in high rainfall", "Needs nutrient management"],
    bestCrops: ["Tea", "Coffee", "Cashew", "Rubber", "Coconut", "Pineapple"],
  },
];

const SOIL_IDS = SOIL_TYPES.map((soil) => soil.id);
const SOIL_BY_ID = new Map(SOIL_TYPES.map((soil) => [soil.id, soil]));
const CROP_TO_SOILS = new Map<string, SoilTypeId[]>();

for (const soil of SOIL_TYPES) {
  for (const cropName of soil.bestCrops) {
    const key = cropName.toLowerCase();
    const existing = CROP_TO_SOILS.get(key) ?? [];
    if (!existing.includes(soil.id)) {
      existing.push(soil.id);
      CROP_TO_SOILS.set(key, existing);
    }
  }
}

type CropProfile = {
  crop: string;
  season: string;
  tips: string;
  tempMin: number;
  tempMax: number;
  humidityMin: number;
  humidityMax: number;
  rainPreference: "low" | "moderate" | "high";
  suitableSoils: SoilTypeId[];
};

type CropCatalogCache = {
  fetchedAt: number;
  source: "api" | "fallback";
  profiles: CropProfile[];
};

const CROP_CATALOG_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
let cropCatalogCache: CropCatalogCache | null = null;

const FALLBACK_CROP_PROFILES: CropProfile[] = [
  { crop: "Rice", season: "Monsoon", tips: "Use standing water fields and ensure drainage channels.", tempMin: 22, tempMax: 35, humidityMin: 65, humidityMax: 95, rainPreference: "high", suitableSoils: ["clay", "loamy"] },
  { crop: "Wheat", season: "Winter", tips: "Sow in cool weather; avoid excessive field moisture.", tempMin: 10, tempMax: 24, humidityMin: 35, humidityMax: 65, rainPreference: "low", suitableSoils: ["clay", "loamy"] },
  { crop: "Maize", season: "All Season", tips: "Needs full sunlight and well-drained loamy soil.", tempMin: 18, tempMax: 32, humidityMin: 45, humidityMax: 80, rainPreference: "moderate", suitableSoils: ["loamy", "red"] },
  { crop: "Sugarcane", season: "Monsoon", tips: "Maintain soil moisture and regular nutrient supply.", tempMin: 20, tempMax: 35, humidityMin: 55, humidityMax: 90, rainPreference: "high", suitableSoils: ["clay", "loamy"] },
  { crop: "Potato", season: "Winter", tips: "Prefers loose, aerated soil with moderate moisture.", tempMin: 12, tempMax: 24, humidityMin: 45, humidityMax: 75, rainPreference: "moderate", suitableSoils: ["sandy", "loamy"] },
  { crop: "Groundnut", season: "Summer", tips: "Use light textured soil and avoid waterlogging.", tempMin: 20, tempMax: 32, humidityMin: 40, humidityMax: 70, rainPreference: "moderate", suitableSoils: ["sandy", "red"] },
  { crop: "Cotton", season: "Summer", tips: "Needs warm weather and deep soil profile.", tempMin: 21, tempMax: 35, humidityMin: 35, humidityMax: 70, rainPreference: "moderate", suitableSoils: ["black", "red"] },
  { crop: "Soybean", season: "Monsoon", tips: "Ensure good drainage and weed control during early growth.", tempMin: 20, tempMax: 32, humidityMin: 55, humidityMax: 85, rainPreference: "moderate", suitableSoils: ["black", "loamy"] },
  { crop: "Sunflower", season: "All Season", tips: "Best with full sun and controlled irrigation.", tempMin: 18, tempMax: 32, humidityMin: 35, humidityMax: 70, rainPreference: "low", suitableSoils: ["black", "loamy"] },
  { crop: "Millets", season: "Summer", tips: "Strong option under low rainfall conditions.", tempMin: 20, tempMax: 36, humidityMin: 25, humidityMax: 60, rainPreference: "low", suitableSoils: ["red", "sandy"] },
  { crop: "Pulses", season: "Winter", tips: "Prefer well-drained fields and moderate fertility.", tempMin: 15, tempMax: 30, humidityMin: 35, humidityMax: 70, rainPreference: "low", suitableSoils: ["red", "loamy"] },
  { crop: "Carrot", season: "Winter", tips: "Loose textured soil gives better root quality.", tempMin: 14, tempMax: 26, humidityMin: 45, humidityMax: 70, rainPreference: "low", suitableSoils: ["sandy", "loamy"] },
  { crop: "Watermelon", season: "Summer", tips: "Use raised beds and avoid excess humidity.", tempMin: 22, tempMax: 35, humidityMin: 35, humidityMax: 65, rainPreference: "low", suitableSoils: ["sandy"] },
  { crop: "Tomato", season: "All Season", tips: "Maintain balanced irrigation and disease monitoring.", tempMin: 18, tempMax: 30, humidityMin: 45, humidityMax: 75, rainPreference: "moderate", suitableSoils: ["loamy", "clay"] },
  { crop: "Broccoli", season: "Winter", tips: "Cool conditions help compact and healthy heads.", tempMin: 12, tempMax: 24, humidityMin: 50, humidityMax: 80, rainPreference: "moderate", suitableSoils: ["clay", "loamy"] },
  { crop: "Tea", season: "Monsoon", tips: "Suitable for humid, high-rainfall regions with acidic soil.", tempMin: 18, tempMax: 30, humidityMin: 60, humidityMax: 90, rainPreference: "high", suitableSoils: ["laterite"] },
  { crop: "Coffee", season: "Monsoon", tips: "Performs well under moderate shade and humid climate.", tempMin: 16, tempMax: 30, humidityMin: 55, humidityMax: 85, rainPreference: "moderate", suitableSoils: ["laterite"] },
  { crop: "Cashew", season: "Summer", tips: "Adapts well in warm coastal and upland regions.", tempMin: 20, tempMax: 34, humidityMin: 40, humidityMax: 75, rainPreference: "moderate", suitableSoils: ["laterite", "red"] },
  { crop: "Rubber", season: "Monsoon", tips: "Needs high humidity and consistent rainfall.", tempMin: 24, tempMax: 34, humidityMin: 65, humidityMax: 95, rainPreference: "high", suitableSoils: ["laterite"] },
  { crop: "Onion", season: "Winter", tips: "Requires friable soil and controlled irrigation.", tempMin: 14, tempMax: 30, humidityMin: 40, humidityMax: 70, rainPreference: "low", suitableSoils: ["sandy", "loamy"] },
  { crop: "Banana", season: "All Season", tips: "Needs fertile soil, heat and regular moisture.", tempMin: 20, tempMax: 35, humidityMin: 60, humidityMax: 90, rainPreference: "high", suitableSoils: ["loamy", "clay"] },
  { crop: "Coconut", season: "All Season", tips: "Suitable for humid tropical belts with proper drainage.", tempMin: 22, tempMax: 34, humidityMin: 60, humidityMax: 90, rainPreference: "high", suitableSoils: ["laterite", "sandy"] },
  { crop: "Pineapple", season: "Monsoon", tips: "Prefers acidic soils and warm humid climate.", tempMin: 18, tempMax: 32, humidityMin: 55, humidityMax: 90, rainPreference: "moderate", suitableSoils: ["laterite"] },
  { crop: "Sesame", season: "Summer", tips: "Good for semi-arid conditions and light rainfall.", tempMin: 22, tempMax: 35, humidityMin: 30, humidityMax: 60, rainPreference: "low", suitableSoils: ["red", "sandy"] },
  { crop: "Sorghum", season: "Summer", tips: "Drought-tolerant grain for hot regions.", tempMin: 20, tempMax: 36, humidityMin: 25, humidityMax: 60, rainPreference: "low", suitableSoils: ["black", "red"] },
];

function parseRainPreference(value: unknown): CropProfile["rainPreference"] {
  if (value === "low" || value === "moderate" || value === "high") return value;
  return "moderate";
}

function toNumber(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeCropProfile(value: unknown): CropProfile | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const cropName = typeof raw.crop === "string" ? raw.crop : typeof raw.name === "string" ? raw.name : null;
  if (!cropName || cropName.trim().length === 0) return null;

  return {
    crop: cropName.trim(),
    season: typeof raw.season === "string" ? raw.season : "All Season",
    tips: typeof raw.tips === "string" ? raw.tips : "Prefer local agronomy guidance for fertilization and irrigation.",
    tempMin: toNumber(raw.tempMin, 18),
    tempMax: toNumber(raw.tempMax, 32),
    humidityMin: toNumber(raw.humidityMin, 40),
    humidityMax: toNumber(raw.humidityMax, 80),
    rainPreference: parseRainPreference(raw.rainPreference),
    suitableSoils:
      Array.isArray(raw.suitableSoils) && raw.suitableSoils.length > 0
        ? raw.suitableSoils.filter((soil): soil is SoilTypeId => typeof soil === "string" && SOIL_IDS.includes(soil as SoilTypeId))
        : CROP_TO_SOILS.get(cropName.trim().toLowerCase()) ?? SOIL_IDS,
  };
}

async function fetchCropProfilesFromApi(): Promise<CropProfile[] | null> {
  const catalogUrl = process.env.CROP_CATALOG_API_URL?.trim();
  if (!catalogUrl) return null;

  const headers: Record<string, string> = {};
  const apiKey = process.env.CROP_CATALOG_API_KEY?.trim();
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const res = await fetch(catalogUrl, { headers });
  if (!res.ok) {
    throw new Error(`Crop catalog API failed (${res.status})`);
  }

  const payload = (await res.json()) as unknown;
  const list = Array.isArray(payload)
    ? payload
    : typeof payload === "object" && payload !== null && Array.isArray((payload as Record<string, unknown>).crops)
      ? ((payload as Record<string, unknown>).crops as unknown[])
      : null;
  if (!list) return null;

  const profiles = list
    .map(normalizeCropProfile)
    .filter((item): item is CropProfile => item !== null);

  return profiles.length > 0 ? profiles : null;
}

async function getCropProfiles(): Promise<CropProfile[]> {
  const now = Date.now();
  if (cropCatalogCache && now - cropCatalogCache.fetchedAt < CROP_CATALOG_CACHE_TTL_MS) {
    return cropCatalogCache.profiles;
  }

  try {
    const apiProfiles = await fetchCropProfilesFromApi();
    if (apiProfiles && apiProfiles.length > 0) {
      cropCatalogCache = {
        fetchedAt: now,
        source: "api",
        profiles: apiProfiles,
      };
      return apiProfiles;
    }
  } catch {
    // Ignore and fallback to built-in profiles.
  }

  cropCatalogCache = {
    fetchedAt: now,
    source: "fallback",
    profiles: FALLBACK_CROP_PROFILES,
  };
  return FALLBACK_CROP_PROFILES;
}

function scoreCrop(profile: CropProfile, temp: number, humidity: number, rainChance: number, currentSeason: string): number {
  const idealTemp = (profile.tempMin + profile.tempMax) / 2;
  const idealHumidity = (profile.humidityMin + profile.humidityMax) / 2;
  const tempSpread = Math.max(1, (profile.tempMax - profile.tempMin) / 2);
  const humiditySpread = Math.max(1, (profile.humidityMax - profile.humidityMin) / 2);
  const tempScore = Math.max(0, 1 - Math.abs(temp - idealTemp) / tempSpread);
  const humidityScore = Math.max(0, 1 - Math.abs(humidity - idealHumidity) / humiditySpread);

  const targetRain = profile.rainPreference === "high" ? 75 : profile.rainPreference === "moderate" ? 50 : 20;
  const rainScore = Math.max(0, 1 - Math.abs(rainChance - targetRain) / 60);
  const seasonBoost = profile.season === "All Season" || profile.season === currentSeason ? 0.25 : 0;

  return tempScore * 0.45 + humidityScore * 0.3 + rainScore * 0.25 + seasonBoost;
}

type AdvancedRuleContext = {
  temp: number;
  humidity: number;
  rainChance: number;
  season: string;
  soilType: SoilTypeId;
};

type AdvancedRule = {
  id: string;
  when: (ctx: AdvancedRuleContext, profile: CropProfile) => boolean;
  bonus: number;
};

function buildAdvancedRules(): AdvancedRule[] {
  const rules: AdvancedRule[] = [];

  for (const soil of SOIL_TYPES) {
    for (const crop of soil.bestCrops) {
      const cropName = crop.toLowerCase();
      rules.push({
        id: `soil-${soil.id}-${cropName}`,
        when: (ctx, profile) => ctx.soilType === soil.id && profile.crop.toLowerCase() === cropName,
        bonus: 0.34,
      });
    }
  }

  const seasonPref: Array<{ soil: SoilTypeId; season: string; bonus: number }> = [
    { soil: "clay", season: "Monsoon", bonus: 0.12 },
    { soil: "clay", season: "Winter", bonus: 0.08 },
    { soil: "sandy", season: "Summer", bonus: 0.12 },
    { soil: "sandy", season: "Winter", bonus: 0.08 },
    { soil: "black", season: "Summer", bonus: 0.12 },
    { soil: "black", season: "Monsoon", bonus: 0.08 },
    { soil: "red", season: "Summer", bonus: 0.1 },
    { soil: "red", season: "Post-Monsoon", bonus: 0.08 },
    { soil: "loamy", season: "All Season", bonus: 0.1 },
    { soil: "laterite", season: "Monsoon", bonus: 0.14 },
    { soil: "laterite", season: "Post-Monsoon", bonus: 0.08 },
  ];

  for (const item of seasonPref) {
    rules.push({
      id: `season-${item.soil}-${item.season.toLowerCase()}`,
      when: (ctx, profile) =>
        ctx.soilType === item.soil &&
        ctx.season === item.season &&
        (profile.season === item.season || profile.season === "All Season"),
      bonus: item.bonus,
    });
  }

  const rainfallPref: Array<{ soil: SoilTypeId; min?: number; max?: number; pref: CropProfile["rainPreference"] }> = [
    { soil: "clay", min: 55, pref: "high" },
    { soil: "sandy", max: 45, pref: "low" },
    { soil: "black", min: 35, max: 70, pref: "moderate" },
    { soil: "red", max: 55, pref: "low" },
    { soil: "loamy", min: 30, max: 75, pref: "moderate" },
    { soil: "laterite", min: 60, pref: "high" },
  ];

  for (const item of rainfallPref) {
    rules.push({
      id: `rain-${item.soil}-${item.pref}`,
      when: (ctx, profile) => {
        if (ctx.soilType !== item.soil || profile.rainPreference !== item.pref) return false;
        if (item.min !== undefined && ctx.rainChance < item.min) return false;
        if (item.max !== undefined && ctx.rainChance > item.max) return false;
        return true;
      },
      bonus: 0.1,
    });
  }

  return rules;
}

const ADVANCED_RULES = buildAdvancedRules();

function generateCropSuggestions(
  profiles: CropProfile[],
  temp: number,
  humidity: number,
  rainChance: number,
  season: string,
  mode: SuggestionMode,
  soilType?: SoilTypeId,
) {
  const context: AdvancedRuleContext | null =
    mode === "advanced" && soilType
      ? {
          temp,
          humidity,
          rainChance,
          season,
          soilType,
        }
      : null;

  return profiles
    .map((profile) => ({
      ...profile,
      score: (() => {
        const base = scoreCrop(profile, temp, humidity, rainChance, season);
        if (!context) return base;

        let advancedBonus = 0;
        if (profile.suitableSoils.includes(context.soilType)) {
          advancedBonus += 0.2;
        } else {
          advancedBonus -= 0.15;
        }

        for (const rule of ADVANCED_RULES) {
          if (rule.when(context, profile)) {
            advancedBonus += rule.bonus;
          }
        }

        return base + advancedBonus;
      })(),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((profile) => ({
      crop: profile.crop,
      season: profile.season,
      tips:
        mode === "advanced" && soilType
          ? `${profile.tips} Matched for ${SOIL_BY_ID.get(soilType)?.label ?? soilType} with ${temp}C, ${humidity}% humidity, ${rainChance}% rain chance.`
          : `${profile.tips} Current conditions: ${temp}C, ${humidity}% humidity, ${rainChance}% rain chance.`,
    }));
}

export async function registerRoutes(
  httpServer: Server,
  app: Express,
): Promise<Server> {
  app.post(api.auth.register.path, async (req, res) => {
    try {
      const input = api.auth.register.input.parse(req.body);
      const existing = await storage.getUserByUsername(input.username);
      if (existing) {
        return res.status(400).json({ message: "Username already exists" });
      }
      const user = await storage.createUser(input);
      res.status(201).json(user);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.post(api.auth.login.path, async (req, res) => {
    try {
      const { username, password } = api.auth.login.input.parse(req.body);
      const user = await storage.getUserByUsername(username);
      if (!user || user.password !== password) {
        return res.status(401).json({ message: "Invalid credentials" });
      }
      res.json(user);
    } catch {
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get(api.products.list.path, async (_req, res) => {
    const allProducts = await storage.getProducts();
    res.json(allProducts);
  });

  app.post(api.products.create.path, async (req, res) => {
    try {
      const input = api.products.create.input.parse(req.body);
      const product = await storage.createProduct(input);
      res.status(201).json(product);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.patch(api.products.updateMarket.path, async (req, res) => {
    try {
      const productId = Number(req.params.id);
      if (!Number.isFinite(productId)) {
        return res.status(400).json({ message: "Invalid product id" });
      }

      const input = api.products.updateMarket.input.parse(req.body);
      const existing = await storage.getProduct(productId);
      if (!existing) {
        return res.status(404).json({ message: "Product not found" });
      }
      if (existing.farmerId !== input.farmerId) {
        return res.status(403).json({ message: "You can only update your own products" });
      }

      const updated = await storage.updateProductMarket({
        productId,
        farmerId: input.farmerId,
        currentPrice: input.currentPrice,
        quantityAvailable: input.quantityAvailable,
      });
      if (!updated) {
        return res.status(404).json({ message: "Product not found" });
      }
      res.json(updated);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get(api.products.get.path, async (req, res) => {
    const product = await storage.getProduct(Number(req.params.id));
    if (!product) return res.status(404).json({ message: "Product not found" });
    res.json(product);
  });

  app.delete(api.products.remove.path, async (req, res) => {
    const productId = Number(req.params.id);
    const farmerId = Number(req.query.farmerId);
    if (!Number.isFinite(productId) || !Number.isFinite(farmerId)) {
      return res.status(400).json({ message: "Invalid product id or farmer id" });
    }

    const existing = await storage.getProduct(productId);
    if (!existing) return res.status(404).json({ message: "Product not found" });
    if (existing.farmerId !== farmerId) {
      return res.status(403).json({ message: "You can only delete your own products" });
    }

    const success = await storage.deleteProduct(productId, farmerId);
    res.json({ success });
  });

  app.post(api.orders.create.path, async (req, res) => {
    try {
      const input = api.orders.create.input.parse(req.body);
      if (input.items.length === 0) {
        return res.status(400).json({ message: "Order must include at least one item" });
      }

      const order = await storage.createOrder(
        {
          consumerId: input.consumerId,
          totalAmount: input.totalAmount,
          status: "pending",
        },
        input.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          price: item.price,
        })),
      );
      res.status(201).json(order);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      const message = err instanceof Error ? err.message : "Could not create order";
      res.status(400).json({ message });
    }
  });

  app.post(api.orders.pay.path, async (req, res) => {
    try {
      const orderId = Number(req.params.orderId);
      if (!Number.isFinite(orderId)) {
        return res.status(400).json({ message: "Invalid order id" });
      }
      const { paymentMethod } = api.orders.pay.input.parse(req.body);
      const updated = await storage.completePayment(orderId, paymentMethod);
      if (!updated) return res.status(404).json({ message: "Order not found" });
      res.json(updated);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get(api.orders.list.path, async (req, res) => {
    const userId = Number(req.params.userId);
    const role = typeof req.query.role === "string" ? req.query.role : "consumer";
    const userOrders = await storage.getOrdersByUser(userId, role);
    res.json(userOrders);
  });

  app.get(api.weather.get.path, async (req, res) => {
    try {
      const query = api.weather.get.input?.parse(req.query);
      const result = await fetchOpenWeather(query?.lat, query?.lon, query?.city);
      return res.json({
        temp: result.temp,
        humidity: result.humidity,
        condition: result.condition,
        location: result.location,
        rainForecast: result.rainForecast,
      });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      const message = err instanceof Error ? err.message : "Could not fetch weather";
      return res.status(502).json({ message });
    }
  });

  app.get(api.cropSuggestions.soilTypes.path, async (_req, res) => {
    return res.json(
      SOIL_TYPES.map((soil) => ({
        id: soil.id,
        label: soil.label,
        icon: soil.icon,
        characteristics: soil.characteristics,
        bestCrops: soil.bestCrops,
      })),
    );
  });

  app.get(api.cropSuggestions.list.path, async (req, res) => {
    try {
      const query = api.cropSuggestions.list.input?.parse(req.query);
      const mode: SuggestionMode = query?.mode === "advanced" ? "advanced" : "basic";
      const soilType = query?.soilType as SoilTypeId | undefined;
      let temp = query?.temp;
      let humidity = query?.humidity;
      let rainChance = query?.rainChance;

      if (query?.lat !== undefined && query?.lon !== undefined) {
        const weather = await fetchOpenWeather(query.lat, query.lon);
        temp = weather.temp;
        humidity = weather.humidity;
        rainChance = weather.rainChancePercent;
      }

      if (!Number.isFinite(temp) || !Number.isFinite(humidity)) {
        return res.status(400).json({
          message: "Provide lat/lon for location-based crop suggestions, or temp and humidity values.",
        });
      }
      if (mode === "advanced" && !soilType) {
        return res.status(400).json({
          message: "Soil type is required for advanced crop suggestion mode.",
        });
      }

      const safeRainChance = Number.isFinite(rainChance) ? Number(rainChance) : 30;
      const cropProfiles = await getCropProfiles();
      const suggestions = generateCropSuggestions(
        cropProfiles,
        Number(temp),
        Number(humidity),
        safeRainChance,
        getSeason(),
        mode,
        soilType,
      );
      return res.json(suggestions);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      const message = err instanceof Error ? err.message : "Could not generate crop suggestions";
      return res.status(500).json({ message });
    }
  });

  app.post(api.disease.detect.path, async (req, res) => {
    try {
      const { image } = api.disease.detect.input.parse(req.body);
      const apiKeys = resolveDiseaseApiKeys();
      if (apiKeys.length === 0) {
        return res.status(500).json({
          message:
            "Disease API key is missing or invalid. Set KINDWISE_API_KEY, KINDWISE_API_KEY_BACKUP, KINDWISE_API_KEYS, or PLANT_ID_API_KEY in your environment.",
        });
      }

      const encodedImage = stripBase64Prefix(image);
      if (!encodedImage) {
        return res.status(400).json({ message: "Invalid image payload" });
      }

      const diseaseApiUrl = resolveDiseaseApiUrl();
      const requestBody = JSON.stringify(buildDiseaseRequestBody(encodedImage, diseaseApiUrl));
      let apiResponse: Response | null = null;
      let lastErrorText = "";

      for (const apiKey of apiKeys) {
        apiResponse = await fetch(diseaseApiUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Api-Key": apiKey,
          },
          body: requestBody,
        });

        if (apiResponse.ok) break;

        lastErrorText = await apiResponse.text();
        // Retry next key when quota/auth/rate-limit issues occur on the current key.
        if (![401, 402, 403, 429].includes(apiResponse.status)) {
          break;
        }
      }

      if (!apiResponse || !apiResponse.ok) {
        return res.status(502).json({
          message: `Disease API request failed (${apiResponse?.status ?? "no-response"}): ${lastErrorText.slice(0, 300)}`,
        });
      }

      const payload = await apiResponse.json();
      const diagnosis = parseDiseaseResponse(payload, getMinDiseaseConfidence());
      if (!diagnosis) {
        return res.status(422).json({
          message: "Disease API could not identify a confident diagnosis from this image.",
        });
      }

      if (!diagnosis.healthy && diagnosis.treatment.trim().length === 0) {
        const aiTreatment = await generateAiTreatmentFallback(diagnosis.disease);
        if (aiTreatment) {
          diagnosis.treatment = aiTreatment;
          diagnosis.treatmentSource = "ai";
        } else {
          diagnosis.treatment = "Dynamic treatment generation is currently unavailable. Please try again shortly.";
        }
      }

      return res.json(diagnosis);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      const message = err instanceof Error ? err.message : "Disease detection failed";
      return res.status(500).json({ message });
    }
  });

  await seedDatabase();
  return httpServer;
}

export async function seedDatabase() {
  const existingUser = await storage.getUserByUsername("farmer_john");
  if (existingUser) return;

  const farmer = await storage.createUser({
    username: "farmer_john",
    password: "password123",
    role: "farmer",
    farmLocation: "California, USA",
    cropsGrown: "Tomatoes, Corn",
  });

  await storage.createUser({
    username: "consumer_jane",
    password: "password123",
    role: "consumer",
    farmLocation: null,
    cropsGrown: null,
  });

  await storage.createProduct({
    name: "Organic Tomatoes",
    category: "Vegetables",
    price: 299,
    currentPrice: 299,
    quantity: 100,
    quantityAvailable: 100,
    image: "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&q=80&w=1000",
    description: "Fresh organic tomatoes from the farm.",
    farmerId: farmer.id,
  });

  await storage.createProduct({
    name: "Sweet Corn",
    category: "Vegetables",
    price: 150,
    currentPrice: 150,
    quantity: 500,
    quantityAvailable: 500,
    image: "https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&q=80&w=1000",
    description: "Sweet and crunchy corn.",
    farmerId: farmer.id,
  });
}
