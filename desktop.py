"""Run this file in PyCharm on Windows, or open LoopFork.html directly."""
import os
import subprocess
import webbrowser
from pathlib import Path


def launch():
    page = Path(__file__).with_name("LoopFork.html").resolve().as_uri()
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
    launch()
