interface BrandMarkProps {
  size?: 'sm' | 'md';
  showWordmark?: boolean;
}

export function BrandMark({ size = 'md', showWordmark = true }: BrandMarkProps) {
  const iconDim = size === 'sm' ? 'h-6 w-6' : 'h-7 w-7';
  const textClass = size === 'sm' ? 'text-base' : 'text-[17px]';

  return (
    <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <span
        className={`${iconDim} inline-flex items-center justify-center rounded-md bg-blue-600 dark:bg-blue-500 text-white shrink-0`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2.1">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M7.5 18h9.25a3.75 3.75 0 0 0 .64-7.44A5.25 5.25 0 0 0 7.1 9.1 3.75 3.75 0 0 0 7.5 18Z"
          />
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 11.25v3.25" />
        </svg>
      </span>
      {showWordmark && (
        <span className={`font-display font-semibold tracking-tight text-slate-900 dark:text-slate-100 ${textClass}`}>
          CloudVault
        </span>
      )}
    </span>
  );
}
