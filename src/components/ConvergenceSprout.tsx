import React from 'react';
import type { CropGrowthStage } from '../types/ranch';

interface ConvergenceSproutProps {
  cx: number;
  cy: number;
  stage: CropGrowthStage;
}

export const ConvergenceSprout: React.FC<ConvergenceSproutProps> = ({ cx, cy, stage }) => {
  return (
    <g
      transform={`translate(${cx}, ${cy})`}
      pointerEvents="none"
      className="sprout-root"
    >
      {/* Grounded Soil Mound & Soft Shadow */}
      <ellipse cx="0" cy="4" rx={stage === 1 ? 11 : stage === 2 ? 15 : 19} ry={stage === 1 ? 5.5 : stage === 2 ? 7 : 8.5} fill="#381E12" opacity="0.45" />
      <path
        d={
          stage === 1
            ? 'M -10 4 Q 0 -3 10 4 Q 0 8 -10 4 Z'
            : stage === 2
            ? 'M -14 4 Q 0 -4 14 4 Q 0 9 -14 4 Z'
            : 'M -17 4 Q 0 -5 17 4 Q 0 10 -17 4 Z'
        }
        fill="#533020"
        stroke="#271D19"
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {stage === 1 && (
        <g className="sprout-sway">
          {/* Short twin stem */}
          <path
            d="M -2 2 Q -3 -8 0 -14 M 2 2 Q 3 -8 0 -14"
            fill="none"
            stroke="#271D19"
            strokeWidth="4.6"
            strokeLinecap="round"
          />
          <path
            d="M -2 2 Q -3 -8 0 -14 M 2 2 Q 3 -8 0 -14"
            fill="none"
            stroke="#64BA66"
            strokeWidth="2.4"
            strokeLinecap="round"
          />

          {/* Left baby leaf */}
          <path
            d="M 0 -13 C -7 -21 -16 -17 -13 -10 C -11 -6 -4 -8 0 -13 Z"
            fill="#8FE477"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Right baby leaf */}
          <path
            d="M 0 -13 C 7 -21 16 -17 13 -10 C 11 -6 4 -8 0 -13 Z"
            fill="#7AD465"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />

          {/* Tiny glowing convergence seed core */}
          <circle
            cx="0"
            cy="-14"
            r="3.6"
            fill="#74F2D7"
            stroke="#271D19"
            strokeWidth="1.8"
          />
          <circle cx="-0.8" cy="-15" r="1.1" fill="#FFFFFF" />
        </g>
      )}

      {stage === 2 && (
        <g className="sprout-sway">
          {/* Lower pair of broad leaves */}
          <path
            d="M -2 -4 C -13 -12 -24 -6 -20 2 C -17 7 -7 4 -2 -4 Z"
            fill="#62BA61"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M 2 -4 C 13 -12 24 -6 20 2 C 17 7 7 4 2 -4 Z"
            fill="#52A653"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />

          {/* Intertwined twin stems converging upward */}
          <path
            d="M -4 3 C -10 -10 -6 -20 0 -27"
            fill="none"
            stroke="#271D19"
            strokeWidth="5.4"
            strokeLinecap="round"
          />
          <path
            d="M 4 3 C 10 -10 6 -20 0 -27"
            fill="none"
            stroke="#271D19"
            strokeWidth="5.4"
            strokeLinecap="round"
          />
          <path
            d="M -4 3 C -10 -10 -6 -20 0 -27"
            fill="none"
            stroke="#73D16F"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M 4 3 C 10 -10 6 -20 0 -27"
            fill="none"
            stroke="#5DB85D"
            strokeWidth="2.8"
            strokeLinecap="round"
          />

          {/* Upper sprouting leaves */}
          <path
            d="M -1 -20 C -9 -28 -18 -25 -15 -18 C -12 -14 -5 -16 -1 -20 Z"
            fill="#95E87E"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M 1 -20 C 9 -28 18 -25 15 -18 C 12 -14 5 -16 1 -20 Z"
            fill="#82DA6D"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />

          {/* Closed glowing crystal bud at convergence point */}
          <path
            d="M 0 -37 C 6 -31 6 -24 0 -22 C -6 -24 -6 -31 0 -37 Z"
            fill="#6DF0D5"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="0" cy="-28" r="2.2" fill="#FFE68C" />
        </g>
      )}

      {stage === 3 && (
        <g className="sprout-sway">
          {/* Soft supernatural aura behind mature crown */}
          <circle cx="0" cy="-38" r="21" fill="#7BF5DC" opacity="0.24" />

          {/* Lush base leaves */}
          <path
            d="M -3 0 C -17 -10 -29 -2 -24 7 C -20 13 -9 9 -3 0 Z"
            fill="#4E9E53"
            stroke="#271D19"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path
            d="M 3 0 C 17 -10 29 -2 24 7 C 20 13 9 9 3 0 Z"
            fill="#458F4B"
            stroke="#271D19"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />

          {/* Mid fanning leaves */}
          <path
            d="M -3 -15 C -16 -24 -26 -17 -21 -9 C -17 -4 -8 -7 -3 -15 Z"
            fill="#7CE073"
            stroke="#271D19"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path
            d="M 3 -15 C 16 -24 26 -17 21 -9 C 17 -4 8 -7 3 -15 Z"
            fill="#69CC63"
            stroke="#271D19"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />

          {/* Twin braided stalks converging at crown */}
          <path
            d="M -5 3 C -13 -12 -9 -26 0 -34"
            fill="none"
            stroke="#271D19"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path
            d="M 5 3 C 13 -12 9 -26 0 -34"
            fill="none"
            stroke="#271D19"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path
            d="M -5 3 C -13 -12 -9 -26 0 -34"
            fill="none"
            stroke="#7AD975"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M 5 3 C 13 -12 9 -26 0 -34"
            fill="none"
            stroke="#5BB95C"
            strokeWidth="3.2"
            strokeLinecap="round"
          />

          {/* Golden-Amber Star Petals */}
          <path
            d="M 0 -53 L 5 -42 L 16 -38 L 5 -33 L 0 -23 L -5 -33 L -16 -38 L -5 -42 Z"
            fill="#FFD15C"
            stroke="#271D19"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />

          {/* Central Aquamarine Convergence Orb */}
          <circle
            cx="0"
            cy="-38"
            r="7.2"
            fill="#66F2D6"
            stroke="#271D19"
            strokeWidth="2.3"
          />
          <circle cx="-2.2" cy="-40.2" r="2.1" fill="#FFFFFF" opacity="0.95" />

          {/* Tiny floating spore glints */}
          <circle cx="-17" cy="-46" r="2" fill="#FFE694" stroke="#271D19" strokeWidth="1.2" />
          <circle cx="17" cy="-44" r="2.2" fill="#8CF7E0" stroke="#271D19" strokeWidth="1.2" />
        </g>
      )}
    </g>
  );
};
