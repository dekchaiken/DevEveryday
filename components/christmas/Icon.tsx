// ไอคอนแบบ flat ของธีมคริสต์มาส วาดด้วย SVG ล้วน ไม่ใช้ emoji
type Name =
  | "clock" | "trophy" | "bauble" | "crown" | "music" | "plus" | "minus" | "reset" | "firework" | "sleigh" | "snow" | "tree" | "snowman" | "users" | "gift" | "sparkle" | "heart" | "star" | "check" | "close" | "copy" | "share" | "cross" | "swapPlace"
  // ชุดเส้น (สีตามตัวหนังสือ) สำหรับลานปั้น หมู่บ้าน และหน้าเลือกจังหวัด
  | "snowball" | "addSnow" | "dig" | "smooth" | "drill" | "saw" | "stamp" | "brush" | "decorate" | "orbit"
  | "hand" | "home" | "village" | "train" | "lock" | "dice" | "hat" | "scarf" | "undo" | "redo" | "back" | "next" | "pencil" | "help" | "starOutline" | "fire" | "send" | "chat";
export type IconName = Name;

export function Icon({ name, size = 20, className }: { name: Name; size?: number; className?: string }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", "aria-hidden": true, className: `xicon ${className ?? ""}` };
  switch (name) {
    case "tree":
      return (
        <svg {...common}>
          <path d="M12 2.5 17.5 10h-2.8L19 15.5H5L8.3 10H5.5z" fill="#22c55e" />
          <rect x="10.8" y="15.5" width="2.4" height="3.5" rx="0.6" fill="#8b5a2b" />
          <path d="M12 1.2l.8 1.6 1.7.2-1.3 1.1.4 1.7L12 4.9l-1.6.9.4-1.7-1.3-1.1 1.7-.2z" fill="#f5c542" />
        </svg>
      );
    case "bauble":
      return (
        <svg {...common} fill="none" strokeLinecap="round">
          <path d="M12 2.2v2.4" stroke="#dbeafe" strokeWidth="1.5" />
          <rect x="10.3" y="4" width="3.4" height="2.2" rx="0.8" fill="#e2e8f0" />
          <circle cx="12" cy="14" r="7.4" fill="#7dd3fc" />
          <circle cx="12" cy="14" r="7.4" stroke="#e0f2fe" strokeWidth="0.6" />
          <path d="M8.4 11.4a4.2 4.2 0 0 1 2.8-2.9" stroke="#ffffff" strokeWidth="1.3" opacity="0.85" />
          <path d="M9 17.4a5 5 0 0 0 3.6 1.3" stroke="#0369a1" strokeWidth="1" opacity="0.35" />
          <path d="M14.8 12.6v2.8M13.4 14h2.8" stroke="#ffffff" strokeWidth="0.9" opacity="0.7" />
        </svg>
      );
    case "crown":
      return (
        <svg {...common} strokeLinejoin="round">
          <path d="M3.2 8.6 7.6 12.6 12 5.6l4.4 7 4.4-4-2 10.4H5.2z" fill="#fde68a" stroke="#f59e0b" strokeWidth="1" />
          <circle cx="12" cy="4.6" r="1.4" fill="#e0f2fe" />
          <circle cx="3.2" cy="8.4" r="1.1" fill="#e0f2fe" />
          <circle cx="20.8" cy="8.4" r="1.1" fill="#e0f2fe" />
          <rect x="5.4" y="16.6" width="13.2" height="2.2" rx="0.8" fill="#f59e0b" />
        </svg>
      );
    case "clock":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5V12l3 2" />
        </svg>
      );
    case "trophy":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
          <path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4" />
          <path d="M12 13v4M9 20h6M10 17h4" />
        </svg>
      );
    case "firework":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M12 12 12 3M12 12l6.4-6.4M12 12h9M12 12l6.4 6.4M12 12v9M12 12l-6.4 6.4M12 12H3M12 12 5.6 5.6" />
          <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
        </svg>
      );
    case "sleigh":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 15h14l2-6h-3" />
          <path d="M5 15c0 3 3 4.5 7 4.5s6-1.5 6-4.5" />
          <path d="M4 19.5h16" />
          <path d="M9 9.5 7 5M10.5 9.5 11 5" />
          <circle cx="7.4" cy="4" r="0.9" fill="currentColor" stroke="none" />
        </svg>
      );
    case "music":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 18V5l11-2v13" />
          <circle cx="6.5" cy="18" r="2.5" />
          <circle cx="17.5" cy="16" r="2.5" />
        </svg>
      );
    case "plus":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M12 5v14M5 12h14" />
        </svg>
      );
    case "minus":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M5 12h14" />
        </svg>
      );
    case "reset":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 12a8 8 0 1 0 2.4-5.7" />
          <path d="M4 4v4.5h4.5" />
        </svg>
      );
    case "snow":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M12 2v20M3.5 7l17 10M3.5 17l17-10" />
          <path d="M9.5 3.8 12 6l2.5-2.2M9.5 20.2 12 18l2.5 2.2" />
        </svg>
      );
    case "snowman":
      return (
        <svg {...common}>
          <circle cx="12" cy="17" r="5.2" fill="#ffffff" stroke="#c9d6e2" strokeWidth="0.6" />
          <circle cx="12" cy="11" r="3.9" fill="#ffffff" stroke="#c9d6e2" strokeWidth="0.6" />
          <rect x="7.6" y="7.4" width="8.8" height="2.2" rx="1" fill="#f5c542" />
          <path d="M8.6 7.4 Q8.6 2.4 12 2.4 Q15.4 2.4 15.4 7.4 Z" fill="#dc2643" />
          <circle cx="12" cy="2.2" r="1.3" fill="#ffffff" />
          <circle cx="10.5" cy="10.4" r="0.7" fill="#111" />
          <circle cx="13.5" cy="10.4" r="0.7" fill="#111" />
          <path d="M12 11.2 15 11.9 12 12.6 Z" fill="#ff8a1f" />
        </svg>
      );
    case "users":
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3.2" fill="#7ee7b0" />
          <path d="M3 19.5c.6-3.4 3-5.3 6-5.3s5.4 1.9 6 5.3z" fill="#7ee7b0" />
          <circle cx="16.5" cy="8.5" r="2.7" fill="#f5c542" />
          <path d="M14.5 19.5c.4-2.6 2-4.2 4.2-4.2 1.4 0 2.6.7 3.3 1.9l-.5 2.3z" fill="#f5c542" />
        </svg>
      );
    case "gift":
      return (
        <svg {...common}>
          <rect x="3.5" y="9" width="17" height="11" rx="1.5" fill="#dc2643" />
          <rect x="2.5" y="6.5" width="19" height="3.5" rx="1" fill="#e8415f" />
          <rect x="10.8" y="6.5" width="2.4" height="13.5" fill="#f5c542" />
          <path d="M12 6.5c-1.6-3.2-4.8-3.4-4.8-1.2 0 1.2 2.4 1.2 4.8 1.2zm0 0c1.6-3.2 4.8-3.4 4.8-1.2 0 1.2-2.4 1.2-4.8 1.2z" fill="#f5c542" />
        </svg>
      );
    case "sparkle":
      return (
        <svg {...common}>
          <path d="M12 2.5c.7 4.6 2.9 6.8 7.5 7.5-4.6.7-6.8 2.9-7.5 7.5-.7-4.6-2.9-6.8-7.5-7.5 4.6-.7 6.8-2.9 7.5-7.5z" fill="#f5c542" />
          <path d="M19 15.5c.3 1.9 1.2 2.8 3 3-1.8.3-2.7 1.2-3 3-.3-1.8-1.2-2.7-3-3 1.8-.2 2.7-1.1 3-3z" fill="#ffe08a" />
        </svg>
      );
    case "star":
      return (
        <svg {...common}>
          <path d="M12 2.8l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.1l-5.6 2.9 1.1-6.2-4.5-4.4 6.2-.9z" fill="#f5c542" />
        </svg>
      );
    case "heart":
      return (
        <svg {...common}>
          <path d="M12 20.5 4.6 13.2a4.6 4.6 0 0 1 6.5-6.5L12 7.6l.9-.9a4.6 4.6 0 0 1 6.5 6.5z" fill="currentColor" />
        </svg>
      );
    case "check":
      return (
        <svg {...common}>
          <path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "fire":
      return (
        <svg {...common}>
          <path d="M12 2.5c.6 3.2-1.6 4.6-3 6.6-1.3 1.8-2.2 3.6-2.2 5.7A5.2 5.2 0 0 0 12 20a5.2 5.2 0 0 0 5.2-5.2c0-2.3-1-4-2.1-5.3-.3 1.4-1 2.3-2 2.6.6-2.9.2-6.2-1.1-9.6Z" fill="#ff8a2a" />
          <path d="M12 12.5c.3 1.4-.8 2-1.3 2.9a2.3 2.3 0 0 0 1.3 3.6 2.4 2.4 0 0 0 2.4-2.4c0-1.6-1-2.8-2.4-4.1Z" fill="#ffd970" />
          <path d="M5 21.5h14" stroke="#7a4a2a" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "send":
      return (
        <svg {...common}>
          <path d="M4 12 20 4l-4.5 16-3.5-6.5L4 12Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M12 13.5 20 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "chat":
      return (
        <svg {...common}>
          <path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 16h-8l-4.5 3.5V16H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );
    case "close":
    case "cross":
      return (
        <svg {...common}>
          <path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
    case "copy":
      return (
        <svg {...common}>
          <rect x="8" y="8" width="12" height="12" rx="2.5" fill="currentColor" opacity="0.35" />
          <rect x="4" y="4" width="12" height="12" rx="2.5" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      );
    case "share":
      return (
        <svg {...common}>
          <circle cx="18" cy="5.5" r="2.6" fill="currentColor" />
          <circle cx="6" cy="12" r="2.6" fill="currentColor" />
          <circle cx="18" cy="18.5" r="2.6" fill="currentColor" />
          <path d="M8.3 10.8l7.4-4M8.3 13.2l7.4 4" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );
    // ย้ายไปจังหวัดอื่น: หมุดแผนที่กับลูกศรสลับที่ฐาน
    case "swapPlace":
      return (
        <svg {...common}>
          <path d="M9.5 12.8C8 11.3 7.2 10 7.2 8.6a3.3 3.3 0 0 1 6.6 0c0 1.4-.8 2.7-2.3 4.2l-1 1z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="10.5" cy="8.5" r="1.25" fill="currentColor" />
          <path d="M4 17.5h11l-2.2-2.2M20 20.5H9l2.2 2.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    // ---------- ชุดเส้น ----------
    case "snowball":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="13" r="6.5" />
          <path d="M7.6 11.2a3.6 3.6 0 0 1 2.6-2.4" opacity="0.7" />
          <path d="M2.5 20.5h6M15 20.5h6.5M18.5 6.2l2-2M19.8 9.4h2.4M16 3.5V1.8" />
        </svg>
      );
    case "addSnow":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.5 19.5c1.2-4.6 4.4-7.5 8.5-7.5s7.3 2.9 8.5 7.5z" />
          <path d="M12 3v6M9 6h6" />
        </svg>
      );
    case "dig":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.5 13.5h17c-.6 4-4.1 6.5-8.5 6.5s-7.9-2.5-8.5-6.5z" />
          <path d="M12 3v6M9 6h6" transform="rotate(45 12 6)" />
        </svg>
      );
    case "smooth":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 16c2.2-2.4 4.2-2.4 6 0s3.8 2.4 6 0 3.8-2.4 6 0" />
          <path d="M3 10.5c2.2-1.4 4.2-1.4 6 0s3.8 1.4 6 0 3.8-1.4 6 0" opacity="0.55" />
          <path d="M3 20h18" />
        </svg>
      );
    case "drill":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.5 20.5h17" />
          <path d="M12 3v11" />
          <path d="M9 7.5l3-1.5 3 1.5M9 11l3-1.5 3 1.5" />
          <path d="M9.5 20.5c0-1.6 1.1-2.8 2.5-2.8s2.5 1.2 2.5 2.8" />
        </svg>
      );
    case "saw":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 14 15.5 2.5l4 4L8 18z" />
          <path d="M6 16l1.5 1.5M9 13l1.5 1.5M12 10l1.5 1.5" opacity="0.7" />
          <path d="M3 21.5h18" strokeDasharray="2 2.5" />
        </svg>
      );
    case "stamp":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 20.2s-6.8-3.9-6.8-8.6A3.8 3.8 0 0 1 12 9.5a3.8 3.8 0 0 1 6.8 2.1c0 4.7-6.8 8.6-6.8 8.6z" />
          <path d="M12 2.5v4M10 4.5h4" />
        </svg>
      );
    case "brush":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19.5 3.5 10.5 12.5" />
          <path d="M10.5 12.5c-2.5-.3-4.6 1.4-4.8 3.9-.1 1.4-.7 2.6-2.2 3.4 3.7.8 7.3-.2 8.6-3 .7-1.5-.1-3.4-1.6-4.3z" />
        </svg>
      );
    case "decorate":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 11.5h14M7.5 11.5V5.5a1.5 1.5 0 0 1 1.5-1.5h6a1.5 1.5 0 0 1 1.5 1.5v6" />
          <path d="M3.5 11.5h17" />
          <circle cx="12" cy="17" r="3.8" />
        </svg>
      );
    case "orbit":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="12" cy="12" rx="9" ry="4.2" />
          <path d="M18.5 8.2l2.4.9-.8 2.4" />
          <circle cx="12" cy="12" r="2.4" />
        </svg>
      );
    case "hand":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5V4a1.5 1.5 0 0 1 3 0v7M14 10.5V5.5a1.5 1.5 0 0 1 3 0V13" />
          <path d="M17 9.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1.2a6 6 0 0 1-4.8-2.4L4 15.2a1.5 1.5 0 0 1 2.3-1.9L8 15" />
        </svg>
      );
    case "home":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.5 11 12 4l8.5 7" />
          <path d="M5.8 9.4V20h12.4V9.4" />
          <path d="M10 20v-5h4v5" />
        </svg>
      );
    case "village":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 12 7.5 8l5 4M4 11v8.5h7V11" />
          <path d="M11.5 9.5 16.5 5.5l5 4M13 8.5v11h7v-11" />
          <path d="M6.5 19.5v-3h2v3M15.5 19.5v-3.5h2v3.5" />
        </svg>
      );
    case "train":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="3" width="14" height="13" rx="3" />
          <path d="M5 10h14M9 6.5h6" />
          <circle cx="8.5" cy="13" r="0.9" fill="currentColor" />
          <circle cx="15.5" cy="13" r="0.9" fill="currentColor" />
          <path d="M8 16l-2.5 4.5M16 16l2.5 4.5M7 19h10" />
        </svg>
      );
    case "lock":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
          <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
          <path d="M12 14.5v2.5" />
        </svg>
      );
    case "dice":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
          <rect x="4" y="4" width="16" height="16" rx="3.5" />
          <circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="15.5" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="15.5" cy="8.5" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="8.5" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case "hat":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7.5 15V5.5A1.5 1.5 0 0 1 9 4h6a1.5 1.5 0 0 1 1.5 1.5V15" />
          <path d="M3 15.5c0 1.7 4 3 9 3s9-1.3 9-3-4-2.5-9-2.5-9 .8-9 2.5z" />
          <path d="M7.5 11.5h9" />
        </svg>
      );
    case "scarf":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 7.5c2.5 2 13.5 2 16 0" />
          <path d="M4 7.5c0 2.6 3.6 4.5 8 4.5s8-1.9 8-4.5" />
          <path d="M13.5 12l1.5 8.5 3-.8-1.8-8.3" />
          <path d="M15 20.5v1.5M16.5 20.1v1.5M18 19.7v1.5" opacity="0.7" />
        </svg>
      );
    case "undo":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 7 4.5 11.5 9 16" />
          <path d="M4.5 11.5H14a5.5 5.5 0 0 1 0 11h-2" transform="translate(0 -3)" />
        </svg>
      );
    case "redo":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 7l4.5 4.5L15 16" />
          <path d="M19.5 11.5H10a5.5 5.5 0 0 0 0 11h2" transform="translate(0 -3)" />
        </svg>
      );
    case "back":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 12H5M11 6l-6 6 6 6" />
        </svg>
      );
    case "next":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      );
    case "pencil":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 20l1-4.5L16 4.5a2.1 2.1 0 0 1 3 3L8 18.5z" />
          <path d="M14 6.5l3 3" />
        </svg>
      );
    case "help":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M9.4 9.4a2.7 2.7 0 0 1 5.2 1c0 1.8-2.6 2.2-2.6 4" />
          <circle cx="12" cy="17.3" r="0.6" fill="currentColor" />
        </svg>
      );
    case "starOutline":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
          <path d="M12 3.2l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.5l6-.7z" />
        </svg>
      );
  }
}
