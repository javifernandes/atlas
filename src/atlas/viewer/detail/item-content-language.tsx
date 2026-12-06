import { cn } from '@/lib/classes';

const languageNames = new Intl.DisplayNames(['en'], { type: 'language' });

const languageName = (locale: string) => {
  try {
    return languageNames.of(locale) ?? locale;
  } catch {
    return locale;
  }
};

export const ItemContentLanguage = ({
  originalLocale,
  selected,
  translations,
  onLocaleChange,
}: {
  originalLocale?: string;
  selected?: { locale: string; stale: boolean };
  translations: Array<{ locale: string }>;
  onLocaleChange: (locale: string) => void;
}) => {
  if (translations.length === 0) return null;

  const options = [
    { value: '', label: originalLocale?.toUpperCase() ?? 'Original', name: 'Original' },
    ...translations.map(({ locale }) => ({
      value: locale,
      label: locale.toUpperCase(),
      name: languageName(locale),
    })),
  ];

  return (
    <div className='flex shrink-0 flex-wrap items-center justify-end gap-x-3 gap-y-1 px-5 pt-2 sm:px-8'>
      {selected?.stale ? (
        <p role='status' className='text-xs text-amber-700 dark:text-amber-400'>
          This translation is out of date.
        </p>
      ) : null}
      <div role='group' aria-label='Content language' className='flex items-center gap-0.5'>
        {options.map(({ value, label, name }, index) => {
          const active = value === (selected?.locale ?? '');
          return (
            <span key={value} className='flex items-center gap-0.5'>
              {index > 0 ? (
                <span aria-hidden='true' className='text-xs text-muted-foreground/50'>|</span>
              ) : null}
              <button
                type='button'
                aria-label={name}
                aria-pressed={active}
                title={name}
                onClick={() => onLocaleChange(value)}
                className={cn(
                  'min-h-7 rounded px-1.5 font-mono text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                  active
                    ? 'bg-muted/70 font-semibold text-foreground'
                    : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                )}
              >
                {label}
              </button>
            </span>
          );
        })}
      </div>
    </div>
  );
};
