import React from 'react';
import type { CropGrowthStage } from '../types/ranch';

interface HearthgrainProps {
  cx: number;
  cy: number;
  stage: CropGrowthStage;
}

export const Hearthgrain: React.FC<HearthgrainProps> = ({ cx, cy, stage }) => {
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
          {/* Warm triple grain shoots */}
          <path
            d="M -4 2 Q -7 -8 -5 -15 M 0 2 Q 0 -10 0 -18 M 4 2 Q 7 -8 5 -15"
            fill="none"
            stroke="#271D19"
            strokeWidth="4.4"
            strokeLinecap="round"
          />
          <path
            d="M -4 2 Q -7 -8 -5 -15 M 0 2 Q 0 -10 0 -18 M 4 2 Q 7 -8 5 -15"
            fill="none"
            stroke="#E8B84B"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="-5" cy="-15" r="2.2" fill="#FFE082" stroke="#271D19" strokeWidth="1.5" />
          <circle cx="0" cy="-18" r="2.5" fill="#FFE082" stroke="#271D19" strokeWidth="1.5" />
          <circle cx="5" cy="-15" r="2.2" fill="#FFE082" stroke="#271D19" strokeWidth="1.5" />
        </g>
      )}

      {stage === 2 && (
        <g className="sprout-sway">
          {/* Sweeping warm blades */}
          <path
            d="M -2 0 C -13 -8 -21 -2 -16 4 C -11 7 -5 4 -2 0 Z"
            fill="#D89E38"
            stroke="#271D19"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path
            d="M 2 0 C 13 -8 21 -2 16 4 C 11 7 5 4 2 0 Z"
            fill="#C78C2D"
            stroke="#271D19"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />

          {/* Three rising amber stalks */}
          <path
            d="M -5 2 Q -10 -14 -8 -28 M 0 2 Q 0 -16 0 -32 M 5 2 Q 10 -14 8 -28"
            fill="none"
            stroke="#271D19"
            strokeWidth="4.8"
            strokeLinecap="round"
          />
          <path
            d="M -5 2 Q -10 -14 -8 -28 M 0 2 Q 0 -16 0 -32 M 5 2 Q 10 -14 8 -28"
            fill="none"
            stroke="#E8B74A"
            strokeWidth="2.4"
            strokeLinecap="round"
          />

          {/* Forming grain heads */}
          <ellipse cx="-8" cy="-27" rx="3.4" ry="6.2" fill="#F2C85B" stroke="#271D19" strokeWidth="2" />
          <ellipse cx="0" cy="-31" rx="3.8" ry="7" fill="#FAD46B" stroke="#271D19" strokeWidth="2" />
          <ellipse cx="8" cy="-27" rx="3.4" ry="6.2" fill="#E6B64A" stroke="#271D19" strokeWidth="2" />
        </g>
      )}

      {stage === 3 && (
        <g className="sprout-sway">
          {/* Warm hearth lantern aura */}
          <circle cx="0" cy="-31" r="21" fill="#FFD977" opacity="0.25" />

          {/* Golden sheaf collar */}
          <path
            d="M -3 1 C -15 -7 -25 0 -19 7 C -14 11 -6 7 -3 1 Z"
            fill="#CF9231"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M 3 1 C 15 -7 25 0 19 7 C 14 11 6 7 3 1 Z"
            fill="#B87E25"
            stroke="#271D19"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />

          {/* Bundled golden stalks */}
          <path
            d="M -6 2 Q -14 -18 -12 -35 M 0 2 Q 0 -20 0 -41 M 6 2 Q 14 -18 12 -35"
            fill="none"
            stroke="#271D19"
            strokeWidth="5.2"
            strokeLinecap="round"
          />
          <path
            d="M -6 2 Q -14 -18 -12 -35 M 0 2 Q 0 -20 0 -41 M 6 2 Q 14 -18 12 -35"
            fill="none"
            stroke="#F2C656"
            strokeWidth="2.6"
            strokeLinecap="round"
          />

          {/* Warm terracotta tie ribbon at bundle waist */}
          <rect
            x="-7.5"
            y="-12"
            width="15"
            height="5"
            rx="2.5"
            fill="#E07A3F"
            stroke="#271D19"
            strokeWidth="2"
          />

          {/* Plump golden grain heads with lantern glow kernels */}
          <g transform="translate(-12, -35) rotate(-14)">
            <ellipse cx="0" cy="0" rx="4.5" ry="9" fill="#F8CF5C" stroke="#271D19" strokeWidth="2.1" />
            <line x1="-2.5" y1="-3" x2="2.5" y2="-1" stroke="#A86B1D" strokeWidth="1.4" />
            <line x1="-2.5" y1="2" x2="2.5" y2="4" stroke="#A86B1D" strokeWidth="1.4" />
          </g>
          <g transform="translate(12, -35) rotate(14)">
            <ellipse cx="0" cy="0" rx="4.5" ry="9" fill="#EBBF4B" stroke="#271D19" strokeWidth="2.1" />
            <line x1="-2.5" y1="-3" x2="2.5" y2="-1" stroke="#A86B1D" strokeWidth="1.4" />
            <line x1="-2.5" y1="2" x2="2.5" y2="4" stroke="#A86B1D" strokeWidth="1.4" />
          </g>
          <g transform="translate(0, -40)">
            <ellipse cx="0" cy="0" rx="5.2" ry="10.5" fill="#FFE073" stroke="#271D19" strokeWidth="2.2" />
            <circle cx="0" cy="-2" r="2.8" fill="#FFF7D6" />
          </g>

          {/* Subtle golden warm sparks */}
          <circle cx="-19" cy="-42" r="2" fill="#FFE89C" stroke="#271D19" strokeWidth="1.2" />
          <circle cx="19" cy="-40" r="2" fill="#FFD15C" stroke="#271D19" strokeWidth="1.2" />
        </g>
      )}
    </g>
  );
};
