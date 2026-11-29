#!/usr/bin/env python3
"""KRunner (Alt+Space) for todo.txt, as a D-Bus runner (org.kde.krunner1).

  todo <text>          -> "Eintragen: ..." (natural dates like "morgen", "freitag" become due:)
                          plus open tasks containing the text
  todo / todo heute    -> tasks due today and overdue
  todo woche | überfällig | wichtig | alle | später
  todo +projekt / todo @kontext

On a task: Enter checks it off; the actions move it to tomorrow or open the full app.
All reading and writing goes through todotxt-cli (same rules as the Plasma widget).
"""
import json
import os
import subprocess
from urllib.parse import quote, unquote

import dbus
import dbus.service
from dbus.mainloop.glib import DBusGMainLoop
from gi.repository import GLib

SERVICE = "de.lipponer.todotxt.krunner"
PATH = "/krunner"
IFACE = "org.kde.krunner1"
# The bundled todotxt-cli next to this file (widget package: contents/code/)
CLI_SH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "todotxt-cli.sh")
OPEN_APP = "gtk-launch todotxtwebapp || xdg-open https://lipponer.de/2do/"
KEYWORD = "todo"
EXACT, HELPER, INFO = 100, 70, 50
VIEWS = {
    "": "heute", "heute": "heute", "woche": "woche", "überfällig": "ueberfaellig",
    "ueberfaellig": "ueberfaellig", "wichtig": "wichtig", "alle": "offen", "offen": "offen",
    "später": "wiedervorlage", "wiedervorlage": "wiedervorlage", "erledigt": "erledigt",
}


def enc(s):
    return quote(s, safe="")


def cli(*args):
    try:
        out = subprocess.run(["sh", CLI_SH, *args], capture_output=True, text=True, timeout=8).stdout
        return json.loads(out.strip() or "null") or {"ok": False, "error": "keine Antwort"}
    except Exception as e:  # noqa: BLE001 - shown to the user
        return {"ok": False, "error": f"todotxt-cli nicht verfügbar ({e})"}


def notify(text):
    subprocess.Popen(["notify-send", "-a", "Todo.txt", "-i", "view-task", "Todo.txt", text])


def task_match(t, relevance):
    sub = " · ".join(x for x in [t.get("dueLabel") or "", "↻ " + t["rec"] if t.get("rec") else "",
                                 "Enter: abhaken"] if x)
    text = (f"({t['pri']}) " if t.get("pri") else "") + t["text"]
    props = {"subtext": sub, "actions": dbus.Array(["tomorrow", "open"], signature="s")}
    return (f"task:{t['idx']}:{enc(t['line'])}", text, "view-task", relevance, 1.0 if t.get("overdue") else 0.8,
            dbus.Dictionary(props, signature="sv"))


class Runner(dbus.service.Object):
    def __init__(self):
        super().__init__(dbus.service.BusName(SERVICE, dbus.SessionBus()), PATH)

    @dbus.service.method(IFACE, out_signature="a(sss)")
    def Actions(self):
        return [("tomorrow", "Auf morgen verschieben", "go-next"), ("open", "Volle App öffnen", "window-new")]

    @dbus.service.method(IFACE, in_signature="s", out_signature="a(sssida{sv})")
    def Match(self, query):
        q = query.strip()
        if not (q.lower() == KEYWORD or q.lower().startswith(KEYWORD + " ")):
            return []
        rest = q[len(KEYWORD):].strip()
        low = rest.lower()
        matches = []

        if low in VIEWS:
            r = cli("list", "--view", VIEWS[low])
            if not r.get("ok"):
                return [("err", "Todo.txt: " + r.get("error", "Fehler"), "dialog-warning", INFO, 1.0, {})]
            for t in r["tasks"][:12]:
                matches.append(task_match(t, EXACT))
            if not matches:
                matches.append(("none", "Todo.txt: nichts in dieser Ansicht", "view-task", INFO, 0.5, {}))
            return matches

        if len(rest.split()) == 1 and rest[0] in "+@":
            key = "--project" if rest[0] == "+" else "--context"
            r = cli("list", "--view", "offen", key, enc(rest[1:]))
            if r.get("ok"):
                for t in r["tasks"][:12]:
                    matches.append(task_match(t, EXACT))
            if matches:
                return matches

        p = cli("preview", enc(rest))
        line = p.get("line") or rest
        matches.append((f"add:{enc(rest)}", f"Eintragen: {line}", "list-add", EXACT, 1.0,
                        dbus.Dictionary({"subtext": "Enter trägt die Aufgabe in die todo.txt ein"}, signature="sv")))
        r = cli("list", "--view", "offen", "--query", enc(rest))
        if r.get("ok"):
            for t in r["tasks"][:8]:
                matches.append(task_match(t, HELPER))
        return matches

    @dbus.service.method(IFACE, in_signature="ss")
    def Run(self, match_id, action_id):
        if match_id.startswith("add:"):
            r = cli("add", match_id[4:])
            notify(r.get("label") if r.get("ok") else r.get("error", "Fehler"))
            return
        if not match_id.startswith("task:"):
            return
        _, idx, line = match_id.split(":", 2)
        if action_id == "open":
            subprocess.Popen(["sh", "-c", OPEN_APP])
            return
        if action_id == "tomorrow":
            r = cli("due", idx, line, "morgen")
        else:
            r = cli("done", idx, line)
        notify(r.get("label") if r.get("ok") else r.get("error", "Fehler") + f"\n{unquote(line)}")


def main():
    DBusGMainLoop(set_as_default=True)
    Runner()
    GLib.MainLoop().run()


if __name__ == "__main__":
    main()
