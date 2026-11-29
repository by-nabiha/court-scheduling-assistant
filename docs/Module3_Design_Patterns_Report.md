---
title: "District Court Case Backlog Prioritization and Scheduling Assistant"
subtitle: "Module 3 — Developed Modules, Design Principles and Design Patterns"
---

**Group Members:** Nabiha Nasir (2024514)\
**Technology:** HTML, CSS, JavaScript (runs in any browser — no installation)\
**Process model followed:** Incremental Model (selected in Module 1)

# 1. How to Run

1. Unzip the folder.
2. Double-click **`index.html`** (opens in Chrome / Edge / Firefox).
3. Log in with a demo account:

| Role | Username | Password |
|---|---|---|
| Court Clerk | clerk | clerk123 |
| Lawyer | lawyer | lawyer123 |
| Court Administrator | admin | admin123 |
| Judge | judge | judge123 |

The system starts **empty** — no hard-coded cases, judges or courtrooms. All data is entered by users and saved in the browser (localStorage). The demo video is **`Demo_Recording.mp4`**.

# 2. Modules Developed

Following our Incremental Model, three increments were developed.

| Module | Increment (Module 1) | Portal / Actor (Module 2) | Requirements covered |
|---|---|---|---|
| **1. Case Management** | Increment 1 | Court Clerk, Lawyer | FR-01 Case Registration, FR-02 Case Information Management, FR-03 Filing Date Tracking, FR-04 Urgency Identification, FR-05 Vulnerability Information, DR-02, DR-04, NFR-01 |
| **2. Priority Engine** | Increment 2 | Court Administrator | FR-06 Priority Calculation, FR-07 Priority List, DR-03 First-Come-First-Served, NFR-08 Maintainability (rules can change), NFR-10 Explainability |
| **3. Hearing Scheduling & Approval** | Increments 3 and 4 | Court Administrator, Judge | FR-08 Judge Availability, FR-09 Courtroom Availability, FR-10 Schedule Generation, FR-11 Conflict Detection, FR-12 Rescheduling, FR-13 Judge Approval, FR-14 Manual Override, FR-15 Audit Record, DR-05, DR-06, DR-07, NFR-09 |

## Module 1 — Case Management
* The Clerk adds judges and registers cases. The Case ID (DC-YYYY-NNN) and waiting days are calculated automatically.
* Before saving, the case is validated: required fields, ID format, filing date (not in the future), duplicate ID, petitioner ≠ respondent.
* Bail, Custody and Injunction cases are marked **urgent automatically** (use case *Identify Urgent Case* «extend» *Register Case*). Any other urgent case needs a reason.
* Lawyers can only add vulnerable-litigant information (minor / elderly); all other fields are locked.
* Search, filter (urgent / vulnerable) and edit cases.

## Module 2 — Priority Engine
* The Administrator sees the pending backlog **ranked**, with a score, a High / Medium / Low level and the **reason** for each rank (e.g. "Urgent +50 · Minor +20 · Waiting 60 days +6").
* Three priority rules can be switched at any time: *Weighted*, *First come, first served*, *Urgent cases first*. **Apply Priorities** saves the level on each case.

## Module 3 — Hearing Scheduling & Approval
* The Administrator adds courtrooms and judge leave dates.
* **Generate Schedule** places cases in priority order into working days (09:00, 11:00, 14:00) so that no judge or courtroom is double-booked and no judge is scheduled on leave. Cases that cannot be placed are listed as *Scheduling Conflicts*.
* A hearing can be changed manually (with a reason). Conflicts are detected and the change is refused.
* The draft is submitted to the **Judge**, who approves it or requests changes. Approved hearings become official and cases become *Hearing Scheduled*.
* Every action is written to the **Audit Trail**, and the next person to act gets a **notification** (bell icon).

# 3. Traceability to the UML (Module 2)

| UML class / element | Implementation |
|---|---|
| SystemUser, CourtClerk, Lawyer, Judge, CourtAdministrator, SystemAdministrator | `js/models/Users.js` (inheritance as in the class diagram) |
| Case (caseId, caseTitle, filingDate, caseStatus, priorityLevel, isUrgent; registerCase, updateCase, validateCase, identifyUrgency) | `js/models/Case.js`, `js/validation/Validation.js` |
| ScheduleRecommendation (prioritizeCases, generateRecommendation) | `js/priority/PriorityStrategies.js` (PriorityEngine) |
| Courtroom, Availability (checkJudgeAvailability, checkCourtroomAvailability) | `js/data/CourtRepository.js`, `ConflictDetector` in `js/scheduling/Scheduler.js` |
| HearingSchedule (createSchedule, updateSchedule, validateSchedule) | `js/scheduling/HearingSchedule.js`, `js/scheduling/Scheduler.js` |
| SchedulingConflict (conflictType, description; detectConflict, resolveConflict) | `ConflictDetector` and the `conflicts` list of `HearingSchedule` |
| State diagram (Registered → Prioritized → Scheduled → Pending Approval → Hearing Scheduled; Modify Schedule loop) | `CaseStatus` in `Case.js`, `ScheduleStatus` in `HearingSchedule.js` |
| Swimlane: Clerk registers → Admin generates → Judge approves / requests modification | The three portals and their workflow |

# 4. Design Principles Applied

| Principle | Where it is applied |
|---|---|
| **Single Responsibility** | Each file has one job: `Case` holds data, `Validation` checks it, `CourtRepository` stores it, `Scheduler` builds schedules, the UI files only display. |
| **Open / Closed** | A new priority rule is a new Strategy class; a new reaction to events (e.g. e-mail) is a new Observer — existing code is not changed. |
| **Liskov Substitution** | Any `PriorityStrategy` subclass can replace another; any `SystemUser` subclass works wherever a user is expected. |
| **Dependency on abstractions** | The UI depends on small interfaces (`calculate()`, `can(permission)`, `publish()`) rather than on concrete classes. |
| **Low coupling / Separation of concerns** | Portals publish events and do not know who listens; data access goes only through the repository. |
| **Encapsulation** | Permissions are checked through `user.can()`; allowed schedule actions are checked inside `HearingSchedule`. |

