import { useId } from "react";
import { asBody, asPaint, type Body } from "@/lib/looks";

/* Side views, drawn on a 320 x 120 board with the road at y=112. The body takes the
 * paint; glass, tires and lights stay the same on every vehicle. */
type Drawing = {
  body: string;
  glass: string[];
  /** Door cuts and panel gaps. */
  seams: string;
  handles: [number, number][];
  wheels: [number, number];
  r: number;
  front: string;
  back: string;
  mirror: [number, number];
  extra?: React.ReactNode;
};

const CARS: Record<Exclude<Body, "motorcycle">, Drawing> = {
  sedan: {
    body: "M20 92 C17 92 15 89 15 84 L17 68 C18 61 22 58 30 57 L78 54 C94 42 112 30 134 28 C156 26 178 27 194 33 C208 38 222 47 232 55 C258 57 281 60 294 66 C302 70 305 76 305 84 C305 90 302 92 297 92 Z",
    glass: ["M92 54 C104 45 118 36 136 34 L150 33.5 L150 54 Z", "M156 33.4 C172 33 184 35 193 39 C202 43 211 49 217 54.5 L156 54 Z"],
    seams: "M153 34 L153 86 M96 56 C92 66 92 76 97 86 M219 56 C222 66 221 76 214 86 M97 86 L214 86",
    handles: [[132, 63], [190, 63]], wheels: [70, 250], r: 20,
    front: "M288 65 C296 67 301 71 303 77 L291 75 C287 72 286 68 288 65 Z", back: "M17 67 L31 65 L31 74 L16 76 Z", mirror: [218, 53],
  },
  hatchback: {
    body: "M40 92 C36 92 34 89 34 84 L36 62 C38 50 48 38 62 32 C76 27 108 25 136 26 C158 27 176 34 192 44 L208 55 C232 57 256 60 270 66 C278 70 281 76 281 84 C281 90 278 92 273 92 Z",
    glass: ["M56 54 C59 45 67 38 78 35 C88 33 100 32 110 32 L110 54 Z", "M117 32 C136 31 152 34 164 40 C176 46 186 51 191 55 L117 54 Z"],
    seams: "M113.500 32 L113.500 86 M195 56 C199 66 198 76 191 86 M58 58 C60 68 72 78 84 86 M84 86 L191 86",
    handles: [[94, 63], [168, 63]], wheels: [80, 230], r: 20,
    front: "M264 65 C272 67 277 71 279 77 L267 75 C263 72 262 68 264 65 Z", back: "M37 56 L46 54 C48 62 47 68 44 73 L35 74 Z", mirror: [193, 53],
  },
  wagon: {
    body: "M20 92 C17 92 15 89 15 84 L17 58 C20 46 27 36 38 31 C48 27 90 25 136 26 C164 26 184 32 202 42 L224 55 C252 57 279 60 293 66 C301 70 304 76 304 84 C304 90 301 92 296 92 Z",
    glass: ["M34 53 C37 44 43 37 51 34 L86 32 L86 53 Z", "M92 32 L146 32 L146 53.500 L92 53 Z", "M152 32 C168 32 180 36 191 42 L209 54 L152 53.500 Z"],
    seams: "M149 32 L149 86 M89 32 L89 86 M211 56 C215 66 214 76 207 86 M89 86 L207 86",
    handles: [[128, 63], [186, 63]], wheels: [66, 248], r: 20,
    front: "M287 65 C295 67 300 71 302 77 L290 75 C286 72 285 68 287 65 Z", back: "M18 55 L27 53 C29 62 28 68 25 74 L16 75 Z", mirror: [210, 52],
    extra: <path d="M44 27 L50 22 L150 22 L160 26" fill="none" stroke="var(--car-trim)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />,
  },
  suv: {
    body: "M26 90 C22 90 20 87 20 82 L21 48 C22 32 28 22 42 19 C60 16 120 15 152 17 C172 18 184 24 196 35 L210 48 C240 49 270 51 286 57 C296 61 299 68 299 78 L299 83 C299 88 296 90 291 90 Z",
    glass: ["M32 46 C33 34 37 27 47 26 L82 24 L82 46 Z", "M89 24 L144 24 L144 46.500 L89 46 Z", "M151 24 C166 24 175 28 184 36 L195 47 L151 46.500 Z"],
    seams: "M147.500 24 L147.500 84 M85.500 24 L85.500 72 M199 49 C205 60 204 74 196 84 M100 84 L196 84",
    handles: [[127, 56], [182, 56]], wheels: [72, 244], r: 23,
    front: "M280 56 C290 58 295 63 297 70 L283 68 C279 65 278 60 280 56 Z", back: "M20.500 48 L29 47 L29 66 L20 67 Z", mirror: [197, 46],
    extra: <path d="M50 17 L55 12 L145 12 L154 16" fill="none" stroke="var(--car-trim)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />,
  },
  pickup: {
    body: "M14 88 C11 88 9 86 9 82 L9 54 C9 51 11 49 14 49 L120 49 L123 28 C124 22 128 19 134 18.500 L172 18.500 C184 19 192 23 200 31 L216 48 C246 49 280 51 296 57 C305 61 308 68 308 78 L308 82 C308 86 305 88 301 88 Z",
    glass: ["M131 46 L133 31 C133.500 27 135 25.500 139 25.500 L164 25.500 L164 46.500 Z", "M171 25.500 C180 26 186 29 191 34 L203 47 L171 46.500 Z"],
    seams: "M167.500 26 L167.500 83 M121 50 L121 83 M207 49 C212 60 211 73 205 83 M121 83 L205 83 M14 56 L117 56",
    handles: [[146, 56], [190, 56]], wheels: [64, 256], r: 23,
    front: "M290 56 C300 58 305 63 306.500 70 L292 68 C288 65 288 60 290 56 Z", back: "M9 55 L16 55 L16 71 L9 71 Z", mirror: [205, 46],
  },
  van: {
    body: "M24 91 C20 91 18 88 18 84 L18 32 C18 20 25 14 38 13 L190 13 C206 13 218 19 230 31 L252 53 C274 55 288 58 295 64 C300 68 302 74 302 82 C302 88 299 91 294 91 Z",
    glass: ["M30 45 L30 30 C30 24 33 21 39 21 L88 21 L88 45 Z", "M95 21 L156 21 L156 45.500 L95 45 Z", "M163 21 L186 21 C199 21 208 25 218 35 L230 48 L163 46 Z"],
    seams: "M159.500 21 L159.500 85 M91.500 21 L91.500 85 M234 52 C240 62 240 74 234 82 M91.500 85 L212 85 M24 53 L90 53",
    handles: [[146, 55], [176, 55]], wheels: [66, 252], r: 20,
    front: "M280 59 C290 61 297 66 299 73 L285 71 C281 68 279 63 280 59 Z", back: "M18 38 L25 38 L25 64 L18 64 Z", mirror: [232, 47],
  },
  coupe: {
    body: "M22 92 C18 92 16 89 16 85 L18 70 C20 62 26 59 36 58 L70 55 C90 42 114 32 140 31 C168 30 190 41 210 56 C244 58 276 62 294 69 C303 73 306 78 306 85 C306 90 303 92 298 92 Z",
    glass: ["M88 55 C102 45 118 38 132 37 L132 56 Z", "M139 36.700 C162 35 180 43 196 56 L139 56 Z"],
    seams: "M126 57 C120 68 122 78 128 86 M200 58 C205 68 203 78 196 86 M128 86 L196 86",
    handles: [[142, 65]], wheels: [70, 250], r: 21,
    front: "M280 65 C291 67 299 71 303 78 L288 76 C282 73 279 69 280 65 Z", back: "M18 69 L38 67 L38 73 L17 76 Z", mirror: [196, 54],
  },
};

