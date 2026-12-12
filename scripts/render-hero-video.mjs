import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const ROOT = process.cwd();
const RAW_CAR_PATH = path.join(ROOT, 'src/assets/images/guna_sports_car_side_plate_1796984734205.jpg');
const PREPARED_CAR_PATH = '/tmp/guna_car_sprite.png';
const OUTPUT_MP4_PATH = path.join(ROOT, 'public/assets/guna-hero-loop.mp4');
const PREVIEW_DIR = '/tmp/guna_hero_previews';

const WIDTH = 1920;
const HEIGHT = 1080;
const FPS = 30;
const DURATION = 8.0;
const TOTAL_FRAMES = Math.round(FPS * DURATION); // 240 frames

// Prepare a smoothly alpha-feathered car plate using ImageMagick so the studio backdrop
// melts seamlessly into #1a1a1a with zero visible box edges.
function prepareCarSprite() {
  // 1. Crop around the car & its subtle reflection, resize to crisp 1040x520
  // 2. Flood-fill/luminance feather dark outer studio edges to pure transparent while keeping car body + wheels solid
  const maskPath = '/tmp/guna_car_mask.png';
  execFileSync('convert', [
    RAW_CAR_PATH,
    '-gravity', 'Center',
    '-crop', '96%x74%+0+3%',
    '+repage',
    '-resize', '1060x500!',
    '/tmp/guna_car_cropped.png',
  ]);

  // Build an elliptical studio vignette mask so outer edges fade cleanly to alpha 0
  // while the car body + wheels + subtle reflection stay crisp and natural.
  execFileSync('convert', [
    '-size', '1060x500',
    'xc:black',
    '-fill', 'white',
    '-draw', 'ellipse 530,260 475,185 0,360',
    '-blur', '0x42',
    maskPath,
  ]);

  // Combine cropped car with feathered alpha mask & subtle brightness/contrast pop
  execFileSync('convert', [
    '/tmp/guna_car_cropped.png',
    '-modulate', '104,108,100',
    maskPath,
    '-alpha', 'off',
    '-compose', 'CopyOpacity',
    '-composite',
    PREPARED_CAR_PATH,
  ]);

  const pngBuf = fs.readFileSync(PREPARED_CAR_PATH);
  return `data:image/png;base64,${pngBuf.toString('base64')}`;
}

// Easing helpers
const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
const remap = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t), 3);
const easeOutQuint = (t) => 1 - Math.pow(1 - clamp(t), 5);
const easeInCubic = (t) => Math.pow(clamp(t), 3);
const easeInOutCubic = (t) => {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

// Exact deterministic cubic Bezier sampler for the glowing spark head along the GUNA white swoosh
function sampleBezier(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  };
}

// Multi-segment swoosh centerline matching the attached GUNA logo silhouette (local coords 0..760 x 0..180)
const SWOOSH_SEGMENTS = [
  // Rear spoiler kick -> roof peak
  [
    { x: 18, y: 126 },
    { x: 24, y: 78 },
    { x: 165, y: 42 },
    { x: 318, y: 26 },
  ],
  // Roof peak -> windshield drop to mirror
  [
    { x: 318, y: 26 },
    { x: 405, y: 18 },
    { x: 472, y: 46 },
    { x: 520, y: 74 },
  ],
  // Long aerodynamic hood -> sharp front headlight nose
  [
    { x: 520, y: 74 },
    { x: 604, y: 72 },
    { x: 684, y: 84 },
    { x: 752, y: 112 },
  ],
];

function getSwooshPoint(progress) {
  const p = clamp(progress);
  const segCount = SWOOSH_SEGMENTS.length;
  const scaled = p * segCount;
  const idx = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - idx;
  const [p0, p1, p2, p3] = SWOOSH_SEGMENTS[idx];
  return sampleBezier(p0, p1, p2, p3, localT);
}

// Pre-generate 38 deterministic glowing ember particles that loop seamlessly across 8.0s
const PARTICLES = Array.from({ length: 38 }, (_, i) => {
  const seed = (i + 1) * 137.508;
  return {
    baseX: (seed * 7.3) % WIDTH,
    baseY: 160 + ((seed * 11.1) % 720),
    radius: 1.4 + ((i * 19) % 10) * 0.34,
    speedCycles: 1 + (i % 2), // integer cycles over 8s => seamless loop
    phase: ((i * 29) % 100) / 100,
    ampY: 14 + (i % 5) * 8,
    isWarmWhite: i % 4 === 0,
  };
});

