import CalendarDays from "lucide-react/dist/esm/icons/calendar-days.mjs";
import type { EntityId, ProjectStage } from "../../domain/types";

interface StageRailProps {
  onChange: (stageId: EntityId | "ALL") => void;
  selectedStageId: EntityId | "ALL";
  stages: ProjectStage[];
}

export function StageRail({
  onChange,
  selectedStageId,
  stages,
}: StageRailProps) {
  const sortedStages = stages.toSorted((left, right) => left.sequence - right.sequence);

  return (
    <div className="stage-rail" aria-label="Этап проекта">
      <button
        type="button"
        data-active={selectedStageId === "ALL"}
        onClick={() => onChange("ALL")}
      >
        <CalendarDays size={15} strokeWidth={1.8} aria-hidden="true" />
        Все этапы
      </button>
      {sortedStages.map((stage) => (
        <button
          key={stage.id}
          type="button"
          data-active={selectedStageId === stage.id}
          onClick={() => onChange(stage.id)}
        >
          Этап {stage.sequence} · {stage.title}
        </button>
      ))}
    </div>
  );
}
