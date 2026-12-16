import type { ReactNode } from 'react';

export interface DropdownProps {
  trigger: ReactNode;
  children: ReactNode;
  align?: 'start' | 'end';
}

export function Dropdown({ trigger, children, align = 'end' }: DropdownProps) {
  return (
    <details className={`ui-dropdown ui-dropdown--${align}`}>
      <summary>{trigger}</summary>
      <div className="ui-dropdown__menu">{children}</div>
    </details>
  );
}
