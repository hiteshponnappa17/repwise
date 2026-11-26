import * as XLSX from "xlsx";
import {
  buildMembersWorkbook,
  formatExportDate,
  safeSpreadsheetCell,
} from "@/lib/export/members-workbook";

describe("formatExportDate", () => {
  it("formats dates as DD-MM-YYYY in Asia/Kolkata", () => {
    expect(formatExportDate(new Date("2026-01-05T00:00:00+05:30"))).toBe("05-01-2026");
    expect(formatExportDate("2026-12-31T00:00:00+05:30")).toBe("31-12-2026");
  });

  it("returns an empty string for missing or invalid dates", () => {
    expect(formatExportDate(null)).toBe("");
    expect(formatExportDate(undefined)).toBe("");
    expect(formatExportDate("not-a-date")).toBe("");
  });
});

describe("safeSpreadsheetCell", () => {
  it("neutralises formula injection prefixes", () => {
    expect(safeSpreadsheetCell("=HYPERLINK(\"http://evil\",\"x\")")).toBe(
      "'=HYPERLINK(\"http://evil\",\"x\")",
    );
    expect(safeSpreadsheetCell("+SUM(1)")).toBe("'+SUM(1)");
    expect(safeSpreadsheetCell("-2+3")).toBe("'-2+3");
    expect(safeSpreadsheetCell("@import")).toBe("'@import");
    expect(safeSpreadsheetCell("\tcmd")).toBe("'\tcmd");
  });

  it("leaves ordinary text and numbers untouched", () => {
    expect(safeSpreadsheetCell("Asha Rao")).toBe("Asha Rao");
    expect(safeSpreadsheetCell("")).toBe("");
    expect(safeSpreadsheetCell(1000)).toBe(1000);
  });
});

describe("buildMembersWorkbook", () => {
  it("creates readable sheets with member, membership and payment rows", () => {
    const workbook = buildMembersWorkbook({
      gymName: "Repwise Fitness",
      generatedAt: new Date("2026-01-05T00:00:00+05:30"),
      members: [
        {
          memberId: "MEM-001",
          name: "Asha Rao",
          phone: "9999999999",
          email: "asha@example.com",
          gender: "FEMALE",
          dateOfBirth: new Date("1995-04-02T00:00:00+05:30"),
          address: "Kolkata",
          emergencyContact: "8888888888",
          joinDate: new Date("2025-01-05T00:00:00+05:30"),
          membershipStatus: "ONGOING",
          planName: "Monthly Gym",
          startDate: new Date("2026-01-01T00:00:00+05:30"),
          expiryDate: new Date("2026-01-31T00:00:00+05:30"),
          totalFees: 1000,
          amountPaid: 600,
          balance: 400,
          lastPaymentDate: new Date("2026-01-02T00:00:00+05:30"),
          visitsLast30Days: 12,
          notes: "",
        },
      ],
      memberships: [
        {
          memberId: "MEM-001",
          memberName: "Asha Rao",
          planName: "Monthly Gym",
          startDate: new Date("2026-01-01T00:00:00+05:30"),
          endDate: new Date("2026-01-31T00:00:00+05:30"),
          amount: 1000,
        },
      ],
      payments: [
        {
          date: new Date("2026-01-02T00:00:00+05:30"),
          memberId: "MEM-001",
          memberName: "Asha Rao",
          amount: 600,
          method: "UPI",
          status: "COMPLETED",
          reference: "UPI-1",
          notes: "",
        },
      ],
      filters: {},
    });

    const parsed = XLSX.read(workbook, { type: "buffer" });
    expect(parsed.SheetNames).toEqual([
      "Summary",
      "Members",
      "Memberships",
      "Payments",
    ]);

    const members = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      parsed.Sheets.Members,
    );
    expect(members).toHaveLength(1);
    expect(members[0]["Member ID"]).toBe("MEM-001");
    expect(members[0]["Membership Expiry"]).toBe("31-01-2026");
    expect(members[0]["Balance (INR)"]).toBe(400);
  });

  it("exports a formula-like member name as literal text", () => {
    const workbook = buildMembersWorkbook({
      gymName: "Repwise Fitness",
      generatedAt: new Date("2026-01-05T00:00:00+05:30"),
      members: [
        {
          memberId: "MEM-002",
          name: '=HYPERLINK("http://evil.example","click")',
          phone: "9999999998",
          email: "",
          gender: "",
          dateOfBirth: null,
          address: "",
          emergencyContact: "",
          joinDate: null,
          membershipStatus: "ACTIVE",
          planName: "Monthly Gym",
          startDate: null,
          expiryDate: null,
          totalFees: 0,
          amountPaid: 0,
          balance: 0,
          lastPaymentDate: null,
          visitsLast30Days: 0,
          notes: "=1+1",
        },
      ],
      memberships: [],
      payments: [],
      filters: {},
    });

    const parsed = XLSX.read(workbook, { type: "buffer" });
    const members = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      parsed.Sheets.Members,
    );
    expect(members[0]["Full Name"]).toBe('\'=HYPERLINK("http://evil.example","click")');
    expect(members[0]["Notes"]).toBe("'=1+1");
  });
});
