import { loadConfig } from "./config";

// Where the user roughly is, without asking a third party. Used to centre the map and to
// pick the country for the emergency numbers card.

// Time zone -> the zone's reference city (latitude, longitude) and its country.
const ZONES = `
Africa/Abidjan 5.3 -4.0 CI|Africa/Accra 5.6 -0.2 GH|Africa/Addis_Ababa 9.0 38.7 ET|Africa/Algiers 36.8 3.1 DZ|Africa/Cairo 30.0 31.2 EG
Africa/Casablanca 33.6 -7.6 MA|Africa/Dar_es_Salaam -6.8 39.3 TZ|Africa/Johannesburg -26.2 28.0 ZA|Africa/Kampala 0.3 32.6 UG|Africa/Khartoum 15.6 32.5 SD
Africa/Kinshasa -4.3 15.3 CD|Africa/Lagos 6.5 3.4 NG|Africa/Luanda -8.8 13.2 AO|Africa/Maputo -25.9 32.6 MZ|Africa/Nairobi -1.3 36.8 KE
Africa/Tripoli 32.9 13.2 LY|Africa/Tunis 36.8 10.2 TN|Africa/Dakar 14.7 -17.4 SN|Africa/Harare -17.8 31.0 ZW|Africa/Lusaka -15.4 28.3 ZM
America/Anchorage 61.2 -149.9 US|America/Argentina/Buenos_Aires -34.6 -58.4 AR|America/Buenos_Aires -34.6 -58.4 AR|America/Argentina/Cordoba -31.4 -64.2 AR|America/Argentina/Mendoza -32.9 -68.8 AR
America/Argentina/Salta -24.8 -65.4 AR|America/Argentina/Tucuman -26.8 -65.2 AR|America/Argentina/Ushuaia -54.8 -68.3 AR|America/Asuncion -25.3 -57.6 PY|America/Bahia -13.0 -38.5 BR
America/Belem -1.5 -48.5 BR|America/Bogota 4.7 -74.1 CO|America/Caracas 10.5 -66.9 VE|America/Chicago 41.9 -87.6 US|America/Costa_Rica 9.9 -84.1 CR
America/Denver 39.7 -105.0 US|America/Detroit 42.3 -83.0 US|America/Edmonton 53.5 -113.5 CA|America/El_Salvador 13.7 -89.2 SV|America/Fortaleza -3.7 -38.5 BR
America/Guatemala 14.6 -90.5 GT|America/Guayaquil -2.2 -79.9 EC|America/Halifax 44.6 -63.6 CA|America/Havana 23.1 -82.4 CU|America/Jamaica 18.0 -76.8 JM
America/La_Paz -16.5 -68.1 BO|America/Lima -12.0 -77.0 PE|America/Los_Angeles 34.1 -118.2 US|America/Managua 12.1 -86.3 NI|America/Manaus -3.1 -60.0 BR
America/Mexico_City 19.4 -99.1 MX|America/Monterrey 25.7 -100.3 MX|America/Montevideo -34.9 -56.2 UY|America/New_York 40.7 -74.0 US|America/Panama 9.0 -79.5 PA
America/Phoenix 33.4 -112.1 US|America/Port_of_Spain 10.7 -61.5 TT|America/Puerto_Rico 18.5 -66.1 PR|America/Recife -8.1 -34.9 BR|America/Santiago -33.4 -70.7 CL
America/Santo_Domingo 18.5 -69.9 DO|America/Sao_Paulo -23.5 -46.6 BR|America/St_Johns 47.6 -52.7 CA|America/Tegucigalpa 14.1 -87.2 HN|America/Tijuana 32.5 -117.0 MX
America/Toronto 43.7 -79.4 CA|America/Vancouver 49.3 -123.1 CA|America/Winnipeg 49.9 -97.1 CA|America/Honolulu 21.3 -157.9 US|Pacific/Honolulu 21.3 -157.9 US
Asia/Almaty 43.2 76.9 KZ|Asia/Amman 31.9 35.9 JO|Asia/Baghdad 33.3 44.4 IQ|Asia/Baku 40.4 49.9 AZ|Asia/Bangkok 13.8 100.5 TH
Asia/Beirut 33.9 35.5 LB|Asia/Colombo 6.9 79.9 LK|Asia/Damascus 33.5 36.3 SY|Asia/Dhaka 23.8 90.4 BD|Asia/Dubai 25.2 55.3 AE
Asia/Ho_Chi_Minh 10.8 106.7 VN|Asia/Saigon 10.8 106.7 VN|Asia/Hong_Kong 22.3 114.2 HK|Asia/Jakarta -6.2 106.8 ID|Asia/Jerusalem 31.8 35.2 IL
Asia/Tel_Aviv 32.1 34.8 IL|Asia/Kabul 34.5 69.2 AF|Asia/Karachi 24.9 67.0 PK|Asia/Kathmandu 27.7 85.3 NP|Asia/Kolkata 22.6 88.4 IN
Asia/Calcutta 22.6 88.4 IN|Asia/Kuala_Lumpur 3.1 101.7 MY|Asia/Kuwait 29.4 48.0 KW|Asia/Makassar -5.1 119.4 ID|Asia/Manila 14.6 121.0 PH
Asia/Qatar 25.3 51.5 QA|Asia/Riyadh 24.7 46.7 SA|Asia/Seoul 37.6 127.0 KR|Asia/Shanghai 31.2 121.5 CN|Asia/Singapore 1.3 103.8 SG
Asia/Taipei 25.0 121.6 TW|Asia/Tashkent 41.3 69.2 UZ|Asia/Tbilisi 41.7 44.8 GE|Asia/Tehran 35.7 51.4 IR|Asia/Tokyo 35.7 139.7 JP
Asia/Ulaanbaatar 47.9 106.9 MN|Asia/Yangon 16.8 96.2 MM|Asia/Yekaterinburg 56.8 60.6 RU|Asia/Yerevan 40.2 44.5 AM|Asia/Novosibirsk 55.0 82.9 RU
Asia/Vladivostok 43.1 131.9 RU|Asia/Phnom_Penh 11.6 104.9 KH|Asia/Muscat 23.6 58.4 OM|Asia/Bahrain 26.2 50.6 BH|Asia/Urumqi 43.8 87.6 CN
Atlantic/Canary 28.1 -15.4 ES|Atlantic/Reykjavik 64.1 -21.9 IS|Atlantic/Azores 37.7 -25.7 PT|Australia/Adelaide -34.9 138.6 AU|Australia/Brisbane -27.5 153.0 AU
Australia/Darwin -12.5 130.8 AU|Australia/Hobart -42.9 147.3 AU|Australia/Melbourne -37.8 145.0 AU|Australia/Perth -31.9 115.9 AU|Australia/Sydney -33.9 151.2 AU
Europe/Amsterdam 52.4 4.9 NL|Europe/Athens 38.0 23.7 GR|Europe/Belgrade 44.8 20.5 RS|Europe/Berlin 52.5 13.4 DE|Europe/Bratislava 48.1 17.1 SK
Europe/Brussels 50.8 4.4 BE|Europe/Bucharest 44.4 26.1 RO|Europe/Budapest 47.5 19.0 HU|Europe/Chisinau 47.0 28.9 MD|Europe/Copenhagen 55.7 12.6 DK
Europe/Dublin 53.3 -6.3 IE|Europe/Helsinki 60.2 24.9 FI|Europe/Istanbul 41.0 29.0 TR|Europe/Kyiv 50.5 30.5 UA|Europe/Kiev 50.5 30.5 UA
Europe/Lisbon 38.7 -9.1 PT|Europe/Ljubljana 46.1 14.5 SI|Europe/London 51.5 -0.1 GB|Europe/Luxembourg 49.6 6.1 LU|Europe/Madrid 40.4 -3.7 ES
Europe/Minsk 53.9 27.6 BY|Europe/Moscow 55.8 37.6 RU|Europe/Oslo 59.9 10.8 NO|Europe/Paris 48.9 2.4 FR|Europe/Prague 50.1 14.4 CZ
Europe/Riga 56.9 24.1 LV|Europe/Rome 41.9 12.5 IT|Europe/Sarajevo 43.9 18.4 BA|Europe/Sofia 42.7 23.3 BG|Europe/Stockholm 59.3 18.1 SE
Europe/Tallinn 59.4 24.8 EE|Europe/Vienna 48.2 16.4 AT|Europe/Vilnius 54.7 25.3 LT|Europe/Warsaw 52.2 21.0 PL|Europe/Zagreb 45.8 16.0 HR
Europe/Zurich 47.4 8.5 CH|Europe/Malta 35.9 14.5 MT|Europe/Tirane 41.3 19.8 AL|Europe/Skopje 42.0 21.4 MK|Europe/Samara 53.2 50.1 RU
Pacific/Auckland -36.8 174.8 NZ|Pacific/Fiji -18.1 178.4 FJ|Pacific/Guam 13.5 144.8 GU|Pacific/Port_Moresby -9.4 147.2 PG|Indian/Mauritius -20.2 57.5 MU
`;

