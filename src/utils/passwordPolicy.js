const COMMON_PASSWORDS = [
  "password", "passw0rd", "password123", "welcome", "welcome123", "admin123",
  "administrator", "qwerty", "qwerty123", "letmein", "iloveyou", "changeme",
  "grambasket", "employee", "testuser", "12345678", "123456789", "abcdefg",
  "default", "pass123", "gbt12345",
];

function hasSerialOrRepeated(pw = "") {
  const low = String(pw).toLowerCase();
  const rows = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
  for (let i = 0; i < low.length - 3; i += 1) {
    const a = low[i];
    const b = low[i + 1];
    const c = low[i + 2];
    const d = low[i + 3];
    if (a === b && b === c && c === d) return true;
    if (/[a-z0-9]/.test(a) && /[a-z0-9]/.test(b) && /[a-z0-9]/.test(c) && /[a-z0-9]/.test(d)) {
      const d1 = b.charCodeAt(0) - a.charCodeAt(0);
      const d2 = c.charCodeAt(0) - b.charCodeAt(0);
      const d3 = d.charCodeAt(0) - c.charCodeAt(0);
      if ((d1 === 1 && d2 === 1 && d3 === 1) || (d1 === -1 && d2 === -1 && d3 === -1)) return true;
    }
    const seg = low.slice(i, i + 4);
    const rev = seg.split("").reverse().join("");
    if (rows.some((r) => r.includes(seg) || r.includes(rev))) return true;
  }
  return false;
}

function containsPersonalOrCommon(pw = "", context = {}) {
  const low = String(pw).toLowerCase();
  const alnum = low.replace(/[^a-z0-9]/g, "");
  const isCommon = COMMON_PASSWORDS.some((w) => low.includes(w) || alnum.includes(w));
  const tokens = new Set();
  String(context.fullName || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .forEach((t) => {
      if (t.length >= 3) tokens.add(t);
    });
  const code = String(context.employeeCode || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  if (code.length >= 3) tokens.add(code);
  String(context.email || "")
    .toLowerCase()
    .split("@")[0]
    .split(/[^a-z0-9]+/)
    .forEach((t) => {
      if (t.length >= 3) tokens.add(t);
    });
  const hasName = Array.from(tokens).some((t) => low.includes(t));
  return { isCommon, hasName };
}

export function getPasswordChecks(pw = "", context = {}) {
  const s = String(pw || "");
  const { isCommon, hasName } = containsPersonalOrCommon(s, context);
  const hasSeq = hasSerialOrRepeated(s);
  return [
    { key: "len", label: "More than 8 characters (min 9 chars)", ok: s.length > 8 },
    { key: "upper", label: "1+ uppercase letter (A-Z)", ok: /[A-Z]/.test(s) },
    { key: "lower", label: "1+ lowercase letter (a-z)", ok: /[a-z]/.test(s) },
    { key: "digit", label: "1+ number (0-9)", ok: /[0-9]/.test(s) },
    { key: "symbol", label: "1+ special character (@#$!%&*...)", ok: /[^A-Za-z0-9]/.test(s) },
    { key: "noName", label: "Does not contain your name, ID, or email", ok: s.length > 0 && !hasName },
    { key: "noCommon", label: "Not a common/dictionary password", ok: s.length > 0 && !isCommon },
    { key: "noSerial", label: "No serial/keyboard sequences (123, abc, qwe, aaa)", ok: s.length > 0 && !hasSeq },
  ];
}

export function isStrongPassword(pw = "", context = {}) {
  return getPasswordChecks(pw, context).every((c) => c.ok);
}
