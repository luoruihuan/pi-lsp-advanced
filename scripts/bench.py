import os
import pty
import re
import select
import struct
import sys
import termios
import fcntl
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src" / "index.ts"


def run_once(spec: str) -> str:
    pi = os.environ.get("PI_BIN", "pi")
    args = [pi, "--no-session", "-ne", "-e", spec]
    start = time.monotonic()
    pid, fd = pty.fork()
    if pid == 0:
        fcntl.ioctl(0, termios.TIOCSWINSZ, struct.pack("HHHH", 36, 120, 0, 0))
        env = dict(os.environ, PI_STARTUP_BENCHMARK="1", PI_TIMING="1")
        os.execvpe(args[0], args, env)
    data = b""
    while time.monotonic() - start < 90:
        if not select.select([fd], [], [], 0.1)[0]:
            done, _ = os.waitpid(pid, os.WNOHANG)
            if done:
                break
            continue
        try:
            chunk = os.read(fd, 65536)
        except OSError:
            break
        if not chunk:
            break
        data += chunk
    try:
        os.kill(pid, 15)
    except ProcessLookupError:
        pass
    os.close(fd)
    try:
        os.waitpid(pid, 0)
    except ChildProcessError:
        pass
    text = re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07]*\x07", "", data.decode(errors="replace"))
    lines = [line.strip() for line in text.replace("\r", "").splitlines() if "module import" in line or "TOTAL" in line]
    return f"{time.monotonic() - start:.2f}s wall | " + " ; ".join(lines)


def main() -> None:
    runs = int(sys.argv[1]) if len(sys.argv) > 1 else 3
    spec = str(SRC)
    for _ in range(runs):
        print(run_once(spec), flush=True)


if __name__ == "__main__":
    main()
