import { createElement } from "react";

type JsonLdProps = {
  data: object;
  nonce?: string;
};

export function JsonLd({ data, nonce }: JsonLdProps) {
  return createElement("script", {
    type: "application/ld+json",
    nonce,
    dangerouslySetInnerHTML: { __html: JSON.stringify(data).replace(/</g, "\\u003c") },
  });
}
