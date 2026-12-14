import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.ts";
import { findCity, getCurrentWeather, WeatherServiceError } from "../src/open-meteo.ts";
import type { WeatherClient } from "../src/open-meteo.ts";

const kyiv = { name: "Kyiv", country: "Ukraine", latitude: 50.45, longitude: 30.52 };
const weather = {
  temperature: -2.4,
  feelsLike: -6.1,
  windSpeed: 12.3,
  description: "Overcast",
  time: "2026-12-10T14:00",
};

function fakeClient(overrides: Partial<WeatherClient> = {}): WeatherClient {
  return {
    findCity: async () => kyiv,
    getCurrentWeather: async () => weather,
    ...overrides,
  };
}

describe("GET /weather", () => {
  it("returns current weather for a known city", async () => {
    const res = await request(createApp(fakeClient())).get("/weather?city=Kyiv");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      city: "Kyiv",
      country: "Ukraine",
      temperature: -2.4,
      feelsLike: -6.1,
      windSpeed: 12.3,
      description: "Overcast",
      time: "2026-12-10T14:00",
    });
  });

  it("returns 404 for an unknown city", async () => {
    const app = createApp(fakeClient({ findCity: async () => null }));
    const res = await request(app).get("/weather?city=Qwzxvbnmcity");

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "City not found" });
  });

  it.each(["/weather", "/weather?city=", "/weather?city=%20%20"])("returns 400 for %s", async (path) => {
    const res = await request(createApp(fakeClient())).get(path);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Query parameter 'city' is required" });
  });

  it("returns 502 when the weather service fails", async () => {
    const app = createApp(
      fakeClient({
        getCurrentWeather: async () => {
          throw new WeatherServiceError("down");
        },
      }),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await request(app).get("/weather?city=Kyiv");

    expect(res.status).toBe(502);
    expect(res.body).toEqual({ error: "Weather service unavailable" });
  });
});

describe("Open-Meteo client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns null when geocoding has no results", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ generationtime_ms: 0.5 })));

    expect(await findCity("Qwzxvbnmcity")).toBeNull();
  });

  it("maps the first geocoding result", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ results: [{ name: "Kyiv", country: "Ukraine", latitude: 50.45, longitude: 30.52 }] }),
      ),
    );

    expect(await findCity("Kyiv")).toEqual(kyiv);
  });

  it("maps current weather and describes the weather code", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          current: {
            time: "2026-12-10T14:00",
            temperature_2m: -2.4,
            apparent_temperature: -6.1,
            wind_speed_10m: 12.3,
            weather_code: 3,
          },
        }),
      ),
    );

    expect(await getCurrentWeather(50.45, 30.52)).toEqual(weather);
  });

  it("throws WeatherServiceError on a non-2xx response", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("error", { status: 503 })));

    await expect(findCity("Kyiv")).rejects.toBeInstanceOf(WeatherServiceError);
  });

  it("throws WeatherServiceError on a network error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );

    await expect(getCurrentWeather(50.45, 30.52)).rejects.toBeInstanceOf(WeatherServiceError);
  });
});
