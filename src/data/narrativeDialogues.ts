import type { NarrativeSpeakerId } from '../types/ranch';

export interface DialogueSequence {
  speakerId: NarrativeSpeakerId;
  speakerName: string;
  speakerRole: string;
  accentBg: string;
  portraitBg: string;
  finishLabel: string;
  lines: string[];
}

export const MARNIE_OPENING_DIALOGUE: DialogueSequence = {
  speakerId: 'marnie',
  speakerName: 'Marnie Voss',
  speakerRole: 'Ranch Hand',
  accentBg: '#FFD15C',
  portraitBg: '#DCEFD2',
  finishLabel: 'Get to Work',
  lines: [
    "Well, you made it. That's a start. The ranch is yours to look after now.",
    "It isn't much to look at yet, and no, the paperwork isn't sorted. Still, the soil works fine.",
    'Tap an empty plot and prepare the soil, then plant a Convergence Sprout.',
    "Give it a little care to grow—and don't be surprised when what comes up isn't an ordinary crop.",
  ],
};

export const RHEA_CONTACT_DIALOGUE: DialogueSequence = {
  speakerId: 'rhea',
  speakerName: 'Rhea Callas',
  speakerRole: 'Agricultural Compliance',
  accentBg: '#7CECD2',
  portraitBg: '#D8EAF0',
  finishLabel: 'Acknowledge',
  lines: [
    'Excuse me. Rhea Callas, Agricultural Compliance. Your ranch parcel just flagged as active again on our ledger.',
    "We logged a collection entry that doesn't quite fit standard crop tables. For today, I'm only noting that operations have resumed.",
    "Keep your records tidy. Someone will need to review the classification once things settle—I'll admit, this isn't on any standard form.",
  ],
};

export function getDialogueSequence(speakerId: NarrativeSpeakerId): DialogueSequence {
  return speakerId === 'marnie' ? MARNIE_OPENING_DIALOGUE : RHEA_CONTACT_DIALOGUE;
}
