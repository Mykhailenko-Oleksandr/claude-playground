import { describeWeatherCode } from "./weather-codes.ts";

const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const TIMEOUT_MS = 5000;

export type City = {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
};

export type CurrentWeather = {
  temperature: number;
  feelsLike: number;
  windSpeed: number;
  description: string;
  time: string;
};

export type WeatherClient = {
  findCity(name: string): Promise<City | null>;
  getCurrentWeather(latitude: number, longitude: number): Promise<CurrentWeather>;
};

// Сервіс погоди недоступний або відповів помилкою.
export class WeatherServiceError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "WeatherServiceError";
  }
}

async function fetchJson(url: URL): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    throw new WeatherServiceError(`Request to ${url.host} failed`, { cause: error });
  }
  if (!response.ok) {
    throw new WeatherServiceError(`${url.host} responded with status ${response.status}`);
  }
  return response.json();
}

type GeocodingResponse = {
  results?: Array<{ name: string; country?: string; latitude: number; longitude: number }>;
};

type ForecastResponse = {
  current: {
    time: string;
    temperature_2m: number;
    apparent_temperature: number;
    wind_speed_10m: number;
    weather_code: number;
  };
};

export async function findCity(name: string): Promise<City | null> {
  const url = new URL(GEOCODING_URL);
  url.searchParams.set("name", name);
  url.searchParams.set("count", "1");
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");

  const data = (await fetchJson(url)) as GeocodingResponse;
  // Open-Meteo не повертає поле results, якщо місто не знайдено.
  const first = data.results?.[0];
  if (!first) return null;

  return {
    name: first.name,
    country: first.country ?? "",
    latitude: first.latitude,
    longitude: first.longitude,
  };
}

export async function getCurrentWeather(latitude: number, longitude: number): Promise<CurrentWeather> {
  const url = new URL(FORECAST_URL);
  url.searchParams.set("latitude", String(latitude));
  url.searchParams.set("longitude", String(longitude));
  url.searchParams.set("current", "temperature_2m,apparent_temperature,wind_speed_10m,weather_code");
  url.searchParams.set("timezone", "auto");

  const data = (await fetchJson(url)) as ForecastResponse;
  if (!data.current) {
    throw new WeatherServiceError("Forecast response has no current weather");
  }
  const current = data.current;

  return {
    temperature: current.temperature_2m,
    feelsLike: current.apparent_temperature,
    windSpeed: current.wind_speed_10m,
    description: describeWeatherCode(current.weather_code),
    time: current.time,
  };
}

export const openMeteoClient: WeatherClient = { findCity, getCurrentWeather };
