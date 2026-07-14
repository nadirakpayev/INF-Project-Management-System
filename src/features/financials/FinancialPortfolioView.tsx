import ArrowRight from "lucide-react/dist/esm/icons/arrow-right.mjs";
import Banknote from "lucide-react/dist/esm/icons/banknote.mjs";
import ChartNoAxesCombined from "lucide-react/dist/esm/icons/chart-no-axes-combined.mjs";
import Clock3 from "lucide-react/dist/esm/icons/clock-3.mjs";
import Coins from "lucide-react/dist/esm/icons/coins.mjs";
import FolderKanban from "lucide-react/dist/esm/icons/folder-kanban.mjs";
import Plus from "lucide-react/dist/esm/icons/plus.mjs";
import TriangleAlert from "lucide-react/dist/esm/icons/triangle-alert.mjs";
import WalletCards from "lucide-react/dist/esm/icons/wallet-cards.mjs";
import { useState, type MouseEvent } from "react";

import {
  projectRoutePath,
  shouldHandleClientNavigation,
} from "../../app/routes";
import { Button } from "../../components/ui/Button";
import { VisualSelect } from "../../components/ui/VisualSelect";
import type {
  CurrencyCode,
  DomainState,
  EntityId,
  IsoDate,
} from "../../domain/types";
import {
  buildFinancialPortfolio,
  formatHours,
  formatMoneyMinor,
  formatPercent,
} from "./financial-model";
import "./financials.css";

export interface FinancialPortfolioViewProps {
  canManage: boolean;
  onCreateBudget: (projectId: EntityId) => void;
  onOpenProject: (projectId: EntityId) => void;
  state: DomainState;
  today?: IsoDate;
}