function Wheel({ x, r }: { x: number; r: number }) {
  const y = 112 - r;
  const rim = r * 0.62;
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="#15171b" />
      <circle cx={x} cy={y} r={rim} fill="#d6dbe1" />
      <circle cx={x} cy={y} r={rim * 0.8} fill="#3b4048" />
      {[0, 72, 144, 216, 288].map((a) => (
        <path key={a} d={`M${x} ${y} L${x} ${y - rim * 0.92}`} stroke="#d6dbe1" strokeWidth={r * 0.17} transform={`rotate(${a} ${x} ${y})`} />
      ))}
      <circle cx={x} cy={y} r={r * 0.16} fill="#d6dbe1" />
    </g>
  );
}

function Motorcycle() {
  return (
    <>
      <path d="M92 88 L128 62 L186 62 L222 88" fill="none" stroke="#3b4048" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M92 88 L140 84" stroke="#9aa2ac" strokeWidth="7" strokeLinecap="round" />
      <path d="M232 88 L206 34" stroke="#9aa2ac" strokeWidth="6" strokeLinecap="round" />
      <path d="M196 30 L214 26 M204 34 L192 24" stroke="#15171b" strokeWidth="5" strokeLinecap="round" />
      <path d="M134 62 L176 62 L184 84 C184 90 178 93 170 93 L146 93 C138 93 133 88 134 80 Z" fill="#3b4048" />
      <path d="M142 70 L172 70 M142 77 L175 77 M143 84 L176 84" stroke="#9aa2ac" strokeWidth="3" strokeLinecap="round" />
      <path d="M142 52 C146 40 162 35 180 36 C194 37 202 42 206 50 C196 60 180 65 160 64 C150 64 143 60 142 52 Z" fill="var(--car)" />
      <path d="M150 48 C158 41 176 40 190 44" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="3" strokeLinecap="round" />
      <path d="M82 50 C94 44 118 46 144 54 L146 62 L112 63 C98 62 88 58 82 50 Z" fill="#15171b" />
      <path d="M62 74 C68 58 88 52 108 62" fill="none" stroke="var(--car)" strokeWidth="7" strokeLinecap="round" />
      <path d="M214 66 C228 56 246 60 256 74" fill="none" stroke="var(--car)" strokeWidth="6" strokeLinecap="round" />
      <circle cx="216" cy="40" r="8" fill="#ffe9a8" /><path d="M210 33 L210 47" stroke="#3b4048" strokeWidth="4" />
      <path d="M96 97 L156 97" stroke="#d6dbe1" strokeWidth="5" strokeLinecap="round" />
    </>
  );
}

