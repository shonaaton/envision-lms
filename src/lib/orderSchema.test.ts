import { describe, expect, it } from "vitest";
import { orderSchema } from "./validation";

const refId = "64b7f0c2a1b2c3d4e5f60718";

describe("orderSchema", () => {
  it("accepts an invoice and ignores a price from the browser", () => {
    expect(orderSchema.parse({ purpose: "invoice", refId, amount: 100 })).toEqual({ purpose: "invoice", refId });
  });

  it("refuses anything whose price the server does not set", () => {
    for (const purpose of ["enrollment", "booking", "tournament", "other"]) {
      expect(orderSchema.safeParse({ purpose, refId, amount: 100 }).success).toBe(false);
    }
    expect(orderSchema.safeParse({ purpose: "invoice", amount: 100 }).success).toBe(false);
  });
});
