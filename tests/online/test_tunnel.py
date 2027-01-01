#!/usr/bin/env python3
"""The tunnel for messages between two games, tried alone. Needs a C compiler; TUNNEL=FILE tries another copy of it."""
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
TUNNEL = Path(os.environ.get("TUNNEL") or HERE.parents[1] / "game" / "xd" / "src" / "host" / "xd" / "sim_tunnel.inc")


@unittest.skipUnless(shutil.which("cc") and TUNNEL.is_file(), "no C compiler, or no game sources here")
class Tunnel(unittest.TestCase):
    def test_tunnel(self):
        with tempfile.TemporaryDirectory() as folder:
            program = Path(folder) / "tunnel"
            subprocess.run(["cc", "-std=gnu11", "-Wall", "-Wextra", "-Werror", "-fsanitize=address,undefined", f'-DTUNNEL="{TUNNEL}"',
                            "-o", str(program), str(HERE / "tunnel.c")], check=True)
            self.assertIn("the tunnel works", subprocess.run([str(program)], check=True, capture_output=True, text=True).stdout)


if __name__ == "__main__":
    unittest.main()
