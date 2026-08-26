# PREPROD runbook

## Назначение

Этот runbook описывает общий PREPROD INF Project на одной Ubuntu 22.04 VM. Среда предназначена только для тестирования коллегами и сбора обратной связи.

```mermaid
flowchart LR
  C["Браузеры коллег в офисной сети"] --> H["Host Nginx :8081"]
  H --> W["Container Nginx 127.0.0.1:8080"]
  W --> A["Fastify API :3000, internal"]
  A --> P["PostgreSQL 16 :5432, internal volume"]
```

## Проверенное состояние VM на 2026-07-13

- Ubuntu 22.04, x86_64, kernel `6.8.0-124-generic`;
- 2 vCPU, 3916 MB RAM;
- диск 39 GB, свободно около 7.9 GB до установки Docker;
- host Nginx 1.18 принимает трафик INF Project на `0.0.0.0:8081`; порт 80 приложением не используется;
- PostgreSQL 11 слушает только `127.0.0.1:5432`, содержит базы `postgres` и `jiradb`;
- Docker, Compose, Git, curl и Node.js изначально отсутствуют;
- SSH и sudo с текущей учётной записью работают.

Контейнерный PostgreSQL не публикует порт и не использует существующий PostgreSQL 11. База `jiradb` не изменяется. Host Nginx сохраняется и становится reverse proxy к приложению.

Свободного места меньше комфортного запаса 20 GB. Deploy требует минимум 4 GB перед сборкой, удаляет только устаревшие release worktree/images и неиспользуемый build cache, сохраняя current/previous images и PostgreSQL volume. Не запускайте общесистемные `docker system prune --volumes`.

## Секреты

Единственный runtime-файл с секретами:

`/opt/inf-project/shared/.env`

Права должны быть `0600`. Файл не находится в Git; deploy создаёт его один раз и генерирует hex-пароль PostgreSQL. SSH-конфигурация из DEV также никогда не копируется в репозиторий или на web-сервер.

## Первый bootstrap

Скопируйте bootstrap script с DEV-машины и выполните его через sudo:

```bash
scp scripts/preprod/bootstrap-ubuntu.sh <user>@<vm>:/tmp/
ssh <user>@<vm>
sudo bash /tmp/bootstrap-ubuntu.sh
exit
```

Переподключение нужно, чтобы применилось членство в группе `docker`. Скрипт использует официальный Docker apt repository, устанавливает Docker Engine, Buildx, Compose plugin, Git, curl и Nginx, а также добавляет `https://mirror.gcr.io` как pull-through cache Docker Hub. Существующий валидный `/etc/docker/daemon.json` объединяется с этой настройкой, а не перезаписывается.

## Первый deploy

После публикации точного тега релиза:

```bash
git clone --branch v0.16.0-preprod.1 --single-branch \
  https://github.com/nadirakpayev/INF-Project-Management-System.git \
  /tmp/inf-project-release
/tmp/inf-project-release/scripts/preprod/deploy.sh v0.16.0-preprod.1
sudo /opt/inf-project/current/scripts/preprod/install-service.sh
```

Deploy:

1. разрешает тег или SHA в точный commit;
2. создаёт отдельный Git worktree в `/opt/inf-project/releases/<sha>`;
3. собирает immutable web/API images;
4. перед запуском candidate кратко останавливает текущие API/web, проверяет место и снимает защищённый logical snapshot текущей PostgreSQL через healthy `db` container;
5. проверяет checksum и читаемость custom-format snapshot, затем ждёт healthy PostgreSQL и candidate API;
6. включает host Nginx-конфигурацию и выполняет smoke tests с ограниченными повторами на время переключения Nginx workers;
7. при любой ошибке candidate сначала останавливает его API/web, атомарно восстанавливает PostgreSQL snapshot через `pg_restore --single-transaction`, и только после этого запускает предыдущий release и возвращает Nginx;
8. если restore не прошёл, оставляет API/web остановленными и сохраняет snapshot с правами `0600` для диагностики вместо запуска несовместимого приложения;
9. только после успешной проверки обновляет `current-sha`, `previous-sha` и ссылку `current` отдельными атомарными заменами, удаляет transaction snapshot и затем очищает устаревшие release-артефакты. `current-sha` остаётся главным источником истины.

