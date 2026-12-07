import React from 'react';
import type { NarrativeSpeakerId } from '../types/ranch';

interface CharacterPortraitProps {
  speakerId: NarrativeSpeakerId;
}

export const CharacterPortrait: React.FC<CharacterPortraitProps> = ({ speakerId }) => {
  if (speakerId === 'marnie') {
    return (
      <svg
        viewBox="0 0 88 88"
        className="w-full h-full"
        aria-hidden="true"
      >
        {/* Warm pasture backdrop */}
        <rect width="88" height="88" fill="#DCEFD2" />
        <circle cx="44" cy="48" r="34" fill="#C4E2B6" opacity="0.7" />

        {/* Practical Olive Ranch Vest & Cream Shirt */}
        <path
          d="M 16 88 C 17 69 27 62 44 62 C 61 62 71 69 72 88 Z"
          fill="#5B8F45"
          stroke="#271D19"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M 33 62 L 44 82 L 55 62 Z"
          fill="#FAF4E4"
          stroke="#271D19"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        {/* Neck */}
        <rect
          x="38"
          y="53"
          width="12"
          height="12"
          rx="4"
          fill="#E5AE87"
          stroke="#271D19"
          strokeWidth="2.2"
        />

        {/* Back Hair */}
        <path
          d="M 24 38 C 22 52 25 60 31 61 L 57 61 C 63 60 66 52 64 38 Z"
          fill="#5E3A2A"
          stroke="#271D19"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        {/* Face */}
        <path
          d="M 28 34 C 28 24 60 24 60 34 L 59 46 C 58 55 51 59 44 59 C 37 59 30 55 29 46 Z"
          fill="#F0BC96"
          stroke="#271D19"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        {/* Side Bangs */}
        <path
          d="M 28 36 C 31 30 37 29 42 32 C 48 29 56 30 60 36 C 58 26 51 23 44 23 C 36 23 29 26 28 36 Z"
          fill="#6C4331"
          stroke="#271D19"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />

        {/* Expressive Eyes & Dry Half-Smile */}
        <path d="M 34 39 Q 37 37.5 40 39" fill="none" stroke="#271D19" strokeWidth="2" strokeLinecap="round" />
        <path d="M 48 39 Q 51 37.5 54 39" fill="none" stroke="#271D19" strokeWidth="2" strokeLinecap="round" />
        <circle cx="37" cy="43" r="2.1" fill="#271D19" />
        <circle cx="51" cy="43" r="2.1" fill="#271D19" />
        <circle cx="36.3" cy="42.2" r="0.7" fill="#FFFFFF" />
        <circle cx="50.3" cy="42.2" r="0.7" fill="#FFFFFF" />
        <ellipse cx="33" cy="47.5" rx="2.6" ry="1.5" fill="#E48E73" opacity="0.55" />
        <ellipse cx="55" cy="47.5" rx="2.6" ry="1.5" fill="#E48E73" opacity="0.55" />
        <path
          d="M 40 51.5 Q 45 53.5 49 50.5"
          fill="none"
          stroke="#271D19"
          strokeWidth="2.1"
          strokeLinecap="round"
        />

        {/* Wide-Brim Ranch Hat */}
        <ellipse
          cx="44"
          cy="28"
          rx="29"
          ry="7.5"
          fill="#C98E5E"
          stroke="#271D19"
          strokeWidth="2.5"
        />
        <path
          d="M 28 27 L 32 13 C 35 10 53 10 56 13 L 60 27 Z"
          fill="#D7A172"
          stroke="#271D19"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M 29.5 23.5 Q 44 26 58.5 23.5"
          fill="none"
          stroke="#4F372B"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 88 88"
      className="w-full h-full"
      aria-hidden="true"
    >
      {/* Clean Ledger-Slate Backdrop */}
      <rect width="88" height="88" fill="#D8EAF0" />
      <circle cx="44" cy="48" r="34" fill="#C1DCE5" opacity="0.75" />

      {/* Structured Compliance Blazer & Crisp Collar */}
      <path
        d="M 16 88 C 17 69 27 62 44 62 C 61 62 71 69 72 88 Z"
        fill="#395266"
        stroke="#271D19"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M 35 62 L 44 82 L 53 62 Z"
        fill="#FAF6EE"
        stroke="#271D19"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Small Teal/Gold Compliance Pin */}
      <circle cx="56" cy="73" r="3.4" fill="#7CECD2" stroke="#271D19" strokeWidth="1.8" />
      {/* Clipboard Corner */}
      <rect
        x="15"
        y="71"
        width="16"
        height="18"
        rx="2.5"
        fill="#D6AC7C"
        stroke="#271D19"
        strokeWidth="2.2"
      />
      <rect x="19" y="75" width="9" height="11" rx="1" fill="#FAF6EE" stroke="#271D19" strokeWidth="1.5" />

      {/* Neck */}
      <rect
        x="38"
        y="53"
        width="12"
        height="12"
        rx="4"
        fill="#ECC0A2"
        stroke="#271D19"
        strokeWidth="2.2"
      />

      {/* Tidy Bob Hair (Back) */}
      <path
        d="M 24 34 C 22 48 25 56 30 57 L 58 57 C 63 56 66 48 64 34 Z"
        fill="#2E323D"
        stroke="#271D19"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      {/* Face */}
      <path
        d="M 28 33 C 28 21 60 21 60 33 L 59 46 C 58 55 51 59 44 59 C 37 59 30 55 29 46 Z"
        fill="#F4CBB0"
        stroke="#271D19"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      {/* Parted Hair (Front) */}
      <path
        d="M 27 35 C 28 21 38 17 45 18 C 54 18 61 23 61 35 C 55 27 48 26 43 29 C 37 26 31 28 27 35 Z"
        fill="#393E4B"
        stroke="#271D19"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />

      {/* Observant Brows & Eyes */}
      <path d="M 33.5 36.5 L 40 37.5" fill="none" stroke="#271D19" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M 48 37.5 L 54.5 36" fill="none" stroke="#271D19" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="37" cy="42.5" r="2" fill="#271D19" />
      <circle cx="51" cy="42.5" r="2" fill="#271D19" />
      <circle cx="36.4" cy="41.8" r="0.65" fill="#FFFFFF" />
      <circle cx="50.4" cy="41.8" r="0.65" fill="#FFFFFF" />

      {/* Rectangular Compliance Glasses */}
      <rect
        x="31.5"
        y="39"
        width="10.5"
        height="7.5"
        rx="2"
        fill="#FFFFFF"
        fillOpacity="0.22"
        stroke="#271D19"
        strokeWidth="1.9"
      />
      <rect
        x="46"
        y="39"
        width="10.5"
        height="7.5"
        rx="2"
        fill="#FFFFFF"
        fillOpacity="0.22"
        stroke="#271D19"
        strokeWidth="1.9"
      />
      <line x1="42" y1="42.5" x2="46" y2="42.5" stroke="#271D19" strokeWidth="1.9" />

      {/* Composed Expression */}
      <path
        d="M 40.5 51.5 Q 44.5 52 47.5 50.5"
        fill="none"
        stroke="#271D19"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
};
