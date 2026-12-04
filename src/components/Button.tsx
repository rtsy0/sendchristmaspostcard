import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./Button.module.css";

export type ButtonProps = {
  href: string;
  children: ReactNode;
  /** primary = cranberry fill; secondary = outlined; quiet = text link with underline. */
  variant?: "primary" | "secondary" | "quiet";
  /** Use light outlines/text when the button sits on pine. */
  onDark?: boolean;
  size?: "md" | "lg";
  className?: string;
};

/** A link styled as a button. Internal hrefs use next/link; others a plain anchor. */
export function Button({ href, children, variant = "primary", onDark, size = "md", className }: ButtonProps) {
  const cls = `${styles.button} ${styles[variant]} ${styles[size]} ${onDark ? styles.onDark : ""} ${className ?? ""}`;
  if (href.startsWith("/") || href.startsWith("#")) {
    return (
      <Link href={href} className={cls}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} className={cls}>
      {children}
    </a>
  );
}
