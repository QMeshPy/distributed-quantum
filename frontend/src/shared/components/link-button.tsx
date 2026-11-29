import type { ComponentProps } from "react";
import Link from "next/link";
import type { ButtonSize, ButtonVariant } from "@/components/arc/button/button";
import styles from "@/components/arc/button/button.module.css";
import { cn } from "@/lib/utils";

type LinkButtonProps = ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize };

export function LinkButton({ variant = "primary", size = "md", className, ...props }: LinkButtonProps) {
  return <Link {...props} className={cn(styles.button, styles[variant], styles[size], className)} />;
}
