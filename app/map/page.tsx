"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useCallback, useEffect, useRef, useState } from "react";
import type { GeoJSONSource, LayerSpecification, Map as MlMap, MapMouseEvent, Marker, StyleSpecification } from "maplibre-gl";
import { Crosshair, Download, Lock, LockOpen, MapPin, Minus, Pencil, Plus, Ruler, Search, Square, Trash2, X } from "lucide-react";
import { useApp } from "@/components/app-shell";
import { useI18n } from "@/components/i18n";
import { NoticeLine } from "@/components/disclaimer";
import { ErrorNote } from "@/components/page-shell";
import { TextDialog, type TextDialogSpec } from "@/components/text-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, formatBytes, formatNumber } from "@/lib/client";
import type { Key } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Bbox = { west: number; south: number; east: number; north: number };
type Area = Bbox & {
  id: string;
  name: string;
  maxzoom: number;
  bytes: number;
  expected_bytes: number;
  status: "queued" | "downloading" | "ready" | "failed" | "cancelled";
  progress: number;
  error: string | null;
  kept: number;
  created_at: number;
};
type Pin = { id: string; lng: number; lat: number; note: string };
type MapData = { areas: Area[]; pins: Pin[]; tool: boolean; assets: boolean; maxZoom: number; warnBytes: number; maxBytes: number; freeBytes: number | null; totalBytes: number };
type Tool = "none" | "pin" | "measure";
type Libs = { ml: typeof import("maplibre-gl"); basemaps: typeof import("@protomaps/basemaps") };
type Handle = "nw" | "ne" | "sw" | "se" | "move";
type Place = { name: string; bbox: Bbox };

const ATTRIBUTION =
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a> (ODbL) · <a href="https://protomaps.com" target="_blank" rel="noreferrer">Protomaps</a>';
/** The three detail choices. Advanced can set any zoom up to 15. */
const DETAIL: { id: string; zoom: number; label: Key; hint: Key }[] = [
  { id: "overview", zoom: 10, label: "map.detailOverview", hint: "map.detailOverviewHint" },
  { id: "streets", zoom: 13, label: "map.detailStreets", hint: "map.detailStreetsHint" },
  { id: "full", zoom: 15, label: "map.detailFull", hint: "map.detailFullHint" },
];
// Label languages: the Latin-script ones. Whether the bundled fonts draw other scripts was not
// checked, so those languages show local names.
const LABEL_LANGS = new Set(["en", "de", "fr", "es", "pt", "it", "tr", "id"]);
const EMPTY = { type: "FeatureCollection" as const, features: [] };

const polygon = (b: Bbox, properties: Record<string, unknown> = {}) => ({
  type: "Feature" as const,
  properties,
  geometry: { type: "Polygon" as const, coordinates: [[[b.west, b.south], [b.east, b.south], [b.east, b.north], [b.west, b.north], [b.west, b.south]]] },
});
const areasFeature = (areas: Area[]) => ({ type: "FeatureCollection" as const, features: areas.filter((a) => a.status !== "failed" && a.status !== "cancelled").map((a) => polygon(a, { name: a.name, ready: a.status === "ready" })) });
const measureFeature = (pts: [number, number][]) => ({
  type: "FeatureCollection" as const,
  features: [
    ...pts.map((p) => ({ type: "Feature" as const, properties: {}, geometry: { type: "Point" as const, coordinates: p } })),
    ...(pts.length === 2 ? [{ type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: pts } }] : []),
  ],
});

/** Great-circle distance in metres. */
function distance(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLng = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(h));
}
/** Surface of a longitude/latitude rectangle on the sphere, in km². */
const areaKm2 = (b: Bbox) => 6371.0088 ** 2 * (((b.east - b.west) * Math.PI) / 180) * Math.abs(Math.sin((b.north * Math.PI) / 180) - Math.sin((b.south * Math.PI) / 180));
const formatDistance = (m: number) => (m >= 1000 ? `${formatNumber(m / 1000, m >= 100_000 ? 0 : 2)} km` : `${Math.round(m)} m`);
const round = (n: number) => Math.round(n * 1e5) / 1e5;
const clampLat = (n: number) => Math.max(-85, Math.min(85, n));
const clampLng = (n: number) => Math.max(-180, Math.min(180, n));
const validBbox = (b: Bbox | null): b is Bbox => !!b && [b.west, b.south, b.east, b.north].every(Number.isFinite) && b.west < b.east && b.south < b.north;
const norm = (a: [number, number], b: [number, number]): Bbox => ({
  west: round(clampLng(Math.min(a[0], b[0]))),
  east: round(clampLng(Math.max(a[0], b[0]))),
  south: round(clampLat(Math.min(a[1], b[1]))),
  north: round(clampLat(Math.max(a[1], b[1]))),
});

