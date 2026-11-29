/**
 * Priority Engine  (FR-06 Priority Calculation, FR-07 Priority List,
 *                   NFR-08 changeable rules, NFR-10 Explainability, DR-03)
 * -------------------------------------------------------------
 * DESIGN PATTERN: STRATEGY
 * Module 1 noted that "how case priority should be calculated" is a
 * VOLATILE requirement. Each rule is therefore a separate strategy
 * object with the same method:  calculate(case) -> { score, reasons[] }
 *
 * The PriorityEngine (context) does not care which rule is used; the
 * Court Administrator can switch the rule at run time and the backlog
 * is re-ranked immediately. A new rule = a new strategy class.
 */
class PriorityStrategy {
  get key() { throw new Error("abstract"); }
  get label() { throw new Error("abstract"); }
  get description() { return ""; }
  /** @returns {{score:number, reasons:string[]}} */
  calculate(caseObj) { throw new Error("abstract"); }
}

/** Default: points for urgency, vulnerability and waiting time. */
class WeightedPriorityStrategy extends PriorityStrategy {
  get key() { return "weighted"; }
  get label() { return "Weighted (urgency + vulnerability + waiting time)"; }
  get description() { return "Urgent +50, minor +20, elderly +15, +1 for every 10 days waiting (max 40)."; }
  calculate(c) {
    let score = 0;
    const reasons = [];
    if (c.isUrgent) { score += 50; reasons.push("Urgent +50"); }
    if (c.vulnerability.minor) { score += 20; reasons.push("Minor +20"); }
    if (c.vulnerability.elderly) { score += 15; reasons.push("Elderly +15"); }
    const waitPts = Math.min(40, Math.floor(c.getWaitingDays() / 10));
    if (waitPts > 0) { score += waitPts; reasons.push(`Waiting ${c.getWaitingDays()} days +${waitPts}`); }
    if (!reasons.length) reasons.push("No priority factors");
    return { score, reasons };
  }
}

/** First-come-first-served: the oldest filing goes first (DR-03). */
class FifoPriorityStrategy extends PriorityStrategy {
  get key() { return "fifo"; }
  get label() { return "First come, first served"; }
  get description() { return "Only the filing date counts: the case waiting longest is heard first."; }
  calculate(c) {
    const days = c.getWaitingDays();
    return { score: days, reasons: [`Filed ${days} days ago`] };
  }
}

/** Legal priority first: urgent cases always above others, then vulnerable, then oldest (DR-02). */
class UrgentFirstPriorityStrategy extends PriorityStrategy {
  get key() { return "urgentFirst"; }
  get label() { return "Urgent cases first"; }
  get description() { return "All urgent cases first, then vulnerable parties, then by waiting time."; }
  calculate(c) {
    const reasons = [];
    let score = 0;
    if (c.isUrgent) { score += 10000; reasons.push("Urgent (always first)"); }
    if (c.isVulnerable()) { score += 5000; reasons.push("Vulnerable party"); }
    score += c.getWaitingDays();
    reasons.push(`Waiting ${c.getWaitingDays()} days`);
    return { score, reasons };
  }
}

/** Context class that uses whichever strategy is currently selected. */
class PriorityEngine {
  constructor(strategy) { this.strategy = strategy; }
  setStrategy(strategy) { this.strategy = strategy; }

  /** Ranks pending cases (not yet given an approved hearing). */
  rank(cases) {
    return cases
      .filter(c => c.caseStatus !== CaseStatus.HEARING_SCHEDULED)
      .map(c => ({ caseObj: c, ...this.strategy.calculate(c) }))
      .sort((a, b) => b.score - a.score || a.caseObj.filingDate.localeCompare(b.caseObj.filingDate))
      .map((r, i, all) => ({ ...r, rank: i + 1, level: PriorityEngine.levelFor(i, all.length) }));
  }

  /** High = top third, Medium = middle third, Low = rest (independent of the rule's scale). */
  static levelFor(index, total) {
    if (index < Math.ceil(total / 3)) return "High";
    if (index < Math.ceil((2 * total) / 3)) return "Medium";
    return "Low";
  }
}

const PRIORITY_STRATEGIES = [
  new WeightedPriorityStrategy(),
  new FifoPriorityStrategy(),
  new UrgentFirstPriorityStrategy()
];
function strategyByKey(key) {
  return PRIORITY_STRATEGIES.find(s => s.key === key) || PRIORITY_STRATEGIES[0];
}
