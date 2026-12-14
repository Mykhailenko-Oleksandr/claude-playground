import express from "express";
import type { NextFunction, Request, Response } from "express";
import { WeatherServiceError } from "./open-meteo.ts";
import type { WeatherClient } from "./open-meteo.ts";

// Клієнт погоди передається параметром, щоб тести могли підставити фейковий.
export function createApp(weatherClient: WeatherClient) {
  const app = express();

  app.get("/weather", async (req: Request, res: Response) => {
    const city = typeof req.query.city === "string" ? req.query.city.trim() : "";
    if (!city) {
      res.status(400).json({ error: "Query parameter 'city' is required" });
      return;
    }

    const found = await weatherClient.findCity(city);
    if (!found) {
      res.status(404).json({ error: "City not found" });
      return;
    }

    const weather = await weatherClient.getCurrentWeather(found.latitude, found.longitude);
    res.json({
      city: found.name,
      country: found.country,
      temperature: weather.temperature,
      feelsLike: weather.feelsLike,
      windSpeed: weather.windSpeed,
      description: weather.description,
      time: weather.time,
    });
  });

  // Express 5 передає сюди помилки з async-обробників.
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof WeatherServiceError) {
      console.error(error);
      res.status(502).json({ error: "Weather service unavailable" });
      return;
    }
    console.error(error);
    res.status(500).json({ error: "Internal server error" });
  });

  return app;
}
