#!/usr/bin/env bash
set -Eeuo pipefail

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
backup_script="${script_dir}/backup.sh"

if grep -Fq "copy (select state::text" "${backup_script}"; then
  echo "backup.sh still exports JSONB through COPY text format." >&2
  exit 1
fi

if ! grep -Fq -- \
  "--command=\"select state::text from inf_shared_state where id = 'primary';\"" \
  "${backup_script}"; then
  echo "backup.sh does not use the raw psql SELECT export." >&2
  exit 1
fi

python3 - <<'PY'
import json

state = {
    "schemaVersion": 6,
    "workItems": [
        {
            "description": (
                'Markup: <custom data-type="smartlink" data-id="id-0"> '
                'and a second line\nwith a backslash: C:\\demo'
            )
        }
    ],
    "workItemAttachments": [],
}

raw_psql_select = json.dumps(state, ensure_ascii=False)
assert json.loads(raw_psql_select) == state

# PostgreSQL COPY text escaping doubles every backslash in the JSONB text.
# The resulting stream is not a JSON serialization contract and reproduces
# the production failure around escaped quotes.
copy_text = raw_psql_select.replace("\\", "\\\\")
try:
    json.loads(copy_text)
except json.JSONDecodeError:
    pass
else:
    raise SystemExit("The regression fixture no longer demonstrates COPY corruption.")
PY

echo "Backup JSON export regression check passed."
