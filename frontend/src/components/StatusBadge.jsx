import { CheckCircle2, XCircle, AlertTriangle } from "lucide-react";

const DECISION_STYLES = {
  APPROVED: {
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Icon: CheckCircle2,
    label: "APPROVED",
  },
  REJECTED: {
    classes: "bg-rose-50 text-rose-700 border-rose-200",
    Icon: XCircle,
    label: "REJECTED",
  },
  "NEEDS REVIEW": {
    classes: "bg-amber-50 text-amber-700 border-amber-200",
    Icon: AlertTriangle,
    label: "NEEDS REVIEW",
  },
};

export function DecisionBadge({ decision, size = "sm" }) {
  const cfg = DECISION_STYLES[decision] || DECISION_STYLES["NEEDS REVIEW"];
  const { Icon } = cfg;
  const padding = size === "lg" ? "px-3.5 py-1.5 text-sm font-semibold" : "px-2.5 py-1 text-xs font-medium";

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border ${padding} ${cfg.classes}`}>
      <Icon className={size === "lg" ? "h-4 w-4" : "h-3.5 w-3.5"} />
      {cfg.label}
    </span>
  );
}

const VALIDATION_STYLES = {
  PASSED: {
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Icon: CheckCircle2,
    label: "Passed",
  },
  FAILED: {
    classes: "bg-rose-50 text-rose-700 border-rose-200",
    Icon: XCircle,
    label: "Failed",
  },
  WARNING: {
    classes: "bg-amber-50 text-amber-700 border-amber-200",
    Icon: AlertTriangle,
    label: "Warning",
  },
};

export function ValidationBadge({ status }) {
  const cfg = VALIDATION_STYLES[status] || VALIDATION_STYLES.WARNING;
  const { Icon } = cfg;

  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.classes}`}>
      <Icon className="h-3.5 w-3.5" />
      {cfg.label}
    </span>
  );
}
