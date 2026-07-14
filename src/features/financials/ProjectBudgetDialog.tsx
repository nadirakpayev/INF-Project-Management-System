import Banknote from "lucide-react/dist/esm/icons/banknote.mjs";
import Building2 from "lucide-react/dist/esm/icons/building-2.mjs";
import Coins from "lucide-react/dist/esm/icons/coins.mjs";
import { useRef, useState } from "react";

import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { TextField } from "../../components/ui/TextField";
import { VisualSelect } from "../../components/ui/VisualSelect";
import type { ActionResult } from "../../domain/action-result";
import {
  MAX_MONEY_MINOR_UNITS,
  MAX_CLIENT_COMPANY_NAME_LENGTH,
  type ClientCompany,
  type CurrencyCode,
  type EntityId,
  type Project,
  type ProjectBudget,
} from "../../domain/types";
import {
  CURRENCY_OPTIONS,
  currencySymbol,
  moneyMinorToInput,
  parseMoneyMinor,
} from "./financial-form-utils";
import "./financials.css";

const NO_CLIENT = "__NO_CLIENT__";
const CREATE_CLIENT = "__CREATE_CLIENT__";

export interface ProjectBudgetFormInput {
  budgetMinor: number;
  clientCompanyId?: EntityId;
  currencyCode: CurrencyCode;
  newClientName?: string;
}

export interface ProjectBudgetDialogProps {
  budget?: ProjectBudget;
  clientCompanies: readonly ClientCompany[];
  currencyLocked?: boolean;
  onDismiss: () => void;
  onSave: (input: ProjectBudgetFormInput) => ActionResult;
  project: Project;
}

export function ProjectBudgetDialog({
  budget,
  clientCompanies,
  currencyLocked = false,
  onDismiss,
  onSave,
  project,
}: ProjectBudgetDialogProps) {
  const availableClients = clientCompanies.filter(
    (company) => !company.archivedAt || company.id === budget?.clientCompanyId,
  );
  const [clientCompanyId, setClientCompanyId] = useState<
    EntityId | typeof NO_CLIENT | typeof CREATE_CLIENT
  >(
    budget?.clientCompanyId ?? NO_CLIENT,
  );
  const [newClientName, setNewClientName] = useState("");
  const [currencyCode, setCurrencyCode] = useState<CurrencyCode>(
    budget?.currencyCode ?? "KZT",
  );
  const [budgetValue, setBudgetValue] = useState(
    moneyMinorToInput(budget?.budgetMinor),
  );
  const [budgetError, setBudgetError] = useState<string>();
  const [clientError, setClientError] = useState<string>();
  const pendingRef = useRef(false);
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (pendingRef.current) return;
    const budgetMinor = parseMoneyMinor(budgetValue);
    if (
      budgetMinor === undefined ||
      budgetMinor < 0 ||
      budgetMinor > MAX_MONEY_MINOR_UNITS
    ) {
      setBudgetError("Укажите бюджет от нуля до допустимого максимума.");
      return;
    }
    const normalizedClientName = newClientName.trim();
    if (
      clientCompanyId === CREATE_CLIENT &&
      (!normalizedClientName ||
        normalizedClientName.length > MAX_CLIENT_COMPANY_NAME_LENGTH)
    ) {
      setClientError(
        `Введите название клиента до ${MAX_CLIENT_COMPANY_NAME_LENGTH} символов.`,
      );
      return;
    }
    pendingRef.current = true;
    setSaving(true);
    try {
      const saved = await onSave({
        budgetMinor,
        currencyCode,
        clientCompanyId:
          clientCompanyId === NO_CLIENT || clientCompanyId === CREATE_CLIENT
            ? undefined
            : clientCompanyId,
        ...(clientCompanyId === CREATE_CLIENT
          ? { newClientName: normalizedClientName }
          : {}),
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
      title={budget ? "Настроить бюджет" : "Добавить бюджет проекта"}
      description={`${project.key} · ${project.name}`}
      onDismiss={() => {
        if (!saving) onDismiss();
      }}
      footer={
        <>
          <Button variant="ghost" disabled={saving} onClick={onDismiss}>
            Отмена
          </Button>
          <Button variant="primary" loading={saving} onClick={() => void handleSave()}>
            {budget ? "Сохранить" : "Создать бюджет"}
          </Button>
        </>
      }
    >
      <div className="financial-form">
        <VisualSelect
          ariaLabel="Клиент проекта"
          label="Клиент"
          value={clientCompanyId}
          onChange={(value) => {
            setClientCompanyId(value);
            setClientError(undefined);
          }}
          searchable={availableClients.length > 6}
          options={[
            {
              value: NO_CLIENT,
              label: "Без клиента",
              description: "Внутренний проект",
              icon: <Building2 size={16} />,
            },
            {
              value: CREATE_CLIENT,
              label: "Создать нового клиента",
              description: "Добавить компанию и связать с бюджетом",
              icon: <Building2 size={16} />,
            },
            ...availableClients.map((company) => ({
              value: company.id,
              label: company.name,
              description: company.archivedAt ? "Архивный клиент" : "Клиент",
              disabled: Boolean(company.archivedAt),
              icon: <Building2 size={16} />,
            })),
          ]}
        />
        {clientCompanyId === CREATE_CLIENT ? (
          <TextField
            autoFocus
            required
            label="Название нового клиента"
            maxLength={MAX_CLIENT_COMPANY_NAME_LENGTH}
            placeholder="Например, INF Consulting"
            value={newClientName}
            error={clientError}
            onChange={(event) => {
              setNewClientName(event.target.value);
              setClientError(undefined);
            }}
          />
        ) : null}
        <VisualSelect
          ariaLabel="Валюта бюджета"
          disabled={currencyLocked}
          hint={
            currencyLocked
              ? "Валюту нельзя изменить после учёта времени в проекте."
              : undefined
          }
          label="Валюта"
          value={currencyCode}
          onChange={setCurrencyCode}
          options={CURRENCY_OPTIONS.map((option) => ({
            ...option,
            icon: <Coins size={16} />,
          }))}
        />
        <TextField
          autoFocus={clientCompanyId !== CREATE_CLIENT}
          required
          className="financial-form__wide"
          label={`Общий бюджет, ${currencySymbol(currencyCode)}`}
          leadingIcon={<Banknote size={16} />}
          inputMode="decimal"
          placeholder="0,00"
          value={budgetValue}
          error={budgetError}
          hint="Плановая выручка проекта. Расходы рассчитываются по ставкам услуг."
          onChange={(event) => {
            setBudgetValue(event.target.value);
            setBudgetError(undefined);
          }}
        />
        <aside className="financial-form-note financial-form__wide">
          <strong>Как считается прогноз</strong>
          <p>
            Факт строится по списаниям времени, прогноз — по подтверждённым будущим
            бронированиям. Предварительные бронирования показываются отдельно.
          </p>
        </aside>
      </div>
    </Modal>
  );
}
