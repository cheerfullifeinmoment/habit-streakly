#!/usr/bin/env bash
# One-time provisioning for Streakly.
# Run inside Azure Cloud Shell (Bash) or any shell already signed in with `az login`.
#
# Optional overrides:
#   RG=rg-habit-streakly LOCATION=westus2 bash scripts/provision-azure.sh
#   OWNER_EMAIL=you@example.com bash scripts/provision-azure.sh
set -euo pipefail

RG="${RG:-rg-habit-streakly}"
LOCATION="${LOCATION:-westus2}"
CONTAINER_NAME="${CONTAINER_NAME:-habit-streakly}"
SUFFIX="$(openssl rand -hex 4)"
SWA_NAME="${SWA_NAME:-habit-streakly-$SUFFIX}"
STORAGE_NAME="${STORAGE_NAME:-streakly$SUFFIX}"

if ! command -v az >/dev/null 2>&1; then
  echo "Azure CLI (az) was not found. Run this in Azure Cloud Shell (Bash)." >&2
  exit 1
fi

echo "== Subscription =="
az account show --query "{subscription:name, id:id}" -o table

if ! az group show --name "$RG" >/dev/null 2>&1; then
  echo "Resource group '$RG' was not found in the current subscription." >&2
  exit 1
fi

echo
echo "== Storage account =="
az storage account create \
  --name "$STORAGE_NAME" \
  --resource-group "$RG" \
  --location "$LOCATION" \
  --sku Standard_LRS \
  --kind StorageV2 \
  --https-only true \
  --min-tls-version TLS1_2 \
  --allow-blob-public-access false \
  --only-show-errors >/dev/null
echo "Created storage account: $STORAGE_NAME"

CONNECTION_STRING="$(az storage account show-connection-string \
  --name "$STORAGE_NAME" \
  --resource-group "$RG" \
  --query connectionString -o tsv)"

az storage container create \
  --name "$CONTAINER_NAME" \
  --connection-string "$CONNECTION_STRING" \
  --public-access off \
  --only-show-errors >/dev/null
echo "Created private container: $CONTAINER_NAME"

echo
echo "== Static Web App =="
az staticwebapp create \
  --name "$SWA_NAME" \
  --resource-group "$RG" \
  --location "$LOCATION" \
  --sku Free \
  --only-show-errors >/dev/null
echo "Created Static Web App: $SWA_NAME"

az staticwebapp appsettings set \
  --name "$SWA_NAME" \
  --resource-group "$RG" \
  --setting-names \
    "HABIT_STREAKLY_STORAGE_CONNECTION=$CONNECTION_STRING" \
    "HABIT_STREAKLY_STORAGE_CONTAINER=$CONTAINER_NAME" \
    "HABIT_STREAKLY_STORAGE_PREFIX=prod" \
  --only-show-errors >/dev/null
echo "Set HABIT_STREAKLY_STORAGE_CONNECTION / CONTAINER / PREFIX=prod"

if [ -n "${OWNER_EMAIL:-}" ]; then
  echo
  echo "== Inviting owner: $OWNER_EMAIL =="
  az staticwebapp users invite \
    --name "$SWA_NAME" \
    --resource-group "$RG" \
    --authentication-provider AAD \
    --user-details "$OWNER_EMAIL" \
    --roles owner \
    --invitation-expiration-in-hours 168 \
    --only-show-errors
fi

TOKEN="$(az staticwebapp secrets list \
  --name "$SWA_NAME" \
  --resource-group "$RG" \
  --query properties.apiKey -o tsv)"
HOST="$(az staticwebapp show \
  --name "$SWA_NAME" \
  --resource-group "$RG" \
  --query defaultHostname -o tsv)"

cat <<EOF

==================== Save these values ====================
Resource group:     $RG
Static Web App:     $SWA_NAME
Storage account:    $STORAGE_NAME
Blob container:     $CONTAINER_NAME
Static Web App URL: https://$HOST

Add this GitHub repository secret:
  Name : AZURE_STATIC_WEB_APPS_API_TOKEN
  Value: $TOKEN

GitHub: repository -> Settings -> Secrets and variables -> Actions
        -> New repository secret -> paste the name and value above.
Then open the "Azure Static Web Apps CI/CD" workflow run and re-run it.

Owner role (if you did not pass OWNER_EMAIL):
  az staticwebapp users invite -n "$SWA_NAME" -g "$RG" \\
    --authentication-provider AAD --user-details "YOUR_EMAIL" \\
    --roles owner --invitation-expiration-in-hours 168
===========================================================
EOF
