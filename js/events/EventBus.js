/**
 * EventBus
 * -------------------------------------------------------------
 * DESIGN PATTERN: OBSERVER
 * The portals PUBLISH events ("case registered", "schedule submitted",
 * "schedule approved", ...). Independent OBSERVERS subscribe to them:
 *
 *   1. AuditLogObserver      - writes every event to the audit trail
 *                              (FR-15 Audit Record, NFR-09 Auditability)
 *   2. NotificationObserver  - sends a notification to the role that must
 *                              act next (e.g. Judge when a schedule is
 *                              submitted, Administrator when the Judge
 *                              requests changes)
 *
 * The code that publishes an event does not know who is listening,
 * so new observers (e.g. e-mail alerts) can be added without changing
 * any portal code (loose coupling, Open/Closed Principle).
 */
class EventBus {
  constructor() { this.subscribers = {}; }

  subscribe(eventType, callback) {
    if (!this.subscribers[eventType]) this.subscribers[eventType] = [];
    this.subscribers[eventType].push(callback);
  }

  publish(eventType, data) {
    const event = { type: eventType, data, time: new Date().toISOString() };
    const listeners = (this.subscribers[eventType] || []).concat(this.subscribers["*"] || []);
    listeners.forEach(fn => fn(event));
  }
}

const Events = Object.freeze({
  CASE_REGISTERED: "CASE_REGISTERED",
  CASE_UPDATED: "CASE_UPDATED",
  JUDGE_ADDED: "JUDGE_ADDED",
  COURTROOM_ADDED: "COURTROOM_ADDED",
  LEAVE_CHANGED: "LEAVE_CHANGED",
  PRIORITY_APPLIED: "PRIORITY_APPLIED",
  SCHEDULE_GENERATED: "SCHEDULE_GENERATED",
  HEARING_RESCHEDULED: "HEARING_RESCHEDULED",
  SCHEDULE_SUBMITTED: "SCHEDULE_SUBMITTED",
  SCHEDULE_APPROVED: "SCHEDULE_APPROVED",
  CHANGES_REQUESTED: "CHANGES_REQUESTED",
  DATA_CLEARED: "DATA_CLEARED"
});

const eventBus = new EventBus();

/* ---------- Observer 1: audit trail (records everything) ---------- */
eventBus.subscribe("*", event => {
  if (event.type === Events.DATA_CLEARED) return;
  CourtRepository.getInstance().addAudit({
    time: event.time,
    user: event.data.user || "",
    action: event.data.message,
    reason: event.data.reason || ""
  });
});

/* ---------- Observer 2: notifications to the next role ---------- */
const notifyRules = {
  [Events.SCHEDULE_SUBMITTED]: ["JUDGE"],
  [Events.SCHEDULE_APPROVED]: ["ADMIN", "CLERK"],
  [Events.CHANGES_REQUESTED]: ["ADMIN"],
  [Events.CASE_REGISTERED]: ["ADMIN"]
};
Object.keys(notifyRules).forEach(type => {
  eventBus.subscribe(type, event => {
    notifyRules[type].forEach(role =>
      CourtRepository.getInstance().addNotification(role, event.data.message));
  });
});
