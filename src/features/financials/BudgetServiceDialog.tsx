import Banknote from "lucide-react/dist/esm/icons/banknote.mjs";
import BriefcaseBusiness from "lucide-react/dist/esm/icons/briefcase-business.mjs";
import Calculator from "lucide-react/dist/esm/icons/calculator.mjs";
import CircleDollarSign from "lucide-react/dist/esm/icons/circle-dollar-sign.mjs";
import { useRef, useState } from "react";

import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { TextField } from "../../components/ui/TextField";
import { VisualSelect } from "../../components/ui/VisualSelect";
import type { ActionResult } from "../../domain/action-result";
import {
  MAX_BUDGET_SERVICE_NAME_LENGTH,
  MAX_MONEY_MINOR_UNITS,
  MAX_RATE_MINOR_PER_HOUR,
  type BillingModel,
  type BudgetService,
  type ProjectBudget,
} from "../../domain/types";
import {
  currencySymbol,
  moneyMinorToInput,
  parseMoneyMinor,
} from "./financial-form-utils";
import "./financials.css";

const BILLING_MODEL_OPTIONS: ReadonlyArray<{
  description: string;
  label: string;
  value: BillingModel;
}> = [
  {
    value: "FIXED",
    label: "Фиксированная стоимость",
    description: "Выручка ограничена бюджетом услуги",
  },
  {
    value: "TIME_AND_MATERIALS",
    label: "Время и материалы",
    description: "Выручка рассчитывается по почасовой ставке",
  },
  {
    value: "NON_BILLABLE",
    label: "Невыставляемая работа",
    description: "Учитываются часы и себестоимость без выручки",
  },
];

export interface BudgetServiceFormInput {
  billableRateMinorPerHour?: number;
  billingModel: BillingModel;
  budgetMinor?: number;
  costRateMinorPerHour: number;
  name: string;
}

export interface BudgetServiceDialogProps {
  billingModelLocked?: boolean;
  budget: ProjectBudget;
  onDismiss: () => void;
  onSave: (input: BudgetServiceFormInput) => ActionResult;
  service?: BudgetService;
}