function localToday(): IsoDate {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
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

function projectCountLabel(count: number): string {
  const remainder100 = count % 100;
  const remainder10 = count % 10;
  if (remainder10 === 1 && remainder100 !== 11) return `${count} проект`;
  if (remainder10 >= 2 && remainder10 <= 4 && (remainder100 < 12 || remainder100 > 14)) {
    return `${count} проекта`;
  }
  return `${count} проектов`;
}

function openProjectFromLink(
  event: MouseEvent<HTMLAnchorElement>,
  projectId: EntityId,
  onOpenProject: (projectId: EntityId) => void,
): void {
  if (!shouldHandleClientNavigation(event)) return;
  event.preventDefault();
  onOpenProject(projectId);
}

export function FinancialPortfolioView({
  canManage,
  onCreateBudget,
  onOpenProject,
  state,
  today,
}: FinancialPortfolioViewProps) {
  const asOf = today ?? localToday();
  const portfolio = buildFinancialPortfolio({ state, asOf });
  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode>();
  const activeCurrency = portfolio.currencyGroups.some(
    (group) => group.currencyCode === selectedCurrency,
  )
    ? selectedCurrency
    : portfolio.currencyGroups[0]?.currencyCode;
  const activeGroup = portfolio.currencyGroups.find(
    (group) => group.currencyCode === activeCurrency,
  );
  const activeProjectIds = new Set(activeGroup?.projectIds ?? []);
  const summaries = portfolio.projectSummaries.filter((summary) =>
    activeProjectIds.has(summary.projectId),
  );
  const unbudgetedProjects = portfolio.unbudgeted.projectIds
    .map((projectId) => state.projects.find((project) => project.id === projectId))
    .filter((project) => project !== undefined);

  return (
    <div className="financial-view">
      <header className="financial-view__header">
        <div className="financial-view__heading">
          <h1>Финансы портфеля</h1>
          <p>
            Бюджет, фактическая выручка и прогноз по всем активным проектам.
            Валюты показаны отдельно, без искусственной конвертации.
          </p>
        </div>
        {portfolio.currencyGroups.length > 1 && activeCurrency ? (
          <VisualSelect
            ariaLabel="Валюта портфеля"
            className="financial-currency-filter"
            hideLabel
            label="Валюта"
            options={portfolio.currencyGroups.map((group) => ({
              description: projectCountLabel(group.projectCount),
              icon: <Coins size={15} />,
              label: group.currencyCode,
              value: group.currencyCode,
            }))}
            value={activeCurrency}
            variant="identity"
            onChange={setSelectedCurrency}
          />
        ) : null}
      </header>

      {activeGroup ? (
        <>
          <section
            className="financial-kpis"
            aria-label={`Ключевые показатели портфеля в ${activeGroup.currencyCode}`}
          >
            <article className="financial-kpi">
              <span className="financial-kpi__label">
                Общий бюджет <WalletCards size={15} />
              </span>
              <strong>
                {formatMoneyMinor(activeGroup.budgetMinor, activeGroup.currencyCode)}
              </strong>
              <small>{projectCountLabel(activeGroup.projectCount)} в этой валюте</small>
            </article>
            <article className="financial-kpi">
              <span className="financial-kpi__label">
                Фактическая выручка <Banknote size={15} />
              </span>
              <strong>
                {formatMoneyMinor(
                  activeGroup.actualRevenueMinor,
                  activeGroup.currencyCode,
                )}
              </strong>
              <small>
                Маржа {formatPercent(activeGroup.actualMarginPercent)}
              </small>
            </article>
            <article
              className="financial-kpi"
              data-tone={marginTone(activeGroup.forecastMarginMinor)}
            >
              <span className="financial-kpi__label">
                Маржа прогноза <ChartNoAxesCombined size={15} />
              </span>
              <strong>
                {formatMoneyMinor(
                  activeGroup.forecastMarginMinor,
                  activeGroup.currencyCode,
                )}
              </strong>
              <small>{formatPercent(activeGroup.forecastMarginPercent)}</small>
            </article>
            <article className="financial-kpi">
              <span className="financial-kpi__label">
                Предварительный потенциал <Clock3 size={15} />
              </span>
              <strong>
                {formatMoneyMinor(
                  activeGroup.tentativeUpsideRevenueMinor,
                  activeGroup.currencyCode,
                )}
              </strong>
              <small>Не включён в подтверждённый прогноз</small>
            </article>
          </section>

          <section className="financial-panel" aria-labelledby="portfolio-projects-title">
            <header className="financial-panel__header">
              <div>
                <h2 id="portfolio-projects-title">Проекты</h2>
                <p>Фактические показатели и подтверждённый прогноз на {asOf}.</p>
              </div>
            </header>
            <div className="financial-table-scroll">
              <table className="financial-table">
                <thead>
                  <tr>
                    <th>Проект</th>
                    <th>Бюджет</th>
                    <th>Фактическая выручка</th>
                    <th>Выручка прогноза</th>
                    <th>Маржа прогноза</th>
                    <th>Предварительно</th>
                    <th aria-label="Открыть проект" />
                  </tr>
                </thead>
                <tbody>
                  {summaries.map((summary) => {
                    const amounts = summary.amountGroups.find(
                      (group) => group.currencyCode === activeGroup.currencyCode,
                    );
                    if (!amounts) return null;
                    const primaryBudget =
                      summary.currencyCode === activeGroup.currencyCode
                        ? summary.budget?.budgetMinor
                        : undefined;
                    return (
                      <tr key={summary.projectId}>
                        <td>
                          <div className="financial-table__primary">
                            <span
                              className="financial-table__primary-icon"
                              aria-hidden="true"
                            >
                              <FolderKanban size={15} />
                            </span>
                            <div>
                              <a
                                className="financial-table__link"
                                href={projectRoutePath(summary.project.key, "BUDGET")}
                                onClick={(event) =>
                                  openProjectFromLink(
                                    event,
                                    summary.projectId,
                                    onOpenProject,
                                  )
                                }
                              >
                                {summary.project.name}
                              </a>
                              <small>
                                {summary.project.key} · {summary.clientCompany?.name ?? "Без клиента"}
                              </small>
                            </div>
                          </div>
                        </td>
                        <td data-label="Бюджет">
                          {primaryBudget === undefined
                            ? "—"
                            : formatMoneyMinor(primaryBudget, activeGroup.currencyCode)}
                        </td>
                        <td data-label="Фактическая выручка">
                          {formatMoneyMinor(
                            amounts.actualRevenueMinor,
                            activeGroup.currencyCode,
                          )}
                        </td>
                        <td data-label="Выручка прогноза">
                          {formatMoneyMinor(
                            amounts.forecastRevenueMinor,
                            activeGroup.currencyCode,
                          )}
                        </td>
                        <td
                          data-label="Маржа прогноза"
                          className={marginClass(amounts.forecastMarginMinor)}
                        >
                          {formatMoneyMinor(
                            amounts.forecastMarginMinor,
                            activeGroup.currencyCode,
                          )}
                          <small className="financial-cell-note">
                            {formatPercent(amounts.forecastMarginPercent)}
                          </small>
                        </td>
                        <td data-label="Предварительно">
                          {formatMoneyMinor(
                            amounts.tentativeUpsideRevenueMinor,
                            activeGroup.currencyCode,
                          )}
                        </td>
                        <td data-label="Открыть">
                          <a
                            aria-label={`Открыть финансы проекта ${summary.project.name}`}
                            className="ui-button ui-button--ghost ui-button--sm financial-open-link"
                            href={projectRoutePath(summary.project.key, "BUDGET")}
                            onClick={(event) =>
                              openProjectFromLink(
                                event,
                                summary.projectId,
                                onOpenProject,
                              )
                            }
                          >
                            Открыть <ArrowRight size={14} />
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <section className="financial-panel financial-empty" aria-labelledby="portfolio-empty-title">
          <div>
            <span className="financial-empty__icon" aria-hidden="true">
              <WalletCards size={23} />
            </span>
            <h2 id="portfolio-empty-title">Бюджеты пока не настроены</h2>
            <p>
              Создайте бюджет хотя бы для одного проекта — после этого здесь
              появятся финансовые показатели портфеля.
            </p>
          </div>
        </section>
      )}

      {unbudgetedProjects.length > 0 ? (
        <section
          className="financial-panel financial-unbudgeted"
          aria-labelledby="unbudgeted-title"
        >
          <header className="financial-panel__header">
            <div>
              <h2 id="unbudgeted-title">Проекты без бюджета</h2>
              <p>
                {formatHours(portfolio.unbudgeted.actualMinutes)} списано · {" "}
                {formatHours(portfolio.unbudgeted.confirmedFutureMinutes)} подтверждено · {" "}
                {formatHours(portfolio.unbudgeted.tentativeFutureMinutes)} предварительно
              </p>
            </div>
            <TriangleAlert size={18} aria-hidden="true" />
          </header>
          {portfolio.unbudgeted.amountGroups.length > 0 ? (
            <div
              className="financial-unbudgeted__amounts"
              aria-label="Фактические суммы проектов без бюджета"
            >
              {portfolio.unbudgeted.amountGroups.map((group) => (
                <article key={group.currencyCode}>
                  <strong>{group.currencyCode}</strong>
                  <span>
                    Выручка {formatMoneyMinor(group.actualRevenueMinor, group.currencyCode)}
                  </span>
                  <span>
                    Затраты {formatMoneyMinor(group.actualCostMinor, group.currencyCode)}
                  </span>
                </article>
              ))}
            </div>
          ) : null}
          <ul className="financial-unbudgeted__list">
            {unbudgetedProjects.map((project) => (
              <li key={project.id}>
                <a
                  className="financial-project-row"
                  href={projectRoutePath(project.key, "BUDGET")}
                  onClick={(event) =>
                    openProjectFromLink(event, project.id, onOpenProject)
                  }
                >
                  <span className="financial-table__primary-icon" aria-hidden="true">
                    <FolderKanban size={15} />
                  </span>
                  <span>
                    <strong>{project.name}</strong>
                    <small>{project.key}</small>
                  </span>
                </a>
                {canManage ? (
                  <Button size="sm" onClick={() => onCreateBudget(project.id)}>
                    <Plus size={14} />
                    Добавить бюджет
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
