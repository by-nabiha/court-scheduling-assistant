/**
 * Users  (Class Diagram: SystemUser and its sub-classes)
 * -------------------------------------------------------------
 * DESIGN PATTERN: FACTORY METHOD
 * The login screen only knows a role name ("CLERK", "LAWYER", ...).
 * UserFactory.create(role, data) decides WHICH SystemUser sub-class to
 * instantiate. The rest of the app never uses `new CourtClerk(...)` directly,
 * so adding a new role later means changing only the factory
 * (Open/Closed Principle).
 *
 * Inheritance follows the Module 2 class diagram:
 *   SystemUser <|-- CourtClerk, Lawyer, Judge, CourtAdministrator, SystemAdministrator
 *
 * Permissions implement NFR-01 (only authorized users can do an action).
 */
const Permission = Object.freeze({
  CASE_VIEW: "case:view",
  CASE_REGISTER: "case:register",
  CASE_UPDATE: "case:update",
  CASE_VULNERABILITY: "case:vulnerability",
  PRIORITY_MANAGE: "priority:manage",
  RESOURCE_MANAGE: "resource:manage",
  SCHEDULE_GENERATE: "schedule:generate",
  SCHEDULE_APPROVE: "schedule:approve"
});

class SystemUser {
  constructor({ userId, name, email }) {
    if (new.target === SystemUser) throw new Error("SystemUser is abstract - use UserFactory");
    this.userId = userId;
    this.name = name;
    this.email = email;
  }
  get role() { return "User"; }
  get roleKey() { return "USER"; }
  permissions() { return []; }
  can(permission) { return this.permissions().includes(permission); }
  /** Which dashboard the app should open for this user. */
  get dashboard() { return "placeholder"; }
}

class CourtClerk extends SystemUser {
  get role() { return "Court Clerk"; }
  get roleKey() { return "CLERK"; }
  get dashboard() { return "clerk"; }
  permissions() {
    return [Permission.CASE_VIEW, Permission.CASE_REGISTER, Permission.CASE_UPDATE, Permission.CASE_VULNERABILITY];
  }
}

class Lawyer extends SystemUser {
  get role() { return "Lawyer"; }
  get roleKey() { return "LAWYER"; }
  get dashboard() { return "clerk"; } // same case screen, restricted by permissions
  permissions() { return [Permission.CASE_VIEW, Permission.CASE_VULNERABILITY]; }
}

class Judge extends SystemUser {
  get role() { return "Judge"; }
  get roleKey() { return "JUDGE"; }
  get dashboard() { return "judge"; }
  permissions() { return [Permission.CASE_VIEW, Permission.SCHEDULE_APPROVE]; }
}

class CourtAdministrator extends SystemUser {
  get role() { return "Court Administrator"; }
  get roleKey() { return "ADMIN"; }
  get dashboard() { return "admin"; }
  permissions() {
    return [Permission.CASE_VIEW, Permission.PRIORITY_MANAGE, Permission.RESOURCE_MANAGE, Permission.SCHEDULE_GENERATE];
  }
}

class SystemAdministrator extends SystemUser {
  get role() { return "System Administrator"; }
  get roleKey() { return "SYSADMIN"; }
  permissions() { return []; }
}

/** FACTORY: the only place that knows how to build each kind of user. */
const UserFactory = {
  create(role, data) {
    switch (role) {
      case "CLERK": return new CourtClerk(data);
      case "LAWYER": return new Lawyer(data);
      case "JUDGE": return new Judge(data);
      case "ADMIN": return new CourtAdministrator(data);
      case "SYSADMIN": return new SystemAdministrator(data);
      default: throw new Error("Unknown role: " + role);
    }
  }
};

/** Very small demo authentication service (demo accounts only). */
const AuthService = {
  accounts: [
    { username: "clerk", password: "clerk123", role: "CLERK", userId: 1, name: "Sana Iqbal", email: "clerk@court.pk" },
    { username: "lawyer", password: "lawyer123", role: "LAWYER", userId: 2, name: "Adv. Bilal Raza", email: "lawyer@court.pk" },
    { username: "judge", password: "judge123", role: "JUDGE", userId: 3, name: "Justice A. Khan", email: "judge@court.pk" },
    { username: "admin", password: "admin123", role: "ADMIN", userId: 4, name: "Usman Tariq", email: "admin@court.pk" }
  ],
  login(username, password) {
    const acc = this.accounts.find(a => a.username === username.trim().toLowerCase() && a.password === password);
    if (!acc) return null;
    return UserFactory.create(acc.role, acc);   // <-- Factory Method in use
  }
};
