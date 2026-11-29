/**
 * Scheduling engine  (FR-08 Judge Availability, FR-09 Courtroom Availability,
 *                     FR-10 Schedule Generation, FR-11 Conflict Detection,
 *                     FR-12 Rescheduling, FR-13 Approval, FR-14 Override,
 *                     DR-05, DR-06, DR-07)
 * -------------------------------------------------------------
 *   ConflictDetector  - checks one hearing for clashes / leave / weekends
 *   Scheduler         - places ranked cases into free slots
 *   SchedulingService - the functions the Administrator and Judge portals call
 */
const TIME_SLOTS = ["09:00", "11:00", "14:00"];

const DateUtil = {
  parse(iso) { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); },
  addDays(iso, n) { const d = DateUtil.parse(iso); d.setDate(d.getDate() + n); return localISODate(d); },
  isWeekend(iso) { const day = DateUtil.parse(iso).getDay(); return day === 0 || day === 6; },
  /** `count` working days (Mon-Fri) starting from `startIso`. */
  workingDays(startIso, count) {
    const out = [];
    let d = startIso;
    while (out.length < count) { if (!DateUtil.isWeekend(d)) out.push(d); d = DateUtil.addDays(d, 1); }
    return out;
  },
  nextWorkingDay() {
    let d = DateUtil.addDays(localISODate(), 1);
    while (DateUtil.isWeekend(d)) d = DateUtil.addDays(d, 1);
    return d;
  },
  pretty(iso) {
    return DateUtil.parse(iso).toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
  }
};

/** FR-11: finds every conflict for one hearing. Returns a list of messages (empty = OK). */
class ConflictDetector {
  constructor(repo) { this.repo = repo; }
  check(h, otherHearings) {
    const problems = [];
    if (!h.date || !h.time || !h.courtroom) return ["Date, time and courtroom are required."];
    if (h.date < localISODate()) problems.push("The hearing date is in the past.");
    if (DateUtil.isWeekend(h.date)) problems.push("The court does not sit on weekends.");
    if (this.repo.isJudgeOnLeave(h.judge, h.date)) problems.push(`${h.judge} is on leave on ${DateUtil.pretty(h.date)}.`);
    const same = otherHearings.filter(o => o.hearingId !== h.hearingId && o.date === h.date && o.time === h.time);
    const judgeClash = same.find(o => o.judge === h.judge);
    if (judgeClash) problems.push(`${h.judge} already has case ${judgeClash.caseId} at ${h.time}.`);
    const roomClash = same.find(o => o.courtroom === h.courtroom);
    if (roomClash) problems.push(`${h.courtroom} is already used by case ${roomClash.caseId} at ${h.time}.`);
    return problems;
  }
}

/** FR-10: builds a recommended schedule in priority order without conflicts. */
class Scheduler {
  constructor(repo) { this.repo = repo; this.detector = new ConflictDetector(repo); }

  generate(rankedRows, startDate, numberOfDays) {
    const days = DateUtil.workingDays(startDate, numberOfDays);
    const booked = [...this.repo.officialHearings];   // approved hearings are fixed
    const hearings = [];
    const conflicts = [];
    let counter = 1;

    rankedRows.forEach(row => {
      const c = row.caseObj;
      let placed = null;
      for (const date of days) {
        if (this.repo.isJudgeOnLeave(c.assignedJudge, date)) continue;
        for (const time of TIME_SLOTS) {
          for (const room of this.repo.getCourtrooms()) {
            const candidate = { hearingId: `H${counter}`, caseId: c.caseId, caseTitle: c.caseTitle,
              judge: c.assignedJudge, courtroom: room, date, time, rank: row.rank };
            if (this.detector.check(candidate, booked.concat(hearings)).length === 0) { placed = candidate; break; }
          }
          if (placed) break;
        }
        if (placed) break;
      }
      if (placed) { hearings.push(placed); counter++; }
      else conflicts.push({ caseId: c.caseId, conflictType: "No free slot",
        description: `${c.assignedJudge} has no free slot/courtroom in the selected ${numberOfDays} working day(s).` });
    });
    return { hearings, conflicts };
  }
}

