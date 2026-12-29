import { describe, expect, it } from "vitest";
import { invoiceReferences, monthlyBillingDay, monthlyCycleIsBilled, monthlyCyclesInRange, monthlyDueDate, nextMonthlyDueDate } from "./feesMetrics";

describe("invoiceReferences", () => {
  it("shows the payment references recorded when an invoice was marked paid", () => {
    expect(invoiceReferences({
      paymentTransactions: [
        { mode: "upi", amount: 100, referenceNumber: "UPI123" },
        { mode: "bank_transfer", amount: 200, referenceNumber: " NEFT456 " },
      ],
    })).toEqual(["UPI123", "NEFT456"]);
  });

  it("puts the creation reference first and drops blanks and repeats", () => {
    expect(invoiceReferences({
      referenceNumber: "PO-9",
      paymentTransactions: [{ referenceNumber: "" }, { referenceNumber: "PO-9" }, {}],
    })).toEqual(["PO-9"]);
  });

  it("returns nothing for an invoice with no references", () => {
    expect(invoiceReferences({})).toEqual([]);
    expect(invoiceReferences(null)).toEqual([]);
  });
});

describe("monthlyCycleIsBilled", () => {
  const due = (iso: string) => new Date(iso);
  const dec = due("2026-12-10T18:29:59.999Z");
  const jan = due("2027-01-10T18:29:59.999Z");

  it("raises next month when only this month is billed", () => {
    expect(monthlyCycleIsBilled(jan, dec, [{ type: "monthly", status: "paid", dueDate: dec }])).toBe(false);
  });

  it("skips the exact due date even when cancelled", () => {
    expect(monthlyCycleIsBilled(jan, dec, [{ type: "monthly", status: "cancelled", dueDate: jan }])).toBe(true);
  });

  it("skips months before an invoice already raised further ahead", () => {
    const april = due("2027-04-10T18:29:59.999Z");
    expect(monthlyCycleIsBilled(jan, dec, [{ type: "monthly", status: "unpaid", dueDate: april }])).toBe(true);
  });

  it("does not let a cancelled later invoice block the month", () => {
    const april = due("2027-04-10T18:29:59.999Z");
    expect(monthlyCycleIsBilled(jan, dec, [{ type: "monthly", status: "cancelled", dueDate: april }])).toBe(false);
  });

  it("treats a hand-made invoice on another day of the same cycle as billed", () => {
    expect(monthlyCycleIsBilled(jan, dec, [{ type: "monthly", status: "paid", dueDate: due("2027-01-04T18:30:00.000Z") }])).toBe(true);
  });

  it("counts a custom invoice paying for several months", () => {
    const pack = { type: "manual", status: "paid", issueDate: due("2026-12-01T06:00:00.000Z"), coverageMonths: 3 };
    expect(monthlyCycleIsBilled(jan, dec, [pack])).toBe(true);
    expect(monthlyCycleIsBilled(due("2027-03-10T18:29:59.999Z"), due("2027-02-10T18:29:59.999Z"), [pack])).toBe(false);
  });

  it("ignores a one-month custom invoice", () => {
    expect(monthlyCycleIsBilled(jan, dec, [{ type: "manual", status: "paid", issueDate: jan, coverageMonths: 1 }])).toBe(false);
  });
});

describe("monthly due dates at the end of a month", () => {
  const day = (year: number, month: number, date: number) => new Date(year, month - 1, date, 23, 59, 59, 999);

  it("bills February for a fee due on the 29th, 30th or 31st", () => {
    for (const date of [29, 30, 31]) {
      expect(nextMonthlyDueDate(day(2027, 1, date))).toEqual(day(2027, 2, 28));
    }
    expect(nextMonthlyDueDate(day(2028, 1, 31))).toEqual(day(2028, 2, 29));
    expect(nextMonthlyDueDate(day(2026, 12, 31))).toEqual(day(2027, 1, 31));
    expect(nextMonthlyDueDate(day(2027, 1, 10))).toEqual(day(2027, 2, 10));
  });

  it("goes back to the agreed day after a short month", () => {
    const agreed = day(2026, 10, 31);
    let due = agreed;
    const dates: Date[] = [];
    for (let i = 0; i < 6; i += 1) {
      due = nextMonthlyDueDate(due, monthlyBillingDay(due, agreed));
      dates.push(due);
    }
    expect(dates).toEqual([day(2026, 11, 30), day(2026, 12, 31), day(2027, 1, 31), day(2027, 2, 28), day(2027, 3, 31), day(2027, 4, 30)]);
  });

  it("follows a due date the fees team moved", () => {
    expect(monthlyBillingDay(day(2027, 1, 5), day(2026, 10, 31))).toBe(5);
    expect(monthlyBillingDay(day(2027, 2, 28), day(2026, 10, 15))).toBe(28);
    expect(monthlyBillingDay(day(2027, 2, 28), null)).toBe(28);
  });

  it("counts one cycle in every month", () => {
    expect(monthlyCyclesInRange(day(2027, 1, 31), day(2027, 1, 1), day(2027, 4, 30))).toHaveLength(4);
    expect(monthlyDueDate(day(2027, 1, 31), 2)).toEqual(day(2027, 3, 31));
  });
});
