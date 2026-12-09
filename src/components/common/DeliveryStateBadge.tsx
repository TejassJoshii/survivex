import React from 'react';
import { AlertTriangle, CheckCircle2, CloudOff, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAegis } from '../../context/AegisContext';
import type { DeliveryState } from '../../shared/contracts';

interface Props {
  state: DeliveryState;
  compact?: boolean;
}

export const DeliveryStateBadge: React.FC<Props> = ({ state, compact = false }) => {
  const { t } = useAegis();

  const config: Record<
    DeliveryState,
    { label: string; classes: string; Icon: React.FC<{ className?: string }> }
  > = {
    local_only: {
      label: t.localOnlyBadge,
      classes: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
      Icon: CloudOff
    },
    queued_offline: {
      label: t.queuedOfflineBadge,
      classes: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
      Icon: CloudOff
    },
    syncing: {
      label: t.syncingBadge,
      classes: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
      Icon: RefreshCw
    },
    delivered_to_server: {
      label: t.deliveredBadge,
      classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
      Icon: CheckCircle2
    },
    acknowledged_by_responder: {
      label: t.acknowledgedBadge,
      classes: 'bg-green-500/20 text-green-300 border-green-500/50',
      Icon: ShieldCheck
    },
    failed: {
      label: t.failedBadge,
      classes: 'bg-red-500/15 text-red-300 border-red-500/40',
      Icon: AlertTriangle
    }
  };

  const { label, classes, Icon } = config[state];

  return (
    <span
      data-testid="delivery-state-badge"
      data-delivery-state={state}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold ${
        compact ? 'text-[11px]' : 'text-xs'
      } ${classes}`}
    >
      <Icon className={`h-3.5 w-3.5 shrink-0 ${state === 'syncing' ? 'animate-spin' : ''}`} />
      <span>{label}</span>
    </span>
  );
};
