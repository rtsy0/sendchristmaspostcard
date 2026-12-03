import type { ReactNode } from "react";
import styles from "./Container.module.css";

export type ContainerProps = {
  children: ReactNode;
  /** narrow ≈ 44rem reading column, default ≈ 72rem, wide ≈ 84rem. */
  width?: "narrow" | "default" | "wide";
  className?: string;
};

/** Centres content with the site gutter. */
export function Container({ children, width = "default", className }: ContainerProps) {
  return <div className={`${styles.container} ${styles[width]} ${className ?? ""}`}>{children}</div>;
}
