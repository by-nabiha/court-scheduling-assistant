/**
 * Case validation
 * -------------------------------------------------------------
 * DESIGN PATTERN: CHAIN OF RESPONSIBILITY
 * Swimlane Iteration 3 says: "Validate case information before scheduling"
 * and "Decide whether a case is urgent". Each rule is a separate handler
 * object. A case is passed along the chain:
 *
 *   RequiredFields -> CaseIdFormat -> FilingDate -> DuplicateCase
 *                  -> Parties -> UrgencyRule
 *
 * Each handler either STOPS the chain (rule failed, error message) or
 * passes the case to the next handler. The UrgencyRule handler at the end
 * also flags Bail/Custody/Injunction cases as urgent automatically
 * (FR-04, DR-02, use case "Identify Urgent Case" <<extend>> "Register Case").
 *
 * Benefit: a new court rule = a new handler class added to the chain;
 * no existing handler changes (Open/Closed Principle).
 */
class ValidationHandler {
  constructor() { this.next = null; }
  /** Link the next handler; returns it so the chain can be built fluently. */
  setNext(handler) { this.next = handler; return handler; }
  /** Default behaviour: pass to the next handler, or finish. */
  handle(caseObj, ctx) {
    ctx.result.passed.push(this.constructor.name);
    return this.next ? this.next.handle(caseObj, ctx) : ctx.result;
  }
  fail(ctx, message) {
    ctx.result.ok = false;
    ctx.result.errors.push(message);
    ctx.result.stoppedAt = this.constructor.name;
    return ctx.result; // chain stops here
  }
}

class RequiredFieldsHandler extends ValidationHandler {
  handle(c, ctx) {
    const missing = [];
    if (!c.caseId) missing.push("Case ID");
    if (!c.caseTitle) missing.push("Case Title");
    if (!c.caseType) missing.push("Case Type");
    if (!c.filingDate) missing.push("Filing Date");
    if (!c.petitioner) missing.push("Petitioner");
    if (!c.respondent) missing.push("Respondent");
    if (!c.assignedJudge) missing.push("Assigned Judge");
    if (missing.length) return this.fail(ctx, "Required field(s) missing: " + missing.join(", "));
    return super.handle(c, ctx);
  }
}

class CaseIdFormatHandler extends ValidationHandler {
  handle(c, ctx) {
    if (!/^DC-\d{4}-\d{3}$/.test(c.caseId)) {
      return this.fail(ctx, `Case ID "${c.caseId}" must follow the format DC-YYYY-NNN (e.g. DC-2025-007).`);
    }
    return super.handle(c, ctx);
  }
}

class FilingDateHandler extends ValidationHandler {
  handle(c, ctx) {
    const today = localISODate();
    if (c.filingDate > today) return this.fail(ctx, "Filing date cannot be in the future.");
    if (c.filingDate < "1990-01-01") return this.fail(ctx, "Filing date is too old (before 1990) - please check it.");
    return super.handle(c, ctx);
  }
}

class DuplicateCaseHandler extends ValidationHandler {
  handle(c, ctx) {
    // Only relevant when registering; an update keeps the same id.
    if (ctx.mode === "create" && ctx.repository.exists(c.caseId)) {
      return this.fail(ctx, `A case with ID ${c.caseId} is already registered.`);
    }
    return super.handle(c, ctx);
  }
}

class PartiesHandler extends ValidationHandler {
  handle(c, ctx) {
    if (c.petitioner.toLowerCase() === c.respondent.toLowerCase()) {
      return this.fail(ctx, "Petitioner and respondent cannot be the same party.");
    }
    return super.handle(c, ctx);
  }
}

class UrgencyRuleHandler extends ValidationHandler {
  constructor(autoUrgentTypes = ["Bail", "Custody", "Injunction"]) {
    super();
    this.autoUrgentTypes = autoUrgentTypes; // court rule, configurable (NFR-08)
  }
  handle(c, ctx) {
    if (this.autoUrgentTypes.includes(c.caseType)) {
      if (!c.isUrgent) {
        c.isUrgent = true;
        c.urgencyReason = `Court rule: ${c.caseType} matters are urgent`;
        ctx.result.notices.push(`${c.caseType} case automatically marked URGENT by court rule.`);
      }
    } else if (c.isUrgent && !c.urgencyReason) {
      return this.fail(ctx, "Please give a reason for marking this case urgent (FR-04).");
    }
    return super.handle(c, ctx);
  }
}

/** Builds the chain in the order shown in the class comment. */
function buildCaseValidationChain() {
  const head = new RequiredFieldsHandler();
  head.setNext(new CaseIdFormatHandler())
      .setNext(new FilingDateHandler())
      .setNext(new DuplicateCaseHandler())
      .setNext(new PartiesHandler())
      .setNext(new UrgencyRuleHandler());
  return head;
}

/** Convenience wrapper used by the UI. */
function validateCase(caseObj, mode, repository) {
  const ctx = {
    mode, repository,
    result: { ok: true, errors: [], notices: [], passed: [], stoppedAt: null }
  };
  return buildCaseValidationChain().handle(caseObj, ctx);
}
