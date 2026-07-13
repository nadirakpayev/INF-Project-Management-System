# PREPROD runbook

## Назначение

Этот runbook описывает общий PREPROD INF Project на одной Ubuntu 22.04 VM. Среда предназначена только для тестирования коллегами и сбора обратной связи.

```mermaid
flowchart LR
  C["Браузеры коллег в офисной сети"] --> H["Host Nginx :80"]
  H --> W["Container Nginx 127.0.0.1:8080"]
  W --> A["Fastify API :3000, internal"]
  A --> P["PostgreSQL 16 :5432, internal volume"]
```

## Проверенное состояние VM на 2026-07-13

- Ubuntu 22.04, x86_64, kernel `6.8.0-124-generic`;
- 2 vCPU, 3916 MB RAM;
- диск 39 GB, свободно около 7.9 GB до установки Docker;
- host Nginx 1.18 уже слушает `0.0.0.0:80` и показывает default site;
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
git clone https://github.com/nadirakpayev/INF-Project-Management-System.git /tmp/inf-project-release
/tmp/inf-project-release/scripts/preprod/deploy.sh v0.8.0-preprod.1
```

Deploy:

1. разрешает тег или SHA в точный commit;
2. создаёт отдельный Git worktree в `/opt/inf-project/releases/<sha>`;
3. собирает immutable web/API images;
4. ждёт healthy PostgreSQL и API;
5. включает host Nginx-конфигурацию;
6. выполняет smoke tests с ограниченными повторами на время переключения Nginx workers;
7. при любой ошибке после переключения восстанавливает предыдущие контейнеры и Nginx, а при первом неуспешном deploy останавливает новые контейнеры без удаления volume;
8. только после успешной проверки записывает `current-sha` и `previous-sha` и очищает устаревшие release-артефакты.

## Обычный релиз DEV → PREPROD

1. Реализация и тесты выполняются в DEV.
2. Проходит `pnpm typecheck && pnpm lint && pnpm test && pnpm build`.
3. Изменения проходят PR и фиксируются tag вида `v0.8.1-preprod.1`.
4. На VM запускается:

```bash
/opt/inf-project/current/scripts/preprod/deploy.sh v0.8.1-preprod.1
```

Никогда не разворачивайте «последний commit ветки» без фиксации SHA/tag.

## Проверка

Автоматическая проверка:

```bash
/opt/inf-project/current/scripts/preprod/smoke-test.sh
```

Операционная проверка:

```bash
docker compose \
  --env-file /opt/inf-project/shared/.env \
  -f /opt/inf-project/current/compose.preprod.yaml \
  ps

curl -fsS http://127.0.0.1/api/health/ready
curl -fsS http://127.0.0.1/api/state >/dev/null
ss -ltn
df -h /
```

Ручная приёмка из двух разных браузеров:

1. выбрать разные демо-профили;
2. создать или изменить задачу в первом браузере;
3. убедиться, что второй увидел изменение не позднее чем через 5 секунд;
4. запустить таймер, обновить страницу и остановить таймер;
5. перезапустить контейнеры без `-v` и проверить сохранность данных;
6. убедиться, что импорт и сброс заблокированы.

## Диагностика

```bash
docker compose \
  --env-file /opt/inf-project/shared/.env \
  -f /opt/inf-project/current/compose.preprod.yaml \
  logs --tail=200 web api db

sudo nginx -t
sudo systemctl status nginx docker --no-pager
```

Это локальные логи контейнеров с ограничением 10 MB × 3 файла, не централизованное логирование. Метаданные идемпотентных запросов ограничены 7 днями и 10 000 строками; полные снимки состояния в них не хранятся.

## Откат

```bash
/opt/inf-project/current/scripts/preprod/rollback.sh
```

Откат меняет web/API images и сохраняет PostgreSQL volume. Он допустим только между версиями с совместимой схемой. Для первого инфраструктурного релиза предыдущей серверной версии нет.

## Запрещённые операции

Не выполняйте:

```text
docker compose down -v
docker volume rm inf-project-preprod-postgres
docker system prune --volumes
```

Named volume — это постоянное хранилище, но не backup. Пока backup/restore остаётся в backlog, данные PREPROD считаются пилотными.

## Сетевая граница

До появления авторизации приложение нельзя публиковать в интернет. Host Nginx разрешает только loopback, RFC1918, VPN CGNAT и IPv6 ULA источники; внешний firewall всё равно должен ограничивать доступ офисной/VPN-сетью и не иметь public port-forward. UI-роли и `actorId` не являются границей безопасности: клиент может их подменить.

Перевод этой VM из PREPROD в PROD выполняется только по отдельной команде владельца после очистки пилотных данных и отдельного production-чеклиста.