/** Decoration: the vehicle's name is always written next to it. */
export function Car({ body, paint, className = "", road }: { body: string; paint: string; className?: string; road?: boolean }) {
  const b = asBody(body);
  const c = b === "motorcycle" ? null : CARS[b];
  const id = useId();
  return (
    <svg viewBox="0 0 320 120" className={className} data-paint={asPaint(paint)} aria-hidden>
      {road && <ellipse cx="160" cy="112" rx="150" ry="4" fill="#000" opacity=".22" />}
      {c ? (
        <>
          <clipPath id={id}><path d={c.body} /></clipPath>
          {c.extra}
          <path d={c.body} fill="var(--car)" />
          <g clipPath={`url(#${id})`}>
            <path d="M0 76 L320 76 L320 120 L0 120 Z" fill="#000" opacity=".13" />
            <path d="M0 60 L320 64" stroke="#fff" strokeWidth="2.500" opacity=".35" />
            {c.wheels.map((x) => <circle key={x} cx={x} cy={112 - c.r} r={c.r + 4.500} fill="#15171b" opacity=".85" />)}
          </g>
          {c.glass.map((d) => <path key={d} d={d} fill="#20262e" stroke="#20262e" strokeWidth="2" strokeLinejoin="round" />)}
          {c.glass.map((d) => { const [x] = d.slice(1).split(" ").map(Number); return <path key={d} d={`M${x + 30} 54 L${x + 46} 20`} stroke="#fff" strokeWidth="5" opacity=".12" clipPath={`url(#${id})`} />; })}
          <path d={c.seams} fill="none" stroke="#000" strokeOpacity=".28" strokeWidth="1.500" strokeLinejoin="round" />
          {c.handles.map(([x, y]) => <rect key={x} x={x} y={y} width="13" height="3" rx="1.500" fill="#000" opacity=".4" />)}
          <path d={c.front} fill="#fff6d8" /><path d={c.back} fill="#d8232f" />
          <path d={`M${c.mirror[0]} ${c.mirror[1]} l-3 -8 h-7 q-3 0 -3 3 v5 z`} fill="var(--car)" stroke="#000" strokeOpacity=".25" />
        </>
      ) : <Motorcycle />}
      {(c?.wheels ?? [78, 238]).map((x) => <Wheel key={x} x={x} r={c?.r ?? 24} />)}
    </svg>
  );
}
