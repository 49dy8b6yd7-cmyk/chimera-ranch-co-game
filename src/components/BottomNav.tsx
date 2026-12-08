import React from 'react';
import { Backpack, BookOpen, Home, Sprout } from 'lucide-react';
import { PRIMARY_NAV_ITEMS, type NavSection } from '../state/navigation';

interface BottomNavProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
}

function getNavIcon(section: NavSection): React.ReactNode {
  switch (section) {
    case 'ranch':
      return <Sprout className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />;
    case 'inventory':
      return <Backpack className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />;
    case 'stable':
      return <Home className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />;
    case 'codex':
      return <BookOpen className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />;
  }
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeSection,
  onSelectSection,
}) => {
  return (
    <nav
      aria-label="Primary ranch navigation"
      className="shrink-0 w-full z-40 bg-[#FAF6EE]/95 backdrop-blur-md border-t-2 border-[#271D19] px-2.5 pt-1.5 pb-[max(8px,env(safe-area-inset-bottom))]"
    >
      <div className="w-full max-w-2xl mx-auto grid grid-cols-4 gap-1.5">
        {PRIMARY_NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-nav-section={item.id}
              aria-label={item.ariaLabel}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectSection(item.id)}
              className={`min-w-0 min-h-[50px] px-1.5 py-1 rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4B942] ${
                isActive
                  ? 'bg-[#FFD15C] border-[#271D19] shadow-[0_2px_0_#271D19] text-[#271D19]'
                  : 'bg-[#EFE7D6]/75 border-[#271D19]/15 text-[#43362F] hover:bg-[#EFE7D6] hover:border-[#271D19]/35 active:scale-95'
              }`}
            >
              {getNavIcon(item.id)}
              <span className="text-[11px] font-extrabold leading-none tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
