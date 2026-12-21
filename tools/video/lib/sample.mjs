// Sample copy (D-066). The same rule as the composer's quality check, "No sample copy left" (SAMPLE_RE in
// src/composer/audit.js); a test keeps the two the same.
export const SAMPLE_RE = /\b(sample|placeholder|lorem ipsum|example)\b|לדוגמה|לדוגמא|להחלפה|ממלא/i;

/** The names of the parts whose text is sample copy, from [{name, text}]. */
export const sampleParts = (parts) => parts.filter((p) => SAMPLE_RE.test(String(p.text || ''))).map((p) => p.name);
