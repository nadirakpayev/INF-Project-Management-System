import Bug from "lucide-react/dist/esm/icons/bug.mjs";
import CircleAlert from "lucide-react/dist/esm/icons/circle-alert.mjs";
import CornerDownRight from "lucide-react/dist/esm/icons/corner-down-right.mjs";
import Layers3 from "lucide-react/dist/esm/icons/layers-3.mjs";
import SignalHigh from "lucide-react/dist/esm/icons/signal-high.mjs";
import SignalLow from "lucide-react/dist/esm/icons/signal-low.mjs";
import SignalMedium from "lucide-react/dist/esm/icons/signal-medium.mjs";
import SignalZero from "lucide-react/dist/esm/icons/signal-zero.mjs";
import SquareCheck from "lucide-react/dist/esm/icons/square-check.mjs";

import type { WorkItemPriority, WorkItemType } from "../../domain/types";
import { PRIORITY_COPY } from "./work-item-copy";

interface IconProps {
  size?: number;
}

export function WorkItemTypeIcon({
  type,
  size = 16,
}: IconProps & { type: Pick<WorkItemType, "color" | "icon" | "key"> }) {
  const iconProps = { size, strokeWidth: 2.1, "aria-hidden": true as const };
  const icon =
    type.icon === "layers" || type.key === "EPIC" ? (
      <Layers3 {...iconProps} />
    ) : type.icon === "bug" || type.key === "BUG" ? (
      <Bug {...iconProps} />
    ) : type.icon === "corner-down-right" || type.key === "SUBTASK" ? (
      <CornerDownRight {...iconProps} />
    ) : (
      <SquareCheck {...iconProps} />
    );

  return (
    <span
      className="work-item-type-icon"
      data-type={type.key.toLocaleLowerCase()}
      style={{ color: type.color }}
    >
      {icon}
    </span>
  );
}

export function PriorityIcon({ priority, size = 16 }: IconProps & { priority: WorkItemPriority }) {
  const props = { size, strokeWidth: 2.15, "aria-hidden": true as const };
  const icon =
    priority === "URGENT" ? (
      <CircleAlert {...props} />
    ) : priority === "HIGH" ? (
      <SignalHigh {...props} />
    ) : priority === "MEDIUM" ? (
      <SignalMedium {...props} />
    ) : priority === "LOW" ? (
      <SignalLow {...props} />
    ) : (
      <SignalZero {...props} />
    );

  return (
    <span className="priority-icon" data-tone={PRIORITY_COPY[priority].tone}>
      {icon}
    </span>
  );
}
