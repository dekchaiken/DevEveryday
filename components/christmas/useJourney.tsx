"use client";

// เดินทางระหว่างหน้าแบบมีม่านเมฆ (แบบเดียวกับตอนเปลี่ยนจังหวัด)
// useJourneyGo: กดปุ่มแล้วเมฆลอยขึ้นปิดจอพร้อมตั๋วเดินทาง จึงค่อยเปลี่ยนหน้า
// useJourneyArrive: หน้าปลายทางเล่นเมฆแหวกออกพร้อมป้ายยินดีต้อนรับ (เฉพาะเมื่อมาจากปุ่มในเว็บ)
import { useCallback, useEffect, useState } from "react";
import { JourneyVeil } from "./JourneyVeil";
import { consumeJourney, markInternalNav, markJourney } from "./skipIntro";

export function useJourneyGo() {
  const [trip, setTrip] = useState<{ href: string; from: string; to: string } | null>(null);
  const go = useCallback(
    (href: string, from: string, to: string) => {
      if (trip) return;
      markInternalNav();
      markJourney({ from, to });
      setTrip({ href, from, to });
    },
    [trip],
  );
  const veil = trip ? <JourneyVeil mode="leave" from={trip.from} to={trip.to} onDone={() => window.location.assign(trip.href)} /> : null;
  return { go, veil, leaving: !!trip };
}

export function useJourneyArrive(fallback: string) {
  const [to, setTo] = useState<string | null>(null);
  useEffect(() => {
    const j = consumeJourney();
    if (j) setTo(j.to || fallback);
  }, [fallback]);
  return to ? <JourneyVeil mode="arrive" to={to} onDone={() => setTo(null)} /> : null;
}