/** Functions used by the Administrator and Judge portals. */
const SchedulingService = {
  repo() { return CourtRepository.getInstance(); },

  getSchedule() {
    const d = this.repo().scheduleData;
    return d ? new HearingSchedule(d) : null;
  },
  _store(schedule) { this.repo().scheduleData = { ...schedule }; this.syncCaseStatuses(); },

  /** Ranked backlog with the currently selected priority rule. */
  rankedBacklog() {
    const engine = new PriorityEngine(strategyByKey(this.repo().settings.priorityStrategy));
    return engine.rank(this.repo().getAll());
  },

  setPriorityStrategy(key, user) {
    this.repo().settings.priorityStrategy = key;
    this.repo().save();
    eventBus.publish(Events.PRIORITY_APPLIED, { user, message: `Priority rule changed to "${strategyByKey(key).label}".` });
  },

  /** FR-06/07: store the computed priority level on every pending case. */
  applyPriorities(user) {
    const rows = this.rankedBacklog();
    rows.forEach(r => { r.caseObj.priorityLevel = r.level; });
    this.syncCaseStatuses();
    eventBus.publish(Events.PRIORITY_APPLIED, { user, message: `Priorities applied to ${rows.length} pending case(s).` });
    return rows.length;
  },

  generate(startDate, numberOfDays, user) {
    const current = this.getSchedule();
    if (current && !current.canRegenerate()) throw new Error(`The current schedule is "${current.status}" - wait for the Judge's decision.`);
    if (!this.repo().getCourtrooms().length) throw new Error("Add at least one courtroom first.");
    if (!startDate) throw new Error("Choose a start date.");
    if (startDate < localISODate()) throw new Error("The start date cannot be in the past.");
    const official = new Set(this.repo().officialHearings.map(h => h.caseId));
    const rows = this.rankedBacklog().filter(r => !official.has(r.caseObj.caseId));
    if (!rows.length) throw new Error("There are no pending cases to schedule.");

    const { hearings, conflicts } = new Scheduler(this.repo()).generate(rows, startDate, numberOfDays);
    const schedule = new HearingSchedule({ hearings, conflicts });   // starts as Draft
    this._store(schedule);
    eventBus.publish(Events.SCHEDULE_GENERATED, { user,
      message: `Draft schedule generated: ${hearings.length} hearing(s), ${conflicts.length} case(s) without a slot.` });
    return schedule;
  },

  /** FR-12 / FR-14: manual change of one hearing, checked for conflicts first. */
  reschedule(hearingId, changes, reason, user) {
    const schedule = this.getSchedule();
    if (!schedule || !schedule.canEdit()) throw new Error("Hearings can only be changed while the schedule is a Draft or has changes requested.");
    if (!reason || !reason.trim()) throw new Error("Please give a reason for the change.");
    const h = schedule.hearings.find(x => x.hearingId === hearingId);
    if (!h) throw new Error("Hearing not found.");
    const updated = { ...h, ...changes };
    const others = schedule.hearings.concat(this.repo().officialHearings);
    const problems = new ConflictDetector(this.repo()).check(updated, others);
    if (problems.length) return problems;                                 // conflicts -> not saved
    Object.assign(h, changes);
    this._store(schedule);
    eventBus.publish(Events.HEARING_RESCHEDULED, { user, reason: reason.trim(),
      message: `Hearing for ${h.caseId} moved to ${DateUtil.pretty(h.date)} ${h.time}, ${h.courtroom}.` });
    return [];
  },

  submit(user) {
    const s = this.getSchedule();
    if (!s) throw new Error("Generate a schedule first.");
    s.submit();
    this._store(s);
    eventBus.publish(Events.SCHEDULE_SUBMITTED, { user,
      message: `Hearing schedule with ${s.hearings.length} hearing(s) submitted for the Judge's approval.` });
  },

  approve(user) {
    const s = this.getSchedule();
    if (!s) throw new Error("There is no schedule to approve.");
    s.approve();
    this.repo().officialHearings = this.repo().officialHearings.concat(s.hearings);
    this._store(s);
    eventBus.publish(Events.SCHEDULE_APPROVED, { user,
      message: `Hearing schedule approved: ${s.hearings.length} hearing(s) are now official.` });
  },

  requestChanges(note, user) {
    const s = this.getSchedule();
    if (!s) throw new Error("There is no schedule to review.");
    s.requestChanges(note);
    this._store(s);
    eventBus.publish(Events.CHANGES_REQUESTED, { user,
      message: `Judge requested changes to the schedule: "${note.trim()}"` });
  },

  /** Keeps each case's status in line with the state diagram. */
  syncCaseStatuses() {
    const repo = this.repo();
    const official = new Set(repo.officialHearings.map(h => h.caseId));
    const s = repo.scheduleData;
    const inSchedule = new Set(s && s.status !== ScheduleStatus.APPROVED ? s.hearings.map(h => h.caseId) : []);
    repo.cases.forEach(c => {
      if (official.has(c.caseId)) c.caseStatus = CaseStatus.HEARING_SCHEDULED;
      else if (inSchedule.has(c.caseId)) c.caseStatus = s.status === ScheduleStatus.DRAFT ? CaseStatus.SCHEDULED : CaseStatus.PENDING_APPROVAL;
      else if (c.priorityLevel) c.caseStatus = CaseStatus.PRIORITIZED;
      else c.caseStatus = CaseStatus.REGISTERED;
    });
    repo.save();
  }
};
