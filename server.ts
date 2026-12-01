// The app's server: the page and its API on the port ai-space gives it, loopback only.
// Bun only, no dependencies to install: `space app build` packs these files as they are.
import { resolve } from "node:path";
import { jobRoutes, Jobs } from "./jobs.ts";
import { kind } from "./kind.ts";
import { connected, draw } from "./model.ts";
import page from "./public/index.html";

const port = Number(process.env.PORT) || 8712;
const jobs = new Jobs(resolve(process.env.SPACE_APP_DATA_DIR ?? "data"), kind, draw);

Bun.serve({
  hostname: "127.0.0.1",
  port,
  // Bun closes a request idle for 10 s by default; a model call can be quiet longer.
  idleTimeout: 255,
  maxRequestBodySize: 256 * 1024 * 1024,
  // Without this Bun serves the page in development mode, whose hot-reload socket stays open while
  // the page is; the Space counts that as use and refuses to upgrade or stop the app.
  development: false,
  routes: {
    "/": page,
    "/healthz": new Response("ok"),
    "/api/state": () => Response.json({ connected: connected() }),
    ...jobRoutes(jobs),
  },
});
jobs.kick();

console.log(`ai-upscale listening on http://127.0.0.1:${port}`);
