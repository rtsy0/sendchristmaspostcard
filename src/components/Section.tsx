import type { ReactNode } from "react";
import { Container, type ContainerProps } from "./Container";
import styles from "./Section.module.css";

export type SectionProps = {
  id?: string;
  /** Background: paper (default), bright card stock, pine ink or misty green. */
  tone?: "paper" | "bright" | "pine" | "mist";
  /** id of the heading that names this section. */
  labelledBy?: string;
  width?: ContainerProps["width"];
  /** Adds the airmail stripe along the top edge. */
  airmail?: boolean;
  className?: string;
  children: ReactNode;
};

/** A full-bleed page band with vertical rhythm and a centred container. */
export function Section({ id, tone = "paper", labelledBy, width, airmail, className, children }: SectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className={`${styles.section} ${styles[tone]} ${airmail ? styles.airmail : ""} ${className ?? ""}`}
    >
      <Container width={width}>{children}</Container>
    </section>
  );
}
