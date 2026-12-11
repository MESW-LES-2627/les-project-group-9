import type {ReactNode} from 'react';

type ProductActionButtonProps = {
  active: boolean;
  /**
   * `round`: the small pill used on product cards. `square`: a 52px square
   * that sits beside Add to bag on the product page (US-079).
   */
  shape?: 'round' | 'square';
  label: string;
  onClick: () => void;
  className?: string;
  children: ReactNode;
};

/**
 * Shared round action button used next to the product title (favorite, fitting
 * room). The selected state is a full primary pill with a paper-coloured icon,
 * so a stroke icon (the hanger) communicates "on" as clearly as the filled
 * heart. Hovering darkens the pill to `bark`.
 */
export function ProductActionButton({
  active,
  shape = 'round',
  label,
  onClick,
  className = '',
  children,
}: ProductActionButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      data-active={active}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClick();
      }}
      className={`z-10 flex items-center justify-center transition-colors ${
        shape === 'square'
          ? 'size-[52px] shrink-0 rounded-[4px] border border-line'
          : 'h-9 w-9 rounded-full'
      } ${
        active
          ? 'bg-primary text-paper hover:bg-bark'
          : 'bg-paper/90 text-primary hover:bg-white'
      } ${className}`}
    >
      {children}
    </button>
  );
}
