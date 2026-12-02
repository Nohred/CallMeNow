import { describe, expect, it } from "vitest";
import { mascotFor, mascotsFor } from "./mascot";
import { inPlace, placeFor } from "./place";

describe("placeFor", () => {
  it("names countries, not cities", () => {
    expect(placeFor("America/Mexico_City")).toBe("Mexico");
    expect(placeFor("America/Cancun")).toBe("Mexico");
    expect(placeFor("Europe/Amsterdam")).toBe("Netherlands");
    expect(inPlace("Europe/Amsterdam")).toBe("in the Netherlands");
    expect(inPlace("America/Mexico_City")).toBe("in Mexico");
  });

  it("falls back to the readable zone name", () => {
    expect(placeFor("America/New_York")).toBe("New York");
    expect(placeFor("UTC")).toBe("UTC");
  });
});

describe("mascots", () => {
  it("gives the Americas the dinosaur and everyone else the clownfish", () => {
    expect(mascotFor("America/Mexico_City")).toBe("dino");
    expect(mascotFor("Europe/Amsterdam")).toBe("fish");
    expect(mascotsFor("America/Mexico_City", "Europe/Amsterdam")).toEqual({ viewer: "dino", partner: "fish" });
    expect(mascotsFor("Europe/Amsterdam", "America/Mexico_City")).toEqual({ viewer: "fish", partner: "dino" });
  });

  it("keeps the two apart when both are in the same region", () => {
    expect(mascotsFor("Europe/Amsterdam", "Europe/Lisbon")).toEqual({ viewer: "fish", partner: "dino" });
    expect(mascotsFor("America/Mexico_City", "America/New_York")).toEqual({ viewer: "dino", partner: "fish" });
  });
});