Snapshot снимается после остановки writers, поэтому успешный автоматический rollback возвращает данные ровно к состоянию в точке переключения. До dump deploy требует свободное место не меньше удвоенного размера базы плюс 512 MB; пороги можно ужесточить через `RELEASE_SNAPSHOT_SIZE_FACTOR` и `RELEASE_SNAPSHOT_MIN_FREE_MB`. Файлы создаются только в `/opt/inf-project/shared/deploy-transaction.*` с каталогом `0700` и файлами `0600`, не попадают в логи и удаляются после подтверждения release или успешного rollback.

Installer транзакционно создаёт стабильные root-owned команды в `/usr/local/sbin`, устанавливает application service и verified-backup timer, проверяет units через `systemd-analyze verify` и включает их. При ошибке прежний control plane и прежнее состояние timer восстанавливаются. Application unit не собирает и не загружает образы: после reboot он запускает только images точного подтверждённого `current-sha` и завершает старт только после Compose health checks и smoke test.

## Управление сервисом

```bash
sudo systemctl status inf-project-preprod --no-pager
sudo systemctl start inf-project-preprod
sudo systemctl stop inf-project-preprod
sudo systemctl restart inf-project-preprod
sudo systemctl reload inf-project-preprod
```

`stop` штатно останавливает контейнеры, но не удаляет PostgreSQL volume. Состояние `active (exited)` нормально для `Type=oneshot`: оно означает, что стек был успешно приведён к подтверждённому релизу и прошёл smoke test. Падение процесса контейнера дополнительно обрабатывает Docker policy `unless-stopped`; Docker health status сам по себе не является непрерывным watchdog.

Deploy и lifecycle-команды используют один lock. Если сервис был намеренно остановлен, deploy откажется запускать контейнеры в обход systemd: сначала выполните `sudo systemctl start inf-project-preprod`. Даже при повреждённом release metadata команда `stop` умеет безопасно остановить контейнеры по Compose project label без удаления volume.

## Обычный релиз DEV → PREPROD

1. Реализация и тесты выполняются в DEV.
2. Проходит `pnpm audit --prod && pnpm typecheck && pnpm lint && pnpm test && pnpm build`.
3. Изменения проходят review и фиксируются tag вида `v0.16.0-preprod.1`.
4. На VM запускается:

```bash
/usr/local/sbin/inf-project-preprod-deploy v0.16.0-preprod.1
```

Stable launcher разрешает exact tag/SHA и, если candidate содержит новую совместимую deploy-реализацию, передаёт управление ей до изменения runtime. Поэтому infrastructure scripts могут обновляться следующими тегами, а rollback на старый application release остаётся управляемым. Никогда не разворачивайте «последний commit ветки» без фиксации SHA/tag.

## Проверка

Автоматическая проверка:

```bash
/opt/inf-project/current/scripts/preprod/smoke-test.sh
```

Операционная проверка:

```bash
docker compose \
  --project-name inf-project-preprod \
  --env-file /opt/inf-project/shared/.env \
  -f /opt/inf-project/current/compose.preprod.yaml \
  ps

curl -fsS http://127.0.0.1:8081/api/health/ready
curl -fsS http://127.0.0.1:8081/api/state >/dev/null
ss -ltn
df -h /
```

Ручная приёмка из двух разных браузеров:

