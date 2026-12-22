import React from 'react';

type HostProps = Record<string, unknown> & { children?: React.ReactNode };

const host = (name: string) => {
  const HostComponent = ({ children, ...props }: HostProps) =>
    React.createElement(name, props, children);
  HostComponent.displayName = `Mock${name}`;
  return HostComponent;
};

const Svg = host('Svg');

export default Svg;
export { Svg };
export const Path = host('Path');
export const Circle = host('Circle');
export const Rect = host('Rect');
