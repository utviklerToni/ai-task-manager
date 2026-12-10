'use client';

import { LazyMotion, MotionConfig, domLayout } from 'motion/react';

// LazyMotion + `m` components keep the motion bundle small. domLayout is
// domAnimation plus the layout feature: in motion 15, domAnimation alone does
// not include layout animations, so `layout` props would silently do nothing.
// `strict` throws if a full `motion.*` component sneaks in.
// reducedMotion="user" turns off transform/layout animation when the OS asks.
export default function MotionProvider({
   children,
}: {
   children: React.ReactNode;
}) {
   return (
      <LazyMotion features={domLayout} strict>
         <MotionConfig reducedMotion='user'>{children}</MotionConfig>
      </LazyMotion>
   );
}
