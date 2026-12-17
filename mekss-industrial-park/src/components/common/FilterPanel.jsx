import { useState } from 'react';
import { Card, CardContent } from '@heroui/react';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';

/**
 * List filters. On phones they fold behind one «فیلترها» button (showing how many are in use)
 * so the list itself is visible on the first screen; from md up they are always open.
 * @param {{ children: import('react').ReactNode, className?: string, activeCount?: number,
 *   onClear?: () => void }} props
 */
export const FilterPanel = ({ children, className = '', activeCount = 0, onClear }) => {
  const [open, setOpen] = useState(false);
  return (
    <Card className="gap-0 rounded-2xl border border-default-200 p-0 dark:border-white/10">
      <div className="flex items-center gap-2 p-3 md:hidden">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="flex min-h-11 flex-1 items-center gap-2 rounded-xl px-2 text-sm font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand)]"
        >
          <SlidersHorizontal className="h-4 w-4 text-[var(--color-brand)]" aria-hidden="true" />
          فیلترها
          {activeCount > 0 && (
            <span className="rounded-full bg-[var(--color-brand-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-brand)]">
              {activeCount.toLocaleString('fa-IR')} فعال
            </span>
          )}
          <ChevronDown className={`ms-auto h-4 w-4 text-foreground-500 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {activeCount > 0 && onClear && (
          <button type="button" onClick={onClear} className="min-h-11 rounded-xl px-3 text-xs font-semibold text-danger-600">
            پاک کردن
          </button>
        )}
      </div>
      <CardContent className={`${open ? 'grid' : 'hidden'} gap-3 p-4 pt-0 md:grid md:pt-4 ${className}`}>
        {children}
      </CardContent>
    </Card>
  );
};

export default FilterPanel;
