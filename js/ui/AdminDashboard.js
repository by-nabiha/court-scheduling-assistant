/**
 * Court Administrator portal
 *   Module 2 - Priority Engine      (FR-06, FR-07, NFR-08, NFR-10)
 *   Module 3 - Hearing Scheduling   (FR-08 .. FR-12, FR-14, FR-15)
 *
 * Priority rules are Strategy objects (PriorityStrategies.js) and every
 * action is published on the eventBus (Observer) for the audit trail.
 */
const AdminDashboard = (() => {
  const $ = Ui.$;
  const repo = CourtRepository.getInstance();
  let user = null;
  let editingHearing = null;
  let bound = false;
  const who = () => `${user.name} (${user.role})`;

  function init(currentUser) {
    user = currentUser;
    $("strategySelect").innerHTML = PRIORITY_STRATEGIES
      .map(s => `<option value="${s.key}">${Ui.esc(s.label)}</option>`).join("");
    $("eTime").innerHTML = TIME_SLOTS.map(t => `<option>${t}</option>`).join("");
    $("genStart").value = DateUtil.nextWorkingDay();
    $("genStart").min = localISODate();
    $("leaveDate").min = localISODate();
    bind();
    Ui.hide("schedMsg");
    closeEdit();
    showTab("tabPriority");
    render();
  }

  function bind() {
    if (bound) return;
    bound = true;
    document.querySelectorAll("#adminDashboard .tab").forEach(t =>
      t.addEventListener("click", () => showTab(t.dataset.tab)));

    // ----- Module 2: priority -----
    $("strategySelect").addEventListener("change", () => {
      SchedulingService.setPriorityStrategy($("strategySelect").value, who());   // Strategy switched
      render();
      Ui.toast("Priority rule changed - backlog re-ranked");
    });
    $("btnApplyPriority").addEventListener("click", () => {
      const n = SchedulingService.applyPriorities(who());
      render();
      Ui.toast(n ? `Priority saved for ${n} case(s)` : "No pending cases", !n);
    });

    // ----- resources -----
    $("btnAddRoom").addEventListener("click", addRoom);
    $("newRoom").addEventListener("keydown", e => { if (e.key === "Enter") addRoom(); });
    $("btnAddLeave").addEventListener("click", () => {
      const judge = $("leaveJudge").value, date = $("leaveDate").value;
      const err = repo.addLeave(judge, date);
      if (err) return Ui.toast(err, true);
      eventBus.publish(Events.LEAVE_CHANGED, { user: who(), message: `${judge} marked on leave on ${DateUtil.pretty(date)}.` });
      render();
      Ui.toast("Leave added");
    });

    // ----- Module 3: schedule -----
    $("btnGenerate").addEventListener("click", () => {
      try {
        const s = SchedulingService.generate($("genStart").value, Number($("genDays").value), who());
        Ui.showMsg("schedMsg", [`Draft created with ${s.hearings.length} hearing(s).`]
          .concat(s.conflicts.length ? [`${s.conflicts.length} case(s) could not be placed - see the list below.`] : []), true);
      } catch (e) { Ui.showMsg("schedMsg", e.message, false); }
      closeEdit();
      render();
    });
    $("btnSubmit").addEventListener("click", () => {
      try {
        SchedulingService.submit(who());
        Ui.showMsg("schedMsg", "Schedule sent to the Judge for approval.", true);
      } catch (e) { Ui.showMsg("schedMsg", e.message, false); }
      closeEdit();
      render();
    });
    $("btnSaveEdit").addEventListener("click", saveEdit);
    $("btnCancelEdit").addEventListener("click", closeEdit);
  }

  function showTab(id) {
    document.querySelectorAll("#adminDashboard .tab").forEach(t => t.classList.toggle("active", t.dataset.tab === id));
    document.querySelectorAll("#adminDashboard .tab-body").forEach(b => b.classList.toggle("hidden", b.id !== id));
  }

  function addRoom() {
    const name = $("newRoom").value;
    const err = repo.addCourtroom(name);
    if (err) return Ui.toast(err, true);
    eventBus.publish(Events.COURTROOM_ADDED, { user: who(), message: `Courtroom "${name.trim()}" added.` });
    $("newRoom").value = "";
    render();
  }

  // ---------------------------------------------------------------- edit hearing (FR-12 / FR-14)
  function openEdit(hearingId) {
    const s = SchedulingService.getSchedule();
    const h = s && s.hearings.find(x => x.hearingId === hearingId);
    if (!h) return;
    editingHearing = h.hearingId;
    $("editTitle").textContent = `Change hearing of ${h.caseId} (${h.judge})`;
    $("eDate").value = h.date;
    $("eDate").min = localISODate();
    $("eTime").value = h.time;
    $("eRoom").innerHTML = repo.getCourtrooms().map(r => `<option>${Ui.esc(r)}</option>`).join("");
    $("eRoom").value = h.courtroom;
    $("eReason").value = "";
    $("editBox").classList.remove("hidden");
    Ui.hide("schedMsg");
  }
  function closeEdit() { editingHearing = null; Ui.hide("editBox"); }
  function saveEdit() {
    try {
      const problems = SchedulingService.reschedule(editingHearing,
        { date: $("eDate").value, time: $("eTime").value, courtroom: $("eRoom").value }, $("eReason").value, who());
      if (problems.length) return Ui.showMsg("schedMsg", ["Conflict - change not saved:"].concat(problems), false);
      Ui.showMsg("schedMsg", "Hearing changed.", true);
      closeEdit();
      render();
    } catch (e) { Ui.showMsg("schedMsg", e.message, false); }
  }

  // ---------------------------------------------------------------- rendering
  function render() {
    const rows = SchedulingService.rankedBacklog();
    const strategy = strategyByKey(repo.settings.priorityStrategy);
    $("strategySelect").value = strategy.key;
    $("strategyDesc").textContent = strategy.description;

    $("aStatPending").textContent = rows.length;
    $("aStatHigh").textContent = rows.filter(r => r.level === "High").length;
    $("aStatRooms").textContent = repo.getCourtrooms().length;
    $("aStatOfficial").textContent = repo.officialHearings.length;

    $("priorityBody").innerHTML = rows.length ? rows.map(r => {
      const c = r.caseObj;
      return `<tr>
        <td><b>#${r.rank}</b></td>
        <td><b>${Ui.esc(c.caseId)}</b> ${Ui.esc(c.caseTitle)}<div class="sub">${Ui.esc(c.assignedJudge)} · ${Ui.esc(c.caseStatus)}</div></td>
        <td>${Ui.esc(c.caseType)}</td>
        <td>${c.getWaitingDays()} d</td>
        <td>${r.score}</td>
        <td><span class="tag ${r.level}">${r.level}</span></td>
        <td class="reasons">${r.reasons.map(Ui.esc).join(" · ")}</td></tr>`;
    }).join("") : `<tr><td colspan="7" class="muted">No pending cases. Cases registered by the Court Clerk appear here.</td></tr>`;

    // resources
    $("roomList").innerHTML = repo.getCourtrooms().map(r => `<li>${Ui.esc(r)}</li>`).join("")
      || `<li class="muted">No courtrooms yet.</li>`;
    const judgeSel = $("leaveJudge"), keep = judgeSel.value;
    judgeSel.innerHTML = `<option value="">-- judge --</option>` + repo.getJudges().map(j => `<option>${Ui.esc(j)}</option>`).join("");
    judgeSel.value = keep;
    $("leaveBody").innerHTML = repo.getLeaves().map((l, i) =>
      `<tr><td>${Ui.esc(l.judge)}</td><td>${DateUtil.pretty(l.date)}</td>
       <td><button class="btn ghost small" data-leave="${i}">Remove</button></td></tr>`).join("")
      || `<tr><td colspan="3" class="muted">No leave recorded.</td></tr>`;
    const leaves = repo.getLeaves();
    document.querySelectorAll("[data-leave]").forEach(b => b.addEventListener("click", () => {
      const l = leaves[Number(b.dataset.leave)];
      repo.removeLeave(l.judge, l.date);
      eventBus.publish(Events.LEAVE_CHANGED, { user: who(), message: `Leave of ${l.judge} on ${DateUtil.pretty(l.date)} removed.` });
      render();
    }));

    renderSchedule();
    Ui.renderAudit("adminAudit");
  }

  function renderSchedule() {
    const s = SchedulingService.getSchedule();
    const badge = $("schedStatus");
    badge.textContent = s ? s.status : "No schedule";
    badge.className = "state-badge " + (s ? s.status.split(" ")[0] : "");

    const canGenerate = !s || s.canRegenerate();
    $("btnGenerate").disabled = !canGenerate;
    $("btnSubmit").disabled = !(s && s.canEdit() && s.hearings.length);

    const note = $("judgeNoteBox");
    if (s && s.status === "Modification Requested") {
      note.innerHTML = `✖ Judge requested changes: <b>${Ui.esc(s.judgeNote)}</b> — change the hearings below, then submit again.`;
      note.classList.remove("hidden");
    } else note.classList.add("hidden");

    const showDraft = s && s.status !== "Approved";
    const hearings = showDraft ? Ui.sortHearings(s.hearings) : [];
    $("hearingBody").innerHTML = hearings.length ? hearings.map(h => `
      <tr><td>${DateUtil.pretty(h.date)}</td><td>${h.time}</td>
        <td><b>${Ui.esc(h.caseId)}</b> ${Ui.esc(h.caseTitle)}</td><td>${Ui.esc(h.judge)}</td><td>${Ui.esc(h.courtroom)}</td>
        <td>${s.canEdit() ? `<button class="btn ghost small" data-edit="${h.hearingId}">Change</button>` : ""}</td></tr>`).join("")
      : `<tr><td colspan="6" class="muted">${s && s.status === "Approved"
          ? "The last schedule was approved. Generate a new one for the remaining cases."
          : "No draft schedule. Add courtrooms, then click Generate Schedule."}</td></tr>`;
    document.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => openEdit(b.dataset.edit)));

    const conflicts = showDraft ? s.conflicts : [];
    $("conflictBox").classList.toggle("hidden", !conflicts.length);
    $("conflictList").innerHTML = conflicts.map(c =>
      `<li><span><b>${Ui.esc(c.caseId)}</b> — ${Ui.esc(c.description)}</span><span class="tag urgent">${Ui.esc(c.conflictType)}</span></li>`).join("");

    $("officialBody").innerHTML = Ui.sortHearings(repo.officialHearings).map(h => `
      <tr><td>${DateUtil.pretty(h.date)}</td><td>${h.time}</td><td><b>${Ui.esc(h.caseId)}</b> ${Ui.esc(h.caseTitle)}</td>
      <td>${Ui.esc(h.judge)}</td><td>${Ui.esc(h.courtroom)}</td></tr>`).join("")
      || `<tr><td colspan="5" class="muted">No approved hearings yet.</td></tr>`;
  }

  return { init, render };
})();