export function BudgetServiceDialog({
  billingModelLocked = false,
  budget,
  onDismiss,
  onSave,
  service,
}: BudgetServiceDialogProps) {
  const [name, setName] = useState(service?.name ?? "");
  const [billingModel, setBillingModel] = useState<BillingModel>(
    service?.billingModel ?? "TIME_AND_MATERIALS",
  );
  const [serviceBudget, setServiceBudget] = useState(
    moneyMinorToInput(service?.budgetMinor),
  );
  const [billableRate, setBillableRate] = useState(
    moneyMinorToInput(service?.billableRateMinorPerHour),
  );
  const [costRate, setCostRate] = useState(
    moneyMinorToInput(service?.costRateMinorPerHour),
  );
  const [nameError, setNameError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const pendingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const currency = currencySymbol(budget.currencyCode);

  async function handleSave() {
    if (pendingRef.current) return;
    const normalizedName = name.trim();
    if (!normalizedName || normalizedName.length > MAX_BUDGET_SERVICE_NAME_LENGTH) {
      setNameError(`Введите название до ${MAX_BUDGET_SERVICE_NAME_LENGTH} символов.`);
      return;
    }
    const costRateMinorPerHour = parseMoneyMinor(costRate);
    if (
      costRateMinorPerHour === undefined ||
      costRateMinorPerHour < 0 ||
      costRateMinorPerHour > MAX_RATE_MINOR_PER_HOUR
    ) {
      setFormError("Укажите корректную ставку себестоимости.");
      return;
    }
    const budgetMinor =
      billingModel === "FIXED" ? parseMoneyMinor(serviceBudget) : undefined;
    if (
      billingModel === "FIXED" &&
      (budgetMinor === undefined ||
        budgetMinor <= 0 ||
        budgetMinor > MAX_MONEY_MINOR_UNITS)
    ) {
      setFormError("Для фиксированной услуги укажите положительный бюджет.");
      return;
    }
    const billableRateMinorPerHour =
      billingModel === "TIME_AND_MATERIALS"
        ? parseMoneyMinor(billableRate)
        : undefined;
    if (
      billingModel === "TIME_AND_MATERIALS" &&
      (billableRateMinorPerHour === undefined ||
        billableRateMinorPerHour <= 0 ||
        billableRateMinorPerHour > MAX_RATE_MINOR_PER_HOUR)
    ) {
      setFormError("Для почасовой услуги укажите ставку выставления.");
      return;
    }

    pendingRef.current = true;
    setSaving(true);
    try {
      const saved = await onSave({
        name: normalizedName,
        billingModel,
        costRateMinorPerHour,
        ...(budgetMinor === undefined ? {} : { budgetMinor }),
        ...(billableRateMinorPerHour === undefined
          ? {}
          : { billableRateMinorPerHour }),
      });
      if (saved) onDismiss();
    } finally {
      pendingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      size="md"
      className="financial-dialog"
      title={service ? "Настроить услугу" : "Добавить услугу"}
      description="Услуга связывает задачи, время и ресурсный план с бюджетом."
      onDismiss={() => {
        if (!saving) onDismiss();
      }}
      footer={
        <>
          <Button variant="ghost" disabled={saving} onClick={onDismiss}>
            Отмена
          </Button>
          <Button variant="primary" loading={saving} onClick={() => void handleSave()}>
            {service ? "Сохранить" : "Добавить услугу"}
          </Button>
        </>
      }
    >
      <div className="financial-form">
        <TextField
          autoFocus
          required
          className="financial-form__wide"
          label="Название услуги"
          leadingIcon={<BriefcaseBusiness size={16} />}
          maxLength={MAX_BUDGET_SERVICE_NAME_LENGTH}
          placeholder="Например, Аналитика и проектирование"
          value={name}
          error={nameError}
          onChange={(event) => {
            setName(event.target.value);
            setNameError(undefined);
            setFormError(undefined);
          }}
        />
        <VisualSelect
          ariaLabel="Модель оплаты"
          className="financial-form__wide"
          disabled={billingModelLocked}
          hint={
            billingModelLocked
              ? "Модель нельзя изменить после учёта времени."
              : undefined
          }
          label="Модель оплаты"
          value={billingModel}
          onChange={(value) => {
            setBillingModel(value);
            setFormError(undefined);
          }}
          options={BILLING_MODEL_OPTIONS.map((option) => ({
            ...option,
            icon:
              option.value === "FIXED" ? (
                <Banknote size={16} />
              ) : option.value === "TIME_AND_MATERIALS" ? (
                <CircleDollarSign size={16} />
              ) : (
                <Calculator size={16} />
              ),
          }))}
        />
        {billingModel === "FIXED" ? (
          <TextField
            required
            label={`Бюджет услуги, ${currency}`}
            inputMode="decimal"
            placeholder="0,00"
            value={serviceBudget}
            onChange={(event) => {
              setServiceBudget(event.target.value);
              setFormError(undefined);
            }}
          />
        ) : null}
        {billingModel === "TIME_AND_MATERIALS" ? (
          <TextField
            required
            label={`Ставка клиенту, ${currency}/ч`}
            inputMode="decimal"
            placeholder="0,00"
            value={billableRate}
            onChange={(event) => {
              setBillableRate(event.target.value);
              setFormError(undefined);
            }}
          />
        ) : null}
        <TextField
          required
          label={`Себестоимость, ${currency}/ч`}
          inputMode="decimal"
          placeholder="0,00"
          value={costRate}
          hint="В пилоте используется единая проектная ставка без персональных зарплат."
          onChange={(event) => {
            setCostRate(event.target.value);
            setFormError(undefined);
          }}
        />
        {formError ? (
          <p className="financial-form-error financial-form__wide" role="alert">
            {formError}
          </p>
        ) : null}
        <aside className="financial-form-note financial-form__wide">
          <strong>
            {billingModel === "FIXED"
              ? "Фиксированная стоимость"
              : billingModel === "TIME_AND_MATERIALS"
                ? "Время и материалы"
                : "Невыставляемая работа"}
          </strong>
          <p>
            {billingModel === "FIXED"
              ? "Выручка не превысит бюджет услуги, а затраты зависят от фактических и запланированных часов."
              : billingModel === "TIME_AND_MATERIALS"
                ? "Выручка и затраты рассчитываются по часам и заданным ставкам."
                : "Часы и себестоимость попадут в отчёт, но выручка останется нулевой."}
          </p>
        </aside>
      </div>
    </Modal>
  );
}
