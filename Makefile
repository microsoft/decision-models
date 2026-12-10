.PHONY: setup doctor dev build start test check

setup:
	cd apps/api && uv sync --frozen --extra dev
	cd apps/web && npm ci
	cd apps/api && uv run python ../../scripts/local.py setup

doctor:
	cd apps/api && uv run python ../../scripts/local.py doctor

dev:
	cd apps/api && uv run python ../../scripts/local.py dev

build:
	cd apps/web && npm run build

start:
	cd apps/api && uv run python ../../scripts/local.py start

test:
	cd apps/api && uv run pytest
	cd apps/web && npm test

check:
	cd apps/api && uv run ruff check . ../../scripts && uv run ruff format --check . ../../scripts && uv run pytest
	cd apps/web && npm run lint && npm run typecheck && npm test
