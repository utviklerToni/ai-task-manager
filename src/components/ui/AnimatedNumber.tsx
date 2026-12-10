'use client';

import { useEffect } from 'react';
import {
   animate,
   m,
   useMotionValue,
   useReducedMotionConfig,
   useTransform,
} from 'motion/react';

// Counts from the previous value to the new one. Renders the final number on
// the server and jumps straight to it when reduced motion is on.
export default function AnimatedNumber({
   value,
   className,
}: {
   value: number;
   className?: string;
}) {
   const reduceMotion = useReducedMotionConfig();
   const motionValue = useMotionValue(value);
   const rounded = useTransform(motionValue, (v) => Math.round(v));

   useEffect(() => {
      if (reduceMotion) {
         motionValue.set(value);
         return;
      }
      const controls = animate(motionValue, value, {
         duration: 0.5,
         ease: 'easeOut',
      });
      return () => controls.stop();
   }, [value, reduceMotion, motionValue]);

   return <m.span className={`tabular-nums ${className ?? ''}`}>{rounded}</m.span>;
}
