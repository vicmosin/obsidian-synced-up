import React from "react";
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

/*
 * README animation: a phone and a Mac kept in sync through Dropbox.
 * Scenes (30 fps): 0 phone edit → Mac, 120 Mac note → phone,
 * 240 both edit the same note → both versions kept, 330 end card.
 */

const CORAL = "#e11d48";
const CORAL_SOFT = "#ffe4e9";
const AMBER = "#d97706";
const AMBER_SOFT = "#fef3c7";
const INK = "#1f2933";
const MUTED = "#7b8794";
const BG = "#fbf7f8";
const FONT = "Inter, 'Helvetica Neue', Arial, sans-serif";

const W = 960;
const H = 480;
const PHONE = { x: 70, y: 110, w: 190, h: 330 };
const CLOUD = { x: W / 2, y: 250 };
const MAC = { x: 650, y: 110, w: 260, h: 214 };

type Row = { name: string; tone?: "edit" | "new" | "conflict"; appear?: number };

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** 0→1 between two frames, eased. */
function prog(frame: number, from: number, to: number): number {
  return interpolate(frame, [from, to], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
}

function FileRow({ row, frame }: { row: Row; frame: number }) {
  const shown = row.appear === undefined ? 1 : prog(frame, row.appear, row.appear + 12);
  const bg = row.tone === "edit" || row.tone === "new" ? CORAL_SOFT : row.tone === "conflict" ? AMBER_SOFT : "transparent";
  const dot = row.tone === "conflict" ? AMBER : row.tone ? CORAL : "#cbd2d9";
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: `${6 * shown}px 8px`,
        borderRadius: 6,
        background: bg,
        fontSize: 13,
        color: INK,
        opacity: shown,
        height: shown * 30,
        boxSizing: "border-box",
        overflow: "hidden",
        whiteSpace: "nowrap",
      }}
    >
      <svg width="12" height="14" viewBox="0 0 12 14">
        <path d="M1 1h6l4 4v8H1z" fill="#fff" stroke={dot} strokeWidth="1.5" />
      </svg>
      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{row.name}</span>
    </div>
  );
}

function Phone({ rows, frame, spinning }: { rows: Row[]; frame: number; spinning: boolean }) {
  return (
    <div
      style={{
        position: "absolute",
        left: PHONE.x,
        top: PHONE.y,
        width: PHONE.w,
        height: PHONE.h,
        borderRadius: 32,
        background: "#fff",
        border: `6px solid ${INK}`,
        boxShadow: "0 12px 30px rgba(31,41,51,0.12)",
        padding: "34px 10px 10px",
        boxSizing: "border-box",
      }}
    >
      <div style={{ position: "absolute", top: 10, left: "50%", marginLeft: -28, width: 56, height: 14, borderRadius: 7, background: INK }} />
      <Header title="iPhone" spinning={spinning} frame={frame} />
      {rows.map((r) => (
        <FileRow key={r.name} row={r} frame={frame} />
      ))}
    </div>
  );
}

function Mac({ rows, frame, spinning }: { rows: Row[]; frame: number; spinning: boolean }) {
  return (
    <div style={{ position: "absolute", left: MAC.x, top: MAC.y }}>
      <div
        style={{
          width: MAC.w,
          height: MAC.h,
          borderRadius: 12,
          background: "#fff",
          border: `6px solid ${INK}`,
          boxShadow: "0 12px 30px rgba(31,41,51,0.12)",
          padding: 10,
          boxSizing: "border-box",
        }}
      >
        <Header title="Mac" spinning={spinning} frame={frame} />
        {rows.map((r) => (
          <FileRow key={r.name} row={r} frame={frame} />
        ))}
      </div>
      <div style={{ width: MAC.w + 50, marginLeft: -25, height: 14, borderRadius: "0 0 10px 10px", background: INK }} />
    </div>
  );
}

