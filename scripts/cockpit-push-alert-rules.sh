#!/usr/bin/env bash
# Pushes docs/ops/cockpit/api-alert-rules.yml to the Cockpit metrics data source (the Mimir ruler API),
# then reads the rules back. See docs/ops/deploy.md, "Dashboard and alerts".
#
#   COCKPIT_METRICS_URL=https://<data source id>.metrics.cockpit.fr-par.scw.cloud scripts/cockpit-push-alert-rules.sh
#
# The script asks for a Cockpit token with the Rules permission (input is not shown). Set
# COCKPIT_AUTH_HEADER=X-Auth-Token to use a Scaleway IAM secret key in its place.
set -euo pipefail

: "${COCKPIT_METRICS_URL:?Set COCKPIT_METRICS_URL to the teambalance-metrics data source URL}"
base="${COCKPIT_METRICS_URL%/}"
header="${COCKPIT_AUTH_HEADER:-X-Token}"
namespace="teambalance"
rules_file="$(dirname "$0")/../docs/ops/cockpit/api-alert-rules.yml"

# The ruler API takes one rule group per request. The file has one group; turn it into that form.
if [ "$(grep -c '^  - name:' "$rules_file")" != "1" ]; then
  echo "$rules_file must hold exactly one group" >&2
  exit 1
fi
group="$(sed -e '/^groups:/d' -e 's/^  - //' -e 's/^    //' "$rules_file")"

if [ -z "${COCKPIT_TOKEN:-}" ]; then
  read -rs -p "Cockpit token ($header): " COCKPIT_TOKEN
  echo
fi

curl -fsS -X POST "$base/prometheus/config/v1/rules/$namespace" \
  -H "$header: $COCKPIT_TOKEN" -H "Content-Type: application/yaml" --data-binary "$group"
echo
echo "pushed group to namespace '$namespace'; the rules now in Cockpit:"
curl -fsS "$base/prometheus/config/v1/rules/$namespace" -H "$header: $COCKPIT_TOKEN"
