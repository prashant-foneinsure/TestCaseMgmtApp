import { RUN_ITEM_STATUS_META } from '../../utils/testRunBadges';

interface RunProgressBarProps {
  total: number;
  passed: number;
  failed: number;
  blocked: number;
  skipped: number;
  untested: number;
  passRate: number;
  compact?: boolean;
}

export function RunProgressBar({
  total,
  passed,
  failed,
  blocked,
  skipped,
  untested,
  passRate,
  compact = false,
}: RunProgressBarProps) {
  const pct = (count: number) => (total > 0 ? (count / total) * 100 : 0);

  const segments: { key: keyof typeof RUN_ITEM_STATUS_META; count: number }[] = [
    { key: 'Passed', count: passed },
    { key: 'Failed', count: failed },
    { key: 'Blocked', count: blocked },
    { key: 'Skipped', count: skipped },
    { key: 'Untested', count: untested },
  ];

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-3">
        <div
          className={`flex flex-1 overflow-hidden rounded-full bg-slate-100 ring-1 ring-slate-200/80 ${
            compact ? 'h-2' : 'h-2.5'
          }`}
          role="progressbar"
          aria-valuenow={Math.round(passRate)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Pass rate ${passRate}%`}
        >
          {total > 0 &&
            segments.map(
              ({ key, count }) =>
                count > 0 && (
                  <div
                    key={key}
                    style={{ width: `${pct(count)}%` }}
                    className={`${RUN_ITEM_STATUS_META[key].barClass} transition-all duration-300`}
                    title={`${RUN_ITEM_STATUS_META[key].label}: ${count}`}
                  />
                ),
            )}
        </div>
        <div className="shrink-0 text-right">
          <span className="text-xs font-semibold text-slate-900 tabular-nums">
            {passRate.toFixed(total === 0 ? 0 : 1)}%
          </span>
          <span className="ml-1 text-[11px] text-slate-500">pass</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
        {segments.map(({ key, count }) => (
          <span key={key} className="inline-flex items-center gap-1 tabular-nums">
            <span className={`h-2 w-2 rounded-full ${RUN_ITEM_STATUS_META[key].dotClass}`} />
            <span className="font-medium text-slate-800">{count}</span>
            <span className="text-slate-500">{RUN_ITEM_STATUS_META[key].label}</span>
          </span>
        ))}
        <span className="text-slate-300">•</span>
        <span className="font-medium text-slate-700 tabular-nums">{total} Total</span>
      </div>
    </div>
  );
}
