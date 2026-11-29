/**
 * App controller: login / logout, opening the right portal for the
 * logged-in role, and the notification bell.
 */
(() => {
  const $ = Ui.$;
  const SESSION_KEY = "dcs.session";
  let currentUser = null;

  const PORTALS = {
    clerk: { el: "clerkDashboard", title: u => u.can(Permission.CASE_REGISTER)
      ? "Court Clerk Portal — Case Management" : "Lawyer Portal — Case Information", open: u => ClerkDashboard.init(u) },
    admin: { el: "adminDashboard", title: () => "Court Administrator Portal — Case Priority & Hearing Scheduling", open: u => AdminDashboard.init(u) },
    judge: { el: "judgeDashboard", title: () => "Judge Portal — Schedule Review & Approval", open: u => JudgeDashboard.init(u) }
  };

  function showLogin() {
    currentUser = null;
    $("appView").classList.add("hidden");
    $("loginView").classList.remove("hidden");
    $("loginForm").reset();
    $("loginError").textContent = "";
  }

  function openDashboard(user) {
    const portal = PORTALS[user.dashboard];
    if (!portal) {
      $("loginError").textContent = "This role has no portal yet.";
      return;
    }
    currentUser = user;
    $("loginView").classList.add("hidden");
    $("appView").classList.remove("hidden");
    $("userBadge").textContent = `${user.name} · ${user.role}`;
    document.querySelectorAll(".dashboard").forEach(d => d.classList.add("hidden"));
    $("dashTitle").textContent = portal.title(user);
    $(portal.el).classList.remove("hidden");
    $("bellPanel").classList.add("hidden");
    portal.open(user);
    refreshBell();
  }

  // ----- notification bell (another observer of the EventBus) -----
  function refreshBell() {
    if (!currentUser) return;
    const list = CourtRepository.getInstance().getNotifications(currentUser.roleKey);
    const unread = list.filter(n => !n.read).length;
    $("bellCount").textContent = unread;
    $("bellCount").classList.toggle("hidden", unread === 0);
    $("bellList").innerHTML = list.slice(0, 30).map(n =>
      `<li class="${n.read ? "" : "unread"}">${Ui.esc(n.message)}<time>${new Date(n.time).toLocaleString()}</time></li>`).join("")
      || `<li class="muted">No notifications.</li>`;
  }
  eventBus.subscribe("*", () => setTimeout(refreshBell, 0));

  $("bellBtn").addEventListener("click", () => {
    const panel = $("bellPanel");
    const opening = panel.classList.contains("hidden");
    panel.classList.toggle("hidden");
    if (!opening) {                       // closing marks everything read
      CourtRepository.getInstance().markNotificationsRead(currentUser.roleKey);
      refreshBell();
    }
  });

  $("loginForm").addEventListener("submit", e => {
    e.preventDefault();
    const username = $("loginUser").value;
    const user = AuthService.login(username, $("loginPass").value);   // Factory Method inside
    if (!user) { $("loginError").textContent = "Invalid username or password."; return; }
    try { sessionStorage.setItem(SESSION_KEY, username.trim().toLowerCase()); } catch (err) { /* ignore */ }
    openDashboard(user);
  });

  $("logoutBtn").addEventListener("click", () => {
    try { sessionStorage.removeItem(SESSION_KEY); } catch (err) { /* ignore */ }
    showLogin();
  });

  // keep the user logged in after a page refresh
  try {
    const saved = sessionStorage.getItem(SESSION_KEY);
    const acc = saved && AuthService.accounts.find(a => a.username === saved);
    if (acc) openDashboard(UserFactory.create(acc.role, acc));
  } catch (err) { /* ignore */ }
})();
