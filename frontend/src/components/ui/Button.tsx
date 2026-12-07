import { motion, type HTMLMotionProps } from "framer-motion";
import { dur, easeOut, tapScale } from "../../lib/motion";

type Variant = "primary" | "ghost";

const styles: Record<Variant, string> = {
  primary: "bg-brand text-on-brand font-semibold hover:opacity-90",
  ghost: "border border-line bg-panel text-fg hover:border-fg-2",
};

export function Button({ variant = "ghost", className = "", ...rest }: HTMLMotionProps<"button"> & { variant?: Variant }) {
  return (
    <motion.button
      type="button"
      whileTap={tapScale}
      transition={{ duration: dur.fast, ease: easeOut }}
      className={`inline-flex min-h-9 items-center justify-center gap-2 rounded-md px-3 text-sm transition-colors duration-fast ease-out disabled:cursor-not-allowed disabled:opacity-40 ${styles[variant]} ${className}`}
      {...rest}
    />
  );
}