1. открыть `http://<vm>:8081` и выбрать разные демо-профили;
2. создать или изменить задачу в первом браузере;
3. убедиться, что второй увидел изменение не позднее чем через 5 секунд;
4. запустить таймер, обновить страницу и остановить таймер;
5. выполнить `sudo systemctl restart inf-project-preprod` и проверить сохранность данных;
6. убедиться, что импорт и сброс заблокированы;
7. в списке или backlog собрать фильтр из нескольких условий, переключить «все/любое», задать сортировку и открыть получившийся URL в новой вкладке;
8. сохранить личное и общее представления, проверить избранное и доступность общего представления из второго демо-профиля;
9. выбрать несколько задач и одним действием изменить статус, исполнителя, приоритет, планирование или этап; при недопустимом изменении убедиться, что не изменилась ни одна задача;
10. открыть `/resources` и проектную вкладку «Ресурсы» одного проекта и убедиться, что одно бронирование показывает одинаковые даты, исполнителя, длительность и статус в обоих контекстах;
11. создать для одной задачи два распределения, проверить уменьшение нераспределённого остатка и отсутствие двойного учёта загрузки;
12. создать предварительное бронирование: оно должно оставаться видимым и уменьшать нераспределённый остаток, но не входить в подтверждённую загрузку;
13. добавить полное и частичное отсутствие, проверить снижение доступной ёмкости и явный сигнал перегрузки без блокирования сохранения;
14. мышью, клавиатурой и touch выполнить создание из очереди, перенос и изменение обеих границ бронирования; drop вне допустимой зоны и drop без изменения не должны менять данные или revision;
15. проверить перенос через выходные, включая пятницу → понедельник, открытие задачи из бронирования в новой вкладке и восстановление resource URL после reload;
16. открыть `/financials` и вкладку «Бюджет» проекта в отдельных вкладках, затем проверить reload и Back/Forward;
17. для проекта без бюджета проверить пустое состояние и открыть формы бюджета и услуги без сохранения;
18. в DEV проверить привязку задачи и ресурсного бронирования к услуге, затем убедиться, что факт использует снимки ставок worklog, а основной прогноз — только подтверждённые будущие бронирования;
19. после первого старта 0.15.0 убедиться, что `/api/state` сообщает `schemaVersion: 6`, существующие данные сохранены, финансовые коллекции пусты, а каждый прежний worklog получил только `projectId` своей задачи;
20. повторно перезапустить 0.15.0 и убедиться, что миграция не повторяется и revision без пользовательской команды не меняется.

## Резервные копии и проверка восстановления

`inf-project-preprod-backup.timer` ежедневно запускается около 02:15 с рандомизированной задержкой до 30 минут. Backup кратко останавливает API, согласованно снимает PostgreSQL custom dump и архив attachments, возвращает API, а затем вне пользовательского downtime:

1. проверяет SHA-256 всех артефактов;
2. восстанавливает dump в одноразовый PostgreSQL 16 container;
3. проверяет schema/shared-state integrity;
4. безопасно распаковывает attachments во временный каталог и сверяет каждый blob с metadata, размером и SHA-256;
5. только после успеха атомарно публикует каталог backup и применяет retention.

Локальные копии находятся в `/opt/inf-project/shared/backups`, имеют права `0700/0600` и сохраняются 14 дней по умолчанию. Это даёт целевой RPO не более 24 часов. Для production обязательно смонтировать отдельное зашифрованное off-host хранилище и записать его абсолютный путь в `BACKUP_MIRROR_DIR`; локальный диск VM не считается отдельной копией.

```bash
sudo systemctl status inf-project-preprod-backup.timer --no-pager
sudo systemctl list-timers inf-project-preprod-backup.timer --all
sudo systemctl start inf-project-preprod-backup.service
sudo journalctl -u inf-project-preprod-backup --since today --no-pager
sudo find /opt/inf-project/shared/backups -mindepth 1 -maxdepth 1 -type d -printf '%TY-%Tm-%Td %TH:%TM %f\n' | sort -r
```