function Header({ title, spinning, frame }: { title: string; spinning: boolean; frame: number }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 6px 6px", fontSize: 12, color: MUTED, fontWeight: 600 }}>
      <span>{title}</span>
      <svg width="16" height="16" viewBox="0 0 24 24" style={{ transform: `rotate(${spinning ? frame * 12 : 0}deg)` }}>
        <path d="M20 12a8 8 0 0 1-14 5.3M4 12a8 8 0 0 1 14-5.3" fill="none" stroke={spinning ? CORAL : MUTED} strokeWidth="2.5" strokeLinecap="round" />
        <path d="M18 2v5h-5M6 22v-5h5" fill="none" stroke={spinning ? CORAL : MUTED} strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    </div>
  );
}

function Cloud({ pulse }: { pulse: number }) {
  const s = 1 + pulse * 0.08;
  return (
    <div style={{ position: "absolute", left: CLOUD.x - 70, top: CLOUD.y - 55, width: 140, textAlign: "center" }}>
      <svg width="140" height="90" viewBox="0 0 140 90" style={{ transform: `scale(${s})` }}>
        <path
          d="M38 80h70a26 26 0 0 0 2-52 34 34 0 0 0-64-6A28 28 0 0 0 38 80z"
          fill="#fff"
          stroke={INK}
          strokeWidth="5"
          strokeLinejoin="round"
        />
      </svg>
      <div style={{ fontSize: 14, fontWeight: 600, color: MUTED, marginTop: 4 }}>Dropbox</div>
    </div>
  );
}

/** A file travelling along the path a → cloud → b. */
function Chip({ frame, start, from, to, color, label }: { frame: number; start: number; from: [number, number]; to: [number, number]; color: string; label: string }) {
  const p1 = prog(frame, start, start + 24);
  const p2 = prog(frame, start + 30, start + 54);
  if (frame < start || frame > start + 58) return null;
  const mid: [number, number] = [CLOUD.x, CLOUD.y - 20];
  const [x, y] =
    frame < start + 27
      ? [from[0] + (mid[0] - from[0]) * p1, from[1] + (mid[1] - from[1]) * p1 - Math.sin(p1 * Math.PI) * 40]
      : [mid[0] + (to[0] - mid[0]) * p2, mid[1] + (to[1] - mid[1]) * p2 - Math.sin(p2 * Math.PI) * 40];
  return (
    <div
      style={{
        position: "absolute",
        left: x - 50,
        top: y - 14,
        width: 100,
        height: 28,
        borderRadius: 14,
        background: color,
        color: "#fff",
        fontSize: 12,
        fontWeight: 700,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: "0 6px 14px rgba(0,0,0,0.15)",
      }}
    >
      {label}
    </div>
  );
}

function Caption({ frame, text, from, to }: { frame: number; text: string; from: number; to: number }) {
  const o = Math.min(prog(frame, from, from + 10), 1 - prog(frame, to - 10, to));
  if (o <= 0) return null;
  return (
    <div style={{ position: "absolute", top: 34, width: W, textAlign: "center", fontSize: 26, fontWeight: 700, color: INK, opacity: o, transform: `translateY(${(1 - o) * 8}px)` }}>
      {text}
    </div>
  );
}

function EndCard({ frame }: { frame: number }) {
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 330, fps, config: { damping: 14 } });
  if (frame < 326) return null;
  const o = prog(frame, 326, 340);
  return (
    <AbsoluteFill style={{ background: BG, opacity: o, alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 18 }}>
      <svg width="120" height="120" viewBox="0 0 256 256" style={{ transform: `scale(${0.6 + 0.4 * s})` }}>
        <defs>
          <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fb7185" />
            <stop offset="1" stopColor="#be123c" />
          </linearGradient>
        </defs>
        <rect width="256" height="256" rx="56" fill="url(#bg)" />
        <g fill="none" stroke="#fff" strokeWidth="18" strokeLinecap="round">
          <path d="M45.3 142.6 A84 84 0 0 1 182 63.7" />
          <path d="M210.7 113.4 A84 84 0 0 1 74 192.3" />
        </g>
        <g fill="#fff" stroke="#fff" strokeWidth="4" strokeLinejoin="round">
          <path d="M193.4 47.1 L200.4 79.1 L167.6 77.7 Z" />
          <path d="M62.6 208.9 L55.6 176.9 L88.4 178.3 Z" />
        </g>
        <path d="M93 84 H143 L163 104 V172 H93 Z" fill="#fff" />
        <path d="M143 84 V104 H163" fill="#ffe0e5" />
        <g stroke="#be123c" strokeWidth="6" strokeLinecap="round">
          <path d="M106 122 H150" />
          <path d="M106 138 H150" />
          <path d="M106 154 H134" />
        </g>
      </svg>
      <div style={{ fontSize: 40, fontWeight: 800, color: INK }}>Synced Up</div>
      <div style={{ fontSize: 20, color: MUTED }}>Two-way Dropbox sync for Obsidian, built for iPhone and iPad</div>
    </AbsoluteFill>
  );
}

