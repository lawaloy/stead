import React, { useEffect, useRef, useState } from 'react';
import { TextInput, type TextInputProps } from 'react-native';

const asText = (value: TextInputProps['value']) =>
  value == null ? '' : String(value);

// Maestro's iOS driver types the first character, then the rest as one batch.
// A controlled field can re-render with an earlier value after that batch and
// wipe the native text. Keep the latest native text unless the parent value is
// a real external change, such as a prefill, format, or clear.
export function StableTextInput({
  value,
  onChangeText,
  ...props
}: TextInputProps) {
  const initial = asText(value);
  const [text, setText] = useState(initial);
  const latestNative = useRef(initial);
  const lastParent = useRef(initial);

  useEffect(() => {
    if (value === undefined) return;
    const next = asText(value);
    if (next === latestNative.current) {
      lastParent.current = next;
      return;
    }
    const parentIsCatchingUp = latestNative.current !== lastParent.current;
    const delayedEcho =
      parentIsCatchingUp &&
      next !== '' &&
      latestNative.current.startsWith(next);
    const initialEmptyEcho =
      parentIsCatchingUp && next === '' && lastParent.current === '';
    if (delayedEcho || initialEmptyEcho) {
      return;
    }
    latestNative.current = next;
    lastParent.current = next;
    setText(next);
  }, [value]);

  return (
    <TextInput
      {...props}
      value={value === undefined ? undefined : text}
      onChangeText={(next) => {
        latestNative.current = next;
        setText(next);
        onChangeText?.(next);
      }}
    />
  );
}
