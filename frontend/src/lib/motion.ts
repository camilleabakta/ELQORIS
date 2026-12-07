// Mêmes valeurs que --dur-* / --ease-out (tokens.css). MotionConfig reducedMotion="user" coupe les transforms.
export const dur = { fast: 0.12, base: 0.18, slow: 0.24, countup: 0.45 } as const; // countup : compteurs (count-up), seule durée > 240 ms
export const easeOut = [0.16, 1, 0.3, 1] as const;
export const tapScale = { scale: 0.98 } as const;
