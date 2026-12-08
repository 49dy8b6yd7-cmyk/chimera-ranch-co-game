import React from 'react';
import type { CreatureId } from '../types/ranch';
import { normalizeCreatureSpeciesId } from '../data/creatures';
import { ConvergenceCreature } from './ConvergenceCreature';

interface CreatureVisualProps {
  creatureId: CreatureId;
  cx: number;
  cy: number;
  isRevealing?: boolean;
}

export const CreatureVisual: React.FC<CreatureVisualProps> = ({
  creatureId,
  cx,
  cy,
  isRevealing = false,
}) => {
  const speciesId = normalizeCreatureSpeciesId(creatureId) ?? 'convergence_creature';

  if (speciesId === 'convergence_creature') {
    return <ConvergenceCreature cx={cx} cy={cy} isRevealing={isRevealing} />;
  }

  return (
    <g transform={`translate(${cx}, ${cy})`} pointerEvents="none">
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

      <ellipse cx="0" cy="5" rx="19" ry="8.5" fill="#321B10" opacity="0.46" />

      <g className={isRevealing ? 'creature-emerge' : 'creature-idle'}>
        {speciesId === 'mandrake_grunt' && (
          <>
            <circle cx="0" cy="-35" r="15" fill="#A9E57B" opacity="0.2" />
            <ellipse cx="-8.5" cy="3" rx="6" ry="3.6" fill="#A87E53" stroke="#271D19" strokeWidth="2.2" />
            <ellipse cx="8.5" cy="3" rx="6" ry="3.6" fill="#966E46" stroke="#271D19" strokeWidth="2.2" />
            <path
              d="M 0 -27 C 14 -27 19 -14 17 -3 C 15 5 -15 5 -17 -3 C -19 -14 -14 -27 0 -27 Z"
              fill="#D9B68C"
              stroke="#271D19"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <ellipse cx="0" cy="-7" rx="10" ry="7.5" fill="#F2DEC1" stroke="#271D19" strokeWidth="1.8" />
            <path
              d="M -14 -22 C -22 -30 -23 -18 -15 -16 Z"
              fill="#6EB85A"
              stroke="#271D19"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M 14 -22 C 22 -30 23 -18 15 -16 Z"
              fill="#5AA249"
              stroke="#271D19"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M 0 -26 C -6 -38 0 -44 0 -44 C 0 -44 6 -38 0 -26 Z"
              fill="#8CE070"
              stroke="#271D19"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <circle cx="-5.5" cy="-18" r="2.5" fill="#271D19" />
            <circle cx="5.5" cy="-18" r="2.5" fill="#271D19" />
            <circle cx="-6.3" cy="-19" r="0.9" fill="#FFFFFF" />
            <circle cx="4.7" cy="-19" r="0.9" fill="#FFFFFF" />
            <path d="M -3 -13.5 L 3 -13.5" stroke="#271D19" strokeWidth="2" strokeLinecap="round" />
          </>
        )}

        {speciesId === 'domovoi_caretaker' && (
          <>
            <circle cx="0" cy="-35" r="16" fill="#FFE07D" opacity="0.25" />
            <ellipse cx="-8" cy="3" rx="5.8" ry="3.5" fill="#C9733C" stroke="#271D19" strokeWidth="2.2" />
            <ellipse cx="8" cy="3" rx="5.8" ry="3.5" fill="#B3612E" stroke="#271D19" strokeWidth="2.2" />
            <path
              d="M 0 -29 C 14 -29 19 -14 17 -3 C 15 5 -15 5 -17 -3 C -19 -14 -14 -29 0 -29 Z"
              fill="#F3D08A"
              stroke="#271D19"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <ellipse cx="0" cy="-7" rx="10" ry="8" fill="#FFF4D9" stroke="#271D19" strokeWidth="1.8" />
            {/* Warm straw/lantern hat tuft */}
            <path
              d="M -14 -24 L 0 -39 L 14 -24 Z"
              fill="#E07A3F"
              stroke="#271D19"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <circle cx="0" cy="-40" r="4" fill="#FFE27A" stroke="#271D19" strokeWidth="1.9" />
            <ellipse cx="-7" cy="-15" rx="2.4" ry="1.5" fill="#F2946D" opacity="0.9" />
            <ellipse cx="7" cy="-15" rx="2.4" ry="1.5" fill="#F2946D" opacity="0.9" />
            <circle cx="-5.5" cy="-18.5" r="2.5" fill="#271D19" />
            <circle cx="5.5" cy="-18.5" r="2.5" fill="#271D19" />
            <circle cx="-6.3" cy="-19.5" r="0.9" fill="#FFFFFF" />
            <circle cx="4.7" cy="-19.5" r="0.9" fill="#FFFFFF" />
            <path d="M -2.6 -15 Q 0 -12.8 2.6 -15" fill="none" stroke="#271D19" strokeWidth="2" strokeLinecap="round" />
          </>
        )}

        {speciesId === 'imp_sprout' && (
          <>
            <circle cx="0" cy="-37" r="16" fill="#FF984F" opacity="0.25" />
            <ellipse cx="-8.5" cy="3" rx="5.8" ry="3.5" fill="#C44D36" stroke="#271D19" strokeWidth="2.2" />
            <ellipse cx="8.5" cy="3" rx="5.8" ry="3.5" fill="#AD3F2B" stroke="#271D19" strokeWidth="2.2" />
            <path
              d="M 0 -28 C 13 -28 18 -14 16 -3 C 14 5 -14 5 -16 -3 C -18 -14 -13 -28 0 -28 Z"
              fill="#F2946D"
              stroke="#271D19"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <ellipse cx="0" cy="-7" rx="9.5" ry="7.8" fill="#FFE6B8" stroke="#271D19" strokeWidth="1.8" />
            {/* Twin ember-horn shoots */}
            <path
              d="M -7 -26 C -13 -34 -9 -39 -4 -37 C -3 -33 -4 -29 -7 -26 Z"
              fill="#FFD15C"
              stroke="#271D19"
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              d="M 7 -26 C 13 -34 9 -39 4 -37 C 3 -33 4 -29 7 -26 Z"
              fill="#FFD15C"
              stroke="#271D19"
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <circle cx="0" cy="-35" r="4.5" fill="#FF6B42" stroke="#271D19" strokeWidth="2" />
            <circle cx="-1" cy="-36" r="1.4" fill="#FFF7C2" />
            <circle cx="-5.5" cy="-18.5" r="2.5" fill="#271D19" />
            <circle cx="5.5" cy="-18.5" r="2.5" fill="#271D19" />
            <circle cx="-6.3" cy="-19.5" r="0.9" fill="#FFFFFF" />
            <circle cx="4.7" cy="-19.5" r="0.9" fill="#FFFFFF" />
            <path d="M -3 -14.5 Q 0 -12 3 -14.5" fill="none" stroke="#271D19" strokeWidth="2" strokeLinecap="round" />
          </>
        )}
      </g>
    </g>
  );
};
