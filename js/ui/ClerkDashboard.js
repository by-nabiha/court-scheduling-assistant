/**
 * Dashboard 1 - Court Clerk / Case Management (Module 1)
 * -------------------------------------------------------------
 * Covers FR-01 Case Registration, FR-02 Case Information Management,
 * FR-03 Filing Date Tracking, FR-04 Urgency Identification,
 * FR-05 Vulnerability Information, NFR-01 (permission checks).
 *
 * Uses: CourtRepository (Singleton) to store cases, user objects made by
 * UserFactory (Factory Method) for access control, and eventBus (Observer)
 * to report every change to the audit trail and notifications.
 */
const ClerkDashboard = (() => {
  const $ = id => document.getElementById(id);
  const repo = CourtRepository.getInstance();
  let user = null;
  let editingId = null;     // caseId being edited, or null when registering

  const escapeHtml = s => String(s ?? "").replace(/[&<>"']/g,
    ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const formatDate = iso => {
    if (!iso) return "";
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  };

  // ---------------------------------------------------------------- setup
  function init(currentUser) {
    user = currentUser;
    fillSelect($("fCaseType"), CASE_TYPES);
    fillSelect($("fJudge"), repo.getJudges());
    bindEvents();
    applyPermissions();
    clearForm();
    render();
  }

  let bound = false;
  function bindEvents() {
    if (bound) return;
    bound = true;
    $("btnRegister").addEventListener("click", registerCase);
    $("btnUpdate").addEventListener("click", updateCase);
    $("btnClear").addEventListener("click", () => { clearForm(); hideValidation(); });
    $("searchBox").addEventListener("input", renderTable);
    $("filterSelect").addEventListener("change", renderTable);
    $("fUrgent").addEventListener("change", syncUrgencyReason);
    $("btnResetData").addEventListener("click", () => {
      if (!window.confirm("Delete ALL cases and judges? This cannot be undone.")) return;
      repo.clearAll();
      eventBus.publish(Events.DATA_CLEARED, { user: who() });
      fillSelect($("fJudge"), repo.getJudges());
      clearForm(); hideValidation();
      render();
      toast("All data cleared");
    });

    // ----- add a judge (no hard-coded judge list) -----
    $("btnAddJudge").addEventListener("click", () => {
      $("addJudgeRow").classList.remove("hidden");
      $("fNewJudge").value = "";
      $("fNewJudge").focus();
    });
    $("btnCancelJudge").addEventListener("click", () => $("addJudgeRow").classList.add("hidden"));
    $("btnSaveJudge").addEventListener("click", saveJudge);
    $("fNewJudge").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); saveJudge(); } });
  }

  function saveJudge() {
    if (!user.can(Permission.CASE_REGISTER)) return toast("You are not allowed to add judges.", true);
    const name = $("fNewJudge").value;
    const error = repo.addJudge(name);
    if (error) return toast(error, true);
    const clean = name.trim().replace(/\s+/g, " ");
    fillSelect($("fJudge"), repo.getJudges());
    $("fJudge").value = clean;
    $("addJudgeRow").classList.add("hidden");
    eventBus.publish(Events.JUDGE_ADDED, { user: who(), message: `Judge "${clean}" added.` });
    toast(`Judge ${clean} added`);
  }

  function fillSelect(select, items) {
    select.length = 1; // keep "-- select --"
    items.forEach(v => select.add(new Option(v, v)));
  }

  /** NFR-01: what the logged-in role is allowed to do. */
  function applyPermissions() {
    const canRegister = user.can(Permission.CASE_REGISTER);
    const canUpdate = user.can(Permission.CASE_UPDATE);
    $("btnRegister").classList.toggle("hidden", !canRegister);
    $("btnResetData").classList.toggle("hidden", !canRegister);
    $("btnAddJudge").classList.toggle("hidden", !canRegister);
    $("addJudgeRow").classList.add("hidden");

    const generalFields = ["fCaseId", "fCaseType", "fTitle", "fPetitioner", "fRespondent",
      "fFilingDate", "fJudge", "fUrgent", "fUrgencyReason"];
    generalFields.forEach(id => { $(id).disabled = !canUpdate; });

    const hint = $("roleHint");
    if (!canUpdate && user.can(Permission.CASE_VULNERABILITY)) {
      hint.textContent = "As a Lawyer you can view cases and add vulnerable-litigant information. Select a case from the list.";
      hint.classList.remove("hidden");
      $("formTitle").textContent = "Case Details";
    } else {
      hint.classList.add("hidden");
    }
  }

  // ---------------------------------------------------------------- form
  function clearForm() {
    editingId = null;
    $("caseForm").reset();
    if (user && user.can(Permission.CASE_REGISTER)) {
      $("fCaseId").value = repo.nextCaseId();
      $("formTitle").textContent = "Register New Case";
    }
    $("fCaseId").disabled = !(user && user.can(Permission.CASE_UPDATE));
    $("btnUpdate").classList.add("hidden");
    if (user && user.can(Permission.CASE_REGISTER)) $("btnRegister").classList.remove("hidden");
    syncUrgencyReason();
    document.querySelectorAll("#caseTableBody tr.selected").forEach(r => r.classList.remove("selected"));
  }

  function syncUrgencyReason() {
    const canUpdate = user && user.can(Permission.CASE_UPDATE);
    $("fUrgencyReason").disabled = !canUpdate || !$("fUrgent").checked;
    if (!$("fUrgent").checked) $("fUrgencyReason").value = "";
  }

  /** Reads the case fields from the form. */
  function readForm() {
    return {
      caseId: $("fCaseId").value,
      caseTitle: $("fTitle").value,
      caseType: $("fCaseType").value,
      filingDate: $("fFilingDate").value,
      petitioner: $("fPetitioner").value,
      respondent: $("fRespondent").value,
      assignedJudge: $("fJudge").value,
      isUrgent: $("fUrgent").checked,
      urgencyReason: $("fUrgent").checked ? $("fUrgencyReason").value : "",
      vulnerability: { minor: $("fMinor").checked, elderly: $("fElderly").checked },
      vulnerabilityNote: $("fVulnNote").value
    };
  }

  function fillForm(c) {
    $("fCaseId").value = c.caseId;
    $("fTitle").value = c.caseTitle;
    $("fCaseType").value = c.caseType;
    $("fFilingDate").value = c.filingDate;
    $("fPetitioner").value = c.petitioner;
    $("fRespondent").value = c.respondent;
    $("fJudge").value = c.assignedJudge;
    $("fUrgent").checked = c.isUrgent;
    syncUrgencyReason();
    $("fUrgencyReason").value = c.urgencyReason;
    $("fMinor").checked = c.vulnerability.minor;
    $("fElderly").checked = c.vulnerability.elderly;
    $("fVulnNote").value = c.vulnerabilityNote;
  }

  // ---------------------------------------------------------------- actions
  /** FR-01: register a case. */
  function registerCase() {
    if (!user.can(Permission.CASE_REGISTER)) return toast("You are not allowed to register cases.", true);

    const newCase = new Case({ ...readForm(), registeredBy: user.name });
    const result = validateCase(newCase, "create", repo);
    showValidation(result);
    if (!result.ok) {
      return;
    }
    repo.add(newCase);
    eventBus.publish(Events.CASE_REGISTERED, { user: who(),                  // Observer
      message: `New case ${newCase.caseId} "${newCase.caseTitle}" registered${newCase.isUrgent ? " as URGENT" : ""}.` });
    toast(`Case ${newCase.caseId} registered`);
    clearForm();
    render(newCase.caseId);
  }

  /** FR-02 (clerk) / FR-05 (lawyer): update the selected case. */
  function updateCase() {
    const existing = repo.findById(editingId);
    if (!existing) return;

    let updated;
    if (user.can(Permission.CASE_UPDATE)) {
      updated = existing.withChanges({ ...readForm(), caseId: existing.caseId });
    } else if (user.can(Permission.CASE_VULNERABILITY)) {
      // Lawyer: only vulnerability information may change
      const form = readForm();
      updated = existing.withChanges({ vulnerability: form.vulnerability, vulnerabilityNote: form.vulnerabilityNote });
    } else {
      return toast("You are not allowed to change cases.", true);
    }

    const result = validateCase(updated, "update", repo);
    showValidation(result);
    if (!result.ok) {
      return;
    }
    repo.update(updated);
    eventBus.publish(Events.CASE_UPDATED, { user: who(), message: `Case ${updated.caseId} information updated.` });
    toast(`Case ${updated.caseId} saved`);
    render(updated.caseId);
    selectCase(updated.caseId, false);
  }

  function selectCase(caseId, clearMessages = true) {
    const c = repo.findById(caseId);
    if (!c) return;
    editingId = c.caseId;
    fillForm(c);
    if (clearMessages) hideValidation();
    $("formTitle").textContent = `Case ${c.caseId}`;
    $("fCaseId").disabled = true; // id never changes after registration
    $("btnRegister").classList.add("hidden");
    const canEdit = user.can(Permission.CASE_UPDATE) || user.can(Permission.CASE_VULNERABILITY);
    $("btnUpdate").classList.toggle("hidden", !canEdit);
    $("btnUpdate").textContent = user.can(Permission.CASE_UPDATE) ? "Save Changes" : "Save Vulnerability Info";
    document.querySelectorAll("#caseTableBody tr").forEach(r =>
      r.classList.toggle("selected", r.dataset.id === c.caseId));
  }

  // ---------------------------------------------------------------- rendering
  function render(flashId) {
    renderStats();
    renderTable(flashId);
    Ui.renderAudit("activityLog");
  }

  function renderStats() {
    const all = repo.getAll();
    $("statTotal").textContent = all.length;
    $("statUrgent").textContent = all.filter(c => c.isUrgent).length;
    $("statVulnerable").textContent = all.filter(c => c.isVulnerable()).length;
    const avg = all.length ? Math.round(all.reduce((s, c) => s + c.getWaitingDays(), 0) / all.length) : 0;
    $("statWait").textContent = `${avg} days`;
  }

  function renderTable(flashId) {
    const q = $("searchBox").value.trim().toLowerCase();
    const filter = $("filterSelect").value;
    const rows = repo.getAll()
      .filter(c => filter === "all" || (filter === "urgent" && c.isUrgent) || (filter === "vulnerable" && c.isVulnerable()))
      .filter(c => !q || [c.caseId, c.caseTitle, c.petitioner, c.respondent, c.caseType]
        .some(v => v.toLowerCase().includes(q)))
      .sort((a, b) => a.filingDate.localeCompare(b.filingDate)); // oldest (longest waiting) first

    const body = $("caseTableBody");
    if (!rows.length) {
      const msg = repo.getAll().length ? "No cases match the search/filter."
        : "No cases registered yet. Use the form to register the first case.";
      body.innerHTML = `<tr><td colspan="7" class="muted">${msg}</td></tr>`;
      return;
    }
    body.innerHTML = rows.map(c => `
      <tr data-id="${escapeHtml(c.caseId)}" class="${c.caseId === editingId ? "selected" : ""} ${c.caseId === flashId ? "flash" : ""}">
        <td><b>${escapeHtml(c.caseId)}</b></td>
        <td>${escapeHtml(c.caseTitle)}<div class="sub">${escapeHtml(c.assignedJudge)}</div></td>
        <td>${escapeHtml(c.caseType)}</td>
        <td>${formatDate(c.filingDate)}</td>
        <td>${c.getWaitingDays()} d</td>
        <td>${c.isUrgent ? '<span class="tag urgent">URGENT</span>' : ""}${c.isVulnerable() ? `<span class="tag vulnerable">${c.vulnerability.minor ? "MINOR" : "ELDERLY"}</span>` : ""}</td>
        <td><span class="status">${escapeHtml(c.caseStatus)}</span></td>
      </tr>`).join("");
    body.querySelectorAll("tr[data-id]").forEach(tr =>
      tr.addEventListener("click", () => selectCase(tr.dataset.id)));
  }

  function showValidation(result) {
    const box = $("validationBox");
    const msgs = result.ok ? ["Case details saved successfully."].concat(result.notices) : result.errors;
    box.className = "validation " + (result.ok ? "ok" : "fail");
    box.innerHTML = msgs.map(m => `<div>${result.ok ? "✔" : "✖"} ${escapeHtml(m)}</div>`).join("");
  }
  function hideValidation() { $("validationBox").className = "validation hidden"; }

  const who = () => `${user.name} (${user.role})`;

  function toast(msg, isError = false) {
    const t = $("toast");
    t.textContent = msg;
    t.className = "toast" + (isError ? " error" : "");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.add("hidden"), 2500);
  }

  return { init, selectCase };
})();