// Build exact custom GUNA SVG paths matching the attached reference logo proportions
// Local coordinate box: 0..760 width, 0..380 height
function buildGunaLogoPaths() {
  // Iconic white sports car silhouette swoosh (exact shape from attached GUNA logo)
  const swooshFilledPath = `
    M 12 138
    C 4 114, 10 92, 24 80
    L 16 58
    C 72 58, 128 46, 198 28
    C 265 11, 330 6, 392 14
    C 448 21, 488 46, 522 68
    C 596 66, 678 76, 756 112
    C 722 106, 686 98, 646 95
    C 662 102, 676 106, 686 109
    C 634 94, 578 86, 514 86
    C 470 86, 428 96, 384 100
    C 424 92, 464 82, 496 73
    C 464 46, 426 28, 378 24
    C 320 19, 258 31, 188 53
    C 210 66, 232 76, 258 84
    C 202 82, 146 78, 86 78
    L 74 78
    C 54 78, 42 82, 42 86
    C 58 92, 74 92, 86 94
    C 46 102, 24 116, 12 138 Z
  `;

  // Distinct side mirror teardrop notch from the logo
  const mirrorPath = `
    M 454 64
    C 464 58, 484 59, 494 67
    C 482 72, 464 72, 454 64 Z
  `;

  // Stroke centerline for progressive laser draw-in effect (0-2s)
  const swooshOutlineStroke = `
    M 18 126
    C 24 78, 165 42, 318 26
    C 405 18, 472 46, 520 74
    C 604 72, 684 84, 752 112
  `;

  // Bold ultra-wide orange GUNA wordmark matching the exact silhouette of the reference card
  // Box: x 36..726, y 112..214 (height ~102)
  const gunaWordmarkPaths = `
    <!-- G -->
    <path d="M 118 114 H 204 V 140 H 124 C 98 140, 86 149, 86 163 C 86 177, 98 186, 124 186 H 158 V 172 H 124 V 152 H 206 V 210 H 116 C 62 210, 36 191, 36 163 C 36 134, 62 114, 118 114 Z" />
    <!-- U -->
    <path d="M 222 114 H 274 V 171 C 274 182, 282 186, 298 186 H 314 C 330 186, 338 182, 338 171 V 114 H 390 V 176 C 390 201, 368 212, 326 212 H 286 C 244 212, 222 201, 222 176 Z" />
    <!-- N -->
    <path d="M 408 114 H 460 L 516 174 V 114 H 566 V 210 H 516 L 458 148 V 210 H 408 Z" />
    <!-- A (slanted wide automotive A matching reference) -->
    <path d="M 584 114 H 662 L 734 210 H 676 L 664 191 H 628 V 210 H 584 Z M 628 168 H 650 L 636 144 H 628 Z" />
  `;

  return { swooshFilledPath, mirrorPath, swooshOutlineStroke, gunaWordmarkPaths };
}

const LOGO_PATHS = buildGunaLogoPaths();

