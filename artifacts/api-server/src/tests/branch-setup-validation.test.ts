import { describe, expect, it } from "vitest";
import { REQUIRED_BRANCH_TEXT_FIELDS, validateBranchSetup, validatePackageIngredients } from "../lib/branchSetup";

const complete = {
  name: "فرع", nameEn: "Branch", summary: "وصف", summaryEn: "Description",
  cuisineType: "عربي", cuisineTypeEn: "Arabic", cityEn: "Riyadh", cityId: 1,
  kind: "restaurant", phone: "0500000000", email: "branch@example.test",
  googleMapsUrl: "https://maps.google.com", commercialRegName: "شركة",
  commercialRegNumber: "1234567890", logoUrl: "/api/storage/objects/uploads/1.png",
  commercialRegImageUrl: "/api/storage/objects/uploads/1.pdf",
  shopLicenseNumber: "LIC-2026-1234",
  shopLicenseImageUrl: "/api/storage/objects/uploads/2.pdf",
  agreementFileUrl: "/api/storage/objects/uploads/3.pdf", imageUrls: ["/api/storage/objects/uploads/4.png"],
};

describe("Required bilingual branch setup", () => {
  it("accepts a complete setup", () => expect(validateBranchSetup(complete)).toBeNull());
  it.each([...REQUIRED_BRANCH_TEXT_FIELDS, "cityId"])("rejects missing %s", (field) => {
    const data: Record<string, unknown> = { ...complete };
    delete data[field];
    expect(validateBranchSetup(data)).toContain(field);
  });
  it("rejects blank translations but allows omitted removed attachments", () => {
    expect(validateBranchSetup({ ...complete, nameEn: " ", imageUrls: [] })).toContain("nameEn");
    const { logoUrl, agreementFileUrl, imageUrls, ...settings } = complete;
    expect(validateBranchSetup(settings)).toBeNull();
    expect(validateBranchSetup({ ...settings, imageUrls: [] })).toBeNull();
  });
});
describe("Package components by venue kind", () => {
  it("requires four for restaurants", () => {
    expect(validatePackageIngredients("أرز، دجاج، سلطة", "restaurant")).toBeTruthy();
    expect(validatePackageIngredients("أرز، دجاج، سلطة، ماء", "restaurant")).toBeNull();
  });
  it("requires three for cafes and supports the exact requested example", () => {
    expect(validatePackageIngredients("لاتيه. ماء", "cafe")).toBeTruthy();
    expect(validatePackageIngredients("لاتيه. ماء. كعكه", "cafe")).toBeNull();
  });
  it("supports bilingual separators without counting empty entries", () => {
    expect(validatePackageIngredients("Rice;\nChicken، Salad. Water", "restaurant")).toBeNull();
    expect(validatePackageIngredients("،،،..;\n", "cafe")).toBeTruthy();
  });
});
