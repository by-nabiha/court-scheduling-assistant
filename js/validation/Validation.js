/**
 * Case validation  (Swimlane Iteration 3: "Validate case information",
 *                   "Decide whether a case is urgent"; FR-04, DR-02)
 * -------------------------------------------------------------
 * Checks a case before it is saved. Returns
 *   { ok: true/false, errors: [...], notices: [...] }
 * Bail, Custody and Injunction cases are marked urgent automatically.
 */
function validateCase(c, mode, repository) {
  const result = { ok: true, errors: [], notices: [] };
  const fail = msg => { result.ok = false; result.errors.push(msg); return result; };

  // 1. required fields
  const missing = [];
  if (!c.caseId) missing.push("Case ID");
  if (!c.caseTitle) missing.push("Case Title");
  if (!c.caseType) missing.push("Case Type");
  if (!c.filingDate) missing.push("Filing Date");
  if (!c.petitioner) missing.push("Petitioner");
  if (!c.respondent) missing.push("Respondent");
  if (!c.assignedJudge) missing.push("Assigned Judge");
  if (missing.length) return fail("Required field(s) missing: " + missing.join(", "));

  // 2. case id format
  if (!/^DC-\d{4}-\d{3}$/.test(c.caseId)) {
    return fail(`Case ID "${c.caseId}" must follow the format DC-YYYY-NNN (e.g. DC-2026-007).`);
  }

  // 3. filing date
  if (c.filingDate > localISODate()) return fail("Filing date cannot be in the future.");
  if (c.filingDate < "1990-01-01") return fail("Filing date is too old (before 1990) - please check it.");

  // 4. duplicate case (only when registering a new case)
  if (mode === "create" && repository.exists(c.caseId)) {
    return fail(`A case with ID ${c.caseId} is already registered.`);
  }

  // 5. parties
  if (c.petitioner.toLowerCase() === c.respondent.toLowerCase()) {
    return fail("Petitioner and respondent cannot be the same party.");
  }

  // 6. urgency rule
  if (AUTO_URGENT_TYPES.includes(c.caseType)) {
    if (!c.isUrgent) {
      c.isUrgent = true;
      c.urgencyReason = `Court rule: ${c.caseType} matters are urgent`;
      result.notices.push(`${c.caseType} case automatically marked URGENT by court rule.`);
    }
  } else if (c.isUrgent && !c.urgencyReason) {
    return fail("Please give a reason for marking this case urgent.");
  }
  return result;
}
