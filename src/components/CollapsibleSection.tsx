import React from 'react';
import { ChevronDown } from 'lucide-react';

export interface CollapsibleSectionProps {
  id: string;
  title: string;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  headerActions?: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

export const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  id,
  title,
  subtitle,
  icon,
  badge,
  headerActions,
  isOpen,
  onToggle,
  className = '',
  bodyClassName = '',
  children,
}) => {
  const contentId = `collapsible-content-${id}`;
  const headingId = `collapsible-heading-${id}`;

  return (
    <section
      className={`rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900 ${className}`}
    >
      <div
        onClick={onToggle}
        className={`flex cursor-pointer select-none items-center justify-between gap-3 px-5 py-4 sm:px-6 transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/45 ${
          isOpen ? 'border-b border-slate-100 dark:border-slate-800' : ''
        }`}
      >
        <div className="flex min-w-0 flex-1 items-start gap-3">
          {icon && <div className="shrink-0 mt-0.5">{icon}</div>}
          <div className="min-w-0 flex-1">
            <h2
              id={headingId}
              className="text-base font-semibold leading-snug text-slate-900 dark:text-slate-100"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {badge}
          {headerActions && (
            <div
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
              className="flex items-center gap-2"
            >
              {headerActions}
            </div>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggle();
            }}
            aria-expanded={isOpen}
            aria-controls={contentId}
            aria-labelledby={headingId}
            title={isOpen ? 'Thu gọn mục này' : 'Mở rộng mục này'}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-100"
          >
            <ChevronDown
              className={`h-4 w-4 ${isOpen ? 'rotate-180' : 'rotate-0'}`}
              style={{ transition: 'transform 0.2s ease' }}
            />
          </button>
        </div>
      </div>

      <div
        id={contentId}
        aria-hidden={!isOpen}
        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-in-out ${
          isOpen
            ? 'grid-rows-[1fr] opacity-100 visible'
            : 'grid-rows-[0fr] opacity-0 invisible pointer-events-none'
        }`}
      >
        <div className="overflow-hidden">
          <div className={`px-5 py-5 sm:px-6 ${bodyClassName}`}>{children}</div>
        </div>
      </div>
    </section>
  );
};
