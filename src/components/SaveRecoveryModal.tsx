import React, { useState } from 'react';
import { AlertTriangle, RefreshCw, RotateCcw, ShieldAlert } from 'lucide-react';
import type { SaveLoadReportV8 } from '../types/ranch';
import { CREATURE_SPECIES_IDS } from '../data/creatures';
import { RANCH_RESOURCE_NAME } from '../state/saveV8Store';

interface SaveRecoveryModalProps {
  report: SaveLoadReportV8 | null;
  onRestoreBackup: () => void;
  onRetryLoad: () => void;
  onConfirmNewGame: () => void;
}

function formatUpdatedLabel(iso: string): string {
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) {
    return 'Recently';
  }
  try {
    return new Date(timestamp).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Recently';
  }
}

export const SaveRecoveryModal: React.FC<SaveRecoveryModalProps> = ({
  report,
  onRestoreBackup,
  onRetryLoad,
  onConfirmNewGame,
}) => {
  const [confirmingNewGame, setConfirmingNewGame] = useState(false);

  if (!report) {
    return null;
  }

  const hasBackup =
    (report.status === 'recoverable_from_backup' ||
      report.status === 'backup_only_available') &&
    report.backupSave !== null;
  const backup = report.backupSave;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-3 pb-[max(14px,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-recovery-title"
    >
      <div className="w-full max-w-md rounded-3xl bg-[#FAF6EE] border-2 border-[#271D19] shadow-[0_6px_0_#271D19] overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#271D19]/15 bg-[#EFE7D6]">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFD15C] border-2 border-[#271D19] text-[#271D19]">
            {hasBackup ? (
              <AlertTriangle className="h-5 w-5" />
            ) : (
              <ShieldAlert className="h-5 w-5" />
            )}
          </span>
          <div className="min-w-0">
            <h2
              id="save-recovery-title"
              className="text-base font-extrabold text-[#271D19] leading-tight"
            >
              {hasBackup ? 'Recover Ranch Save' : 'Saved Progress Unavailable'}
            </h2>
            <p className="text-xs font-medium text-[#5D4C42]">
              {hasBackup
                ? 'A recent local backup is ready to restore'
                : 'Choose how to continue'}
            </p>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 flex flex-col gap-3">
          <p className="text-sm font-medium text-[#271D19] leading-relaxed">
            {report.recoveryMessage ??
              'Your saved ranch progress could not be loaded cleanly.'}
          </p>

          {hasBackup && backup && (
            <div className="rounded-2xl bg-[#EFE7D6]/80 border-2 border-[#271D19]/20 p-3 flex flex-col gap-1 text-xs text-[#43362F]">
              <p className="font-extrabold text-[#271D19]">Local Backup Summary</p>
              <p className="font-medium tabular-nums">
                {RANCH_RESOURCE_NAME}: {backup.ranchResourceBalance} · Codex:{' '}
                {
                  CREATURE_SPECIES_IDS.filter((id) => backup.codex[id]?.unlocked).length
                }
                /{CREATURE_SPECIES_IDS.length} · Collected: {backup.collectedCreatures.length}
              </p>
              <p className="font-medium text-[#5D4C42]">
                Last saved: {formatUpdatedLabel(backup.updatedAt)}
              </p>
            </div>
          )}

          {!hasBackup && (
            <p className="text-xs font-medium text-[#5D4C42] leading-relaxed">
              The existing unreadable data has been left untouched until you choose an option below.
            </p>
          )}

          {confirmingNewGame ? (
            <div className="rounded-2xl bg-[#FBE4DF] border-2 border-[#271D19] p-3 flex flex-col gap-2.5">
              <p className="text-xs font-bold text-[#271D19] leading-snug">
                Starting a new ranch will replace your previous unreadable save{hasBackup ? ' and backup' : ''}. This cannot be undone.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmingNewGame(false)}
                  className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#FAF6EE] border-2 border-[#271D19] text-xs font-bold text-[#271D19] hover:bg-[#EFE7D6]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmingNewGame(false);
                    onConfirmNewGame();
                  }}
                  className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#E8725D] border-2 border-[#271D19] shadow-[0_2px_0_#271D19] text-xs font-extrabold text-[#FAF6EE] hover:bg-[#D9604B]"
                >
                  Confirm New Ranch
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2 pt-1">
              {hasBackup && (
                <button
                  type="button"
                  onClick={onRestoreBackup}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#6EAD53] border-2 border-[#271D19] shadow-[0_2px_0_#271D19] text-sm font-extrabold text-[#FAF6EE] hover:bg-[#5F9D45] active:translate-y-[1px] active:shadow-none transition-all inline-flex items-center justify-center gap-2"
                >
                  <RotateCcw className="h-4 w-4 shrink-0" />
                  <span>Restore Backup</span>
                </button>
              )}

              <button
                type="button"
                onClick={onRetryLoad}
                className={`w-full min-h-[44px] px-4 rounded-xl border-2 border-[#271D19] text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-all ${
                  hasBackup
                    ? 'bg-[#EFE7D6] text-[#271D19] hover:bg-[#E5DAC3]'
                    : 'bg-[#FFD15C] text-[#271D19] shadow-[0_2px_0_#271D19] hover:bg-[#F7C548]'
                }`}
              >
                <RefreshCw className="h-4 w-4 shrink-0" />
                <span>Retry Loading</span>
              </button>

              <button
                type="button"
                onClick={() => setConfirmingNewGame(true)}
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#FAF6EE] border-2 border-[#271D19]/35 text-xs font-bold text-[#5D4C42] hover:bg-[#EFE7D6] hover:text-[#271D19] transition-colors"
              >
                Start New Ranch
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
