"use client";

import { useCallback, useEffect, useState } from "react";
import { NoticeLine } from "@/components/disclaimer";
import { useT } from "@/components/i18n";
import { Markdown } from "@/components/markdown";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { api, formatTime } from "@/lib/client";

// Emergency numbers and the automatic local lookup, shown only inside Settings > "Advanced:
// built-in content" (collapsed). Nothing about emergencies is shown elsewhere in the interface:
// the numbers and the packs reach the user only when they ask about an emergency in a chat.

type Emergency = {
  available: boolean;
  installed: boolean;
  code: string;
  country: string;
  police: string | null;
  ambulance: string | null;
  fire: string | null;
  general: string | null;
  source: string | null;
  retrieved: string | null;
  radio: unknown;
  countries: { code: string; name: string }[];
};
type LocalInfo = { auto: boolean; doneAt: number; place: string; running: boolean; error: string | null; documentId: string | null };

/** Renders whatever emergency-radio.json holds for the country: nested lists of plain values. */
function Loose({ value }: { value: unknown }) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "object") return <span>{String(value)}</span>;
  if (Array.isArray(value))
    return (
      <ul className="list-disc ps-4">
        {value.map((v, i) => (
          <li key={i}>
            <Loose value={v} />
          </li>
        ))}
      </ul>
    );
  const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== null && v !== "" && !(Array.isArray(v) && !v.length));
  if (entries.every(([, v]) => typeof v !== "object")) return <span>{entries.map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`).join(" · ")}</span>;
  return (
    <dl className="grid gap-1">
      {entries.map(([k, v]) => (
        <div key={k}>
          <dt className="font-medium">{k.replace(/_/g, " ")}</dt>
          <dd className="break-words text-muted-foreground">
            <Loose value={v} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The emergency numbers for the chosen country, the country setting, and the local lookup. */
export function EmergencyInfoPanel({ setting, auto }: { setting: string; auto: boolean }) {
  const t = useT();
  const [info, setInfo] = useState<Emergency | null>(null);
  const [local, setLocal] = useState<LocalInfo | null>(null);
  const [country, setCountry] = useState(setting);
  const [autoOn, setAutoOn] = useState(auto);
  const [doc, setDoc] = useState<string | null>(null);
  const load = useCallback(async () => {
    setInfo(await api<Emergency>("/api/emergency"));
    setLocal(await api<LocalInfo>("/api/emergency/local"));
  }, []);
  useEffect(() => {
    load().catch(() => {});
  }, [load]);
  const running = !!local?.running;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => load().catch(() => {}), 1500);
    return () => clearInterval(timer);
  }, [running, load]);
  if (!info || !local) return null;
  const rows: [string, string | null][] = [
    [t("emergency.general"), info.general],
    [t("emergency.police"), info.police],
    [t("emergency.ambulance"), info.ambulance],
    [t("emergency.fire"), info.fire],
  ];
  const settings = (body: Record<string, unknown>) => api("/api/settings", { method: "PATCH", body }).then(load);
  return (
    <div className="flex flex-col gap-3 rounded-lg border p-3" data-emergency-card>
      {info.available && (
        <div>
          <p className="font-medium">{t("emergency.title", { country: info.country })}</p>
          {rows.some(([, v]) => v) ? (
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              {rows
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="font-medium" dir="ltr">
                      {v}
                    </dd>
                  </div>
                ))}
            </dl>
          ) : (
            <p className="mt-2 text-muted-foreground">{t("emergency.unknown")}</p>
          )}
          {info.radio ? (
            <details className="mt-3 text-xs" data-emergency-radio>
              <summary className="cursor-pointer font-medium">{t("emergency.alerts")}</summary>
              <div className="mt-2">
                <Loose value={info.radio} />
              </div>
            </details>
          ) : null}
          {info.retrieved && <p className="mt-2 text-xs text-muted-foreground">{t("emergency.source", { date: info.retrieved })}</p>}
          <NoticeLine text={t("notice.emergencyNumbers")} className="mt-2" data-emergency-notice />
          <label className="mt-3 grid gap-1 text-xs" htmlFor="emergency-country">
            <span className="font-medium">{t("emergency.country")}</span>
            <select
              id="emergency-country"
              className="h-8 max-w-xs rounded-lg border bg-background px-2 text-sm"
              value={country}
              onChange={(e) => {
                setCountry(e.target.value);
                settings({ emergencyCountry: e.target.value }).catch(() => {});
              }}
            >
              <option value="">{t("emergency.auto", { country: info.country })}</option>
              {info.countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
            <span className="text-muted-foreground">{t("emergency.note")}</span>
          </label>
        </div>
      )}
      <div className="flex flex-col gap-2 border-t pt-3 text-xs" data-local-info>
        <p className="text-muted-foreground">
          <span className="font-medium text-foreground">{t("local.title")}: </span>
          {local.running ? t("local.running") : local.doneAt ? t("local.last", { time: formatTime(local.doneAt), place: local.place }) : local.error ? t("local.failed", { error: local.error }) : t("local.never")}
        </p>
        <NoticeLine text={t("notice.local")} data-local-notice-line />
        <label className="flex items-center justify-between gap-3">
          <span>{t("local.autoSwitch")}</span>
          <Switch
            id="local-auto"
            checked={autoOn}
            onCheckedChange={(on) => {
              setAutoOn(on);
              settings({ localLookupAuto: on }).catch(() => {});
            }}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {local.documentId && (
            <Button
              variant="outline"
              size="xs"
              data-local-view
              onClick={async () => {
                if (doc !== null) return setDoc(null);
                const d = await api<{ content: string }>(`/api/knowledge/documents/${local.documentId}`).catch(() => null);
                setDoc(d?.content || "");
              }}
            >
              {doc !== null ? t("common.hide") : t("common.show")}
            </Button>
          )}
          <Button
            variant="outline"
            size="xs"
            data-local-refresh
            disabled={local.running}
            onClick={async () => {
              await api("/api/emergency/local", { method: "POST", body: { refresh: true } }).catch(() => {});
              await load().catch(() => {});
            }}
          >
            {t("local.refresh")}
          </Button>
        </div>
        {doc !== null && (
          <div className="max-h-80 overflow-y-auto rounded-lg border p-3 text-sm" data-local-doc>
            <Markdown text={doc} />
          </div>
        )}
      </div>
    </div>
  );
}
