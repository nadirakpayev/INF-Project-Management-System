# Production readiness 0.16

## Статус

Релиз готов к ручной продуктовой приёмке и защищённому PREPROD/VPN-пилоту. Публичный production пока заблокирован: интерфейсные роли остаются демо-персонами, а конкретные IdP, домен/TLS и observability backend не выбраны.

| Граница | Состояние 0.16 | Production gate |
|---|---|---|
| UX и feature workflows | Browser QA desktop/mobile, 461 tests | пройдено для ручной приёмки |
| Supply chain | production audit без известных advisories, CI quality gate | пройдено |
| Deploy/rollback | immutable SHA, health/smoke, transactional DB rollback | пройдено для PREPROD |
| Backup | daily DB + attachments, retention, automatic disposable restore verification | локально пройдено |
| Off-host durability | поддержан `BACKUP_MIRROR_DIR` | нужен encrypted off-host mount и alert |
| Identity | demo actor выбирается клиентом | нужен OIDC/SAML IdP и server-bound session |
| Authorization/audit | UI permissions не являются security boundary | нужны server checks и immutable audit trail |
| Transport | allowlisted HTTP PREPROD на 8081 | нужны production domain, TLS и secure-cookie policy |
| Observability | bounded local JSON logs, health endpoints | нужны централизованные logs, metrics, alerts и on-call routing |

## Решения владельца перед следующим срезом

1. Выбрать корпоративный IdP и предоставить OIDC issuer/client/claim mapping без передачи секретов в Git.
2. Указать production domain, TLS termination и допустимые сети.
3. Выбрать log/metrics backend и канал alert/on-call.
4. Предоставить зашифрованный off-host mount/object-storage policy для резервных копий.

После этих решений следующий Codex-срез должен реализовать identity/session → server authorization → audit trail, затем TLS/observability integration и только после этого снимать запрет на public production.
