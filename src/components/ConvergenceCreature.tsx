import React from 'react';

interface ConvergenceCreatureProps {
  cx: number;
  cy: number;
  isRevealing?: boolean;
}

export const ConvergenceCreature: React.FC<ConvergenceCreatureProps> = ({
  cx,
  cy,
  isRevealing = false,
}) => {
  return (
    <g transform={`translate(${cx}, ${cy})`} pointerEvents="none">
      {/* Restrained Emergence Halo Ring (visible only during reveal transition) */}
      {isRevealing && (
        <g className="emergence-ring">
          <ellipse
            cx="0"
            cy="-8"
            rx="30"
            ry="15"
            fill="none"
            stroke="#FFE28A"
            strokeWidth="3.5"
          />
          <ellipse
            cx="0"
            cy="-16"
            rx="22"
            ry="11"
            fill="none"
            stroke="#74F2D7"
            strokeWidth="2.5"
          />
        </g>
      )}

      {/* Ground Shadow */}
      <ellipse cx="0" cy="5" rx="19" ry="8.5" fill="#321B10" opacity="0.46" />

      {/* Main Creature Body (animates on emergence, then rests with gentle idle bob) */}
      <g className={isRevealing ? 'creature-emerge' : 'creature-idle'}>
        {/* Soft Supernatural Crown Glow */}
        <circle cx="0" cy="-41" r="16" fill="#7BF5DC" opacity="0.22" />

        {/* Twin Stubby Mossy Feet */}
        <ellipse
          cx="-9.5"
          cy="3"
          rx="6.2"
          ry="3.8"
          fill="#55A95A"
          stroke="#271D19"
          strokeWidth="2.2"
        />
        <ellipse
          cx="9.5"
          cy="3"
          rx="6.2"
          ry="3.8"
          fill="#4A964F"
          stroke="#271D19"
          strokeWidth="2.2"
        />

        {/* Chubby Pear-Shaped Body */}
        <path
          d="M 0 -29 C 14 -29 20 -15 18 -3 C 16 5 -16 5 -18 -3 C -20 -15 -14 -29 0 -29 Z"
          fill="#9CE4C4"
          stroke="#271D19"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {/* Warm Cream Belly Patch */}
        <ellipse
          cx="0"
          cy="-7"
          rx="10.5"
          ry="8.5"
          fill="#FBF3DF"
          stroke="#271D19"
          strokeWidth="1.8"
          opacity="0.95"
        />

        {/* Tucked Front Paws */}
        <path
          d="M -13 -10 C -17 -8 -16 -2 -11 -3"
          fill="#85D4B2"
          stroke="#271D19"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 13 -10 C 17 -8 16 -2 11 -3"
          fill="#85D4B2"
          stroke="#271D19"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Leaf Collar Frill (Echoing Sprout Origin) */}
        <path
          d="M -15 -22 C -21 -26 -24 -18 -17 -15 C -12 -13 -8 -18 -15 -22 Z"
          fill="#76DA71"
          stroke="#271D19"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <path
          d="M 15 -22 C 21 -26 24 -18 17 -15 C 12 -13 8 -18 15 -22 Z"
          fill="#5EC15E"
          stroke="#271D19"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <path
          d="M -7 -24 Q 0 -19 7 -24"
          fill="none"
          stroke="#54AE57"
          strokeWidth="3.2"
          strokeLinecap="round"
        />

        {/* Expressive Cartoon Face */}
        <ellipse cx="-6.5" cy="-16.5" rx="2.4" ry="1.5" fill="#F29B7E" opacity="0.85" />
        <ellipse cx="6.5" cy="-16.5" rx="2.4" ry="1.5" fill="#F29B7E" opacity="0.85" />

        <circle cx="-5.5" cy="-20" r="2.6" fill="#271D19" />
        <circle cx="5.5" cy="-20" r="2.6" fill="#271D19" />
        <circle cx="-6.3" cy="-21" r="0.9" fill="#FFFFFF" />
        <circle cx="4.7" cy="-21" r="0.9" fill="#FFFFFF" />

        <path
          d="M -2.6 -16.5 Q 0 -14.2 2.6 -16.5"
          fill="none"
          stroke="#271D19"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Twin Converging Head Shoots */}
        <path
          d="M -4 -28 C -9 -34 -7 -39 0 -41"
          fill="none"
          stroke="#271D19"
          strokeWidth="4.6"
          strokeLinecap="round"
        />
        <path
          d="M 4 -28 C 9 -34 7 -39 0 -41"
          fill="none"
          stroke="#271D19"
          strokeWidth="4.6"
          strokeLinecap="round"
        />
        <path
          d="M -4 -28 C -9 -34 -7 -39 0 -41"
          fill="none"
          stroke="#79DB73"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M 4 -28 C 9 -34 7 -39 0 -41"
          fill="none"
          stroke="#5BB95C"
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        {/* Golden Star Calyx & Aquamarine Convergence Dew-Orb */}
        <path
          d="M 0 -51 L 3.8 -44 L 11 -41 L 3.8 -38 L 0 -31 L -3.8 -38 L -11 -41 L -3.8 -44 Z"
          fill="#FFD15C"
          stroke="#271D19"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <circle
          cx="0"
          cy="-41"
          r="4.8"
          fill="#66F2D6"
          stroke="#271D19"
          strokeWidth="2"
        />
        <circle cx="-1.5" cy="-42.5" r="1.4" fill="#FFFFFF" />
      </g>
    </g>
  );
};
