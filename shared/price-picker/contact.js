// Enskild firma och organisationsnummer med eller utan sekelsiffror.
export function organizationNumber(value) {
  const match = /^(?:16|19|20)?(\d{6})-?(\d{4})$/.exec(value);
  if (!match) return null;
  const digits = match[1] + match[2];
  const sum = [...digits].reduce((total, digit, index) => {
    const n = Number(digit) * (index % 2 === 0 ? 2 : 1);
    return total + (n > 9 ? n - 9 : n);
  }, 0);
  return digits !== "0000000000" && sum % 10 === 0 ? digits : null;
}

// Visar nummertypen enligt samma tumregel som i kundens formulär.
export function organizationType(digits) {
  if (!digits) return "";
  return Number(digits[2]) >= 2 ? "Juridisk person" : "Enskild firma";
}

const threeDigitCodes = new Set([
  "010",
  "011",
  "013",
  "016",
  "018",
  "019",
  "020",
  "021",
  "023",
  "026",
  "031",
  "033",
  "035",
  "036",
  "040",
  "042",
  "044",
  "046",
  "054",
  "060",
  "063",
  "090",
]);

export function formatSwedishPhone(value) {
  const raw = (value || "").trim();
  const digits = raw.replace(/[\s().-]/g, "").replace(/^(?:\+46|0046)0?/, "0");
  if (!/^0[1-9]\d{5,10}$/.test(digits)) return raw;
  let length = 4;
  if (digits.startsWith("08")) length = 2;
  else if (
    digits.startsWith("07") ||
    (threeDigitCodes.has(digits.slice(0, 3)) && !digits.startsWith("0900"))
  )
    length = 3;
  else if (digits.length < 8) return raw;
  const local = digits.slice(length);
  const formatted = local
    .replace(/^(\d{3})(\d{2})$/, "$1 $2")
    .replace(/^(\d{2,3})(\d{2,3})(\d{2})$/, "$1 $2 $3");
  return digits.slice(0, length) + "-" + formatted;
}

export function validPhone(phone) {
  return (
    typeof phone === "string" &&
    phone.length <= 30 &&
    /^\+?[\d ()-]+$/.test(phone) &&
    /^\d{6,15}$/.test(phone.replace(/\D/g, ""))
  );
}

export function companyFields(form) {
  return Object.fromEntries(
    [
      "company",
      "popularName",
      "orgNr",
      "name",
      "phone",
      "email",
      "invoiceEmail",
      "reference",
    ]
      .filter((key) => form[key])
      .map((key) => [key, form[key]]),
  );
}
