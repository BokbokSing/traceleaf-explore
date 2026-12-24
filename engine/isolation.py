"""Execute Python in a minimal, read-only Linux namespace with no external network."""

import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


def execute(code, files, *, seconds=15, memory_mb=1280, out_bytes=2000000):
    if not shutil.which("bwrap") or not shutil.which("prlimit") or sys.prefix == sys.base_prefix:
        raise RuntimeError(
            "Requires Linux bubblewrap, prlimit and a dedicated Python venv. Execution refused."
        )
    with tempfile.TemporaryDirectory(prefix="analysis-") as d:
        tmp = Path(d)
        script = tmp / "task.py"
        script.write_text(code)
        args = [
            "prlimit",
            f"--cpu={seconds}",
            f"--as={memory_mb * 1024**2}",
            f"--fsize={out_bytes}",
            "--nofile=160",
            "--core=0",
            "--",
            "bwrap",
            "--unshare-all",
            "--new-session",
            "--die-with-parent",
            "--cap-drop",
            "ALL",
            "--clearenv",
            "--ro-bind",
            "/usr",
            "/usr",
            "--symlink",
            "usr/bin",
            "/bin",
            "--symlink",
            "usr/lib",
            "/lib",
            "--symlink",
            "usr/lib64",
            "/lib64",
            "--ro-bind",
            sys.prefix,
            "/env",
            "--proc",
            "/proc",
            "--dev",
            "/dev",
            "--size",
            "67108864",
            "--tmpfs",
            "/tmp",
            "--dir",
            "/inputs",
            "--ro-bind",
            str(script),
            "/task.py",
        ]
        for name, path in files.items():
            if Path(name).name != name or not Path(path).is_file():
                raise ValueError("Bad input binding")
            args += ["--ro-bind", str(Path(path).resolve()), "/inputs/" + name]
        for key, value in {
            "PATH": "/env/bin:/usr/bin",
            "HOME": "/tmp",
            "LC_ALL": "C.UTF-8",
            "OMP_NUM_THREADS": "1",
            "OPENBLAS_NUM_THREADS": "1",
            "MKL_NUM_THREADS": "1",
            "NUMEXPR_NUM_THREADS": "1",
            "MPLCONFIGDIR": "/tmp/mpl",
        }.items():
            args += ["--setenv", key, value]
        args += [
            "--chdir",
            "/inputs",
            "/usr/bin/prlimit",
            "--nproc=48",
            "--",
            "/env/bin/python",
            "-I",
            "-B",
            "/task.py",
        ]
        with (tmp / "out").open("wb") as stdout, (tmp / "err").open("wb") as stderr:
            try:
                proc = subprocess.run(
                    args,
                    timeout=seconds + 3,
                    stdin=subprocess.DEVNULL,
                    stdout=stdout,
                    stderr=stderr,
                    env={"PATH": "/usr/bin:/bin"},
                    close_fds=True,
                )
            except subprocess.TimeoutExpired:
                raise TimeoutError("Execution exceeded wall time") from None
        if proc.returncode:
            raise ValueError(
                (tmp / "err").read_text(errors="replace")[-1300:]
                or "Process exited " + str(proc.returncode)
            )
        if (tmp / "out").stat().st_size >= out_bytes:
            raise ValueError("Result too large. Aggregate or reduce the selected data.")
        return (tmp / "out").read_text()
