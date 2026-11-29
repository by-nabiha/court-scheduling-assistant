# District Court Case Backlog Prioritization and Scheduling Assistant — Module 3

Nabiha Nasir (2024514)


| Role | Username | Password |
|---|---|---|
| Court Clerk | clerk | clerk123 |
| Lawyer | lawyer | lawyer123 |
| Court Administrator | admin | admin123 |
| Judge | judge | judge123 |

The system starts empty. Suggested order: Clerk (add judges, register cases) → Admin (priorities, courtrooms, generate & submit schedule) → Judge (approve or request changes).

## Contents
- `index.html`, `css/`, `js/` — the working system (3 modules)
- `docs/Module3_Design_Patterns_Report.pdf` — modules, UML traceability, design principles and the 4 design patterns explained
- `Demo_Recording.mp4` — demo of all functionality

## Design principles (SOLID)
| Principle | Meaning | Where it is applied |
|---|---|---|
| **S** — Single Responsibility | Each class has only one job | `Case.js` holds case data, `Validation.js` checks it, `CourtRepository.js` stores it, `Scheduler.js` builds schedules, `js/ui/` files only display screens |
| **O** — Open/Closed | Open for extension, closed for modification | A new priority rule is a new class extending `PriorityStrategy`; a new reaction to events is a new `eventBus.subscribe(...)` — existing code is not changed |
| **L** — Liskov Substitution | A child class can replace its parent | Any `PriorityStrategy` subclass works in `PriorityEngine`; any `SystemUser` subclass (`CourtClerk`, `Lawyer`, `Judge`, `CourtAdministrator`) works wherever a user is expected |
| **I** — Interface Segregation | Classes should not depend on methods they do not use | Each class exposes only small, focused methods (`calculate()`, `can()`, `publish()`); JavaScript has no formal interfaces, so this is applied informally |
| **D** — Dependency Inversion | Depend on abstractions, not concrete classes | `PriorityEngine` depends on the abstract `PriorityStrategy`; portals depend on `eventBus.publish()`, not on the audit or notification code |

Other principles: **Encapsulation** (permissions checked only through `user.can()`, schedule rules inside `HearingSchedule`), **Separation of Concerns** (models / validation / priority / scheduling / data / ui folders) and **KISS** (plain HTML, CSS and JavaScript, no frameworks).

## Design patterns (4)
| Pattern | Folder / file | Used in |
|---|---|---|
| Singleton | `js/data/CourtRepository.js` | Shared data for all portals |
| Factory Method | `js/models/Users.js` | Creating users by role at login |
| Strategy | `js/priority/PriorityStrategies.js` | Switchable priority rules (Module 2) |
| Observer | `js/events/EventBus.js` | Audit trail and notifications (Modules 1-3) |