export const HowItWorks: React.FC = () => {
  const frame = useCurrentFrame();

  // Scene 1: edit on the phone, it reaches the Mac.
  const s1Edit = frame >= 12 && frame < 120;
  const s1Arrived = frame >= 86 && frame < 120;
  // Scene 2: new note on the Mac, it reaches the phone.
  const s2New = frame >= 130;
  const s2Arrived = frame >= 206;
  const s2Hi = (f: number) => f >= 130 && f < 240;
  // Scene 3: both edit Plan.md.
  const s3 = frame >= 250;
  const s3Copy = frame >= 306;

  const phoneRows: Row[] = [
    { name: "Groceries.md", tone: s1Edit ? "edit" : undefined },
    { name: "Plan.md", tone: s3 ? "conflict" : undefined },
    ...(s3Copy ? [{ name: "Plan (conflict iPhone).md", tone: "conflict" as const, appear: 306 }] : []),
    { name: "Journal.md" },
    ...(s2Arrived ? [{ name: "Ideas.md", tone: s2Hi(frame) ? ("new" as const) : undefined, appear: 206 }] : []),
  ];
  const macRows: Row[] = [
    { name: "Groceries.md", tone: s1Arrived ? "edit" : undefined },
    { name: "Plan.md", tone: s3 ? "conflict" : undefined },
    ...(s3Copy ? [{ name: "Plan (conflict iPhone).md", tone: "conflict" as const, appear: 316 }] : []),
    { name: "Journal.md" },
    ...(s2New ? [{ name: "Ideas.md", tone: s2Hi(frame) ? ("new" as const) : undefined, appear: 130 }] : []),
  ];

  const phoneOut: [number, number] = [PHONE.x + PHONE.w / 2, PHONE.y + 90];
  const macIn: [number, number] = [MAC.x + MAC.w / 2, MAC.y + 70];

  const pulse = [44, 160, 276].reduce((m, f) => Math.max(m, 1 - Math.abs(frame - f) / 10), 0);

  return (
    <AbsoluteFill style={{ background: BG, fontFamily: FONT }}>
      <Caption frame={frame} from={0} to={118} text="Edit on your phone. It shows up on your Mac." />
      <Caption frame={frame} from={122} to={238} text="Write on your Mac. It shows up on your phone." />
      <Caption frame={frame} from={242} to={328} text="Edited in both places? Both versions are kept." />

      <Phone rows={phoneRows} frame={frame} spinning={(frame >= 20 && frame < 50) || (frame >= 180 && frame < 210) || (frame >= 258 && frame < 300)} />
      <Cloud pulse={Math.max(0, pulse)} />
      <Mac rows={macRows} frame={frame} spinning={(frame >= 60 && frame < 90) || (frame >= 140 && frame < 170) || (frame >= 258 && frame < 300)} />

      <Chip frame={frame} start={22} from={phoneOut} to={macIn} color={CORAL} label="Groceries.md" />
      <Chip frame={frame} start={138} from={macIn} to={phoneOut} color={CORAL} label="Ideas.md" />
      <Chip frame={frame} start={252} from={phoneOut} to={phoneOut} color={AMBER} label="Plan.md" />
      <Chip frame={frame} start={252} from={macIn} to={macIn} color={AMBER} label="Plan.md" />

      <EndCard frame={frame} />
    </AbsoluteFill>
  );
};
