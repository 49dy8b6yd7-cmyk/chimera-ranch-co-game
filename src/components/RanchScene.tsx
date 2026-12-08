import React from 'react';
import type { RanchPlot } from '../types/ranch';
import { getCropDefinition } from '../data/crops';
import { getCreatureSpeciesDefinition } from '../data/creatures';
import { CropVisual } from './CropVisual';
import { CreatureVisual } from './CreatureVisual';

interface RanchSceneProps {
  plots: RanchPlot[];
  selectedPlotId: string | null;
  revealingPlotIds: ReadonlySet<string>;
  onSelectPlot: (plotId: string) => void;
  onClearSelection: () => void;
}

const ORIGIN_X = 340;
const ORIGIN_Y = 252;
const STEP_X = 88;
const STEP_Y = 44;

const PLOT_HALF_W = 74;
const PLOT_HALF_H = 37;
const INNER_HALF_W = 63;
const INNER_HALF_H = 31.5;
const BED_DEPTH = 9;

function isoPlotCenter(col: number, row: number): { x: number; y: number } {
  return {
    x: ORIGIN_X + (col - row) * STEP_X,
    y: ORIGIN_Y + (col + row) * STEP_Y,
  };
}

function diamondPoints(cx: number, cy: number, hw: number, hh: number): string {
  return `${cx},${cy - hh} ${cx + hw},${cy} ${cx},${cy + hh} ${cx - hw},${cy}`;
}

function getPlotAccessibleSummary(plot: RanchPlot): string {
  if (plot.status === 'empty') {
    return 'empty untouched soil';
  }
  if (plot.status === 'prepared') {
    return 'prepared soil ready to plant';
  }
  if (plot.status === 'emerged' && plot.creature) {
    return `${plot.creature.name}, newly emerged, not yet collected`;
  }
  if (plot.crop) {
    const def = getCropDefinition(plot.crop.cropId);
    const stageMeta = def.stages[plot.crop.stage - 1];
    const stageLabel =
      plot.crop.stage === 1
        ? `newly planted ${stageMeta.label.toLowerCase()}, stage 1 of 3`
        : plot.crop.stage === 2
        ? `developing ${stageMeta.label.toLowerCase()}, stage 2 of 3`
        : `mature ${stageMeta.label.toLowerCase()} ready to harvest, stage 3 of 3`;
    return `${plot.crop.name}, ${stageLabel}`;
  }
  return plot.status;
}

