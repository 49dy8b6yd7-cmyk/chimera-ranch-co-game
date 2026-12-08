import React from 'react';
import type { CropGrowthStage } from '../types/ranch';

interface CinderbudProps {
  cx: number;
  cy: number;
  stage: CropGrowthStage;
}

export const Cinderbud: React.FC<CinderbudProps> = ({ cx, cy, stage }) => {
  return (
    <g
      transform={`translate(${cx}, ${cy})`}
      pointerEvents="none"
      className="sprout-root"
    >
      {/* Grounded Soil Mound & Soft Shadow */}
      <ellipse
        cx="0"
        cy="4"
        rx={stage === 1 ? 11 : stage === 2 ? 15 : 19}
        ry={stage === 1 ? 5.5 : stage === 2 ? 7 : 8.5}
        fill="#381E12"
        opacity="0.45"
      />
      <path
        d={
          stage === 1
            ? 'M -10 4 Q 0 -3 10 4 Q 0 8 -10 4 Z'
            : stage === 2
            ? 'M -14 4 Q 0 -4 14 4 Q 0 9 -14 4 Z'
            : 'M -18 4 Q 0 -5 18 4 Q 0 10 -18 4 Z'
        }
        fill="#4A2B22"
        stroke="#271D19"
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {stage === 1 && (
        <g className="sprout-sway">
          {/* Compact ember-bark stem */}
          <path
            d="M 0 2 Q 0 -7 0 -13"
            fill="none"
            stroke="#271D19"
            strokeWidth="4.8"
            strokeLinecap="round"
          />
          <path
            d="M 0 2 Q 0 -7 0 -13"
            fill="none"
            stroke="#8B4837"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Small pointed ash-bronze leaves */}
          <path
            d="M 0 -9 L -10 -14 L -6 -6 Z"
            fill="#C75A41"
            stroke="#271D19"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M 0 -9 L 10 -14 L 6 -6 Z"
            fill="#B04B36"
            stroke="#271D19"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Glowing ash pip */}
          <circle cx="0" cy="-15" r="4" fill="#FF984F" stroke="#271D19" strokeWidth="1.9" />
          <circle cx="-1" cy="-16" r="1.4" fill="#FFF3B0" />
        </g>
      )}

      {stage === 2 && (
        <g className="sprout-sway">
          {/* Jagged lower ember leaves */}
          <path
            d="M -2 -2 C -12 -9 -22 -4 -17 3 C -13 6 -6 3 -2 -2 Z"
            fill="#9E4234"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M 2 -2 C 12 -9 22 -4 17 3 C 13 6 6 3 2 -2 Z"
            fill="#87352A"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />

          {/* Sturdy glow stem */}
          <path
            d="M 0 3 C -2 -10 2 -20 0 -28"
            fill="none"
            stroke="#271D19"
            strokeWidth="5.6"
            strokeLinecap="round"
          />
          <path
            d="M 0 3 C -2 -10 2 -20 0 -28"
            fill="none"
            stroke="#D96643"
            strokeWidth="3"
            strokeLinecap="round"
          />

          {/* Swelling closed ember calyx */}
          <path
            d="M 0 -38 C 8 -31 8 -22 0 -20 C -8 -22 -8 -31 0 -38 Z"
            fill="#F07346"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M 0 -34 C 3.8 -29 3.8 -24 0 -22 C -3.8 -24 -3.8 -29 0 -34 Z"
            fill="#FFD15C"
          />
        </g>
      )}

      {stage === 3 && (
        <g className="sprout-sway">
          {/* Warm ember bloom aura */}
          <circle cx="0" cy="-35" r="21" fill="#FF9E5E" opacity="0.26" />

          {/* Dark bronze base leaves */}
          <path
            d="M -3 0 C -16 -9 -27 -2 -22 6 C -17 11 -8 7 -3 0 Z"
            fill="#8A372B"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M 3 0 C 16 -9 27 -2 22 6 C 17 11 8 7 3 0 Z"
            fill="#752C22"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />

          {/* Central stem */}
          <path
            d="M 0 3 C -3 -12 3 -22 0 -32"
            fill="none"
            stroke="#271D19"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path
            d="M 0 3 C -3 -12 3 -22 0 -32"
            fill="none"
            stroke="#DE6A45"
            strokeWidth="3.2"
            strokeLinecap="round"
          />

          {/* Unfurled Flame-Coral Petals */}
          <path
            d="M 0 -32 C -14 -30 -20 -42 -11 -47 C -6 -43 -2 -37 0 -32 Z"
            fill="#EE6D46"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M 0 -32 C 14 -30 20 -42 11 -47 C 6 -43 2 -37 0 -32 Z"
            fill="#DF5D38"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M 0 -53 C 7 -45 8 -34 0 -29 C -8 -34 -7 -45 0 -53 Z"
            fill="#FF8B4B"
            stroke="#271D19"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />

          {/* Bright Ember Core */}
          <circle
            cx="0"
            cy="-38"
            r="6.2"
            fill="#FFD55A"
            stroke="#271D19"
            strokeWidth="2.1"
          />
          <circle cx="-1.6" cy="-39.5" r="2" fill="#FFF9D6" />

          {/* Tiny ember sparks */}
          <circle cx="-15" cy="-49" r="2" fill="#FFD15C" stroke="#271D19" strokeWidth="1.2" />
          <circle cx="15" cy="-48" r="2.2" fill="#FF8C5A" stroke="#271D19" strokeWidth="1.2" />
        </g>
      )}
    </g>
  );
};