Успешная строка `Verified backup ... created successfully` означает, что restore drill уже прошёл на disposable database и что attachments полностью сверены. Перед production проверьте также наличие того же backup ID в `BACKUP_MIRROR_DIR` и настройте alert на failed unit или отсутствие успешного запуска более 26 часов.

Полное аварийное восстановление остаётся контролируемой операцией владельца данных: остановить application service, выбрать точный verified backup ID, ещё раз проверить `sha256sum --check --strict checksums.sha256`, восстановить dump через `pg_restore --exit-on-error --single-transaction` и заменить attachments из проверенного архива, затем запустить service и smoke test. Целевой RTO — 60 минут. Не автоматизируйте выбор «последней» копии без явного backup ID: это защищает от восстановления логически повреждённого состояния.

Параметры `/opt/inf-project/shared/.env`:

- `BACKUP_RETENTION_DAYS` — срок хранения успешных копий;
- `BACKUP_MIN_FREE_MB` — минимальный свободный объём до старта;
- `BACKUP_MIRROR_DIR` — абсолютный путь отдельного off-host mount;
- `BACKUP_LOCK_WAIT_SECONDS` — необязательный timeout общего lifecycle lock, по умолчанию 900 секунд.

## Диагностика

```bash
docker compose \
  --project-name inf-project-preprod \
  --env-file /opt/inf-project/shared/.env \
  -f /opt/inf-project/current/compose.preprod.yaml \
  logs --tail=200 web api db

sudo nginx -t
sudo systemctl status inf-project-preprod nginx docker --no-pager
sudo journalctl -u inf-project-preprod --since today --no-pager
```

Это локальные structured JSON-логи контейнеров с ограничением 10 MB × 3 файла, не централизованное логирование. Метаданные идемпотентных запросов ограничены 7 днями и 10 000 строками; полные снимки состояния в них не хранятся.

## Откат

```bash
/usr/local/sbin/inf-project-preprod-rollback
```

Откат меняет web/API images и сохраняет PostgreSQL volume. Он допустим только между версиями с совместимой схемой.

0.15.0 при первом старте транзакционно мигрирует основную JSON-строку из schema v5 в v6 под блокировкой и увеличивает revision ровно на один. Миграция добавляет пустые финансовые коллекции и атрибутирует прежние worklog их проектам без создания вымышленных бюджетов или ставок. Пока deploy ещё не подтверждён, одноразовый pre-cutover snapshot позволяет автоматически вернуть всю PostgreSQL database к schema v5 даже если миграция candidate уже успела сделать commit; API 0.14.0 запускается только после успешного restore.

После успешного deploy transaction snapshot удаляется. Поэтому последующий ручной откат подтверждённого 0.15.0 на 0.14.0 **запрещён**: API 0.14.0 не поддерживает schema v6, а команда rollback намеренно не выполняет долговременный downgrade данных. В этом случае выпускайте исправленный 0.15.x с поддержкой schema v6 либо используйте отдельно утверждённую постоянную резервную копию. Успешный 0.15.x можно вручную откатывать только на другой release, который явно поддерживает schema v6.

## Запрещённые операции

Не выполняйте:

```text
docker compose down -v
docker volume rm inf-project-preprod-postgres
docker system prune --volumes
```

Named volume — это постоянное хранилище, но не backup. Одноразовый snapshot deploy-транзакции защищает только неуспешное переключение release. Постоянные verified backups создаёт отдельный timer; без зашифрованной off-host копии данные всё ещё считаются пилотными.

## Сетевая граница

До появления авторизации приложение нельзя публиковать в интернет. Host Nginx разрешает только loopback, RFC1918, VPN CGNAT и IPv6 ULA источники; внешний firewall всё равно должен ограничивать доступ офисной/VPN-сетью и не иметь public port-forward. UI-роли и `actorId` не являются границей безопасности: клиент может их подменить.

Перевод этой VM из PREPROD в PROD выполняется только по отдельной команде владельца после очистки пилотных данных и отдельного production-чеклиста.
