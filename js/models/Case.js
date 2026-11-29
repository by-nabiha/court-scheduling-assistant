/**
 * Case model  (Class Diagram: Case)
 * -------------------------------------------------------------
 * Holds the information of one court case and the calculations that
 * belong to a case (waiting days, vulnerability).
 * Design principle: Single Responsibility - validation is in
 * Validation.js and storage is in CourtRepository.js.
 */
class Case {
  constructor(data = {}) {
    this.caseId = (data.caseId || "").trim().toUpperCase();
    this.caseTitle = (data.caseTitle || "").trim();
    this.caseType = data.caseType || "";
    this.filingDate = data.filingDate || "";          // "YYYY-MM-DD"
    this.petitioner = (data.petitioner || "").trim();
    this.respondent = (data.respondent || "").trim();
    this.assignedJudge = data.assignedJudge || "";
    this.isUrgent = !!data.isUrgent;
    this.urgencyReason = (data.urgencyReason || "").trim();
    const v = data.vulnerability || {};
    this.vulnerability = { minor: !!v.minor, elderly: !!v.elderly };
    this.vulnerabilityNote = (data.vulnerabilityNote || "").trim();
    this.caseStatus = data.caseStatus || CaseStatus.REGISTERED;
    this.priorityLevel = data.priorityLevel || null;  // set by the Priority Engine (Module 2)
    this.registeredBy = data.registeredBy || "";
    this.registeredOn = data.registeredOn || new Date().toISOString();
    this.lastUpdated = data.lastUpdated || new Date().toISOString();
  }

  /** FR-03: waiting time of a pending case, in days. */
  getWaitingDays(today = new Date()) {
    if (!this.filingDate) return 0;
    const [y, m, d] = this.filingDate.split("-").map(Number);
    const filed = Date.UTC(y, m - 1, d);
    const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    return Math.max(0, Math.floor((now - filed) / 86400000));
  }

  /** FR-05 / DR-04: is any party vulnerable (minor or elderly)? */
  isVulnerable() {
    return this.vulnerability.minor || this.vulnerability.elderly;
  }

  /** Returns a copy of this case with some fields changed (used for updates). */
  withChanges(changes) {
    return new Case({ ...this, ...changes, lastUpdated: new Date().toISOString() });
  }
}

/** Case lifecycle states (State Diagram, Module 2). */
const CaseStatus = Object.freeze({
  REGISTERED: "Registered",
  PRIORITIZED: "Prioritized",
  SCHEDULED: "Scheduled (Draft)",
  PENDING_APPROVAL: "Pending Approval",
  HEARING_SCHEDULED: "Hearing Scheduled"
});

/** Case types used by the court. */
const CASE_TYPES = ["Civil", "Criminal", "Family", "Property", "Rent", "Bail", "Custody", "Injunction"];

/** Court rule (DR-02): these case types are always urgent. */
const AUTO_URGENT_TYPES = ["Bail", "Custody", "Injunction"];

/** Local date as "YYYY-MM-DD" (avoids UTC shifting the day, e.g. in Pakistan UTC+5). */
function localISODate(d = new Date()) {
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
