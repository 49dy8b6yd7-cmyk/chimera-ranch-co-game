import React from 'react';
import type { CropGrowthStage } from '../types/ranch';

interface MandrakeRootProps {
  cx: number;
  cy: number;
  stage: CropGrowthStage;
}

export const MandrakeRoot: React.FC<MandrakeRootProps> = ({ cx, cy, stage }) => {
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
        fill="#533020"
        stroke="#271D19"
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {stage === 1 && (
        <g className="sprout-sway">
          {/* Small root tap nub peeking from soil */}
          <path
            d="M -4 2 C -5 -5 -2 -9 0 -9 C 2 -9 5 -5 4 2 Z"
            fill="#C79E70"
            stroke="#271D19"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Tiny serrated sprout leaves */}
          <path
            d="M 0 -8 C -7 -16 -14 -13 -11 -7 C -9 -4 -3 -5 0 -8 Z"
            fill="#6EB85A"
            stroke="#271D19"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path
            d="M 0 -8 C 7 -16 14 -13 11 -7 C 9 -4 3 -5 0 -8 Z"
            fill="#5AA249"
            stroke="#271D19"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <circle cx="0" cy="-10" r="2.6" fill="#A5E07A" stroke="#271D19" strokeWidth="1.6" />
        </g>
      )}

      {stage === 2 && (
        <g className="sprout-sway">
          {/* Swelling earthen root crown */}
          <path
            d="M -9 3 C -11 -7 -6 -16 0 -17 C 6 -16 11 -7 9 3 C 4 6 -4 6 -9 3 Z"
            fill="#C99E6F"
            stroke="#271D19"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          {/* Root ridge markings */}
          <path
            d="M -4 -8 Q 0 -6 4 -8 M -3 -2 Q 0 0 3 -2"
            fill="none"
            stroke="#8C633B"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {/* Leafy rosette */}
          <path
            d="M -2 -16 C -11 -26 -21 -21 -16 -13 C -13 -9 -6 -11 -2 -16 Z"
            fill="#70BE5C"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M 2 -16 C 11 -26 21 -21 16 -13 C 13 -9 6 -11 2 -16 Z"
            fill="#5BA74A"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M 0 -16 C -4 -28 4 -30 0 -16 Z"
            fill="#8ED673"
            stroke="#271D19"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Central leafy crest */}
          <path
            d="M 0 -15 C -5 -26 0 -32 0 -32 C 0 -32 5 -26 0 -15 Z"
            fill="#95E07B"
            stroke="#271D19"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </g>
      )}

      {stage === 3 && (
        <g className="sprout-sway">
          {/* Subtle earthy vitality aura */}
          <circle cx="0" cy="-22" r="20" fill="#A9E57B" opacity="0.2" />

          {/* Lower broad root-collar leaves */}
          <path
            d="M -6 -10 C -19 -18 -27 -8 -21 -1 C -17 3 -9 0 -6 -10 Z"
            fill="#4F9742"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M 6 -10 C 19 -18 27 -8 21 -1 C 17 3 9 0 6 -10 Z"
            fill="#448539"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />

          {/* Stout Mandrake bulb emerging above soil */}
          <path
            d="M -12 2 C -15 -10 -9 -22 0 -23 C 9 -22 15 -10 12 2 C 8 6 -8 6 -12 2 Z"
            fill="#D4AA7B"
            stroke="#271D19"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Warm belly highlight & root creases */}
          <ellipse cx="0" cy="-7" rx="7" ry="6" fill="#E8C69B" opacity="0.7" />
          <path
            d="M -6 -13 Q 0 -10 6 -13 M -5 -4 Q 0 -1 5 -4"
            fill="none"
            stroke="#8D643C"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          {/* Tiny trembling root-nub "ears" */}
          <circle cx="-12" cy="-9" r="3.2" fill="#C49668" stroke="#271D19" strokeWidth="2" />
          <circle cx="12" cy="-9" r="3.2" fill="#B5865A" stroke="#271D19" strokeWidth="2" />

          {/* Lush top foliage crown */}
          <path
            d="M -2 -22 C -13 -35 -25 -29 -19 -20 C -14 -15 -6 -17 -2 -22 Z"
            fill="#78CA63"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M 2 -22 C 13 -35 25 -29 19 -20 C 14 -15 6 -17 2 -22 Z"
            fill="#62B250"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M 0 -22 C -6 -37 0 -45 0 -45 C 0 -45 6 -37 0 -22 Z"
            fill="#9BE47E"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />

          {/* Glowing lime-gold earth-sigil blossom at crown */}
          <circle
            cx="0"
            cy="-31"
            r="4.5"
            fill="#FFE173"
            stroke="#271D19"
            strokeWidth="2"
          />
          <circle cx="-1.2" cy="-32.2" r="1.4" fill="#FFFFFF" />
        </g>
      )}
    </g>
  );
};