export const RanchScene: React.FC<RanchSceneProps> = ({
  plots,
  selectedPlotId,
  revealingPlotIds,
  onSelectPlot,
  onClearSelection,
}) => {
  // Back-to-front isometric painter's order
  const orderedPlots = [...plots].sort((a, b) => a.col + a.row - (b.col + b.row));

  const handlePlotKeyDown = (
    event: React.KeyboardEvent<SVGGElement>,
    plotId: string
  ) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      onSelectPlot(plotId);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onClearSelection();
    }
  };

  return (
    <div
      className="relative flex-1 w-full h-full flex items-center justify-center overflow-hidden pt-40 pb-36 sm:pt-36 sm:pb-32 px-2"
      onClick={onClearSelection}
    >
      {/* Atmospheric sky-to-meadow backdrop filling any aspect ratio */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 35%, #496D5D 0%, #2D493D 52%, #1E3129 100%)',
        }}
      />

      <svg
        viewBox="0 0 680 580"
        preserveAspectRatio="xMidYMid meet"
        className="relative z-10 w-full h-full max-w-[1040px] max-h-full select-none"
        role="img"
        aria-label="Chimera Ranch isometric view with selectable farm plots"
      >
        <defs>
          <linearGradient id="skyWash" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3B5D4F" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#1E3129" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="turfTop" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#85C264" />
            <stop offset="55%" stopColor="#6EAD53" />
            <stop offset="100%" stopColor="#5D9945" />
          </linearGradient>

          <linearGradient id="emptySoilBase" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#A6886B" />
            <stop offset="100%" stopColor="#876A50" />
          </linearGradient>

          <linearGradient id="soilBase" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#754731" />
            <stop offset="100%" stopColor="#532F1F" />
          </linearGradient>

          <radialGradient id="lanternWarmth" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFE184" stopOpacity="0.85" />
            <stop offset="45%" stopColor="#F4B942" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#F4B942" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="mysticGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#7CECD2" stopOpacity="0.7" />
            <stop offset="50%" stopColor="#4BC3A8" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#4BC3A8" stopOpacity="0" />
          </radialGradient>

          <filter id="softShadow" x="-15%" y="-15%" width="130%" height="130%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>

        {/* Subtle twilight horizon hills & crescent moon */}
        <g pointerEvents="none" opacity="0.9">
          <rect x="0" y="0" width="680" height="320" fill="url(#skyWash)" />

          {/* Crescent Moon */}
          <g transform="translate(556, 76)">
            <circle cx="0" cy="0" r="28" fill="#FFF2C2" opacity="0.12" />
            <path
              d="M -6 -16 A 16 16 0 1 0 14 10 A 13 13 0 1 1 -6 -16 Z"
              fill="#F7E5A8"
              stroke="#2C221E"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </g>

          {/* Soft stylized twilight clouds */}
          <g fill="#B7D1C4" opacity="0.16">
            <rect x="64" y="64" width="92" height="18" rx="9" />
            <rect x="88" y="54" width="52" height="16" rx="8" />
            <rect x="440" y="102" width="76" height="14" rx="7" />
          </g>

          {/* Distant rolling hills */}
          <path
            d="M -20 270 Q 120 205 270 250 T 560 228 T 720 260 L 720 420 L -20 420 Z"
            fill="#274035"
            opacity="0.55"
          />
          <path
            d="M -20 305 Q 175 245 340 282 T 720 278 L 720 440 L -20 440 Z"
            fill="#21362D"
            opacity="0.7"
          />
        </g>

        {/* Floating/Terraced Ranch Island Drop Shadow */}
        <polygon
          points="340,210 618,348 340,492 62,348"
          fill="#101B16"
          opacity="0.45"
          filter="url(#softShadow)"
          pointerEvents="none"
        />

        {/* Isometric Ranch Plateau Base (Earth Cross-Section Strata) */}
        <g pointerEvents="none">
          <polygon
            points="80,295 340,425 340,473 80,343"
            fill="#694635"
            stroke="#271D19"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <polygon
            points="80,322 340,452 340,473 80,343"
            fill="#4D3226"
            stroke="#271D19"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />

          <polygon
            points="340,425 600,295 600,343 340,473"
            fill="#55372A"
            stroke="#271D19"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <polygon
            points="340,452 600,322 600,343 340,473"
            fill="#3C261D"
            stroke="#271D19"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />

          <ellipse cx="170" cy="364" rx="8" ry="4.5" fill="#8C7B6E" stroke="#271D19" strokeWidth="2" />
          <ellipse cx="268" cy="414" rx="10" ry="5" fill="#7D6C60" stroke="#271D19" strokeWidth="2" />
          <ellipse cx="445" cy="400" rx="9" ry="4.5" fill="#736358" stroke="#271D19" strokeWidth="2" />

          <polygon
            points="340,165 600,295 340,425 80,295"
            fill="url(#turfTop)"
            stroke="#271D19"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />

          <polygon
            points="340,180 572,296 340,412 108,296"
            fill="#76B759"
            opacity="0.45"
          />

          <path
            d="M 80 295 L 122 316 Q 134 328 148 329 L 195 352 Q 210 365 226 368 L 285 397 Q 302 411 316 413 L 340 425 L 340 434 L 80 304 Z"
            fill="#57913F"
            stroke="#271D19"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M 340 425 L 372 409 Q 388 408 402 394 L 460 365 Q 475 364 490 350 L 548 321 Q 564 320 576 307 L 600 295 L 600 304 L 340 434 Z"
            fill="#4B7E36"
            stroke="#271D19"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </g>

        {/* Back Split-Rail Ranch Fence */}
        <g pointerEvents="none" stroke="#271D19" strokeLinejoin="round" strokeLinecap="round">
          <line x1="142" y1="252" x2="340" y2="153" stroke="#9B6740" strokeWidth="6" />
          <line x1="142" y1="252" x2="340" y2="153" stroke="#271D19" strokeWidth="2" opacity="0.35" />
          <line x1="142" y1="238" x2="340" y2="139" stroke="#B37A4E" strokeWidth="6" />

          <line x1="340" y1="153" x2="538" y2="252" stroke="#8C5B38" strokeWidth="6" />
          <line x1="340" y1="139" x2="538" y2="238" stroke="#A36B44" strokeWidth="6" />

          {[
            { x: 142, y: 268 },
            { x: 208, y: 235 },
            { x: 274, y: 202 },
            { x: 340, y: 169 },
            { x: 406, y: 202 },
            { x: 472, y: 235 },
            { x: 538, y: 268 },
          ].map((post, idx) => (
            <g key={idx}>
              <ellipse cx={post.x} cy={post.y + 2} rx="7" ry="3.5" fill="#3D6B2E" stroke="none" opacity="0.5" />
              <rect
                x={post.x - 4.5}
                y={post.y - 34}
                width="9"
                height="36"
                rx="2.5"
                fill="#A86E44"
                stroke="#271D19"
                strokeWidth="2.5"
              />
              <rect
                x={post.x - 4.5}
                y={post.y - 34}
                width="9"
                height="6"
                rx="2"
                fill="#C4895C"
                stroke="#271D19"
                strokeWidth="2"
              />
            </g>
          ))}
        </g>

        {/* North Lantern Post */}
        <g pointerEvents="none" transform="translate(340, 178)">
          <circle cx="0" cy="-42" r="40" fill="url(#lanternWarmth)" className="lantern-halo" />
          <rect x="-4" y="-44" width="8" height="44" rx="2" fill="#463E3A" stroke="#271D19" strokeWidth="2.5" />
          <path d="M 0 -42 L 16 -42 L 16 -34" fill="none" stroke="#463E3A" strokeWidth="4" strokeLinecap="round" />
          <rect x="10" y="-34" width="12" height="15" rx="3" fill="#FFE07D" stroke="#271D19" strokeWidth="2.5" />
          <path d="M 8 -34 L 16 -40 L 24 -34 Z" fill="#38312E" stroke="#271D19" strokeWidth="2" />
        </g>

        {/* Decorative Wildflowers, Grass Tufts & Stepping Stones */}
        <g pointerEvents="none">
          {[
            { x: 162, y: 298 },
            { x: 486, y: 256 },
            { x: 526, y: 296 },
            { x: 222, y: 356 },
            { x: 454, y: 352 },
          ].map((tuft, idx) => (
            <path
              key={idx}
              d={`M ${tuft.x - 5} ${tuft.y} L ${tuft.x - 7} ${tuft.y - 7} M ${tuft.x} ${tuft.y} L ${tuft.x} ${tuft.y - 9} M ${tuft.x + 5} ${tuft.y} L ${tuft.x + 8} ${tuft.y - 6}`}
              stroke="#477D34"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          ))}

          <circle cx="182" cy="272" r="3.2" fill="#FAF0B8" stroke="#271D19" strokeWidth="1.2" />
          <circle cx="192" cy="279" r="2.6" fill="#F29B7E" stroke="#271D19" strokeWidth="1.2" />
          <circle cx="508" cy="284" r="3.2" fill="#9AE4CF" stroke="#271D19" strokeWidth="1.2" />
          <circle cx="496" cy="292" r="2.6" fill="#FAF0B8" stroke="#271D19" strokeWidth="1.2" />

          <ellipse cx="426" cy="376" rx="16" ry="8" fill="#A6A89E" stroke="#271D19" strokeWidth="2.2" />
          <ellipse cx="464" cy="356" rx="13" ry="6.5" fill="#96998E" stroke="#271D19" strokeWidth="2.2" />
          <ellipse cx="500" cy="338" rx="11" ry="5.5" fill="#A6A89E" stroke="#271D19" strokeWidth="2.2" />
        </g>

        {/* Selectable Isometric Farm Plots (2x2 Patch) */}
        <g>
          {orderedPlots.map((plot) => {
            const { x: cx, y: cy } = isoPlotCenter(plot.col, plot.row);
            const isSelected = plot.id === selectedPlotId;
            const isWorkedSoil = plot.status !== 'empty';
            const isMatureCrop = plot.crop?.stage === 3;
            const isEmerged = plot.status === 'emerged' && plot.creature !== null;
            const isRevealing = revealingPlotIds.has(plot.id);

            return (
              <g key={plot.id}>
                {/* Plot Ground Shadow */}
                <polygon
                  points={diamondPoints(cx, cy + BED_DEPTH + 2, PLOT_HALF_W + 2, PLOT_HALF_H + 1)}
                  fill="#2C5222"
                  opacity={isSelected ? 0.55 : 0.35}
                  pointerEvents="none"
                />

                {/* Interactive Plot Group */}
                <g
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={`${plot.label}, ${getPlotAccessibleSummary(plot)}, ${
                    isSelected ? 'selected' : 'tap to select'
                  }`}
                  className={`plot-group ${isSelected ? 'plot-group--selected' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectPlot(plot.id);
                  }}
                  onKeyDown={(e) => handlePlotKeyDown(e, plot.id)}
                >
                  {/* Generous invisible touch/tap target around plot */}
                  <polygon
                    points={diamondPoints(cx, cy + 3, PLOT_HALF_W + 8, PLOT_HALF_H + 6)}
                    fill="transparent"
                  />

                  {/* Selection Outer Glow Halo */}
                  {isSelected && (
                    <polygon
                      points={diamondPoints(cx, cy, PLOT_HALF_W + 5, PLOT_HALF_H + 2.5)}
                      fill="none"
                      stroke="#FFE58F"
                      strokeWidth="9"
                      strokeLinejoin="round"
                      opacity="0.45"
                      pointerEvents="none"
                    />
                  )}

                  {/* Raised Cedar Frame Left Wall */}
                  <polygon
                    points={`${cx - PLOT_HALF_W},${cy} ${cx},${cy + PLOT_HALF_H} ${cx},${cy + PLOT_HALF_H + BED_DEPTH} ${cx - PLOT_HALF_W},${cy + BED_DEPTH}`}
                    fill={isWorkedSoil ? '#B3784C' : '#9C7E63'}
                    stroke="#271D19"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />

                  {/* Raised Cedar Frame Right Wall */}
                  <polygon
                    points={`${cx},${cy + PLOT_HALF_H} ${cx + PLOT_HALF_W},${cy} ${cx + PLOT_HALF_W},${cy + BED_DEPTH} ${cx},${cy + PLOT_HALF_H + BED_DEPTH}`}
                    fill={isWorkedSoil ? '#8E5933' : '#7C624C'}
                    stroke="#271D19"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />

                  {/* Raised Cedar Frame Top Rim */}
                  <polygon
                    points={diamondPoints(cx, cy, PLOT_HALF_W, PLOT_HALF_H)}
                    fill={isWorkedSoil ? '#C98E5E' : '#B59679'}
                    stroke={isSelected ? '#FFD15C' : '#271D19'}
                    strokeWidth={isSelected ? 4 : 2.8}
                    strokeLinejoin="round"
                  />

                  {/* Soil Bed Surface */}
                  <polygon
                    points={diamondPoints(cx, cy, INNER_HALF_W, INNER_HALF_H)}
                    fill={isWorkedSoil ? 'url(#soilBase)' : 'url(#emptySoilBase)'}
                    stroke="#271D19"
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                  />

                  {isWorkedSoil ? (
                    <>
                      <g
                        stroke="#422416"
                        strokeWidth="3.4"
                        strokeLinecap="round"
                        pointerEvents="none"
                      >
                        <line x1={cx - 34} y1={cy - 6} x2={cx + 6} y2={cy - 26} />
                        <line x1={cx - 22} y1={cy + 3} x2={cx + 22} y2={cy - 19} />
                        <line x1={cx - 10} y1={cy + 12} x2={cx + 34} y2={cy - 10} />
                        <line x1={cx + 2} y1={cy + 21} x2={cx + 42} y2={cy + 1} />
                      </g>

                      <g
                        stroke="#945F44"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        opacity="0.78"
                        pointerEvents="none"
                      >
                        <line x1={cx - 30} y1={cy - 8} x2={cx + 4} y2={cy - 25} />
                        <line x1={cx - 18} y1={cy + 1} x2={cx + 20} y2={cy - 18} />
                        <line x1={cx - 6} y1={cy + 10} x2={cx + 32} y2={cy - 9} />
                      </g>

                      <circle cx={cx - 20} cy={cy - 5} r="1.9" fill="#9E765F" pointerEvents="none" />
                      <circle cx={cx + 22} cy={cy + 5} r="2" fill="#7DE8CE" opacity="0.88" pointerEvents="none" />
                      <circle cx={cx - 4} cy={cy + 14} r="1.6" fill="#FFE082" opacity="0.72" pointerEvents="none" />
                    </>
                  ) : (
                    <g pointerEvents="none">
                      <ellipse cx={cx - 20} cy={cy - 4} rx="4" ry="2.2" fill="#7D634C" opacity="0.65" />
                      <ellipse cx={cx + 16} cy={cy + 6} rx="3.4" ry="1.9" fill="#BA9E82" opacity="0.75" />
                      <ellipse cx={cx + 4} cy={cy - 11} rx="2.8" ry="1.5" fill="#7D634C" opacity="0.6" />
                      <path
                        d={`M ${cx - 8} ${cy + 5} L ${cx - 10} ${cy - 1} M ${cx - 8} ${cy + 5} L ${cx - 5} ${cy}`}
                        stroke="#6B9E52"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                      <path
                        d={`M ${cx + 20} ${cy - 4} L ${cx + 18} ${cy - 9} M ${cx + 20} ${cy - 4} L ${cx + 23} ${cy - 8}`}
                        stroke="#6B9E52"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                    </g>
                  )}

                  {/* Warm Selection Sheen Overlay */}
                  {isSelected && (
                    <polygon
                      points={diamondPoints(cx, cy, INNER_HALF_W, INNER_HALF_H)}
                      fill="#FFE28A"
                      opacity="0.16"
                      pointerEvents="none"
                    />
                  )}

                  {/* Crop -> Creature Emergence Visual Transition */}
                  {isRevealing && plot.creature && (
                    <g className="sprout-revealing" pointerEvents="none">
                      <CropVisual
                        cropId={
                          getCreatureSpeciesDefinition(plot.creature.creatureId)
                            .sourceCropId
                        }
                        cx={cx}
                        cy={cy - 2}
                        stage={3}
                      />
                    </g>
                  )}

                  {!isEmerged && plot.crop && (
                    <>
                      <CropVisual
                        cropId={plot.crop.cropId}
                        cx={cx}
                        cy={cy - 2}
                        stage={plot.crop.stage}
                      />
                      {isMatureCrop && (
                        <g
                          transform={`translate(${cx + 34}, ${cy - 22})`}
                          pointerEvents="none"
                        >
                          <path
                            d="M 0 -7 L 2 -2 L 7 0 L 2 2 L 0 7 L -2 2 L -7 0 L -2 -2 Z"
                            fill="#FFE27A"
                            stroke="#271D19"
                            strokeWidth="1.6"
                            strokeLinejoin="round"
                          />
                        </g>
                      )}
                    </>
                  )}

                  {isEmerged && plot.creature && (
                    <CreatureVisual
                      creatureId={plot.creature.creatureId}
                      cx={cx}
                      cy={cy - 2}
                      isRevealing={isRevealing}
                    />
                  )}

                  {/* Plot Number Marker Badge on Front Corner */}
                  <g transform={`translate(${cx}, ${cy + PLOT_HALF_H - 1})`} pointerEvents="none">
                    <rect
                      x="-13"
                      y="-8"
                      width="26"
                      height="16"
                      rx="5"
                      fill={
                        isSelected
                          ? '#FFD15C'
                          : isEmerged || isMatureCrop
                          ? '#7CECD2'
                          : isWorkedSoil
                          ? '#FAF6EE'
                          : '#E8DFCE'
                      }
                      stroke="#271D19"
                      strokeWidth="2"
                    />
                    <text
                      x="0"
                      y="3.5"
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="800"
                      fill="#271D19"
                    >
                      {plot.code}
                    </text>
                  </g>

                  {/* Animated Selection Corner Brackets */}
                  {isSelected && (
                    <g
                      className="selection-brackets"
                      fill="none"
                      stroke="#FFF2B8"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      pointerEvents="none"
                    >
                      <path
                        d={`M ${cx - 14} ${cy - PLOT_HALF_H + 1} L ${cx} ${cy - PLOT_HALF_H - 6} L ${cx + 14} ${cy - PLOT_HALF_H + 1}`}
                      />
                      <path
                        d={`M ${cx - 14} ${cy + PLOT_HALF_H + 4} L ${cx} ${cy + PLOT_HALF_H + 11} L ${cx + 14} ${cy + PLOT_HALF_H + 4}`}
                      />
                      <path
                        d={`M ${cx - PLOT_HALF_W + 4} ${cy - 7} L ${cx - PLOT_HALF_W - 8} ${cy} L ${cx - PLOT_HALF_W + 4} ${cy + 7}`}
                      />
                      <path
                        d={`M ${cx + PLOT_HALF_W - 4} ${cy - 7} L ${cx + PLOT_HALF_W + 8} ${cy} L ${cx + PLOT_HALF_W - 4} ${cy + 7}`}
                      />
                    </g>
                  )}
                </g>
              </g>
            );
          })}
        </g>

        {/* Foreground Mossy Boulder & West Lantern Post */}
        <g pointerEvents="none">
          <g transform="translate(154, 314)">
            <ellipse cx="0" cy="4" rx="16" ry="8" fill="#467A33" opacity="0.45" />
            <path
              d="M -14 2 Q -13 -12 0 -13 Q 14 -12 15 2 Q 8 7 -14 2 Z"
              fill="#8D948A"
              stroke="#271D19"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path
              d="M -8 -9 Q 0 -13 8 -8"
              fill="none"
              stroke="#6FB054"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </g>

          <g transform="translate(194, 344)">
            <circle cx="0" cy="-34" r="32" fill="url(#mysticGlow)" className="lantern-halo" />
            <rect x="-3.5" y="-34" width="7" height="34" rx="2" fill="#463E3A" stroke="#271D19" strokeWidth="2.2" />
            <rect x="-7" y="-44" width="14" height="12" rx="3" fill="#8BF3DA" stroke="#271D19" strokeWidth="2.2" />
            <path d="M -9 -44 L 0 -50 L 9 -44 Z" fill="#38312E" stroke="#271D19" strokeWidth="2" />
          </g>

          <circle cx="212" cy="236" r="2.6" fill="#A3F7E0" className="meadow-mote" />
          <circle
            cx="488"
            cy="244"
            r="2.4"
            fill="#FFE28A"
            className="meadow-mote"
            style={{ animationDelay: '1.2s' }}
          />
          <circle
            cx="360"
            cy="196"
            r="2.2"
            fill="#FFE28A"
            className="meadow-mote"
            style={{ animationDelay: '2.1s' }}
          />
        </g>
      </svg>
    </div>
  );
};
