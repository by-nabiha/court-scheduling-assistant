/**
 * Judge portal - Module 3 (FR-13 Judge Approval, DR-07 Human Authorization)
 * The Judge reviews the recommended schedule and either approves it or
 * requests changes. Decisions are published on the eventBus (Observer),
 * which writes the audit trail and notifies the Court Administrator.
 */
const JudgeDashboard = (() => {
  const $ = Ui.$;
  const repo = CourtRepository.getInstance();
  let user = null;
  let bound = false;
  const who = () => `${user.name} (${user.role})`;

  function init(currentUser) {
    user = currentUser;
    if (!bound) {
      bound = true;
      $("btnApprove").addEventListener("click", () => act(() => {
        SchedulingService.approve(who());
        return "Schedule approved. The hearings are now official.";
      }));
      $("btnRequestChanges").addEventListener("click", () => act(() => {
        SchedulingService.requestChanges($("jNote").value, who());
        $("jNote").value = "";
        return "Your change request was sent to the Court Administrator.";
      }));
    }
    Ui.hide("jMsg");
    render();
  }

  function act(fn) {
    if (!user.can(Permission.SCHEDULE_APPROVE)) return Ui.toast("Only a Judge can review schedules.", true);
    try { Ui.showMsg("jMsg", fn(), true); }
    catch (e) { Ui.showMsg("jMsg", e.message, false); }
    render();
  }

  function render() {
    const s = SchedulingService.getSchedule();
    const pending = s && s.status === "Pending Approval";
    const toReview = pending ? s.hearings : [];
    const priority = {};
    repo.getAll().forEach(c => { priority[c.caseId] = c.priorityLevel; });

    $("jStatStatus").textContent = s ? s.status : "No schedule";
    $("jStatReview").textContent = toReview.length;
    $("jStatMine").textContent = repo.officialHearings.concat(toReview).filter(h => h.judge === user.name).length;
    $("jStatOfficial").textContent = repo.officialHearings.length;

    $("jInfo").textContent = pending
      ? "Please review the recommended hearings. Your own hearings are highlighted in green."
      : s && s.status === "Modification Requested"
        ? `You requested changes: "${s.judgeNote}". Waiting for the Court Administrator.`
        : "There is no schedule waiting for your approval.";

    $("jHearingBody").innerHTML = toReview.length ? Ui.sortHearings(toReview).map(h => `
      <tr class="${h.judge === user.name ? "mine" : ""}">
        <td>${DateUtil.pretty(h.date)}</td><td>${h.time}</td>
        <td><b>${Ui.esc(h.caseId)}</b> ${Ui.esc(h.caseTitle)}</td>
        <td>${priority[h.caseId] ? `<span class="tag ${priority[h.caseId]}">${priority[h.caseId]}</span>` : "—"}</td>
        <td>${Ui.esc(h.judge)}</td><td>${Ui.esc(h.courtroom)}</td></tr>`).join("")
      : `<tr><td colspan="6" class="muted">Nothing to review.</td></tr>`;

    $("btnApprove").disabled = !pending;
    $("btnRequestChanges").disabled = !pending;
    $("jNote").disabled = !pending;

    $("jOfficialBody").innerHTML = Ui.sortHearings(repo.officialHearings).map(h => `
      <tr class="${h.judge === user.name ? "mine" : ""}"><td>${DateUtil.pretty(h.date)}</td><td>${h.time}</td>
      <td><b>${Ui.esc(h.caseId)}</b> ${Ui.esc(h.caseTitle)}</td><td>${Ui.esc(h.judge)}</td><td>${Ui.esc(h.courtroom)}</td></tr>`).join("")
      || `<tr><td colspan="5" class="muted">No approved hearings yet.</td></tr>`;

    Ui.renderAudit("judgeAudit");
  }

  return { init, render };
})();
