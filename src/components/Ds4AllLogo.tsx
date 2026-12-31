interface Ds4AllLogoProps {
  /** Height class for proportional scaling of the cropped lockup. */
  heightClass?: string;
}

const LOGO_SRC = '/assets/aistudio/background-removed_8aa6d505.png';

/**
 * Displays the exact uploaded transparent-background DS4All logo lockup directly
 * from the local asset path. Uses a proportional overflow crop to trim empty outer
 * margins without modifying or distorting the image, and adds a subtle light surface
 * container in Dark Mode so the dark charcoal shield and wordmark remain crisp.
 */
export function Ds4AllLogo({heightClass = 'h-10'}: Ds4AllLogoProps) {
  return (
    <span className="inline-flex shrink-0 items-center transition-colors dark:rounded-md dark:bg-[#F8FAFC] dark:px-2 dark:py-1">
      <span
        className={`relative block ${heightClass} aspect-[15/7] shrink-0 overflow-hidden select-none`}
      >
        <img
          src={LOGO_SRC}
          alt="DS4All — Data Science for All"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute max-w-none w-[135.14%] h-auto left-[-17.57%] top-[-58.7%]"
        />
      </span>
    </span>
  );
}
