import { memo, useId } from 'react';
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { Color } from '../core';
import type { PieceTheme } from './theme';

interface Props {
  color: Color;
  king: boolean;
  size: number;
  theme: PieceTheme;
}

/**
 * A turned wooden/ivory disc. Men are a single layer; kings are two stacked layers with a
 * crown inlay, readable at any size. Drawn in a 100 x 100 box.
 */
function PieceGraphicImpl({ color, king, size, theme }: Props) {
  const c = theme[color];
  const gid = `pg${theme.id}${color}` + useId().replace(/[^a-zA-Z0-9]/g, '');
  const disc = (cy: number, key: string) => (
    <G key={key}>
      {/* side of the disc */}
      <Ellipse cx={50} cy={cy + 6} rx={44} ry={40} fill={c.shadow} />
      <Ellipse cx={50} cy={cy + 6} rx={44} ry={40} fill="none" stroke={c.rim} strokeWidth={1.5} opacity={0.7} />
      {/* top face */}
      <Ellipse cx={50} cy={cy} rx={44} ry={40} fill={`url(#${gid})`} stroke={c.rim} strokeWidth={1.8} />
      <Ellipse cx={50} cy={cy} rx={33} ry={30} fill="none" stroke={c.rim} strokeWidth={1.4} opacity={0.55} />
      <Ellipse cx={50} cy={cy} rx={23} ry={21} fill="none" stroke={c.rim} strokeWidth={1} opacity={0.35} />
    </G>
  );
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id={gid} cx="38%" cy="30%" r="75%">
          <Stop offset="0" stopColor={c.light} />
          <Stop offset="0.55" stopColor={c.base} />
          <Stop offset="1" stopColor={c.shadow} />
        </RadialGradient>
      </Defs>
      {/* drop shadow */}
      <Ellipse cx={52} cy={king ? 60 : 56} rx={45} ry={38} fill="rgba(0,0,0,0.38)" />
      {king ? (
        <>
          {disc(54, 'lower')}
          {disc(40, 'upper')}
          <G transform="translate(28 18) scale(1.85)">
            <Path
              d="M2 17 L4 7 L8.6 11.4 L12 4.5 L15.4 11.4 L20 7 L22 17 Z"
              fill={c.mark}
              stroke={c.rim}
              strokeWidth={0.6}
            />
            <Rect x={2} y={17.6} width={20} height={2.6} rx={0.8} fill={c.mark} stroke={c.rim} strokeWidth={0.5} />
            <Circle cx={4} cy={6.4} r={1.4} fill={c.mark} />
            <Circle cx={12} cy={3.8} r={1.5} fill={c.mark} />
            <Circle cx={20} cy={6.4} r={1.4} fill={c.mark} />
          </G>
        </>
      ) : (
        disc(46, 'single')
      )}
    </Svg>
  );
}

export const PieceGraphic = memo(PieceGraphicImpl);
