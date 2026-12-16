import type { SelectHTMLAttributes } from 'react';

export interface SelectOption {
  label: string;
  value: string;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: readonly SelectOption[];
}

export function Select({ label, options, id, className = '', ...props }: SelectProps) {
  const selectId = id ?? props.name;

  return (
    <label className={`ui-field ${className}`.trim()} htmlFor={selectId}>
      {label && <span className="ui-field__label">{label}</span>}
      <select id={selectId} className="ui-select" {...props}>
        {options.map((option) => (
          <option value={option.value} key={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
}
