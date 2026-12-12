import type {ReactNode} from 'react';
import {Icon, type IconName} from '~/components/shared/Icon';

type Props = {
  icon: IconName;
  label: string;
  children: ReactNode;
  /** Extra attributes on the <details> element (test and styling hooks). */
  data?: Record<`data-${string}`, string>;
};

/**
 * A product page section that opens and closes (US-079): a native
 * <details>/<summary>, so it works with the keyboard and screen readers
 * without script. Bold heading with one small line icon, plain content and a
 * subtle divider; the summary is a 52px target.
 */
export function ProductDisclosure({icon, label, children, data}: Props) {
  return (
    <details className="group border-b border-line" {...data}>
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
        <Icon name={icon} size={18} className="shrink-0 text-primary" />
        <span className="flex-1 text-sm font-semibold text-ink">{label}</span>
        <Icon
          name="chevron"
          size={16}
          className="text-primary transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="pb-5 pl-[30px] text-sm leading-7 text-bark">
        {children}
      </div>
    </details>
  );
}
