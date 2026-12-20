"use client";

import { SV_ARM_COOKIE } from "@/lib/schnellversion-assign";
import { parseSchnellversionAnswers, type SchnellversionAnswers } from "@/lib/schnellversion-answers";
import { subscribeConsent } from "@/lib/tracking";

export const SV_ANSWERS_KEY = "sv49_answers";
export const SV_BOUGHT_KEY = "sv49_gekauft";

let answersCacheKey = "\u0000";
let answersCache: SchnellversionAnswers | null = null;
let boughtCacheKey = "\u0000";
let boughtCache = "";

export function subscribeSvStorage(): () => void {
  return () => {};
}

export function readSvAnswersSnapshot(): SchnellversionAnswers | null {
  if (typeof window === "undefined") return null;
  const raw = sessionStorage.getItem(SV_ANSWERS_KEY) || "";
  if (raw === answersCacheKey) return answersCache;
  answersCacheKey = raw;
  try {
    answersCache = parseSchnellversionAnswers(raw ? JSON.parse(raw) : null);
  } catch {
    answersCache = null;
  }
  return answersCache;
}

export function saveSvAnswers(answers: SchnellversionAnswers): void {
  sessionStorage.setItem(SV_ANSWERS_KEY, JSON.stringify(answers));
  answersCacheKey = "\u0000";
}

export function readSvBoughtSnapshot(): string {
  if (typeof window === "undefined") return "";
  const raw = sessionStorage.getItem(SV_BOUGHT_KEY) || "";
  if (raw === boughtCacheKey) return boughtCache;
  boughtCacheKey = raw;
  boughtCache = raw;
  return boughtCache;
}

export function saveSvBought(iso: string): void {
  sessionStorage.setItem(SV_BOUGHT_KEY, iso);
  boughtCacheKey = iso;
  boughtCache = iso;
}

/**
 * Entfernt ein eventuell noch vorhandenes Alt-Cookie des beendeten A/B-Tests (sv49_arm),
 * ohne document.cookie zu lesen und ohne jemals einen Arm zu setzen.
 */
export function clearLegacySvArmCookie(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${SV_ARM_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function onConsentChange(listener: () => void): () => void {
  return subscribeConsent(listener);
}

/** Aufruf ohne Einwilligung und ohne Arm. Nur eine Zählung, keine Personenbezogenen Daten. */
export async function postSvVisit(): Promise<void> {
  try {
    await fetch("/api/schnellversion/event", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "sv_visit" }),
      keepalive: true,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
  } catch {
    /* Die Messung hält die Seite nicht auf. */
  }
}
