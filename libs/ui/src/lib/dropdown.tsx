import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

export interface DropdownProps {
  trigger: ReactNode;
  children: ReactNode;
  align?: 'start' | 'end';
}

export function Dropdown({ trigger, children, align = 'end' }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click or focus leaving the dropdown
  useEffect(() => {
    if (!open) return;
    const handler = (event: MouseEvent | FocusEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    document.addEventListener('focusin', handler);
    return () => {
      document.removeEventListener('mousedown', handler);
      document.removeEventListener('focusin', handler);
    };
  }, [open]);

  // Close on Escape
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      setOpen(false);
    }
  };

  // Close when any button/anchor inside the menu is clicked
  const handleMenuClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest('button, a')) {
      setOpen(false);
    }
  };

  return (
    <div
      ref={ref}
      className={`ui-dropdown ui-dropdown--${align}`}
      onKeyDown={handleKeyDown}
    >
      <div
        className="ui-dropdown__trigger"
        onClick={() => setOpen((prev) => !prev)}
        // Keep the trigger accessible via keyboard
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            setOpen((prev) => !prev);
          }
        }}
      >
        {trigger}
      </div>
      {open && (
        <div
          className={`ui-dropdown__menu`}
          role="menu"
          onClick={handleMenuClick}
        >
          {children}
        </div>
      )}
    </div>
  );
}
