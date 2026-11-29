/** Small shared helpers for all portals (escaping, dates, toast, audit list). */
const Ui = {
  $(id) { return document.getElementById(id); },
  esc(s) {
    return String(s ?? "").replace(/[&<>"']/g,
      ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  },
  toast(msg, isError = false) {
    const t = Ui.$("toast");
    t.textContent = msg;
    t.className = "toast" + (isError ? " error" : "");
    clearTimeout(Ui._t);
    Ui._t = setTimeout(() => t.classList.add("hidden"), 2800);
  },
  showMsg(boxId, messages, ok) {
    const box = Ui.$(boxId);
    box.className = "validation " + (ok ? "ok" : "fail");
    box.innerHTML = [].concat(messages).map(m => `<div>${ok ? "✔" : "✖"} ${Ui.esc(m)}</div>`).join("");
  },
  hide(id) { Ui.$(id).classList.add("hidden"); },
  renderAudit(listId) {
    const items = CourtRepository.getInstance().getAudit().slice(0, 60);
    Ui.$(listId).innerHTML = items.length ? items.map(a =>
      `<li><time>${new Date(a.time).toLocaleString()}</time><b>${Ui.esc(a.user)}</b> — ${Ui.esc(a.action)}` +
      (a.reason ? ` <span class="muted">(Reason: ${Ui.esc(a.reason)})</span>` : "") + "</li>").join("")
      : `<li class="muted">No activity yet.</li>`;
  },
  sortHearings(hearings) {
    return [...hearings].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  }
};
