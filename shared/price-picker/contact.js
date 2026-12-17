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
