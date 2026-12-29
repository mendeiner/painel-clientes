"""Keeps the WSL "WA04" (n8n and the WhatsApp pilot) running while Bruno is logged in. Approved by Bruno on 2026-12-24.

WSL closes a distribution by itself when nothing holds it open. This holds it with one idle process and opens it again if it closes.
Scheduled at logon as "BrunoEdita-WA04-Ligado" (pythonw, no window). To stop: disable that task and end it in the Task Scheduler.
It starts no container: Docker brings back the ones that were running.
"""
import subprocess
import time

while True:
    started = time.monotonic()
    subprocess.run(["wsl.exe", "-d", "WA04", "--exec", "sleep", "infinity"], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                   creationflags=subprocess.CREATE_NO_WINDOW)
    time.sleep(10 if time.monotonic() - started > 60 else 120)   # closing at once means something is wrong: don't insist