/**
 * The map style. Tiles come from one .pmtiles source served by this app (a downloaded map,
 * or the online preview). Fonts and sprites come from local files. The outlines of the
 * downloaded maps and the measuring line are drawn on top.
 */
function buildStyle(libs: Libs, o: { source: string | null; dark: boolean; assets: boolean; lang: string }): StyleSpecification {
  const origin = window.location.origin;
  const flavor = o.dark ? "dark" : "light";
  const accent = o.dark ? "#7cc4ff" : "#0b62c4";
  const kept = o.dark ? "#5fd38d" : "#1b7f45";
  let base: LayerSpecification[] = o.source
    ? (libs.basemaps.layers("protomaps", libs.basemaps.namedFlavor(flavor), { lang: o.lang }) as LayerSpecification[])
    : [{ id: "background", type: "background", paint: { "background-color": o.dark ? "#1b1b1b" : "#e6e6e6" } }];
  if (!o.assets) base = base.filter((l) => l.type !== "symbol"); // no fonts installed: no labels, and no font requests
  return {
    version: 8,
    ...(o.assets ? { glyphs: `${origin}/api/maps/assets/fonts/{fontstack}/{range}.pbf`, sprite: `${origin}/api/maps/assets/sprites/v4/${flavor}` } : {}),
    sources: {
      ...(o.source ? { protomaps: { type: "vector" as const, url: `pmtiles://${origin}${o.source}` } } : {}),
      areas: { type: "geojson", data: EMPTY },
      measure: { type: "geojson", data: measureFeature([]) },
    },
    layers: [
      ...base,
      { id: "areas-fill", type: "fill", source: "areas", paint: { "fill-color": kept, "fill-opacity": 0.06 } },
      { id: "areas-line", type: "line", source: "areas", paint: { "line-color": kept, "line-width": 2, "line-dasharray": ["case", ["get", "ready"], ["literal", [1, 0]], ["literal", [2, 2]]] } },
      { id: "measure-line", type: "line", source: "measure", filter: ["==", ["geometry-type"], "LineString"], paint: { "line-color": accent, "line-width": 2, "line-dasharray": [2, 1] } },
      { id: "measure-point", type: "circle", source: "measure", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 5, "circle-color": accent, "circle-stroke-color": "#fff", "circle-stroke-width": 2 } },
    ],
  };
}

