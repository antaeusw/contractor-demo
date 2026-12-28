import { localeOf } from "./money-texts";

// Visits happen in Spain, so every time is shown and typed in Spanish time.
const ZONE = "Europe/Madrid";

export type Visit = {
  id: string;
  kind: "visit" | "video";
  status: "offered" | "booked";
  slots: string[];
  chosen: string | null;
};

export const showSlot = (at: string, language: string) =>
  new Date(at).toLocaleString(localeOf(language), {
    timeZone: ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });

export const openSlots = (visit: Visit) => visit.slots.filter((slot) => Date.parse(slot) > Date.now());

// "2027-01-15T10:30" typed by the owner means 10:30 in Spain, wherever the phone is.
export function spanishTime(local: string) {
  const typed = Date.parse(`${local}:00Z`);
  const offset = (at: number) =>
    Date.parse(`${new Date(at).toLocaleString("sv-SE", { timeZone: ZONE }).replace(" ", "T")}Z`) - at;
  return new Date(typed - offset(typed - offset(typed)));
}
