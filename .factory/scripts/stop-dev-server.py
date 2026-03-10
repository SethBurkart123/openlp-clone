#!/usr/bin/env python3

from __future__ import annotations

import signal
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parents[2]
SERVER_DIR = REPO_ROOT / "packages" / "server"
DEFAULT_PORT = 4100
TERM_WAIT_SECONDS = 1.5
POLL_INTERVAL_SECONDS = 0.1


@dataclass(frozen=True)
class ProcessInfo:
    pid: int
    ppid: int
    command: str


def run_command(*args: str) -> str:
    try:
        completed = subprocess.run(args, check=True, capture_output=True, text=True)
    except (FileNotFoundError, subprocess.CalledProcessError):
        return ""

    return completed.stdout


def list_processes() -> dict[int, ProcessInfo]:
    output = run_command("ps", "-axo", "pid=,ppid=,command=")
    processes: dict[int, ProcessInfo] = {}

    for line in output.splitlines():
        parts = line.strip().split(None, 2)
        if len(parts) != 3:
            continue

        pid_text, ppid_text, command = parts

        try:
            pid = int(pid_text)
            ppid = int(ppid_text)
        except ValueError:
            continue

        processes[pid] = ProcessInfo(pid=pid, ppid=ppid, command=command)

    return processes


def get_cwd(pid: int) -> Path | None:
    output = run_command("lsof", "-a", "-p", str(pid), "-d", "cwd", "-Fn")

    for line in output.splitlines():
        if line.startswith("n"):
            return Path(line[1:]).resolve()

    return None


def is_repo_server_process(process: ProcessInfo) -> bool:
    command = process.command

    if "bun run dev:server" in command:
        cwd = get_cwd(process.pid)
        return cwd == REPO_ROOT

    if "bun run --filter @worship-presenter/server dev" in command:
        cwd = get_cwd(process.pid)
        return cwd == REPO_ROOT

    if "bun --hot src/index.ts" in command:
        cwd = get_cwd(process.pid)
        return cwd == SERVER_DIR

    return False


def listening_pids(port: int) -> set[int]:
    output = run_command("lsof", f"-tiTCP:{port}", "-sTCP:LISTEN")
    pids: set[int] = set()

    for line in output.splitlines():
        line = line.strip()

        if not line:
            continue

        try:
            pids.add(int(line))
        except ValueError:
            continue

    return pids


def select_target_pids(port: int) -> set[int]:
    processes = list_processes()
    targets = {pid for pid, process in processes.items() if is_repo_server_process(process)}

    for pid in listening_pids(port):
        cwd = get_cwd(pid)
        if cwd in {REPO_ROOT, SERVER_DIR}:
            targets.add(pid)

    return targets


def process_depth(pid: int, processes: dict[int, ProcessInfo]) -> int:
    depth = 0
    current = processes.get(pid)

    while current is not None and current.ppid in processes:
        depth += 1
        current = processes.get(current.ppid)

    return depth


def signal_processes(pids: set[int], sig: signal.Signals) -> None:
    processes = list_processes()

    for pid in sorted(pids, key=lambda current_pid: process_depth(current_pid, processes), reverse=True):
        try:
            subprocess.run(["kill", f"-{sig.value}", str(pid)], check=False, capture_output=True, text=True)
        except FileNotFoundError:
            continue


def wait_for_shutdown(port: int) -> set[int]:
    deadline = time.monotonic() + TERM_WAIT_SECONDS

    while time.monotonic() < deadline:
        remaining = select_target_pids(port)
        if not remaining and not listening_pids(port):
            return set()
        time.sleep(POLL_INTERVAL_SECONDS)

    return select_target_pids(port) | listening_pids(port)


def main() -> int:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_PORT
    targets = select_target_pids(port)

    if not targets and not listening_pids(port):
        return 0

    signal_processes(targets | listening_pids(port), signal.SIGTERM)
    remaining = wait_for_shutdown(port)

    if not remaining:
        return 0

    signal_processes(remaining, signal.SIGKILL)
    time.sleep(POLL_INTERVAL_SECONDS)

    final_remaining = select_target_pids(port) | listening_pids(port)
    if final_remaining:
        print(
            f"Failed to stop repo-local dev server processes on port {port}:",
            ", ".join(str(pid) for pid in sorted(final_remaining)),
            file=sys.stderr,
        )
        return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())
