import { useEffect, useMemo, type CSSProperties } from 'react';
import { paletteHex } from '../render/colorUtils';

/** Whole show: rumble on the pad, then the climb off the top of the screen. */
export const ROCKET_SHOW_MS = 4200;
const RGB_CHANNELS = 3;
/** Body stripes use the picture's most common colors, top to bottom. */
const STRIPE_COUNT = 4;
const SMOKE_PUFFS = 9;
const BODY_TOP = 40;
const BODY_BOTTOM = 172;
const STRIPE_LEFT = 20;
const STRIPE_WIDTH = 80;
const LIFT_OFF_TEXT = 'Lift off!';
const BODY_PATH = 'M60 6C86 32 90 70 86 100L86 172H34V100C30 70 34 32 60 6Z';
const FLAME_PATH = 'M42 178C44 210 54 236 60 248C66 236 76 210 78 178Z';
const LEFT_FIN_PATH = 'M34 128L8 178L34 170Z';
const RIGHT_FIN_PATH = 'M86 128L112 178L86 170Z';
const FLAME_STOPS = [
  { offset: 0, color: '#fff4b8', opacity: 1 },
  { offset: 0.45, color: '#ffb703', opacity: 1 },
  { offset: 1, color: '#fb5607', opacity: 0 },
] as const;

interface RocketLaunchProps {
  palette: Uint8Array;
  colorCount: number;
  onDone(): void;
}

interface RocketColors {
  stripes: string[];
  accent: string;
  window: string;
}

function channels(palette: Uint8Array, color: number): number[] {
  const o = color * RGB_CHANNELS;
  return [palette[o], palette[o + 1], palette[o + 2]];
}

const colorfulness = (rgb: number[]) => Math.max(...rgb) - Math.min(...rgb);
const brightness = (rgb: number[]) => rgb[0] + rgb[1] + rgb[2];

/** Stripes from the most common colors, nose and fins from the most colorful one, window from the lightest. */
function rocketColors(palette: Uint8Array, colorCount: number): RocketColors {
  const colors = Array.from({ length: colorCount }, (_, color) => color);
  const pick = (score: (rgb: number[]) => number) =>
    colors.reduce((best, color) => (score(channels(palette, color)) > score(channels(palette, best)) ? color : best));
  const accent = pick(colorfulness);
  const lightest = pick(brightness);
  // The palette is ordered by area, so the first colors are the picture's most common ones.
  const stripes = colors.filter((color) => color !== accent).slice(0, STRIPE_COUNT);
  return {
    stripes: (stripes.length > 0 ? stripes : [accent]).map((color) => paletteHex(palette, color)),
    accent: paletteHex(palette, accent),
    window: paletteHex(palette, lightest),
  };
}

/** Kid mode easter egg: a rocket in the painting's colors blasts off after a 10 to 1 countdown. */
export function RocketLaunch({ palette, colorCount, onDone }: RocketLaunchProps) {
  const colors = useMemo(() => rocketColors(palette, colorCount), [palette, colorCount]);
  useEffect(() => {
    const timer = window.setTimeout(onDone, ROCKET_SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [onDone]);

  const stripeHeight = (BODY_BOTTOM - BODY_TOP) / colors.stripes.length;
  return (
    <div className="rocket-launch" aria-live="polite" style={{ '--launch-ms': `${ROCKET_SHOW_MS}ms` } as CSSProperties}>
      <p className="lift-off">{LIFT_OFF_TEXT}</p>
      <div className="rocket-smoke" aria-hidden="true">
        {Array.from({ length: SMOKE_PUFFS }, (_, i) => (
          <span key={i} style={{ '--puff': i } as CSSProperties} />
        ))}
      </div>
      <svg className="rocket" viewBox="0 0 120 250" aria-hidden="true">
        <defs>
          <clipPath id="rocket-body">
            <path d={BODY_PATH} />
          </clipPath>
          <linearGradient id="rocket-flame" x1="0" y1="0" x2="0" y2="1">
            {FLAME_STOPS.map((stop) => (
              <stop key={stop.offset} offset={stop.offset} stopColor={stop.color} stopOpacity={stop.opacity} />
            ))}
          </linearGradient>
        </defs>
        <g className="rocket-flame">
          <path d={FLAME_PATH} fill="url(#rocket-flame)" />
        </g>
        <path d={LEFT_FIN_PATH} fill={colors.accent} />
        <path d={RIGHT_FIN_PATH} fill={colors.accent} />
        <g clipPath="url(#rocket-body)">
          {colors.stripes.map((stripe, i) => (
            <rect
              key={i}
              x={STRIPE_LEFT}
              y={BODY_TOP + i * stripeHeight}
              width={STRIPE_WIDTH}
              height={stripeHeight + 1}
              fill={stripe}
            />
          ))}
          <rect x={STRIPE_LEFT} y="0" width={STRIPE_WIDTH} height={BODY_TOP} fill={colors.accent} />
        </g>
        <path className="rocket-outline" d={BODY_PATH} />
        <circle className="rocket-window" cx="60" cy="78" r="13" fill={colors.window} />
        <rect className="rocket-nozzle" x="44" y="172" width="32" height="9" rx="2" />
      </svg>
    </div>
  );
}
