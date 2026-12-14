import { createApp } from "./app.ts";
import { openMeteoClient } from "./open-meteo.ts";

const port = Number(process.env.PORT ?? 3000);

createApp(openMeteoClient).listen(port, () => {
  console.log(`Weather API listening on http://localhost:${port}`);
});
