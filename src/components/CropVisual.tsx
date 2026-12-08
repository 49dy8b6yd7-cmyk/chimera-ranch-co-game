import React from 'react';
import type { CropGrowthStage, CropId } from '../types/ranch';
import { ConvergenceSprout } from './ConvergenceSprout';
import { MandrakeRoot } from './MandrakeRoot';
import { Hearthgrain } from './Hearthgrain';
import { Cinderbud } from './Cinderbud';

interface CropVisualProps {
  cropId: CropId;
  stage: CropGrowthStage;
  cx: number;
  cy: number;
}

export const CropVisual: React.FC<CropVisualProps> = ({
  cropId,
  stage,
  cx,
  cy,
}) => {
  switch (cropId) {
    case 'mandrake_root':
      return <MandrakeRoot cx={cx} cy={cy} stage={stage} />;
    case 'hearthgrain':
      return <Hearthgrain cx={cx} cy={cy} stage={stage} />;
    case 'cinderbud':
      return <Cinderbud cx={cx} cy={cy} stage={stage} />;
    case 'convergence_sprout':
    default:
      return <ConvergenceSprout cx={cx} cy={cy} stage={stage} />;
  }
};
