"""Small local launcher. Run through the root Makefile."""

import argparse
import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request

from pydantic import ValidationError

from decision_playgrounds.core.config import ROOT, Settings


def doctor(settings: Settings) -> int:
    if not settings.configured:
        print("Set FOUNDRY_ENDPOINT and FOUNDRY_DEPLOYMENT in .env.local.", file=sys.stderr)
        return 1
    if not shutil.which("az"):
        print("Install Azure CLI, then run az login.", file=sys.stderr)
        return 1
    result = subprocess.run(
        [
            "az",
            "account",
            "get-access-token",
            "--resource",
            "https://cognitiveservices.azure.com",
            "--query",
            "expires_on",
            "--output",
            "tsv",
        ],
        capture_output=True,
        timeout=40,
        check=False,
    )
    if result.returncode:
        print(
            "Azure credentials are unavailable. Run az login for your Foundry tenant.",
            file=sys.stderr,
        )
        return 1
    print("Configuration and Azure credentials are present. No model call was made.")
    print("Model deployment access has NOT been verified. Use Run for a billable live check.")
    return 0


def serve(settings: Settings, mode: str) -> int:
    if mode == "start" and not (ROOT / "apps/web/.next/BUILD_ID").exists():
        print("Run make build before make start.", file=sys.stderr)
        return 1
    for port in (settings.web_port, settings.api_port):
        try:
            with socket.socket() as sock:
                sock.bind(("127.0.0.1", port))
        except OSError:
            print(
                f"Port {port} is unavailable. Set WEB_PORT/API_PORT in .env.local.", file=sys.stderr
            )
            return 1
    env = {
        **os.environ,
        "WEB_PORT": str(settings.web_port),
        "API_PORT": str(settings.api_port),
        "NEXT_TELEMETRY_DISABLED": "1",
    }
    children: list[subprocess.Popen] = []

    def interrupt(signum, frame):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, interrupt)
    signal.signal(signal.SIGINT, interrupt)
    try:
        children.append(
            subprocess.Popen(
                [
                    sys.executable,
                    "-m",
                    "uvicorn",
                    "decision_playgrounds.main:app",
                    "--host",
                    "127.0.0.1",
                    "--port",
                    str(settings.api_port),
                ],
                cwd=ROOT / "apps/api",
                env=env,
                start_new_session=True,
            )
        )
        children.append(
            subprocess.Popen(
                [
                    "npm",
                    "run",
                    "dev" if mode == "dev" else "start",
                    "--",
                    "--port",
                    str(settings.web_port),
                ],
                cwd=ROOT / "apps/web",
                env=env,
                start_new_session=True,
            )
        )
        urls = [
            f"http://127.0.0.1:{settings.api_port}/api/health",
            f"http://127.0.0.1:{settings.web_port}/api/backend/health",
        ]
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        deadline = time.monotonic() + 120
        pending = set(urls)
        while pending:
            if any(child.poll() is not None for child in children):
                raise RuntimeError("A local server exited before becoming ready.")
            if time.monotonic() >= deadline:
                raise RuntimeError("Local servers did not become ready within 120 seconds.")
            for url in tuple(pending):
                try:
                    with opener.open(url, timeout=1) as response:
                        if json.load(response).get("status") == "ok":
                            pending.remove(url)
                except (urllib.error.URLError, TimeoutError):
                    pass
            time.sleep(0.25)
        print(f"\nReady: http://127.0.0.1:{settings.web_port}", flush=True)
        if not settings.configured:
            print(
                "Foundry is not configured; editors work, live calls require .env.local.",
                flush=True,
            )
        while True:
            for child in children:
                if child.poll() is not None:
                    raise RuntimeError(f"A local server exited with status {child.returncode}.")
            time.sleep(0.5)
    except KeyboardInterrupt:
        return 0
    finally:
        for child in children:
            if child.poll() is None:
                os.killpg(child.pid, signal.SIGTERM)
        for child in children:
            try:
                child.wait(timeout=10)
            except subprocess.TimeoutExpired:
                os.killpg(child.pid, signal.SIGKILL)
                child.wait()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["setup", "doctor", "dev", "start"])
    args = parser.parse_args()
    if args.command == "setup":
        path = ROOT / ".env.local"
        if path.exists():
            print("Keeping existing .env.local.")
        else:
            with path.open("x") as destination:
                destination.write((ROOT / ".env.example").read_text())
            print("Created .env.local. Configure your Foundry endpoint and deployment.")
        return 0
    try:
        settings = Settings()
    except ValidationError as exc:
        fields = ", ".join(
            str(error["loc"][0]) if error["loc"] else error["msg"] for error in exc.errors()
        )
        print(f"Invalid local configuration: {fields}. See .env.example.", file=sys.stderr)
        return 1
    if args.command == "doctor":
        try:
            return doctor(settings)
        except subprocess.TimeoutExpired:
            print("Azure CLI timed out. Run az login and retry.", file=sys.stderr)
            return 1
    try:
        return serve(settings, args.command)
    except (OSError, RuntimeError) as exc:
        print(f"Local startup failed: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
