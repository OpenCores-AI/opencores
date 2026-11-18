// Copies the MapLibre worker into public/ so the map never loads code from outside the app.
// Runs before `npm run build` and `npm run dev`.
import fs from "node:fs";
import path from "node:path";

const from = path.join("node_modules", "maplibre-gl", "dist");
const to = path.join("public", "maplibre");
fs.mkdirSync(to, { recursive: true });
for (const name of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) fs.copyFileSync(path.join(from, name), path.join(to, name));