type Place = { lat: number; lon: number; country: string; city: string };
const TABLE = new Map<string, Place>();
for (const entry of ZONES.split(/[|\n]/)) {
  const [zone, lat, lon, country] = entry.trim().split(" ");
  if (country) TABLE.set(zone, { lat: Number(lat), lon: Number(lon), country, city: zone.split("/").pop()!.replace(/_/g, " ") });
}

export type Location = Place & { source: "registry" | "timezone" | "none" };

/** From the system time zone only: no network. */
export function locationFromTimeZone(zone = Intl.DateTimeFormat().resolvedOptions().timeZone): Location {
  const hit = TABLE.get(zone);
  if (hit) return { ...hit, source: "timezone" };
  return { lat: 20, lon: 0, country: localeCountry(), city: "", source: "none" };
}

function localeCountry(): string {
  const tag = process.env.LC_ALL || process.env.LANG || Intl.DateTimeFormat().resolvedOptions().locale || "";
  return tag.match(/[_-]([A-Z]{2})\b/)?.[1] || "";
}

/**
 * The approximate location for centring the map. Asks the OpenCores registry
 * (telemetry.registryUrl, our own service) when telemetry is on and the URL is set, because
 * that request shows the registry this computer's IP address. Otherwise, and whenever the
 * registry does not answer, falls back to the time zone.
 */
export async function whereAmI(): Promise<Location> {
  const { telemetry } = loadConfig();
  const base = telemetry.registryUrl?.replace(/\/+$/, "");
  if (telemetry.enabled && base && /^https?:\/\//.test(base)) {
    try {
      const res = await fetch(`${base}/v1/whereami`, { signal: AbortSignal.timeout(3000), headers: { accept: "application/json" } });
      const d = (await res.json()) as Record<string, unknown>;
      const lat = Number(d.lat);
      const lon = Number(d.lon);
      if (res.ok && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180)
        return { lat, lon, country: typeof d.country === "string" ? d.country.slice(0, 60) : "", city: typeof d.city === "string" ? d.city.slice(0, 80) : "", source: "registry" };
    } catch {}
  }
  return locationFromTimeZone();
}

/** ISO country code for the emergency numbers card: the setting, or a guess that needs no network. */
export function emergencyCountry(): string {
  return (loadConfig().emergencyCountry || locationFromTimeZone().country || localeCountry()).toUpperCase();
}
