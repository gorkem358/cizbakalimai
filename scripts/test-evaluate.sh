#!/usr/bin/env bash
# Smoke test: POST /api/evaluate (netlify dev → http://localhost:8888)
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:8888}"

# 1x1 white JPEG
IMAGE='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGfAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAQUCf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQMBAT8Bf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQIBAT8Bf//Z'

echo "==> evaluate @ ${BASE_URL}/api/evaluate"
curl -sS -X POST "${BASE_URL}/api/evaluate" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json' \
  --data-raw "{\"imageBase64\":\"${IMAGE}\",\"prompt\":\"Güneş gözlüklü kedi\",\"mode\":\"solo\"}" \
  | tee /tmp/cizbakalim-evaluate.json

echo
echo "==> done"
