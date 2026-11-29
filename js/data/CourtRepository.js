/**
 * CourtRepository
 * -------------------------------------------------------------
 * DESIGN PATTERN: SINGLETON
 * All three portals (Clerk, Administrator, Judge) must work on the SAME
 * data: cases, judges, courtrooms, judge leave, the hearing schedule,
 * the audit trail and notifications. CourtRepository.getInstance() always
 * returns the one shared instance; `new CourtRepository()` a second time
 * throws an error.
 *
 * No data is hard-coded: the system starts EMPTY and everything is
 * entered by users. Data is saved in the browser's localStorage.
 */
class CourtRepository {
  constructor() {
    if (CourtRepository._instance) {
      throw new Error("CourtRepository is a Singleton - use CourtRepository.getInstance()");
    }
    this.KEY = "dcs.data.v4";
    this._reset();
    this._load();
  }

  static getInstance() {
    if (!CourtRepository._instance) CourtRepository._instance = new CourtRepository();
    return CourtRepository._instance;
  }

  _reset() {
    this.cases = [];
    this.judges = [];
    this.courtrooms = [];
    this.judgeLeaves = [];          // [{ judge, date }]
    this.officialHearings = [];     // approved hearings
    this.scheduleData = null;       // current HearingSchedule (saved as plain data)
    this.auditLog = [];             // FR-15
    this.notifications = [];        // [{ toRole, message, time, read }]
    this.settings = { priorityStrategy: "weighted" };
  }

  // ------------------------------------------------------------ cases (Module 1)
  getAll() { return [...this.cases]; }
  findById(id) { return this.cases.find(c => c.caseId === (id || "").toUpperCase()) || null; }
  exists(id) { return !!this.findById(id); }
  add(caseObj) { this.cases.push(caseObj); this.save(); }
  update(caseObj) {
    const i = this.cases.findIndex(c => c.caseId === caseObj.caseId);
    if (i === -1) throw new Error("Case not found: " + caseObj.caseId);
    this.cases[i] = caseObj;
    this.save();
  }
  nextCaseId() {
    const prefix = `DC-${new Date().getFullYear()}-`;
    const nums = this.cases.filter(c => c.caseId.startsWith(prefix))
      .map(c => parseInt(c.caseId.slice(prefix.length), 10) || 0);
    return prefix + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, "0");
  }

  // ------------------------------------------------------------ judges & courtrooms
  getJudges() { return [...this.judges]; }
  addJudge(name) { return this._addName(this.judges, name, "Judge name"); }
  getCourtrooms() { return [...this.courtrooms]; }
  addCourtroom(name) { return this._addName(this.courtrooms, name, "Courtroom name"); }

  _addName(list, name, label) {
    const clean = (name || "").trim().replace(/\s+/g, " ");
    if (clean.length < 2) return `${label} must have at least 2 characters.`;
    if (list.some(x => x.toLowerCase() === clean.toLowerCase())) return `${clean} is already in the list.`;
    list.push(clean);
    list.sort((a, b) => a.localeCompare(b));
    this.save();
    return null;
  }

  // ------------------------------------------------------------ judge leave (FR-08)
  getLeaves() { return [...this.judgeLeaves].sort((a, b) => a.date.localeCompare(b.date)); }
  isJudgeOnLeave(judge, date) { return this.judgeLeaves.some(l => l.judge === judge && l.date === date); }
  addLeave(judge, date) {
    if (!judge || !date) return "Select a judge and a date.";
    if (this.isJudgeOnLeave(judge, date)) return `${judge} is already on leave on that date.`;
    this.judgeLeaves.push({ judge, date });
    this.save();
    return null;
  }
  removeLeave(judge, date) {
    this.judgeLeaves = this.judgeLeaves.filter(l => !(l.judge === judge && l.date === date));
    this.save();
  }

  // ------------------------------------------------------------ audit & notifications
  addAudit(entry) { this.auditLog.unshift(entry); this.auditLog = this.auditLog.slice(0, 300); this.save(); }
  getAudit() { return [...this.auditLog]; }
  addNotification(toRole, message) {
    this.notifications.unshift({ toRole, message, time: new Date().toISOString(), read: false });
    this.save();
  }
  getNotifications(role) { return this.notifications.filter(n => n.toRole === role); }
  markNotificationsRead(role) {
    this.notifications.forEach(n => { if (n.toRole === role) n.read = true; });
    this.save();
  }

  // ------------------------------------------------------------ housekeeping
  clearAll() { this._reset(); this.save(); }

  _load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      this.cases = (d.cases || []).map(o => new Case(o));
      this.judges = d.judges || [];
      this.courtrooms = d.courtrooms || [];
      this.judgeLeaves = d.judgeLeaves || [];
      this.officialHearings = d.officialHearings || [];
      this.scheduleData = d.scheduleData || null;
      this.auditLog = d.auditLog || [];
      this.notifications = d.notifications || [];
      this.settings = Object.assign({ priorityStrategy: "weighted" }, d.settings);
    } catch (e) { this._reset(); }
  }

  save() {
    try {
      localStorage.setItem(this.KEY, JSON.stringify({
        cases: this.cases, judges: this.judges, courtrooms: this.courtrooms,
        judgeLeaves: this.judgeLeaves, officialHearings: this.officialHearings,
        scheduleData: this.scheduleData, auditLog: this.auditLog,
        notifications: this.notifications, settings: this.settings
      }));
    } catch (e) { /* storage unavailable - keep data in memory */ }
  }
}
CourtRepository._instance = null;
