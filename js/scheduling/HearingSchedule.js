/**
 * HearingSchedule  (Class Diagram: HearingSchedule, SchedulingConflict)
 * -------------------------------------------------------------
 * A recommended hearing schedule and its approval status
 * (State Diagram, Module 2):
 *
 *   Draft --submit--> Pending Approval --approve--> Approved
 *                           |
 *                    requestChanges (Judge)
 *                           v
 *                 Modification Requested --submit--> Pending Approval
 */
const ScheduleStatus = Object.freeze({
  DRAFT: "Draft",
  PENDING: "Pending Approval",
  MODIFICATION: "Modification Requested",
  APPROVED: "Approved"
});

class HearingSchedule {
  constructor(data = {}) {
    this.scheduleId = data.scheduleId || "SCH-" + Date.now();
    this.createdOn = data.createdOn || new Date().toISOString();
    this.hearings = data.hearings || [];      // [{hearingId, caseId, caseTitle, judge, courtroom, date, time}]
    this.conflicts = data.conflicts || [];    // SchedulingConflict: [{caseId, conflictType, description}]
    this.judgeNote = data.judgeNote || "";
    this.status = data.status || ScheduleStatus.DRAFT;
  }

  /** Hearings can be changed only in Draft or after the Judge asked for changes. */
  canEdit() {
    return this.status === ScheduleStatus.DRAFT || this.status === ScheduleStatus.MODIFICATION;
  }

  /** A new schedule can be generated unless one is waiting for the Judge. */
  canRegenerate() {
    return this.status !== ScheduleStatus.PENDING;
  }

  submit() {
    if (!this.canEdit()) throw new Error(`A schedule that is "${this.status}" cannot be submitted.`);
    if (!this.hearings.length) throw new Error("The schedule has no hearings to submit.");
    this.status = ScheduleStatus.PENDING;
  }

  approve() {
    if (this.status !== ScheduleStatus.PENDING) throw new Error(`A schedule that is "${this.status}" cannot be approved.`);
    this.status = ScheduleStatus.APPROVED;
  }

  requestChanges(note) {
    if (this.status !== ScheduleStatus.PENDING) throw new Error(`Changes cannot be requested for a schedule that is "${this.status}".`);
    if (!note || !note.trim()) throw new Error("Please write what needs to be changed.");
    this.judgeNote = note.trim();
    this.status = ScheduleStatus.MODIFICATION;
  }
}
