import ArrowLeft from "lucide-react/dist/esm/icons/arrow-left.mjs";
import Banknote from "lucide-react/dist/esm/icons/banknote.mjs";
import BriefcaseBusiness from "lucide-react/dist/esm/icons/briefcase-business.mjs";
import ChartNoAxesCombined from "lucide-react/dist/esm/icons/chart-no-axes-combined.mjs";
import Clock3 from "lucide-react/dist/esm/icons/clock-3.mjs";
import Pencil from "lucide-react/dist/esm/icons/pencil.mjs";
import Plus from "lucide-react/dist/esm/icons/plus.mjs";
import Archive from "lucide-react/dist/esm/icons/archive.mjs";
import TriangleAlert from "lucide-react/dist/esm/icons/triangle-alert.mjs";
import WalletCards from "lucide-react/dist/esm/icons/wallet-cards.mjs";
import { useState, type CSSProperties, type MouseEvent } from "react";

import {
  sectionRoutePath,
  shouldHandleClientNavigation,
} from "../../app/routes";
import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import type { ActionResult } from "../../domain/action-result";
import type { DomainState, EntityId, IsoDate } from "../../domain/types";
import {
  buildProjectFinancialSummary,
  formatHours,
  formatMoneyMinor,
  formatPercent,
} from "./financial-model";
import "./financials.css";

const BILLING_LABELS = {
  FIXED: "Фиксированная",
  TIME_AND_MATERIALS: "Время и материалы",
  NON_BILLABLE: "Невыставляемая работа",
} as const;

type ProgressStyle = CSSProperties & { "--financial-progress": string };

export interface ProjectBudgetViewProps {
  canManage: boolean;
  onArchiveService?: (serviceId: EntityId) => ActionResult;
  onBack: () => void;
  onCreateService: () => void;
  onEditBudget: () => void;
  onEditService: (serviceId: EntityId) => void;
  projectId: EntityId;
  state: DomainState;
  today?: IsoDate;
}

function marginTone(value: number): "success" | "danger" | undefined {
  if (value > 0) return "success";
  if (value < 0) return "danger";
  return undefined;
}

function marginClass(value: number): string | undefined {
  if (value > 0) return "financial-value--positive";
  if (value < 0) return "financial-value--negative";
  return undefined;
}

