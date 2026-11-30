import Svg, { Circle, Path } from 'react-native-svg';
import { colors } from '../theme';

/** Íconos de trazo, el mismo dibujo que Lucide en la web. */
interface IconProps {
  size?: number;
  color?: string;
}

const stroke = { strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function EyeIcon({ size = 22, color = colors.muted }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M2.04 12.32a1 1 0 0 1 0-.64C3.42 7.51 7.36 4.5 12 4.5c4.64 0 8.57 3.01 9.96 7.18.07.2.07.43 0 .64C20.58 16.49 16.64 19.5 12 19.5c-4.64 0-8.57-3.01-9.96-7.18Z"
        stroke={color}
        {...stroke}
      />
      <Path d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" stroke={color} {...stroke} />
    </Svg>
  );
}

export function EyeOffIcon({ size = 22, color = colors.muted }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3.98 8.22A10.48 10.48 0 0 0 1.93 12C3.23 16.34 7.24 19.5 12 19.5c.99 0 1.95-.14 2.86-.4M6.23 6.23A10.45 10.45 0 0 1 12 4.5c4.76 0 8.77 3.16 10.07 7.5a10.52 10.52 0 0 1-4.3 5.77M6.23 6.23 3 3m3.23 3.23 3.65 3.65m7.89 7.89L21 21m-3.23-3.23-3.65-3.65m0 0a3 3 0 1 0-4.24-4.24m4.24 4.24L9.88 9.88"
        stroke={color}
        {...stroke}
      />
    </Svg>
  );
}

export function UserPlusIcon({ size = 20, color = colors.primary }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" stroke={color} {...stroke} />
      <Circle cx={9} cy={7} r={4} stroke={color} {...stroke} />
      <Path d="M19 8v6M22 11h-6" stroke={color} {...stroke} />
    </Svg>
  );
}

export function MailIcon({ size = 20, color = colors.primary }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" stroke={color} {...stroke} />
      <Path d="m22 6-10 7L2 6" stroke={color} {...stroke} />
    </Svg>
  );
}

export function ArrowLeftIcon({ size = 20, color = colors.muted }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M19 12H5M12 19l-7-7 7-7" stroke={color} {...stroke} />
    </Svg>
  );
}

export function CheckIcon({ size = 14, color = colors.onPrimary }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M20 6 9 17l-5-5" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
