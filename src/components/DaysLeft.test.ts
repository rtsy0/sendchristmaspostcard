import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { DaysLeft } from "./DaysLeft";

it("reserves the count's space in server HTML, so the chip doesn't grow and shift the page when it hydrates", () => {
  const html = renderToStaticMarkup(createElement(DaysLeft, { deadline: "2099-12-16T22:59:00Z", className: "left" }));
  expect(html).toMatch(/^<span class="left [^"]+" aria-hidden="true">00 days left<\/span>$/);
});