function localToday(): IsoDate {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function serviceCountLabel(count: number): string {
  const remainder100 = count % 100;
  const remainder10 = count % 10;
  if (remainder10 === 1 && remainder100 !== 11) return `${count} активная услуга`;
  if (remainder10 >= 2 && remainder10 <= 4 && (remainder100 < 12 || remainder100 > 14)) {
    return `${count} активные услуги`;
  }
  return `${count} активных услуг`;
}

function handleBackClick(
  event: MouseEvent<HTMLAnchorElement>,
  onBack: () => void,
): void {
  if (!shouldHandleClientNavigation(event)) return;
  event.preventDefault();
  onBack();
}

export function ProjectBudgetView({
  canManage,
  onArchiveService,
  onBack,
  onCreateService,
  onEditBudget,
  onEditService,
  projectId,
  state,
  today,
}: ProjectBudgetViewProps) {
  const [archivingId, setArchivingId] = useState<EntityId>();
  const summary = buildProjectFinancialSummary({
    state,
    projectId,
    asOf: today ?? localToday(),
  });
  const project = summary.project;

  if (!summary.budget || !summary.currencyCode) {
    return (
      <div className="financial-view">
        <header className="financial-view__header">
          <div className="financial-view__heading">
            <a
              className="ui-button ui-button--ghost ui-button--sm financial-open-link"
              href={sectionRoutePath("FINANCIALS")}
              onClick={(event) => handleBackClick(event, onBack)}
            >
              <ArrowLeft size={15} />
              Финансы
            </a>
            <h1>Бюджет · {project.name}</h1>
            <p>Добавьте бюджет, чтобы связать услуги, трудозатраты и ресурсный план.</p>
          </div>
        </header>
        <section className="financial-panel financial-empty" aria-labelledby="budget-empty-title">
          <div>
            <span className="financial-empty__icon" aria-hidden="true">
              <WalletCards size={23} />
            </span>
            <h2 id="budget-empty-title">У проекта пока нет бюджета</h2>
            <p>
              Задайте валюту и общий лимит. После этого можно добавить фиксированные,
              почасовые и невыставляемые услуги.
            </p>
            {canManage ? (
              <Button variant="primary" onClick={onEditBudget}>
                <Plus size={15} />
                Добавить бюджет
              </Button>
            ) : null}
          </div>
        </section>
      </div>
    );
  }

  const currency = summary.currencyCode;
  const rows = summary.serviceRows;
  const activeRowCount = rows.filter((row) => !row.archivedAt).length;
  const currentAmounts = summary.primaryAmounts;
  const actualRevenueMinor =
    currentAmounts?.actualRevenueMinor ??
    rows.reduce((total, row) => total + row.actualRevenueMinor, 0);
  const forecastRevenueMinor =
    currentAmounts?.forecastRevenueMinor ??
    rows.reduce((total, row) => total + row.forecastRevenueMinor, 0);
  const forecastCostMinor =
    currentAmounts?.forecastCostMinor ??
    rows.reduce((total, row) => total + row.forecastCostMinor, 0);
  const forecastMarginMinor =
    currentAmounts?.forecastMarginMinor ?? forecastRevenueMinor - forecastCostMinor;
  const tentativeRevenueMinor =
    currentAmounts?.tentativeUpsideRevenueMinor ??
    rows.reduce((total, row) => total + row.tentativeUpsideRevenueMinor, 0);
  const unclassifiedMinutes =
    summary.unclassified.actualMinutes +
    summary.unclassified.confirmedFutureMinutes +
    summary.unclassified.tentativeFutureMinutes;
  const historicalGroups = summary.amountGroups.filter(
    (group) => group.currencyCode !== currency,
  );

  async function archiveService(serviceId: EntityId) {
    if (!onArchiveService || archivingId) return;
    setArchivingId(serviceId);
    try {
      await onArchiveService(serviceId);
    } finally {
      setArchivingId(undefined);
    }
  }

  return (
    <div className="financial-view">
      <header className="financial-view__header">
        <div className="financial-view__heading">
          <a
            className="ui-button ui-button--ghost ui-button--sm financial-open-link"
            href={sectionRoutePath("FINANCIALS")}
            onClick={(event) => handleBackClick(event, onBack)}
          >
            <ArrowLeft size={15} />
            Финансы
          </a>
          <h1>Бюджет · {project.name}</h1>
          <p>
            {summary.clientCompany?.name ?? "Внутренний проект"} · {currency} ·
            факт по списаниям, прогноз по подтверждённому плану
          </p>
        </div>
        {canManage ? (
          <div className="financial-view__actions">
            <Button onClick={onEditBudget}>
              <Pencil size={15} />
              Настроить бюджет
            </Button>
            <Button variant="primary" onClick={onCreateService}>
              <Plus size={15} />
              Добавить услугу
            </Button>
          </div>
        ) : null}
      </header>

      <section className="financial-kpis" aria-label="Ключевые показатели бюджета">
        <article className="financial-kpi">
          <span className="financial-kpi__label">
            Бюджет <WalletCards size={15} />
          </span>
          <strong>{formatMoneyMinor(summary.budget.budgetMinor, currency)}</strong>
          <small>{serviceCountLabel(activeRowCount)} в структуре бюджета</small>
        </article>
        <article className="financial-kpi">
          <span className="financial-kpi__label">
            Фактическая выручка <Banknote size={15} />
          </span>
          <strong>{formatMoneyMinor(actualRevenueMinor, currency)}</strong>
          <small>
            {formatHours(summary.actualMinutes)} списано
            {summary.actualUtilizationPercent === null
              ? null
              : ` · ${formatPercent(summary.actualUtilizationPercent)} оплачиваемых`}
          </small>
        </article>
        <article className="financial-kpi" data-tone={marginTone(forecastMarginMinor)}>
          <span className="financial-kpi__label">
            Маржа прогноза <ChartNoAxesCombined size={15} />
          </span>
          <strong>{formatMoneyMinor(forecastMarginMinor, currency)}</strong>
          <small>
            {formatPercent(currentAmounts?.forecastMarginPercent ?? null)}
          </small>
        </article>
        <article className="financial-kpi">
          <span className="financial-kpi__label">
            Подтверждённый план <Clock3 size={15} />
          </span>
          <strong>{formatHours(summary.confirmedFutureMinutes)}</strong>
          <small>ещё {formatHours(summary.tentativeFutureMinutes)} предварительно</small>
        </article>
      </section>

      <div className="financial-grid">
        <section className="financial-panel" aria-labelledby="services-title">
          <header className="financial-panel__header">
            <div>
              <h2 id="services-title">Услуги бюджета</h2>
              <p>Факт, подтверждённый прогноз и отдельный предварительный сценарий.</p>
            </div>
          </header>
          {rows.length > 0 ? (
            <div className="financial-table-scroll">
              <table className="financial-table">
                <thead>
                  <tr>
                    <th>Услуга</th>
                    <th>Выполнение</th>
                    <th>Факт</th>
                    <th>Подтверждено</th>
                    <th>Предварительно</th>
                    <th>Выручка прогноза</th>
                    <th>Маржа прогноза</th>
                    {canManage ? <th aria-label="Действия" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const progress = Math.max(0, Math.min(100, row.deliveryProgress * 100));
                    const progressTone = progress >= 100 ? "success" : undefined;
                    return (
                      <tr key={row.serviceId} data-archived={row.archivedAt ? "true" : undefined}>
                        <td>
                          <div className="financial-table__primary">
                            <span className="financial-table__primary-icon" aria-hidden="true">
                              <BriefcaseBusiness size={15} />
                            </span>
                            <div>
                              {canManage && !row.archivedAt ? (
                                <button
                                  className="financial-table__link"
                                  type="button"
                                  onClick={() => onEditService(row.serviceId)}
                                >
                                  {row.name}
                                </button>
                              ) : (
                                <strong>{row.name}</strong>
                              )}
                              <small>
                                <span
                                  className="financial-model-label"
                                  data-model={row.billingModel}
                                >
                                  {BILLING_LABELS[row.billingModel]}
                                </span>
                                {row.archivedAt ? (
                                  <span className="financial-archive-label">Архив</span>
                                ) : null}
                              </small>
                            </div>
                          </div>
                        </td>
                        <td data-label="Выполнение">
                          <div className="financial-progress" data-tone={progressTone}>
                            <span className="financial-progress__track">
                              <span
                                className="financial-progress__bar"
                                style={{
                                  "--financial-progress": `${progress}%`,
                                } as ProgressStyle}
                              />
                            </span>
                            <span className="financial-progress__copy">
                              <span>{formatPercent(progress)}</span>
                              <span>{row.completedWorkItemCount}/{row.assignedWorkItemCount}</span>
                            </span>
                          </div>
                        </td>
                        <td data-label="Факт">
                          {formatHours(row.actualMinutes)}
                          {row.unpricedActualMinutes > 0 ? (
                            <small className="financial-cell-note financial-cell-note--warning">
                              {formatHours(row.unpricedActualMinutes)} без ставки
                            </small>
                          ) : null}
                        </td>
                        <td data-label="Подтверждено">
                          {formatHours(row.confirmedFutureMinutes)}
                        </td>
                        <td data-label="Предварительно">
                          {formatHours(row.tentativeFutureMinutes)}
                        </td>
                        <td data-label="Выручка прогноза">
                          {formatMoneyMinor(row.forecastRevenueMinor, row.currencyCode)}
                        </td>
                        <td
                          data-label="Маржа прогноза"
                          className={marginClass(row.forecastMarginMinor)}
                        >
                          {formatMoneyMinor(row.forecastMarginMinor, row.currencyCode)}
                          <small className="financial-cell-note">
                            {formatPercent(row.forecastMarginPercent)}
                          </small>
                        </td>
                        {canManage ? (
                          <td data-label="Действия">
                            {row.archivedAt ? (
                              <span className="financial-archive-label">Архив</span>
                            ) : (
                              <span className="financial-row-actions">
                                <IconButton
                                  label={`Изменить ${row.name}`}
                                  size="sm"
                                  onClick={() => onEditService(row.serviceId)}
                                >
                                  <Pencil size={14} />
                                </IconButton>
                                {onArchiveService ? (
                                  <IconButton
                                    label={`Архивировать ${row.name}`}
                                    size="sm"
                                    variant="danger"
                                    disabled={archivingId === row.serviceId}
                                    onClick={() => void archiveService(row.serviceId)}
                                  >
                                    <Archive size={14} />
                                  </IconButton>
                                ) : null}
                              </span>
                            )}
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="financial-empty">
              <div>
                <span className="financial-empty__icon" aria-hidden="true">
                  <BriefcaseBusiness size={22} />
                </span>
                <h2>Добавьте первую услугу</h2>
                <p>
                  Разделите бюджет на понятные направления работ и назначайте их
                  задачам, бронированиям и списаниям времени.
                </p>
                {canManage ? (
                  <Button variant="primary" onClick={onCreateService}>
                    <Plus size={15} />
                    Добавить услугу
                  </Button>
                ) : null}
              </div>
            </div>
          )}
        </section>

        <aside className="financial-side-stack" aria-label="Структура прогноза">
          <section className="financial-panel">
            <header className="financial-panel__header">
              <div>
                <h3>Прогноз проекта</h3>
                <p>Подтверждённый прогноз и предварительный потенциал показаны отдельно.</p>
              </div>
            </header>
            <dl className="financial-breakdown">
              <div>
                <dt>Фактическая выручка</dt>
                <dd>{formatMoneyMinor(actualRevenueMinor, currency)}</dd>
                <small>{formatHours(summary.actualBillableMinutes)} оплачиваемых часов</small>
              </div>
              <div>
                <dt>Выручка прогноза</dt>
                <dd>{formatMoneyMinor(forecastRevenueMinor, currency)}</dd>
                <small>Факт + подтверждённые будущие бронирования</small>
              </div>
              <div>
                <dt>Затраты прогноза</dt>
                <dd>{formatMoneyMinor(forecastCostMinor, currency)}</dd>
                <small>По расчётным ставкам услуг</small>
              </div>
              <div>
                <dt>Предварительный потенциал</dt>
                <dd>{formatMoneyMinor(tentativeRevenueMinor, currency)}</dd>
                <small>Не входит в подтверждённый прогноз</small>
              </div>
            </dl>
          </section>

          {historicalGroups.length > 0 ? (
            <section className="financial-panel">
              <header className="financial-panel__header">
                <div>
                  <h3>Исторические валюты</h3>
                  <p>Списания сохранены в валюте на момент учёта.</p>
                </div>
              </header>
              <dl className="financial-breakdown">
                {historicalGroups.map((group) => (
                  <div key={group.currencyCode}>
                    <dt>{group.currencyCode} · фактическая выручка</dt>
                    <dd>
                      {formatMoneyMinor(group.actualRevenueMinor, group.currencyCode)}
                    </dd>
                    <small>
                      Затраты {formatMoneyMinor(group.actualCostMinor, group.currencyCode)}
                    </small>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}

          {unclassifiedMinutes > 0 ? (
            <section className="financial-notice" aria-labelledby="unclassified-title">
              <TriangleAlert size={17} aria-hidden="true" />
              <div>
                <strong id="unclassified-title">Есть нераспределённые часы</strong>
                <p>
                  {formatHours(unclassifiedMinutes)} не привязано к услуге: факт {" "}
                  {formatHours(summary.unclassified.actualMinutes)}, подтверждено {" "}
                  {formatHours(summary.unclassified.confirmedFutureMinutes)},
                  предварительно {" "}
                  {formatHours(summary.unclassified.tentativeFutureMinutes)}.
                </p>
              </div>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