# 5. Design Patterns Used

Four design patterns are used — two **creational** and two **behavioural**.

| # | Pattern | Category | Folder / File | Class | Problem it solves |
|---|---|---|---|---|---|
| 1 | **Singleton** | Creational | `js/data/CourtRepository.js` | `CourtRepository` | All portals must share one set of data. |
| 2 | **Factory Method** | Creational | `js/models/Users.js` | `UserFactory` | Create the correct user subclass from the role at login. |
| 3 | **Strategy** | Behavioural | `js/priority/PriorityStrategies.js` | `PriorityStrategy`, `PriorityEngine` | Priority rules are volatile and must be switchable. |
| 4 | **Observer** | Behavioural | `js/events/EventBus.js` | `EventBus` | Record every action in the audit trail and notify the next person, without coupling the portals. |

## 5.1 Singleton — `js/data/CourtRepository.js`
**Problem:** The Clerk, Administrator and Judge portals must all see the same cases, judges, courtrooms and schedule. Two separate copies of the data would get out of sync.

**Solution:** Only one `CourtRepository` object can exist. The constructor throws an error if an instance already exists, and every portal calls `getInstance()`.

```javascript
static getInstance() {
  if (!CourtRepository._instance) CourtRepository._instance = new CourtRepository();
  return CourtRepository._instance;
}
// used by every portal:
const repo = CourtRepository.getInstance();
```

## 5.2 Factory Method — `js/models/Users.js`
**Problem:** The login form only knows a role name ("CLERK", "JUDGE", …), but the system needs a `CourtClerk`, `Lawyer`, `Judge` or `CourtAdministrator` object (the class diagram's `SystemUser` hierarchy), each with its own permissions and portal.

**Solution:** `UserFactory.create(role)` is the only place that decides which class to create. A new role means changing only the factory.

```javascript
const UserFactory = {
  create(role, data) {
    switch (role) {
      case "CLERK":  return new CourtClerk(data);
      case "LAWYER": return new Lawyer(data);
      case "JUDGE":  return new Judge(data);
      case "ADMIN":  return new CourtAdministrator(data);
    }
  }
};
const user = UserFactory.create("JUDGE", account);   // at login
user.can(Permission.SCHEDULE_APPROVE);               // true for a Judge
```

## 5.3 Strategy — `js/priority/PriorityStrategies.js`
**Problem:** Module 1 identified *"how case priority should be calculated"* as a **volatile requirement** — judges may prefer first-come-first-served, urgency first, or a weighted mix.

**Solution:** Each rule is a separate class with the same `calculate()` method. `PriorityEngine` uses whichever strategy is selected, and the Administrator can switch it at run time from the drop-down; the backlog is re-ranked immediately.

| Strategy class | Rule |
|---|---|
| `WeightedPriorityStrategy` | Urgent +50, minor +20, elderly +15, +1 per 10 days waiting (max 40) |
| `FifoPriorityStrategy` | Oldest filing first |
| `UrgentFirstPriorityStrategy` | Urgent cases, then vulnerable, then oldest |

```javascript
class FifoPriorityStrategy extends PriorityStrategy {
  calculate(c) { return { score: c.getWaitingDays(), reasons: [`Filed ${c.getWaitingDays()} days ago`] }; }
}
const engine = new PriorityEngine(new WeightedPriorityStrategy());
engine.setStrategy(new FifoPriorityStrategy());   // switch rule at run time
engine.rank(cases);
```

## 5.4 Observer — `js/events/EventBus.js`
**Problem:** FR-15 requires an audit record of every change (who, when, what, reason), and the next person in the workflow should be notified (e.g. the Judge when a schedule is submitted). Writing this code inside every button would duplicate it and tightly couple the portals.

**Solution:** The portals only **publish** events. Two independent **observers** subscribe:

* **Audit observer** — writes every event to the audit trail.
* **Notification observer** — sends a notification (bell icon) to the role that must act next.

```javascript
// observers
eventBus.subscribe("*", e => repo.addAudit({ user: e.data.user, action: e.data.message }));
eventBus.subscribe(Events.SCHEDULE_SUBMITTED, e => repo.addNotification("JUDGE", e.data.message));

// a portal publishes - it does not know who is listening
eventBus.publish(Events.SCHEDULE_SUBMITTED, { user, message: "Schedule submitted for approval" });
```

# 6. Testing

All features were tested end-to-end in a browser for each role: login (valid and invalid), case registration, every validation rule, automatic urgency, lawyer restrictions, the three priority rules, courtrooms, judge leave, schedule generation with and without free slots, conflict detection on manual change, submit / request changes / re-submit / approve, notifications, the audit trail, and data kept after page refresh. No errors were found.

# 7. Project Structure

```
index.html                         login + 3 portals
css/style.css                      styles
js/data/CourtRepository.js         SINGLETON  - shared data store
js/models/Users.js                 FACTORY METHOD - user roles and permissions
js/priority/PriorityStrategies.js  STRATEGY   - priority rules
js/events/EventBus.js              OBSERVER   - audit trail and notifications
js/models/Case.js                  Case class and case statuses
js/validation/Validation.js        case validation and urgency rule
js/scheduling/HearingSchedule.js   schedule and its approval status
js/scheduling/Scheduler.js         schedule generation and conflict detection
js/ui/*.js                         Clerk, Administrator and Judge portals
js/app.js                          login / logout / notification bell
```
