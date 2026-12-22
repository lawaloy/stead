import React from 'react';
import { Platform } from 'react-native';
import { Circle, Path, Rect, Svg } from 'react-native-svg';

export type LineIconName =
  | 'wallet'
  | 'cal'
  | 'target'
  | 'activity'
  | 'bell'
  | 'logout'
  | 'clock'
  | 'check'
  | 'bag'
  | 'cash'
  | 'cap'
  | 'plus'
  | 'minus'
  | 'back'
  | 'repeat'
  | 'once'
  | 'receipt'
  | 'save'
  | 'shield';

const strokeProps = {
  fill: 'none' as const,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

export function LineIcon({
  name,
  size = 20,
  color,
  strokeWidth = 1.8,
}: {
  name: LineIconName;
  size?: number;
  color: string;
  strokeWidth?: number;
}) {
  const stroke = { ...strokeProps, stroke: color, strokeWidth };
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      {...(Platform.OS === 'web'
        ? { 'aria-hidden': true }
        : {
            accessibilityElementsHidden: true,
            importantForAccessibility: 'no' as const,
          })}
    >
      {name === 'wallet' ? (
        <>
          <Path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17a1 1 0 0 1 1 1v2" {...stroke} />
          <Rect x="3" y="7.5" width="18" height="12" rx="3" {...stroke} />
          <Path d="M16 13.5h2.5" {...stroke} />
        </>
      ) : null}
      {name === 'cal' ? (
        <>
          <Rect x="3.5" y="5" width="17" height="15.5" rx="3" {...stroke} />
          <Path d="M3.5 10h17M8 3v4M16 3v4" {...stroke} />
        </>
      ) : null}
      {name === 'target' ? (
        <>
          <Circle cx="12" cy="12" r="8.5" {...stroke} />
          <Circle cx="12" cy="12" r="4.5" {...stroke} />
          <Circle cx="12" cy="12" r="1" {...stroke} />
        </>
      ) : null}
      {name === 'activity' ? (
        <Path d="M3 12.5h4l2.5-6 4.5 11 2.5-5H21" {...stroke} />
      ) : null}
      {name === 'bell' ? (
        <>
          <Path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" {...stroke} />
          <Path d="M10 20.5a2 2 0 0 0 4 0" {...stroke} />
        </>
      ) : null}
      {name === 'logout' ? (
        <>
          <Path
            d="M14 4.5H7A2.5 2.5 0 0 0 4.5 7v10A2.5 2.5 0 0 0 7 19.5h7"
            {...stroke}
          />
          <Path d="M10.5 12H20m-3.5-3.5L20 12l-3.5 3.5" {...stroke} />
        </>
      ) : null}
      {name === 'clock' ? (
        <>
          <Circle cx="12" cy="12" r="8.5" {...stroke} />
          <Path d="M12 7.5V12l3 2" {...stroke} />
        </>
      ) : null}
      {name === 'check' ? (
        <>
          <Circle cx="12" cy="12" r="8.5" {...stroke} />
          <Path d="m8.5 12.3 2.4 2.4 4.7-5" {...stroke} />
        </>
      ) : null}
      {name === 'bag' ? (
        <>
          <Path
            d="M5 8h14l-1 11.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5z"
            {...stroke}
          />
          <Path d="M9 10V6.5a3 3 0 0 1 6 0V10" {...stroke} />
        </>
      ) : null}
      {name === 'cash' ? (
        <>
          <Rect x="2.5" y="6.5" width="19" height="11" rx="2.5" {...stroke} />
          <Circle cx="12" cy="12" r="2.5" {...stroke} />
          <Path d="M6 12h.01M18 12h.01" {...stroke} />
        </>
      ) : null}
      {name === 'cap' ? (
        <>
          <Path d="m2.5 9.5 9.5-4.5 9.5 4.5-9.5 4.5z" {...stroke} />
          <Path
            d="M6.5 11.5V16c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5v-4.5"
            {...stroke}
          />
          <Path d="M21.5 9.5V15" {...stroke} />
        </>
      ) : null}
      {name === 'plus' ? <Path d="M12 5v14M5 12h14" {...stroke} /> : null}
      {name === 'minus' ? <Path d="M5 12h14" {...stroke} /> : null}
      {name === 'back' ? <Path d="M19 12H5m6-6-6 6 6 6" {...stroke} /> : null}
      {name === 'repeat' ? (
        <>
          <Path d="M4.5 10.5A7 7 0 0 1 17 7.5l2 2" {...stroke} />
          <Path d="M19.5 5v4.5H15" {...stroke} />
          <Path d="M19.5 13.5A7 7 0 0 1 7 16.5l-2-2" {...stroke} />
          <Path d="M4.5 19v-4.5H9" {...stroke} />
        </>
      ) : null}
      {name === 'once' ? (
        <>
          <Circle cx="12" cy="12" r="8.5" {...stroke} />
          <Path d="M12 8v4l2.5 1.5" {...stroke} />
        </>
      ) : null}
      {name === 'receipt' ? (
        <>
          <Path
            d="M6 3.5h12v17l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3z"
            {...stroke}
          />
          <Path d="M9 8.5h6M9 12h6" {...stroke} />
        </>
      ) : null}
      {name === 'save' ? <Path d="M5 12.5 10 17.5 19 7" {...stroke} /> : null}
      {name === 'shield' ? (
        <>
          <Path
            d="M12 3.5 19.5 6.3v5.4c0 4.3-3 7.6-7.5 8.8-4.5-1.2-7.5-4.5-7.5-8.8V6.3z"
            {...stroke}
          />
          <Path d="m8.8 12 2.3 2.3 4.2-4.4" {...stroke} />
        </>
      ) : null}
    </Svg>
  );
}

export const kindIcon = (kind: string): LineIconName => {
  if (kind === 'income') return 'cash';
  if (kind === 'repayment' || kind === 'bill') return 'receipt';
  if (kind === 'goal') return 'target';
  return 'bag';
};

export const cadenceIcon = (cadence: string): LineIconName => {
  if (cadence === 'biweekly') return 'repeat';
  if (cadence === 'monthly') return 'cal';
  return 'once';
};
