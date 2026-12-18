"use client";

import dynamic from "next/dynamic";

// three.js ต้องการ window จึงโหลดฝั่งเบราว์เซอร์อย่างเดียว
const SculptLab = dynamic(() => import("./SculptLab"), { ssr: false });

export default function SculptLabClient() {
  return <SculptLab />;
}
