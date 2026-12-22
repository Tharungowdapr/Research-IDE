import type { CSSProperties } from 'react';

export default function ResearchLayers({
  variant = 'overview',
}: {
  variant?: 'overview' | 'sources' | 'data' | 'draft';
}) {
  const depths = variant === 'overview' ? [0, 40, 80] : [0, 17, 34];

  return (
    <div
      aria-hidden="true"
      className={variant === 'overview' ? 'pine-art' : `pine-art pine-art--compact pine-art--${variant}`}
    >
      <div className="pine-stack">
        {depths.map((depth) => (
          <div
            key={depth}
            className="pine-layer"
            style={{ '--layer-depth': `${depth}px` } as CSSProperties}
          >
            <span />
            <span />
            <span />
          </div>
        ))}
      </div>
    </div>
  );
}
