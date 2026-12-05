import { describe, expect, it } from "vitest";
import { addressLines } from "./layout";

describe("addressLines on preview backs", () => {
  it("writes US and Canadian addresses as City, ST ZIP", () => {
    expect(addressLines({ name: "Joan Miller", line1: "123 Maple Street", city: "Columbus", state: "OH", postalCode: "43215", country: "US" }))
      .toEqual(["Joan Miller", "123 Maple Street", "Columbus, OH 43215", "UNITED STATES"]);
    expect(addressLines({ name: "A B", line1: "1 Rue Main", city: "Toronto", state: "ON", postalCode: "M5V 2T6", country: "CA" }))
      .toEqual(["A B", "1 Rue Main", "Toronto, ON M5V 2T6", "CANADA"]);
  });

  it("writes Australian addresses as CITY STATE POSTCODE", () => {
    expect(addressLines({ name: "A B", line1: "1 George St", city: "Sydney", state: "NSW", postalCode: "2000", country: "AU" }))
      .toEqual(["A B", "1 George St", "SYDNEY NSW 2000", "AUSTRALIA"]);
  });

  it("puts the UK and Irish postcode on its own line after the town", () => {
    expect(addressLines({ name: "May", line1: "1 Example Road", city: "London", postalCode: "SW1A 1AA", country: "GB" }))
      .toEqual(["May", "1 Example Road", "London", "SW1A 1AA", "UNITED KINGDOM"]);
  });

  it("keeps postcode before the city elsewhere", () => {
    expect(addressLines({ name: "Ingrid Weber", line1: "Musterstraße 1", line2: "", city: "Berlin", postalCode: "10115", country: "DE" }))
      .toEqual(["Ingrid Weber", "Musterstraße 1", "10115 Berlin", "GERMANY"]);
  });
});
