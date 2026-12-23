import { circle, oval, star } from '../art.ts';

const STARS = Array.from({ length: 70 }, (_, i) => ({ x: (i * 397) % 1200, y: (i * 211) % 520, r: 1.2 + ((i * 7) % 5) * 0.55 }));
const craters = (list: [number, number, number][], dark: string) => list.map(([x, y, r]) => <path key={x} d={oval(x, y, r, r * 0.8)} fill={dark} />);
const dome = (x: number, y: number, r: number) => (
  <g key={x}>
    <path d={`M${x - r} ${y}A${r} ${r} 0 0 1 ${x + r} ${y}Z`} fill="#2b3a9e" stroke="#141c5c" strokeWidth="5" />
    <path d={`M${x - r * 0.72} ${y - r * 0.18}A${r * 0.75} ${r * 0.75} 0 0 1 ${x} ${y - r * 0.78}`} fill="none" stroke="#7fb0ff" strokeWidth="5" strokeLinecap="round" opacity=".7" />
    {[-0.5, 0, 0.5].map((k) => <path key={k} d={circle(x + r * k, y - r * 0.25, r * 0.1)} fill="#ffe07a" />)}
  </g>);

/** The picture behind the menus: a moon base under two planets. */
export function Backdrop() {
  return (
    <svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#080c38" /><stop offset=".45" stopColor="#23228a" /><stop offset=".72" stopColor="#6b46c9" /><stop offset=".86" stopColor="#ef8fb8" /></linearGradient>
        <radialGradient id="blue" cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#6fb4ff" /><stop offset=".6" stopColor="#2f5fe0" /><stop offset="1" stopColor="#1b2f94" /></radialGradient>
        <radialGradient id="violet" cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#dba4ff" /><stop offset=".6" stopColor="#8a4fd8" /><stop offset="1" stopColor="#4a2590" /></radialGradient>
        <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5a63d6" /><stop offset="1" stopColor="#1d2478" /></linearGradient>
      </defs>
      <path d="M0 0H1200V800H0Z" fill="url(#sky)" />
      <g fill="#fff">{STARS.map(({ x, y, r }, i) => <path key={i} d={i % 9 ? circle(x, y, r) : star(x, y, r * 3)} className={i % 4 ? '' : 'animate-[glow_2.4s_ease-in-out_infinite_alternate]'} style={{ animationDelay: `${i * 0.13}s` }} />)}</g>
      <g className="animate-float">
        <path d={circle(90, 110, 118)} fill="url(#blue)" />
        <path d="M-24 90Q80 128 205 84L207 108Q90 152-27 116Z" fill="#8cc6ff" opacity=".35" /><path d="M-10 170Q90 196 194 158L184 182Q90 214 8 190Z" fill="#8cc6ff" opacity=".25" />
        <path d="M-92 150C-40 96 250 20 282 58C300 84 80 176-60 186C-100 188-108 168-92 150Z" fill="none" stroke="#ffd9a0" strokeWidth="9" opacity=".75" strokeDasharray="640 200" strokeDashoffset="-70" />
      </g>
      <g className="animate-float" style={{ animationDelay: '-3s' }}><path d={circle(1118, 128, 92)} fill="url(#violet)" />{craters([[1085, 100, 20], [1140, 160, 26], [1150, 90, 12], [1090, 170, 11]], '#6a37b4')}</g>
      <path d="M-20 640L70 560L150 606L260 520L380 612L470 566L590 632L700 548L830 624L930 560L1060 616L1140 570L1230 640V800H-20Z" fill="#4a3fae" />
      <path d="M260 520L380 612L300 604ZM700 548L830 624L740 612ZM70 560L150 606L96 604Z" fill="#6f5fd0" opacity=".7" />
      {dome(560, 668, 62)}{dome(668, 676, 40)}{dome(1010, 672, 70)}
      <g stroke="#141c5c" strokeWidth="5" strokeLinejoin="round"><path d="M826 676L838 560H858L870 676Z" fill="#3a4bbd" /><path d="M806 560Q848 536 890 560L874 580H822Z" fill="#5b74ff" /><path d="M848 548V506" /><path d={circle(848, 502, 7)} fill="#ff5a66" className="animate-glow" /></g>
      <path d="M-20 690Q300 640 620 676T1230 664V800H-20Z" fill="url(#ground)" />
      <g fill="#2f38a4" opacity=".75"><path d={oval(470, 742, 74, 13)} /><path d={oval(960, 730, 54, 10)} /><path d={oval(740, 776, 90, 13)} /><path d={oval(64, 770, 80, 14)} /></g>
      <path d="M-20 690Q300 640 620 676T1230 664" fill="none" stroke="#9aa6ff" strokeWidth="4" opacity=".7" />
    </svg>
  );
}

/** The name of the game in thick cartoon letters. */
export function Logo({ className = '' }: { className?: string }) {
  const word = (text: string, x: number, y: number, size: number, fill: string) => (
    <g fontFamily="var(--font-title)" fontSize={size} textAnchor="middle" strokeLinejoin="round">
      <text x={x} y={y + 9} fill="#0c1130" stroke="#0c1130" strokeWidth="30">{text}</text>
      <text x={x} y={y} fill={`url(#${fill})`} stroke="#0c1130" strokeWidth="13" paintOrder="stroke">{text}</text>
    </g>);
  return (
    <svg viewBox="0 0 600 268" className={className} role="img" aria-label="Space Suspects">
      <defs>
        <linearGradient id="ice" x1="0" y1="0" x2="0" y2="1"><stop offset=".25" stopColor="#fff" /><stop offset=".6" stopColor="#a9dcff" /><stop offset=".9" stopColor="#4aa6ff" /></linearGradient>
        <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset=".25" stopColor="#fff0a0" /><stop offset=".6" stopColor="#ffd033" /><stop offset=".9" stopColor="#ff9d1c" /></linearGradient>
      </defs>
      <g transform="rotate(-4 300 134)">{word('SPACE', 292, 112, 124, 'ice')}{word('SUSPECTS', 300, 228, 118, 'gold')}</g>
    </svg>
  );
}