function buildFrameSvg(frameIdx, carDataUri) {
  const t = (frameIdx / TOTAL_FRAMES) * DURATION; // 0.000 -> 7.967s
  const loopPhase = frameIdx / TOTAL_FRAMES; // 0 -> 1

  // Subtle slow cinematic low-angle camera tracking zoom (returns smoothly to 1.0 at loop seam)
  const camZoom = 1 + 0.036 * Math.sin(Math.PI * loopPhase);
  const camPanX = -18 * Math.sin(Math.PI * loopPhase);

  // Focal center shifted gently right-of-center so clean empty space stays on left for website buttons/menu
  const STAGE_CX = 1210;
  const LOGO_X = STAGE_CX - 380; // 830..1590
  const LOGO_Y = 148;

  // --- BEAT 1 (0 - 2s): Diagonal orange light streaks + white car swoosh drawing itself in ---
  const introSweep1 = remap(t, 0.0, 1.35);
  const introSweep2 = remap(t, 0.28, 1.75);
  const loopOutSweep = remap(t, 7.25, 8.0);

  const swooshDrawProgress = easeInOutCubic(remap(t, 0.25, 1.9));
  const swooshTotalLen = 840;
  const swooshDashOffset = swooshTotalLen * (1 - swooshDrawProgress);

  // Swoosh solid fill fades in cleanly at end of draw (1.55-2.02s), dips as car drives in (2.15-2.75s),
  // then locks back in crisply above the wordmark (3.85-4.4s) and dissolves smoothly on loop exit
  const swooshFillIntro = easeOutCubic(remap(t, 1.55, 2.02));
  const swooshMorphDip =
    1 - 0.78 * easeInOutCubic(remap(t, 2.15, 2.75)) + 0.78 * easeOutCubic(remap(t, 3.85, 4.4));
  const swooshExit = 1 - easeInCubic(remap(t, 7.35, 7.92));
  const swooshSolidOpacity = clamp(swooshFillIntro * swooshMorphDip * swooshExit);

  const swooshStrokeOpacity =
    remap(t, 0.18, 0.38) * (1 - easeOutCubic(remap(t, 1.85, 2.35)));
  const sparkVisible = t >= 0.25 && t <= 1.98;
  const sparkPt = getSwooshPoint(swooshDrawProgress);
  const sparkAlpha = sparkVisible
    ? remap(t, 0.25, 0.42) * (1 - remap(t, 1.78, 1.98))
    : 0;

  // --- BEAT 2 (2 - 4s): Realistic sleek sports car drives in from left toward center, stops at 4s, accelerates right at 7.05-7.95s ---
  const driveInProgress = easeOutQuint(remap(t, 2.05, 4.15));
  const driveOutProgress = easeInCubic(remap(t, 7.05, 7.92));

  let carCenterX = -700;
  let carOpacity = 0;
  let motionSpeed = 0;

  if (t >= 2.0 && t < 7.05) {
    carCenterX = -680 + (STAGE_CX + 680) * driveInProgress;
    carOpacity = remap(t, 2.02, 2.32);
    const u = remap(t, 2.05, 4.15);
    motionSpeed = u < 1 ? Math.pow(1 - u, 2.4) : 0;
  } else if (t >= 7.05) {
    carCenterX = STAGE_CX + 1550 * driveOutProgress;
    carOpacity = 1 - remap(t, 7.68, 7.94);
    motionSpeed = clamp(driveOutProgress * 1.4, 0, 1);
  }

  // Slight suspension micro-settle at 4.0-4.4s
  const settleY =
    t >= 3.8 && t <= 4.6
      ? Math.sin(remap(t, 3.8, 4.6) * Math.PI) * 3.5
      : 0;
  const carW = 860;
  const carH = 406;
  const carVerticalShift = 72 * easeInOutCubic(remap(t, 4.05, 4.85));
  const carY = 472 + settleY;
  const carTopY = carY + carVerticalShift;
  const carX = carCenterX - carW / 2;

  const carDisplayScale =
    1 - 0.04 * easeInOutCubic(remap(t, 4.05, 4.85)) + 0.06 * driveOutProgress;

  // Headlight beam & lens flare intensity
  const headlightBoost =
    carOpacity * (0.65 + 0.35 * motionSpeed + 0.5 * Math.sin(remap(t, 6.95, 7.45) * Math.PI));

  // --- BEAT 3 (4 - 6s): Bold orange "GUNA" rises up from behind the car + light flash ---
  const gunaRise = easeOutCubic(remap(t, 4.1, 5.15));
  const gunaExit = 1 - easeInCubic(remap(t, 7.35, 7.92));
  const gunaOpacity = clamp(remap(t, 4.1, 4.55) * gunaExit);
  const gunaOffsetY = (1 - gunaRise) * 105;

  // Anamorphic light flash peak around 4.75s
  const flashPeak = Math.sin(remap(t, 4.35, 5.25) * Math.PI);
  const flashIntensity = t >= 4.35 && t <= 5.25 ? Math.pow(flashPeak, 1.6) : 0;

  // Sheen glint sweeping across GUNA letters (5.15s - 5.95s)
  const sheenProgress = remap(t, 5.15, 5.95);
  const sheenActive = t >= 5.15 && t <= 5.95;

  // --- BEAT 4 (6 - 8s): Staggered fade-in of "RENT A CAR" (yellow bold) and "Drive it! Like you own it!!" (white italic) ---
  const rentIn = easeOutCubic(remap(t, 5.95, 6.45));
  const sloganIn = easeOutCubic(remap(t, 6.42, 6.92));
  const textExit = 1 - easeInCubic(remap(t, 7.38, 7.92));
  const rentOpacity = clamp(rentIn * textExit);
  const sloganOpacity = clamp(sloganIn * textExit);

  // Particles markup
  const particlesMarkup = PARTICLES.map((p) => {
    const px = (p.baseX + loopPhase * WIDTH * 0.35 * p.speedCycles) % WIDTH;
    const py = p.baseY + Math.sin(2 * Math.PI * (loopPhase + p.phase)) * p.ampY;
    const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(2 * Math.PI * (loopPhase * 2 + p.phase)));
    const color = p.isWarmWhite ? '#FFE2BF' : '#E8761A';
    return `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${p.radius.toFixed(1)}" fill="${color}" opacity="${(twinkle * 0.55).toFixed(3)}" />`;
  }).join('');

  // Motion blur ghost copies when car is accelerating / decelerating
  const carGhosts =
    motionSpeed > 0.06 && carOpacity > 0.05
      ? [
          { dx: t < 7 ? -68 * motionSpeed : -85 * motionSpeed, op: 0.22 * motionSpeed * carOpacity },
          { dx: t < 7 ? -135 * motionSpeed : -165 * motionSpeed, op: 0.1 * motionSpeed * carOpacity },
        ]
          .map(
            (g) =>
              `<image href="${carDataUri}" x="${(carX + g.dx).toFixed(1)}" y="${carTopY.toFixed(1)}" width="${carW}" height="${carH}" opacity="${g.op.toFixed(3)}" preserveAspectRatio="xMidYMid meet" />`,
          )
          .join('')
      : '';

  // Diagonal orange light streak helper
  const streak1X = -500 + 2900 * easeInOutCubic(introSweep1);
  const streak1Op = Math.sin(introSweep1 * Math.PI) * 0.72;
  const streak2X = -650 + 3050 * easeInOutCubic(introSweep2);
  const streak2Op = Math.sin(introSweep2 * Math.PI) * 0.45;
  const streakOutX = -500 + 2900 * easeInOutCubic(loopOutSweep);
  const streakOutOp = Math.sin(loopOutSweep * Math.PI) * 0.6;

  // Tail-light speed trails on exit acceleration (7.05 - 7.92s)
  const exitTrailOp = t >= 7.05 ? Math.sin(remap(t, 7.05, 7.92) * Math.PI) * 0.85 : 0;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <defs>
    <!-- Studio charcoal radial backdrop -->
    <radialGradient id="studioBg" cx="63%" cy="46%" r="68%">
      <stop offset="0%" stop-color="#25211e" />
      <stop offset="48%" stop-color="#1a1a1a" />
      <stop offset="100%" stop-color="#101010" />
    </radialGradient>

    <!-- Warm ambient orange stage aura -->
    <radialGradient id="orangeAura" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#E8761A" stop-opacity="0.30" />
      <stop offset="55%" stop-color="#E8761A" stop-opacity="0.08" />
      <stop offset="100%" stop-color="#E8761A" stop-opacity="0" />
    </radialGradient>

    <!-- Glossy dark studio road floor -->
    <linearGradient id="floorGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#23201e" stop-opacity="0.92" />
      <stop offset="22%" stop-color="#171615" stop-opacity="0.98" />
      <stop offset="100%" stop-color="#0d0d0d" stop-opacity="1" />
    </linearGradient>

    <!-- Horizon highlight line -->
    <linearGradient id="horizonLine" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#E8761A" stop-opacity="0" />
      <stop offset="35%" stop-color="#E8761A" stop-opacity="0.22" />
      <stop offset="65%" stop-color="#E8761A" stop-opacity="0.65" />
      <stop offset="100%" stop-color="#E8761A" stop-opacity="0" />
    </linearGradient>

    <!-- Diagonal orange light streak gradient -->
    <linearGradient id="orangeStreak" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#E8761A" stop-opacity="0" />
      <stop offset="45%" stop-color="#E8761A" stop-opacity="0.85" />
      <stop offset="52%" stop-color="#FFD09B" stop-opacity="1" />
      <stop offset="60%" stop-color="#E8761A" stop-opacity="0.8" />
      <stop offset="100%" stop-color="#E8761A" stop-opacity="0" />
    </linearGradient>

    <!-- Headlight volumetric beam -->
    <linearGradient id="headlightCone" x1="0%" y1="50%" x2="100%" y2="50%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.72" />
      <stop offset="28%" stop-color="#FFF0D6" stop-opacity="0.24" />
      <stop offset="100%" stop-color="#E8761A" stop-opacity="0" />
    </linearGradient>

    <!-- Anamorphic light flash flare -->
    <linearGradient id="anamorphicFlash" x1="0%" y1="50%" x2="100%" y2="50%">
      <stop offset="0%" stop-color="#E8761A" stop-opacity="0" />
      <stop offset="30%" stop-color="#E8761A" stop-opacity="0.75" />
      <stop offset="50%" stop-color="#FFFFFF" stop-opacity="1" />
      <stop offset="70%" stop-color="#E8761A" stop-opacity="0.75" />
      <stop offset="100%" stop-color="#E8761A" stop-opacity="0" />
    </linearGradient>

    <!-- Glowing spark head -->
    <radialGradient id="sparkGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="1" />
      <stop offset="32%" stop-color="#FFB15C" stop-opacity="0.88" />
      <stop offset="68%" stop-color="#E8761A" stop-opacity="0.38" />
      <stop offset="100%" stop-color="#E8761A" stop-opacity="0" />
    </radialGradient>

    <!-- Bold orange GUNA gradient matching logo reference -->
    <linearGradient id="gunaWordFill" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#F68B28" />
      <stop offset="55%" stop-color="#E8761A" />
      <stop offset="100%" stop-color="#CC600C" />
    </linearGradient>

    <!-- Clip mask for GUNA rising cleanly into lockup -->
    <clipPath id="gunaRiseClip">
      <rect x="${LOGO_X}" y="${LOGO_Y + 98}" width="760" height="130" />
    </clipPath>

    <!-- Clip for metallic sheen over GUNA -->
    <clipPath id="gunaSheenClip">
      <g transform="translate(${LOGO_X}, ${LOGO_Y + gunaOffsetY})">
        ${LOGO_PATHS.gunaWordmarkPaths}
      </g>
    </clipPath>
  </defs>

  <!-- Base Dark Charcoal Canvas (#1a1a1a) -->
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#studioBg)" />

  <!-- Subtle camera tracking group -->
  <g transform="translate(${(WIDTH / 2 + camPanX).toFixed(2)}, ${(HEIGHT / 2).toFixed(2)}) scale(${camZoom.toFixed(4)}) translate(${(-WIDTH / 2).toFixed(2)}, ${(-HEIGHT / 2).toFixed(2)})">

    <!-- Studio reflective asphalt floor (low-angle horizon) -->
    <rect x="0" y="792" width="${WIDTH}" height="288" fill="url(#floorGrad)" />
    <rect x="0" y="791" width="${WIDTH}" height="2.5" fill="url(#horizonLine)" />

    <!-- Warm orange studio glow behind hero brand & road floor -->
    <ellipse cx="${STAGE_CX}" cy="380" rx="640" ry="300" fill="url(#orangeAura)" opacity="${(0.5 + 0.48 * flashIntensity + 0.18 * swooshSolidOpacity).toFixed(3)}" />
    <ellipse cx="${STAGE_CX}" cy="845" rx="580" ry="95" fill="url(#orangeAura)" opacity="${(0.42 + 0.35 * flashIntensity).toFixed(3)}" />

    <!-- Diagonal orange light streaks (0-2s and loop transition) -->
    ${
      streak1Op > 0.01
        ? `<g transform="translate(${streak1X.toFixed(1)}, 0) skewX(-28)" opacity="${streak1Op.toFixed(3)}">
            <rect x="0" y="-80" width="210" height="1240" fill="url(#orangeStreak)" />
            <rect x="96" y="-80" width="12" height="1240" fill="#FFF3E0" opacity="0.85" />
          </g>`
        : ''
    }
    ${
      streak2Op > 0.01
        ? `<g transform="translate(${streak2X.toFixed(1)}, 0) skewX(-28)" opacity="${streak2Op.toFixed(3)}">
            <rect x="0" y="-80" width="110" height="1240" fill="url(#orangeStreak)" />
          </g>`
        : ''
    }
    ${
      streakOutOp > 0.01
        ? `<g transform="translate(${streakOutX.toFixed(1)}, 0) skewX(-28)" opacity="${streakOutOp.toFixed(3)}">
            <rect x="0" y="-80" width="220" height="1240" fill="url(#orangeStreak)" />
          </g>`
        : ''
    }

    <!-- Subtle floating orange & warm-white light particles -->
    <g>${particlesMarkup}</g>

    <!-- Speed horizon streaks during car motion -->
    ${
      motionSpeed > 0.08
        ? `<g opacity="${(motionSpeed * 0.55).toFixed(3)}">
            <rect x="${(carCenterX - 680).toFixed(1)}" y="610" width="420" height="2" fill="url(#orangeStreak)" />
            <rect x="${(carCenterX - 520).toFixed(1)}" y="715" width="560" height="3" fill="url(#orangeStreak)" />
            <rect x="${(carCenterX - 440).toFixed(1)}" y="818" width="380" height="2" fill="url(#orangeStreak)" />
          </g>`
        : ''
    }

    <!-- BEAT 3: Bold Orange "GUNA" Logo Wordmark rising cleanly into lockup -->
    ${
      gunaOpacity > 0.01
        ? `<g clip-path="url(#gunaRiseClip)" opacity="${gunaOpacity.toFixed(3)}">
            <g transform="translate(${LOGO_X}, ${(LOGO_Y + gunaOffsetY).toFixed(2)})">
              <g fill="none" stroke="#E8761A" stroke-width="10" stroke-linejoin="round" opacity="0.22">
                ${LOGO_PATHS.gunaWordmarkPaths}
              </g>
              <g fill="url(#gunaWordFill)">
                ${LOGO_PATHS.gunaWordmarkPaths}
              </g>
            </g>
          </g>`
        : ''
    }

    <!-- Metallic specular sheen gliding across GUNA letters -->
    ${
      sheenActive && gunaOpacity > 0.2
        ? `<g clip-path="url(#gunaSheenClip)" opacity="${(Math.sin(sheenProgress * Math.PI) * 0.55).toFixed(3)}">
            <g transform="translate(${(LOGO_X - 180 + sheenProgress * 1050).toFixed(1)}, ${LOGO_Y}) skewX(-24)">
              <rect x="0" y="90" width="95" height="150" fill="#FFFFFF" opacity="0.72" />
            </g>
          </g>`
        : ''
    }

    <!-- BEAT 1 & 3: Iconic White GUNA Sports Car Silhouette Swoosh -->
    <g transform="translate(${LOGO_X}, ${LOGO_Y})">
      ${
        swooshSolidOpacity > 0.01
          ? `<g opacity="${swooshSolidOpacity.toFixed(3)}">
              <path d="${LOGO_PATHS.swooshFilledPath}" fill="none" stroke="#E8761A" stroke-width="10" stroke-linejoin="round" opacity="0.22" />
              <path d="${LOGO_PATHS.swooshFilledPath}" fill="#FFFFFF" />
              <path d="${LOGO_PATHS.mirrorPath}" fill="#FFFFFF" />
            </g>`
          : ''
      }

      ${
        swooshStrokeOpacity > 0.01
          ? `<g opacity="${swooshStrokeOpacity.toFixed(3)}">
              <path d="${LOGO_PATHS.swooshOutlineStroke}" fill="none" stroke="#E8761A" stroke-width="18" stroke-linecap="round" stroke-dasharray="${swooshTotalLen}" stroke-dashoffset="${swooshDashOffset.toFixed(1)}" opacity="0.18" />
              <path d="${LOGO_PATHS.swooshOutlineStroke}" fill="none" stroke="#E8761A" stroke-width="10" stroke-linecap="round" stroke-dasharray="${swooshTotalLen}" stroke-dashoffset="${swooshDashOffset.toFixed(1)}" opacity="0.45" />
              <path d="${LOGO_PATHS.swooshOutlineStroke}" fill="none" stroke="#FFFFFF" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="${swooshTotalLen}" stroke-dashoffset="${swooshDashOffset.toFixed(1)}" />
            </g>`
          : ''
      }

      ${
        sparkAlpha > 0.01
          ? `<g opacity="${sparkAlpha.toFixed(3)}">
              <circle cx="${sparkPt.x.toFixed(1)}" cy="${sparkPt.y.toFixed(1)}" r="46" fill="url(#sparkGlow)" />
              <ellipse cx="${sparkPt.x.toFixed(1)}" cy="${sparkPt.y.toFixed(1)}" rx="88" ry="4" fill="url(#anamorphicFlash)" />
              <circle cx="${sparkPt.x.toFixed(1)}" cy="${sparkPt.y.toFixed(1)}" r="5.5" fill="#FFFFFF" />
            </g>`
          : ''
      }
    </g>

    <!-- BEAT 4: Staggered Taglines positioned cleanly in dark air between GUNA and the car -->
    ${
      rentOpacity > 0.01
        ? `<text
            x="${STAGE_CX}"
            y="${(LOGO_Y + 266 + (1 - rentIn) * 18).toFixed(1)}"
            text-anchor="middle"
            font-family="Noto Sans Display, Liberation Sans, sans-serif"
            font-weight="700"
            font-size="48"
            letter-spacing="6"
            fill="#FFE600"
            opacity="${rentOpacity.toFixed(3)}"
          >RENT A CAR</text>`
        : ''
    }

    ${
      sloganOpacity > 0.01
        ? `<text
            x="${STAGE_CX}"
            y="${(LOGO_Y + 322 + (1 - sloganIn) * 16).toFixed(1)}"
            text-anchor="middle"
            font-family="Noto Sans Display, Liberation Sans, sans-serif"
            font-style="italic"
            font-weight="600"
            font-size="37"
            letter-spacing="1.2"
            fill="#FFFFFF"
            opacity="${sloganOpacity.toFixed(3)}"
          >Drive it! Like you own it!!</text>`
        : ''
    }

    <!-- BEAT 2 & 4: Realistic Sleek Sports Car grounded on studio road floor below the brand lockup -->
    ${
      carOpacity > 0.01
        ? `<g>
            <!-- Grounding contact shadow & glossy orange floor reflection -->
            <ellipse cx="${carCenterX.toFixed(1)}" cy="${(carTopY + 322).toFixed(1)}" rx="${(345 * carDisplayScale).toFixed(1)}" ry="24" fill="#000000" opacity="${(0.78 * carOpacity).toFixed(3)}" />
            <ellipse cx="${carCenterX.toFixed(1)}" cy="${(carTopY + 338).toFixed(1)}" rx="${(370 * carDisplayScale).toFixed(1)}" ry="30" fill="url(#orangeAura)" opacity="${(0.55 * carOpacity).toFixed(3)}" />

            <!-- Volumetric LED Headlight Beam & Anamorphic Glint -->
            <g opacity="${(headlightBoost * 0.85).toFixed(3)}">
              <polygon points="${(carCenterX + 325 * carDisplayScale).toFixed(1)},${(carTopY + 210).toFixed(1)} ${(carCenterX + 940).toFixed(1)},${(carTopY + 135).toFixed(1)} ${(carCenterX + 940).toFixed(1)},${(carTopY + 335).toFixed(1)} ${(carCenterX + 325 * carDisplayScale).toFixed(1)},${(carTopY + 245).toFixed(1)}" fill="url(#headlightCone)" />
              <ellipse cx="${(carCenterX + 336 * carDisplayScale).toFixed(1)}" cy="${(carTopY + 224).toFixed(1)}" rx="125" ry="7" fill="url(#anamorphicFlash)" opacity="0.85" />
              <circle cx="${(carCenterX + 336 * carDisplayScale).toFixed(1)}" cy="${(carTopY + 224).toFixed(1)}" r="26" fill="url(#sparkGlow)" opacity="0.7" />
            </g>

            <!-- High-speed exit taillight light ribbons -->
            ${
              exitTrailOp > 0.02
                ? `<g opacity="${exitTrailOp.toFixed(3)}">
                    <rect x="${(carCenterX - 960).toFixed(1)}" y="${(carTopY + 186).toFixed(1)}" width="640" height="7" fill="url(#orangeStreak)" />
                    <rect x="${(carCenterX - 880).toFixed(1)}" y="${(carTopY + 206).toFixed(1)}" width="560" height="4" fill="url(#anamorphicFlash)" />
                  </g>`
                : ''
            }

            <!-- Motion-blur trailing ghost plates during travel -->
            ${carGhosts}

            <!-- Hero realistic pearl-white sports coupe plate -->
            <g transform="translate(${carCenterX.toFixed(1)}, ${(carTopY + carH / 2).toFixed(1)}) scale(${carDisplayScale.toFixed(4)}) translate(${(-carW / 2).toFixed(1)}, ${(-carH / 2).toFixed(1)})" opacity="${carOpacity.toFixed(3)}">
              <image href="${carDataUri}" x="0" y="0" width="${carW}" height="${carH}" preserveAspectRatio="xMidYMid meet" />
            </g>
          </g>`
        : ''
    }

    <!-- BEAT 3: Anamorphic Orange-White Light Flash on GUNA Reveal -->
    ${
      flashIntensity > 0.01
        ? `<g opacity="${flashIntensity.toFixed(3)}">
            <ellipse cx="${STAGE_CX}" cy="${LOGO_Y + 165}" rx="${(520 + 480 * flashIntensity).toFixed(1)}" ry="14" fill="url(#anamorphicFlash)" />
            <ellipse cx="${STAGE_CX}" cy="${LOGO_Y + 165}" rx="280" ry="76" fill="url(#sparkGlow)" opacity="0.65" />
          </g>`
        : ''
    }
  </g>

  <!-- Brand Architectural Frame Accents matching the attached GUNA logo (fixed screen space) -->
  <rect x="0" y="0" width="590" height="10" fill="#E8761A" />
  <rect x="1330" y="0" width="590" height="10" fill="#E8761A" />
  <polygon points="0,840 0,1080 240,1080" fill="#E8761A" opacity="0.92" />
  <polygon points="0,822 0,840 240,1080 258,1080" fill="#FF9F45" opacity="0.35" />
</svg>`;
}

async function main() {
  console.log('1/3 Preparing feathered studio sports car sprite...');
  const carDataUri = prepareCarSprite();
  fs.mkdirSync(path.dirname(OUTPUT_MP4_PATH), { recursive: true });
  fs.mkdirSync(PREVIEW_DIR, { recursive: true });

  console.log(`2/3 Rendering ${TOTAL_FRAMES} frames (${WIDTH}x${HEIGHT} @ ${FPS}fps) directly into FFmpeg H.264...`);

  const ffmpeg = spawn(
    'ffmpeg',
    [
      '-y',
      '-f', 'image2pipe',
      '-vcodec', 'png',
      '-framerate', String(FPS),
      '-i', '-',
      '-c:v', 'libx264',
      '-preset', 'medium',
      '-crf', '18',
      '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart',
      '-r', String(FPS),
      OUTPUT_MP4_PATH,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );

  const fontFiles = [
    '/usr/share/fonts/truetype/noto/NotoSansDisplay-Bold.ttf',
    '/usr/share/fonts/truetype/noto/NotoSansDisplay-Italic.ttf',
    '/usr/share/fonts/truetype/noto/NotoSansDisplay-BoldItalic.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Italic.ttf',
  ].filter((f) => fs.existsSync(f));

  const previewFrames = new Set([36, 90, 145, 202, 224]); // 1.2s, 3.0s, 4.83s, 6.73s, 7.46s
  const startTime = Date.now();

  for (let i = 0; i < TOTAL_FRAMES; i += 1) {
    const svg = buildFrameSvg(i, carDataUri);
    const resvg = new Resvg(svg, {
      fitTo: { mode: 'width', value: WIDTH },
      font: {
        fontFiles,
        loadSystemFonts: false,
      },
    });
    const pngData = resvg.render().asPng();

    if (previewFrames.has(i)) {
      fs.writeFileSync(path.join(PREVIEW_DIR, `frame_${String(i).padStart(3, '0')}.png`), pngData);
    }

    const ok = ffmpeg.stdin.write(pngData);
    if (!ok) {
      await new Promise((resolve) => ffmpeg.stdin.once('drain', resolve));
    }

    if ((i + 1) % 60 === 0) {
      console.log(`  Rendered ${i + 1}/${TOTAL_FRAMES} frames (${((Date.now() - startTime) / 1000).toFixed(1)}s)`);
    }
  }

  ffmpeg.stdin.end();

  await new Promise((resolve, reject) => {
    ffmpeg.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}`));
    });
    ffmpeg.on('error', reject);
  });

  const stat = fs.statSync(OUTPUT_MP4_PATH);
  console.log(
    `3/3 Done! Generated ${OUTPUT_MP4_PATH} (${(stat.size / (1024 * 1024)).toFixed(2)} MB) in ${((Date.now() - startTime) / 1000).toFixed(1)}s`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
