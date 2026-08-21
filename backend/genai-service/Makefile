PYTHON := .venv/bin/python
MONGODB_URI ?= mongodb://localhost:27017
export MONGODB_URI

setup:
	uv pip install --python $(PYTHON) -r requirements.txt

dev:
	$(PYTHON) -m uvicorn app.main:app --reload --port 8000

test:
	$(PYTHON) -m pytest

.PHONY: setup dev test
