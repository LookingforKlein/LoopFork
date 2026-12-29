"""Run this file in PyCharm on Windows, or open LoopFork.html directly."""
import os
import subprocess
import webbrowser
from pathlib import Path
from experiment_store import make_server, DB


def launch(page):
    for key in ("PROGRAMFILES(X86)", "PROGRAMFILES", "LOCALAPPDATA"):
        if not os.getenv(key):
            continue
        for relative in ("Microsoft/Edge/Application/msedge.exe",
                         "Google/Chrome/Application/chrome.exe"):
            browser = Path(os.environ[key]) / relative
            if browser.is_file():
                subprocess.Popen([str(browser), "--app=" + page, "--window-size=1340,850"])
                return
    webbrowser.open(page)


if __name__ == "__main__":
    with make_server() as server:
        print(f"Local SQLite: {DB}\nKeep this process running. Press Ctrl+C to stop.")
        launch(server.page)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
