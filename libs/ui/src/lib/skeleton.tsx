import type { HTMLAttributes } from 'react';

export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  width?: number | string;
  height?: number | string;
  rounded?: boolean;
}

export function Skeleton({ width, height, rounded = false, className = '', style, ...props }: SkeletonProps) {
  return (
    <div
      className={`ui-skeleton${rounded ? ' ui-skeleton--rounded' : ''} ${className}`.trim()}
      style={{ width, height, ...style }}
      aria-hidden="true"
      {...props}
    />
  );
}
