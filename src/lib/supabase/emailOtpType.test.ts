import { describe, expect, it } from "vitest";
import { parseEmailOtpType } from "./emailOtpType";

describe("parseEmailOtpType", () => {
  it("accetta i tipi dei link nelle mail", () => {
    expect(parseEmailOtpType("email")).toBe("email");
    expect(parseEmailOtpType("signup")).toBe("signup");
    expect(parseEmailOtpType("email_change")).toBe("email_change");
    expect(parseEmailOtpType("recovery")).toBe("recovery");
  });

  it("rifiuta valori mancanti o sconosciuti", () => {
    expect(parseEmailOtpType(null)).toBeNull();
    expect(parseEmailOtpType("")).toBeNull();
    expect(parseEmailOtpType("sms")).toBeNull();
    expect(parseEmailOtpType("EMAIL")).toBeNull();
  });
});
