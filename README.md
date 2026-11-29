# District Court Case Backlog Prioritization and Scheduling Assistant — Module 3

Nabiha Nasir (2024514)

## Run
Double-click **index.html** (Chrome / Edge / Firefox). No installation or internet needed.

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

## Design patterns (4)
| Pattern | Folder / file | Used in |
|---|---|---|
| Singleton | `js/data/CourtRepository.js` | Shared data for all portals |
| Factory Method | `js/models/Users.js` | Creating users by role at login |
| Strategy | `js/priority/PriorityStrategies.js` | Switchable priority rules (Module 2) |
| Observer | `js/events/EventBus.js` | Audit trail and notifications (Modules 1-3) |
