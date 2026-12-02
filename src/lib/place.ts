/*
 * Where someone is, in words, for the UI. The app talks about countries
 * ("Mexico", "Netherlands"), never cities. Zones we don't know fall back to
 * their readable IANA name.
 */

const COUNTRY_BY_ZONE: Record<string, string> = {
  "America/Mexico_City": "Mexico",
  "America/Cancun": "Mexico",
  "America/Merida": "Mexico",
  "America/Monterrey": "Mexico",
  "America/Matamoros": "Mexico",
  "America/Chihuahua": "Mexico",
  "America/Ciudad_Juarez": "Mexico",
  "America/Ojinaga": "Mexico",
  "America/Mazatlan": "Mexico",
  "America/Bahia_Banderas": "Mexico",
  "America/Hermosillo": "Mexico",
  "America/Tijuana": "Mexico",
  "Europe/Amsterdam": "Netherlands",
};

/** Countries that read better with "the" in a sentence ("in the Netherlands"). */
const WITH_ARTICLE = new Set(["Netherlands"]);

/** "America/Mexico_City" → "Mexico"; "Europe/Amsterdam" → "Netherlands"; "Asia/Tokyo" → "Tokyo". */
export function placeFor(timeZone: string): string {
  return COUNTRY_BY_ZONE[timeZone] ?? (timeZone.split("/").pop() ?? timeZone).replace(/_/g, " ");
}

/** The place inside a sentence: "in Mexico", "in the Netherlands". */
export function inPlace(timeZone: string): string {
  const place = placeFor(timeZone);
  return `in ${WITH_ARTICLE.has(place) ? "the " : ""}${place}`;
}