export default function MapPage() {
  const { dark, power } = useApp();
  const { t, lang } = useI18n();
  const [data, setData] = useState<MapData | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);
  const [libs, setLibs] = useState<Libs | null>(null);
  const [tool, setTool] = useState<Tool>("none");
  const [measure, setMeasure] = useState<[number, number][]>([]);
  // Selecting an area to download: the panel is open, and `sel` is the rectangle (null until drawn).
  const [selecting, setSelecting] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [sel, setSel] = useState<Bbox | null>(null);
  const [maxzoom, setMaxzoom] = useState(13);
  const [name, setName] = useState("");
  const [estimate, setEstimate] = useState<{ bytes: number; exact: boolean } | "loading" | null>(null);
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [dialog, setDialog] = useState<TextDialogSpec | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0); // re-render the rectangle when the map moves
  const [project, setProject] = useState<((ll: [number, number]) => { x: number; y: number }) | null>(null);

  const container = useRef<HTMLDivElement>(null);
  const coords = useRef<HTMLSpanElement>(null);
  const map = useRef<MlMap | null>(null);
  const markers = useRef(new Map<string, Marker>());
  const toolRef = useRef<Tool>("none");
  const drag = useRef<{ handle: Handle | "draw"; start: [number, number]; from: Bbox | null } | null>(null);
  const centred = useRef(false);
  useEffect(() => {
    toolRef.current = tool; // the map's event handlers are created once and read the tool from here
  }, [tool]);

  const load = useCallback(async () => {
    const d = await api<MapData>("/api/maps");
    setData(d);
    return d;
  }, []);
  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, [load]);

  // Poll while something is waiting or downloading (less often in low power mode).
  const active = !!data?.areas.some((a) => a.status === "downloading" || a.status === "queued");
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => load().catch(() => {}), power.lowPower ? 5000 : 1000);
    return () => clearInterval(timer);
  }, [active, load, power.lowPower]);

  // Is the online world map reachable? Asked once; without it only downloaded maps show.
  useEffect(() => {
    let current = true;
    fetch("/api/maps/preview", { headers: { range: "bytes=0-15" } })
      .then(async (r) => {
        await r.arrayBuffer().catch(() => {});
        if (current) setOnline(r.status === 206);
      })
      .catch(() => current && setOnline(false));
    return () => {
      current = false;
    };
  }, []);

  // Create the map once, centred on the user's area.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [ml, pmtiles, basemaps] = await Promise.all([import("maplibre-gl"), import("pmtiles"), import("@protomaps/basemaps")]);
      if (cancelled || !container.current) return;
      ml.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
      const protocol = new pmtiles.Protocol();
      ml.addProtocol("pmtiles", protocol.tile);
      const m = new ml.Map({
        container: container.current,
        style: { version: 8, sources: {}, layers: [] },
        center: [0, 20],
        zoom: 1.5,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
      });
      m.touchZoomRotate.disableRotation();
      m.addControl(new ml.AttributionControl({ compact: false, customAttribution: ATTRIBUTION }), "bottom-right");
      m.addControl(new ml.ScaleControl({ unit: "metric" }), "bottom-left");
      m.on("move", () => setTick((n) => n + 1));
      m.on("mousemove", (e: MapMouseEvent) => {
        if (coords.current) coords.current.textContent = `${e.lngLat.lat.toFixed(5)}, ${e.lngLat.lng.toFixed(5)}`;
      });
      m.on("click", (e: MapMouseEvent) => {
        const at: [number, number] = [round(e.lngLat.lng), round(e.lngLat.lat)];
        if (toolRef.current === "measure") setMeasure((pts) => (pts.length >= 2 ? [at] : [...pts, at]));
        if (toolRef.current === "pin") {
          setTool("none");
          setDialog({
            title: t("map.newPin"),
            description: `${at[1]}, ${at[0]}`,
            allowEmpty: true,
            multiline: true,
            submitLabel: t("map.addPin"),
            onSubmit: async (note) => {
              await api("/api/maps/pins", { method: "POST", body: { lng: at[0], lat: at[1], note } });
              await load();
            },
          });
        }
      });
      map.current = m;
      (window as unknown as { __ocMap?: MlMap }).__ocMap = m; // for the UI test
      setLibs({ ml, basemaps });
      setProject(() => (ll: [number, number]) => m.project(ll));
      // The user's area: from the registry when configured, else from the time zone. No prompt.
      api<{ lat: number; lon: number; source: string }>("/api/maps/whereami")
        .then((w) => {
          if (!centred.current && map.current) m.jumpTo({ center: [w.lon, w.lat], zoom: w.source === "none" ? 1.5 : 9 });
        })
        .catch(() => {});
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
    // t only labels the pin dialog; the map is created once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  // Which tiles to draw: an opened map from its local file; otherwise the online world map;
  // without a connection, the newest downloaded map.
  const ready = (data?.areas || []).filter((a) => a.status === "ready");
  const opened = openId ? ready.find((a) => a.id === openId) : undefined;
  const fallback = !opened && online === false ? ready[0] : undefined;
  const shown = opened || fallback;
  const source = shown ? `/api/maps/files/${shown.id}` : online ? "/api/maps/preview" : null;
  const assets = !!data?.assets;
  const base = lang.split("-")[0];
  const labelLang = LABEL_LANGS.has(base) ? base : "en";
  useEffect(() => {
    const m = map.current;
    if (!m || !libs || !data) return;
    m.setStyle(buildStyle(libs, { source, dark, assets, lang: labelLang }));
    m.setMaxZoom(shown ? shown.maxzoom + 3 : 18);
    if (opened) {
      centred.current = true;
      m.fitBounds([[opened.west, opened.south], [opened.east, opened.north]], { padding: 30, animate: false });
    }
    // The outlines and the measure line are pushed into the style by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [libs, source, dark, assets, labelLang, opened?.id, !!data]);

  const areas = data?.areas;
  useEffect(() => {
    const push = () => {
      (map.current?.getSource("areas") as GeoJSONSource | undefined)?.setData(areasFeature(areas || []));
      (map.current?.getSource("measure") as GeoJSONSource | undefined)?.setData(measureFeature(measure));
    };
    push();
    map.current?.once("styledata", push);
  }, [areas, measure, source, dark, libs]);

  // Pins are DOM markers; keep them in step with the data.
  useEffect(() => {
    const m = map.current;
    if (!m || !libs || !data) return;
    const wanted = new Set(data.pins.map((p) => p.id));
    for (const [id, marker] of markers.current) {
      if (!wanted.has(id)) {
        marker.remove();
        markers.current.delete(id);
      }
    }
    for (const pin of data.pins) {
      markers.current.get(pin.id)?.remove();
      const box = document.createElement("div");
      box.className = "text-sm text-black";
      const text = document.createElement("p");
      text.textContent = pin.note || t("map.noNote");
      text.style.whiteSpace = "pre-wrap";
      const where = document.createElement("p");
      where.textContent = `${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}`;
      where.style.cssText = "font-size:11px;color:#555;margin-top:4px";
      const actions = document.createElement("p");
      actions.style.cssText = "margin-top:6px;display:flex;gap:10px";
      const button = (label: string, fn: () => void) => {
        const b = document.createElement("button");
        b.textContent = label;
        b.style.textDecoration = "underline";
        b.onclick = fn;
        actions.appendChild(b);
      };
      button(t("map.editPin"), () =>
        setDialog({
          title: t("map.editPin"),
          initial: pin.note,
          allowEmpty: true,
          multiline: true,
          onSubmit: async (note) => {
            await api(`/api/maps/pins/${pin.id}`, { method: "PATCH", body: { note } });
            await load();
          },
        })
      );
      button(t("common.delete"), async () => {
        await api(`/api/maps/pins/${pin.id}`, { method: "DELETE" });
        await load();
      });
      box.append(text, where, actions);
      const marker = new libs.ml.Marker({ color: "#d9480f" }).setLngLat([pin.lng, pin.lat]).setPopup(new libs.ml.Popup({ offset: 28 }).setDOMContent(box)).addTo(m);
      marker.getElement().setAttribute("data-pin", pin.note);
      markers.current.set(pin.id, marker);
    }
  }, [data, libs, load, t]);

  // Size of the selected area: measured by the server when it can reach the map server.
  useEffect(() => {
    if (!selecting || !validBbox(sel)) return setEstimate(null);
    let current = true;
    setEstimate("loading");
    const timer = setTimeout(() => {
      api<{ bytes: number; exact: boolean }>("/api/maps/estimate", { method: "POST", body: { bbox: sel, maxzoom } })
        .then((e) => current && setEstimate(e))
        .catch(() => current && setEstimate(null));
    }, 600);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [sel, maxzoom, selecting]);

  // Place search as you type: waits for a pause, and the server keeps to one request per second.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) return setPlaces([]);
    let current = true;
    const timer = setTimeout(() => {
      setSearching(true);
      api<Place[]>(`/api/maps/geocode?q=${encodeURIComponent(q)}`)
        .then((found) => {
          if (!current) return;
          setPlaces(found);
          setError(found.length ? "" : t("map.noPlace"));
        })
        .catch((err) => current && setError(err.message))
        .finally(() => current && setSearching(false));
    }, 700);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, t]);

  const guard = async (fn: () => Promise<unknown>) => {
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  };

  const goTo = (p: Place) => {
    centred.current = true;
    setOpenId(null);
    setPlaces([]);
    map.current?.fitBounds([[p.bbox.west, p.bbox.south], [p.bbox.east, p.bbox.north]], { padding: 60, animate: false, maxZoom: 13 });
    if (selecting && !name.trim()) setName(p.name.split(",")[0].trim().slice(0, 100));
  };

  const locate = () => {
    setError("");
    if (!navigator.geolocation) return setError(t("map.locationDenied"));
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        centred.current = true;
        setOpenId(null);
        map.current?.jumpTo({ center: [pos.coords.longitude, pos.coords.latitude], zoom: 12 });
      },
      () => {
        setLocating(false);
        setError(t("map.locationDenied"));
      },
      { timeout: 15_000, maximumAge: 600_000 }
    );
  };

  const startSelecting = () => {
    setTool("none");
    setSelecting(true);
    setSel(null);
    setDrawing(true);
    setError("");
  };
  const stopSelecting = () => {
    setSelecting(false);
    setDrawing(false);
    setSel(null);
    setName("");
  };

  // Dragging: a new rectangle on the drawing layer, or a handle of the existing one.
  const lngLatAt = (e: React.PointerEvent): [number, number] | null => {
    const m = map.current;
    const rect = container.current?.getBoundingClientRect();
    if (!m || !rect) return null;
    const p = m.unproject([e.clientX - rect.left, e.clientY - rect.top]);
    return [p.lng, p.lat];
  };
  const onDown = (e: React.PointerEvent<HTMLElement>) => {
    const handle = e.currentTarget.dataset.drag as Handle | "draw";
    const at = lngLatAt(e);
    if (!at) return;
    e.preventDefault();
    e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { handle, start: at, from: sel };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const at = lngLatAt(e);
    if (!at) return;
    if (d.handle === "draw") return setSel(norm(d.start, at));
    const b = d.from!;
    if (d.handle === "move") {
      const dx = Math.max(-180 - b.west, Math.min(180 - b.east, at[0] - d.start[0]));
      const dy = Math.max(-85 - b.south, Math.min(85 - b.north, at[1] - d.start[1]));
      return setSel({ west: round(b.west + dx), east: round(b.east + dx), south: round(b.south + dy), north: round(b.north + dy) });
    }
    // A corner: the opposite corner stays where it is.
    const fixed: [number, number] = [d.handle.endsWith("w") ? b.east : b.west, d.handle.startsWith("n") ? b.south : b.north];
    setSel(norm(fixed, at));
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.handle === "draw") setDrawing(false);
  };

  const start = (confirmLarge = false): Promise<void> =>
    guard(async (): Promise<void> => {
      const res = await fetch("/api/maps/areas", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: name.trim(), bbox: sel, maxzoom, confirmLarge }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 409 && body.needsConfirm) {
        if (window.confirm(t("map.confirmLarge", { size: formatBytes(body.bytes) }))) await start(true);
        return;
      }
      if (!res.ok) throw new Error(body.error || t("map.startError"));
      stopSelecting();
      await load();
    });

  const areaAction = (a: Area, action: "cancel" | "restart" | "delete" | "keep") =>
    guard(async () => {
      if (action === "delete") {
        if (!window.confirm(t("map.confirmDelete", { name: a.name }))) return;
        await api(`/api/maps/areas/${a.id}`, { method: "DELETE" });
        if (openId === a.id) setOpenId(null);
      } else if (action === "keep") await api(`/api/maps/areas/${a.id}`, { method: "PATCH", body: { kept: !a.kept } });
      else await api(`/api/maps/areas/${a.id}/${action}`, { method: "POST" });
      await load();
    });

  const setCorner = (key: keyof Bbox) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value === "" ? NaN : Number(e.target.value);
    setDrawing(false);
    setSel({ ...(sel || { west: NaN, south: NaN, east: NaN, north: NaN }), [key]: value });
  };
  const zoomBy = (d: number) => map.current?.easeTo({ zoom: map.current.getZoom() + d, duration: 200 });

  const bboxOk = validBbox(sel);
  const bytes = estimate && estimate !== "loading" ? estimate.bytes : null;
  const tooBig = !!data && bytes !== null && bytes > data.maxBytes;
  const noSpace = !!data && bytes !== null && data.freeBytes !== null && bytes > data.freeBytes;
  const detail = DETAIL.find((d) => d.zoom === maxzoom);

  // The rectangle in screen pixels, from the map's current view.
  let box: { left: number; top: number; width: number; height: number } | null = null;
  if (selecting && bboxOk && project) {
    const a = project([sel.west, sel.north]);
    const b = project([sel.east, sel.south]);
    box = { left: Math.min(a.x, b.x), top: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
  }

  const toolButton = (tl: Tool, label: string, icon: React.ReactNode) => (
    <Button
      variant={tool === tl ? "default" : "outline"}
      size="sm"
      aria-pressed={tool === tl}
      onClick={() => setTool(tool === tl ? "none" : tl)}
      disabled={selecting}
      className="bg-background/90 shadow-sm aria-pressed:bg-primary"
    >
      {icon} {label}
    </Button>
  );
  const statusLine = (a: Area) =>
    a.status === "queued" ? t("map.queued") : a.status === "downloading" ? t("map.downloading", { percent: a.progress }) : a.status === "failed" ? a.error || t("map.failed") : a.status === "cancelled" ? t("map.cancelled") : null;
  const detailName = (z: number) => {
    const d = DETAIL.find((x) => x.zoom === z);
    return d ? t(d.label) : t("map.zoomUpTo", { zoom: z });
  };

  return (
    <div className="flex h-full flex-col md:flex-row">
      <div className="flex max-h-[45%] w-full shrink-0 flex-col gap-4 overflow-y-auto border-b p-4 md:max-h-none md:w-80 md:border-e md:border-b-0">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{t("nav.map")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("map.note")}</p>
          <NoticeLine text={t("notice.map")} className="mt-2" data-map-notice />
        </div>
        <ErrorNote text={error} />
        {data && !data.tool && <p className="text-xs text-amber-700 dark:text-amber-400">{t("map.noTool")}</p>}
        {data && !data.assets && <p className="text-xs text-amber-700 dark:text-amber-400">{t("map.noFonts")}</p>}
        {online === false && (
          <p className="rounded-lg border px-3 py-2 text-xs text-muted-foreground" data-offline>
            {t("map.offline")}
          </p>
        )}

        {!selecting ? (
          <Button data-select-area disabled={!data?.tool || power.lowPower} onClick={startSelecting}>
            <Square /> {t("map.select")}
          </Button>
        ) : (
          <section className="flex flex-col gap-3 rounded-lg border p-3" data-download-form>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">{t("map.select")}</h2>
              <Button variant="ghost" size="icon-xs" aria-label={t("common.cancel")} title={t("common.cancel")} onClick={stopSelecting}>
                <X />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">{drawing ? t("map.selectHint") : t("map.adjustHint")}</p>
            {!drawing && (
              <Button variant="outline" size="sm" className="self-start" onClick={() => (setSel(null), setDrawing(true))}>
                {t("map.redraw")}
              </Button>
            )}
            <div className="text-sm" data-estimate>
              {!bboxOk ? (
                <span className="text-muted-foreground">{t("map.chooseArea")}</span>
              ) : (
                <>
                  <p data-km2>{t("map.area", { area: formatNumber(areaKm2(sel), areaKm2(sel) < 10 ? 1 : 0) })}</p>
                  <p>
                    {estimate === "loading" ? (
                      <span className="text-muted-foreground">{t("map.measuring")}</span>
                    ) : bytes !== null ? (
                      <>
                        {t("map.size", { size: formatBytes(bytes) })}{" "}
                        {estimate && !estimate.exact && <span className="text-muted-foreground">{t("map.rough")}</span>}
                      </>
                    ) : null}
                  </p>
                  {data?.freeBytes != null && <p className="text-xs text-muted-foreground" data-free>{t("map.free", { size: formatBytes(data.freeBytes) })}</p>}
                  {tooBig && <p className="text-destructive">{t("map.aboveLimit", { size: formatBytes(data!.maxBytes) })}</p>}
                  {!tooBig && noSpace && <p className="text-destructive">{t("map.notEnoughSpace")}</p>}
                  {!tooBig && !noSpace && bytes !== null && bytes > data!.warnBytes && <p className="text-amber-700 dark:text-amber-400">{t("map.large")}</p>}
                </>
              )}
            </div>
            <fieldset className="grid gap-1.5">
              <legend className="mb-1 text-xs font-medium">{t("map.detail")}</legend>
              {DETAIL.map((d) => (
                <label key={d.id} className={cn("flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-1.5 text-sm", maxzoom === d.zoom && "border-foreground bg-muted")} data-detail={d.id}>
                  <input type="radio" name="detail" className="mt-1" checked={maxzoom === d.zoom} onChange={() => setMaxzoom(d.zoom)} />
                  <span>
                    <span className="font-medium">{t(d.label)}</span>
                    <span className="block text-xs text-muted-foreground">{t(d.hint)}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="grid gap-1">
              <Label htmlFor="area-name" className="text-xs">
                {t("common.name")}
              </Label>
              <Input id="area-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("map.namePlaceholder")} maxLength={100} />
            </div>
            <details className="text-xs" data-advanced>
              <summary className="cursor-pointer text-muted-foreground">{t("map.advanced")}</summary>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(["west", "south", "east", "north"] as const).map((k) => (
                  <div key={k} className="grid gap-1">
                    <Label htmlFor={`bbox-${k}`} className="text-xs">
                      {t(`map.${k}`)}
                    </Label>
                    <Input id={`bbox-${k}`} type="number" step="any" dir="ltr" value={sel && Number.isFinite(sel[k]) ? sel[k] : ""} onChange={setCorner(k)} />
                  </div>
                ))}
              </div>
              <div className="mt-2 grid gap-1">
                <Label htmlFor="area-zoom" className="text-xs">
                  {t("map.zoom")}
                </Label>
                <select id="area-zoom" className="h-8 rounded-lg border bg-background px-2 text-sm" value={maxzoom} onChange={(e) => setMaxzoom(Number(e.target.value))}>
                  {Array.from({ length: (data?.maxZoom || 15) - 5 }, (_, i) => i + 6).map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>
            </details>
            <Button data-start-download disabled={busy || !bboxOk || !name.trim() || tooBig || noSpace || !data?.tool} onClick={() => start()}>
              <Download /> {t("common.download")}
              {detail ? ` · ${t(detail.label)}` : ""}
            </Button>
          </section>
        )}
        {power.lowPower && <p className="text-xs text-muted-foreground">{t("map.lowPower")}</p>}

        <section className="flex flex-col gap-2" data-my-maps>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{t("map.myMaps")}</h2>
            {openId && (
              <button className="text-xs underline" onClick={() => setOpenId(null)}>
                {t("map.showAll")}
              </button>
            )}
          </div>
          {data && !data.areas.length && <p className="text-sm text-muted-foreground">{t("map.none")}</p>}
          {data && ready.length > 0 && (
            <p className="text-xs text-muted-foreground" data-total>
              {t("map.total", { count: ready.length, size: formatBytes(data.totalBytes) })}
            </p>
          )}
          {(data?.areas || []).map((a) => (
            <div key={a.id} data-area={a.name} data-status={a.status} data-kept={a.kept ? "yes" : "no"} className={cn("rounded-lg border p-3 text-sm", openId === a.id && "border-ring")}>
              <div className="flex items-center gap-1">
                <span className="min-w-0 flex-1 truncate font-medium">{a.name}</span>
                <Button
                  variant={a.kept ? "secondary" : "ghost"}
                  size="icon-xs"
                  aria-pressed={!!a.kept}
                  aria-label={t("map.keep")}
                  title={t("map.keepHint")}
                  data-keep
                  onClick={() => areaAction(a, "keep")}
                >
                  {a.kept ? <Lock /> : <LockOpen />}
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t("map.rename")}
                  title={t("map.rename")}
                  onClick={() =>
                    setDialog({
                      title: t("map.rename"),
                      initial: a.name,
                      onSubmit: async (value) => {
                        await api(`/api/maps/areas/${a.id}`, { method: "PATCH", body: { name: value } });
                        await load();
                      },
                    })
                  }
                >
                  <Pencil />
                </Button>
                <Button variant="ghost" size="icon-xs" aria-label={t("common.delete")} title={a.kept ? t("map.keepHint") : t("common.delete")} disabled={!!a.kept} onClick={() => areaAction(a, "delete")}>
                  <Trash2 />
                </Button>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {detailName(a.maxzoom)} · {formatBytes(a.status === "ready" ? a.bytes : a.expected_bytes)}
                {a.kept ? ` · ${t("map.keep")}` : ""}
              </p>
              {statusLine(a) && <p className={cn("mt-1 text-xs", a.status === "failed" ? "text-destructive" : "text-muted-foreground")}>{statusLine(a)}</p>}
              {a.status === "downloading" && (
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={a.progress} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full bg-sky-500 transition-all" style={{ width: `${a.progress}%` }} />
                </div>
              )}
              <div className="mt-2 flex gap-3 text-xs">
                {a.status === "ready" && (
                  <Button variant="outline" size="xs" onClick={() => setOpenId(a.id)}>
                    {t("common.open")}
                  </Button>
                )}
                {(a.status === "downloading" || a.status === "queued") && (
                  <button className="underline" onClick={() => areaAction(a, "cancel")}>
                    {t("common.cancel")}
                  </button>
                )}
                {(a.status === "failed" || a.status === "cancelled") && (
                  <button className="underline" onClick={() => areaAction(a, "restart")}>
                    {t("map.downloadAgain")}
                  </button>
                )}
              </div>
            </div>
          ))}
        </section>
      </div>

      <div className="relative min-h-64 flex-1">
        {/* MapLibre sets position: relative on its container, so the sizing lives on a wrapper. */}
        <div className="absolute inset-0">
          <div ref={container} className="h-full w-full" data-map />
        </div>

        {/* Drawing layer: catches the drag that makes a new rectangle. */}
        {selecting && drawing && <div className="absolute inset-0 z-[5] cursor-crosshair touch-none" data-draw-layer data-drag="draw" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} />}
        {box && (
          <div
            data-selection
            className="absolute z-[6] touch-none border-2 border-sky-600 bg-sky-500/15 dark:border-sky-400"
            style={{ left: box.left, top: box.top, width: box.width, height: box.height, cursor: drawing ? "crosshair" : "move", pointerEvents: drawing ? "none" : "auto" }}
            data-drag="move"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
          >
            {!drawing &&
              (["nw", "ne", "sw", "se"] as const).map((h) => (
                <span
                  key={h}
                  data-handle={h}
                  data-drag={h}
                  onPointerDown={onDown}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  className="absolute size-4 rounded-sm border-2 border-sky-600 bg-white dark:border-sky-400"
                  style={{
                    left: h.endsWith("w") ? -9 : undefined,
                    right: h.endsWith("e") ? -9 : undefined,
                    top: h.startsWith("n") ? -9 : undefined,
                    bottom: h.startsWith("s") ? -9 : undefined,
                    cursor: h === "nw" || h === "se" ? "nwse-resize" : "nesw-resize",
                  }}
                />
              ))}
          </div>
        )}

        <div className="absolute top-2 left-2 z-10 flex max-w-[calc(100%-4rem)] flex-col gap-1.5">
          <div className="relative w-72 max-w-full">
            <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("map.search")} aria-label={t("map.search")} className="bg-background/95 ps-8 shadow-sm" data-place-search />
            {(places.length > 0 || searching) && (
              <div className="absolute inset-x-0 top-9 z-20 flex flex-col rounded-lg border bg-popover p-1 text-xs shadow-md" data-places>
                {searching && !places.length && <span className="px-2 py-1 text-muted-foreground">{t("map.searching")}</span>}
                {places.map((p, i) => (
                  <button key={i} className="truncate rounded px-2 py-1 text-start hover:bg-muted" onClick={() => goTo(p)}>
                    {p.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button variant="outline" size="sm" className="bg-background/90 shadow-sm" onClick={locate} disabled={locating} data-locate>
              <Crosshair /> {locating ? t("map.locating") : t("map.useLocation")}
            </Button>
            {toolButton("pin", t("map.pin"), <MapPin />)}
            {toolButton("measure", t("map.measure"), <Ruler />)}
            {measure.length > 0 && (
              <Button variant="outline" size="sm" className="bg-background/90" onClick={() => setMeasure([])}>
                <X /> {t("map.clear")}
              </Button>
            )}
          </div>
        </div>
        <div className="absolute top-2 right-2 z-10 flex flex-col overflow-hidden rounded-lg border bg-background/95 shadow-sm">
          <button className="grid size-10 place-items-center hover:bg-muted" aria-label={t("map.zoomIn")} title={t("map.zoomIn")} onClick={() => zoomBy(1)} data-zoom-in>
            <Plus className="size-5" />
          </button>
          <button className="grid size-10 place-items-center border-t hover:bg-muted" aria-label={t("map.zoomOut")} title={t("map.zoomOut")} onClick={() => zoomBy(-1)} data-zoom-out>
            <Minus className="size-5" />
          </button>
        </div>
        <div className="pointer-events-none absolute bottom-9 left-2 z-10 rounded bg-background/85 px-2 py-0.5 text-xs tabular-nums shadow-sm" dir="ltr">
          <span ref={coords}>{t("map.coordsHint")}</span>
          {measure.length === 2 && <span data-distance> · {t("map.distance", { distance: formatDistance(distance(measure[0], measure[1])) })}</span>}
          {tool === "measure" && measure.length < 2 && <span> · {t("map.clickTwo")}</span>}
          {tool === "pin" && <span> · {t("map.clickPin")}</span>}
        </div>
        {!source && online !== null && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted-foreground">{t("map.nothing")}</div>
        )}
      </div>
      {dialog && <TextDialog spec={dialog} onClose={() => setDialog(null)} />}
    </div>
  );
}
