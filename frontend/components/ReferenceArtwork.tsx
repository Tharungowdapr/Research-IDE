import type { CSSProperties } from 'react';

const artwork = {
  layers: { board: 'entry', crop: [350, 147, 657, 500], description: 'Exploded manuscript, citation, research data, and literature layers' },
  city: { board: 'entry', crop: [1112, 237, 1510, 504], description: 'Isometric city blocks with tree canopy and a river' },
  notebook: { board: 'entry', crop: [353, 613, 733, 984], description: 'Bound research manuscript and a pine-green pencil' },
  pinboard: { board: 'entry', crop: [1239, 628, 1498, 798], description: 'Project pinboard with a study map, field notes, and results' },
  orchestra: { board: 'writing', crop: [1040, 210, 1277, 454], description: 'Layered study illustrations with trees, a map, and a chart' },
  servers: { board: 'writing', crop: [1334, 679, 1519, 895], description: 'Isometric stack of servers' },
} as const;

export default function ReferenceArtwork({ variant }: { variant: keyof typeof artwork }) {
  const { board, crop: [left, top, right, bottom], description } = artwork[variant];
  const width = right - left;
  const height = bottom - top;
  const style: CSSProperties = {
    aspectRatio: `${width} / ${height}`,
    backgroundImage: `url(/reference-art/${board}.png)`,
    backgroundSize: `${1536 / width * 100}% ${1024 / height * 100}%`,
    backgroundPosition: `${100 * left / (1536 - width)}% ${100 * top / (1024 - height)}%`,
  };
  return <div className={`reference-art reference-art--${variant}`} role="img" aria-label={description} style={style} />;
}
