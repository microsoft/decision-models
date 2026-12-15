.PHONY: setup doctor dev build start test check

setup:
	uv sync --frozen --extra dev
	npm ci
	uv run python scripts/local.py setup

doctor:
	uv run python scripts/local.py doctor

dev:
	uv run python scripts/local.py dev

build:
	cd apps/web && npm run build

start:
	uv run python scripts/local.py start

test:
	uv run pytest
	cd apps/web && npm test

check:
	uv run ruff check . && uv run ruff format --check . && uv run pytest
	cd apps/web && npm run lint && npm run typecheck && npm test
