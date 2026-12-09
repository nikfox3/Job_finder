import { describe, expect, it } from "vitest";
import { annualize, needsOffice, salaryBand, salaryFromText, skippedTitle, titleList } from "@/lib/filters";
import { parseGreenhousePay } from "@/lib/sources/companies";

const pay = (min: number | null, max: number | null, currency: string | null = "USD") => ({ salary_min: min, salary_max: max, currency });

describe("salaryBand", () => {
  it("compares the top of the range to your minimum", () => {
    expect(salaryBand(pay(80_000, 95_000), 90_000)).toBe("meets");
    expect(salaryBand(pay(60_000, 85_000), 90_000)).toBe("below");
    expect(salaryBand(pay(100_000, null), 90_000)).toBe("meets");
  });

  it("counts hourly and monthly pay over a year", () => {
    expect(annualize(50)).toBe(104_000);
    expect(annualize(8_000)).toBe(96_000);
    expect(salaryBand(pay(40, 50), 90_000)).toBe("meets");
    expect(salaryBand(pay(30, 40), 90_000)).toBe("below");
  });

  it("treats missing pay and other currencies as unlisted", () => {
    expect(salaryBand(pay(null, null), 90_000)).toBe("unlisted");
    expect(salaryBand(pay(70_000, 90_000, "EUR"), 90_000)).toBe("unlisted");
    expect(salaryBand(pay(60_000, 70_000, null), 90_000)).toBe("below");
  });

  it("lets everything with a salary through when there's no minimum", () => {
    expect(salaryBand(pay(40_000, 50_000), 0)).toBe("meets");
  });
});

describe("salaryFromText", () => {
  it("finds a yearly range in a posting", () => {
    expect(salaryFromText("<p>The base salary range for this role is $120,000 — $150,000 USD.</p>")).toEqual({ min: 120_000, max: 150_000, currency: "USD" });
    expect(salaryFromText("Pay: $95k-$125k plus equity")).toEqual({ min: 95_000, max: 125_000, currency: "USD" });
    expect(salaryFromText("Compensation: $110,000 per year")).toEqual({ min: 110_000, max: 110_000, currency: "USD" });
  });

  it("keeps hourly pay hourly and turns monthly pay into yearly", () => {
    expect(salaryFromText("Rate: $55 - $70/hr, 6 month contract")).toEqual({ min: 55, max: 70, currency: "USD" });
    expect(salaryFromText("$8,000 to $9,000 per month")).toEqual({ min: 96_000, max: 108_000, currency: "USD" });
  });

  it("ignores dollar amounts that aren't pay", () => {
    expect(salaryFromText("We raised $40,000,000 in our Series B and offer a $1,000 learning stipend.")).toBeNull();
    expect(salaryFromText("Work from anywhere with a $500 home office budget.")).toBeNull();
    expect(salaryFromText(null)).toBeNull();
  });
});

describe("needsOffice", () => {
  const job = (title: string, location: string | null, description: string | null = null) => ({ title, location, description });

  it("catches hybrid and onsite roles", () => {
    expect(needsOffice(job("Product Designer (Hybrid)", "San Francisco"))).toBe(true);
    expect(needsOffice(job("UX Designer", "Austin, TX - Onsite"))).toBe(true);
    expect(needsOffice(job("UX Designer", "Remote, US", "<p>This is a hybrid role with 3 days a week in the office.</p>"))).toBe(true);
    expect(needsOffice(job("UX Designer", "Remote", "You must live within commuting distance of our Denver office."))).toBe(true);
  });

  it("keeps fully remote roles", () => {
    expect(needsOffice(job("Senior Product Designer", "Remote - US", "We're a remote-first team."))).toBe(false);
    expect(needsOffice(job("Product Designer", "Remote or hybrid, New York"))).toBe(false);
  });
});

describe("skippedTitle", () => {
  const skips = titleList("graphic designer, intern, design engineer");

  it("matches whole words only", () => {
    expect(skippedTitle("Senior Graphic Designer", skips)).toBe("graphic designer");
    expect(skippedTitle("UX Design Intern", skips)).toBe("intern");
    expect(skippedTitle("Product Designer, Internal Tools", skips)).toBeNull();
    expect(skippedTitle("Product Designer, International Growth", skips)).toBeNull();
  });
});

describe("parseGreenhousePay", () => {
  it("prefers the US dollar range and converts cents", () => {
    const data = {
      pay_input_ranges: [
        { min_cents: 9_000_000, max_cents: 11_000_000, currency_type: "CAD" },
        { min_cents: 10_500_000, max_cents: 13_000_000, currency_type: "USD" },
      ],
    };
    expect(parseGreenhousePay(data)).toEqual({ min: 105_000, max: 130_000, currency: "USD" });
  });

  it("returns nothing when a job has no pay range", () => {
    expect(parseGreenhousePay({ id: 1, title: "Designer" })).toBeNull();
    expect(parseGreenhousePay({ pay_input_ranges: [] })).toBeNull();
  });
});
