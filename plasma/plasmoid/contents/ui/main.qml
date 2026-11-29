/*
 * Todo.txt for Plasma 6: panel icon with a count, popup (or desktop widget) with
 * the task list. File access goes through todotxt-cli (installed by
 * plasma/build.mjs --install to ~/.local/share/todotxt-plasma/).
 */
import QtQuick
import QtQuick.Layouts
import org.kde.plasma.plasmoid
import org.kde.plasma.core as PlasmaCore
import org.kde.plasma.plasma5support as P5Support
import org.kde.kirigami as Kirigami

PlasmoidItem {
    id: root

    // ---------- data from todotxt-cli ----------
    property var tasks: []
    property var counts: ({ open: 0, today: 0, overdue: 0, week: 0, done: 0, dueToday: 0 })
    property var projects: []
    property var contexts: []
    property var people: []
    property real mtime: -1
    property bool canUndo: false
    property string error: ""
    property string message: ""
    property bool loaded: false

    readonly property string cliPath: "\"$HOME/.local/share/todotxt-plasma/todotxt-cli\""

    switchWidth: Kirigami.Units.gridUnit * 18
    switchHeight: Kirigami.Units.gridUnit * 16
    Plasmoid.icon: "view-task"
    toolTipMainText: "Todo.txt"
    toolTipSubText: error ? error
        : counts.overdue > 0 ? `${counts.today} heute · ${counts.overdue} überfällig · ${counts.open} offen`
        : `${counts.today} heute · ${counts.open} offen`
    Plasmoid.status: counts.overdue > 0 ? PlasmaCore.Types.NeedsAttentionStatus : PlasmaCore.Types.ActiveStatus

    compactRepresentation: CompactRepresentation {}
    fullRepresentation: FullRepresentation {}

    // ---------- running todotxt-cli ----------
    property var pending: ({})
    property int seq: 0

    P5Support.DataSource {
        id: exec
        engine: "executable"
        connectedSources: []
        onNewData: (sourceName, data) => {
            const cb = root.pending[sourceName];
            delete root.pending[sourceName];
            exec.disconnectSource(sourceName);
            let result = null;
            try {
                result = JSON.parse(String(data["stdout"] || "").trim() || "null");
            } catch (e) {
                result = null;
            }
            if (!result) result = { ok: false, code: "no_cli", error: "Das Hilfsprogramm todotxt-cli fehlt. Einmal ausführen: node plasma/build.mjs --install" };
            if (cb) cb(result);
        }
    }

    function enc(s) {
        return encodeURIComponent(String(s)).replace(/'/g, "%27");
    }

    function pathArgs() {
        const a = [];
        if (Plasmoid.configuration.todoPath) a.push("--todo", enc(Plasmoid.configuration.todoPath));
        if (Plasmoid.configuration.archivePath) a.push("--archive", enc(Plasmoid.configuration.archivePath));
        return a;
    }

    /** Runs todotxt-cli with already encoded arguments. */
    function cli(args, cb) {
        seq += 1;
        const cmd = cliPath + " " + args.concat(pathArgs()).map(a => "'" + a + "'").join(" ") + " # " + seq;
        pending[cmd] = cb;
        exec.connectSource(cmd);
    }

    function reload() {
        cli(["list", "--view", "alle"], r => {
            loaded = true;
            if (!r.ok) {
                error = r.error;
                return;
            }
            error = r.exists ? "" : "Keine todo.txt gefunden: " + r.path;
            tasks = r.tasks;
            counts = r.counts;
            projects = r.projects;
            contexts = r.contexts;
            people = r.who;
            mtime = r.mtime;
            canUndo = r.canUndo;
        });
    }

    /** Runs a change and reloads; shows the CLI's message or error. */
    function change(args, after) {
        cli(args, r => {
            message = r.ok ? (r.label || "") : r.error;
            reload();
            if (after) after(r);
        });
    }

    function poll() {
        cli(["stat"], r => {
            if (r.ok && r.mtime !== mtime) reload();
            else if (!r.ok && !error) error = r.error;
        });
    }

    function openFullApp() {
        exec.connectSource(Plasmoid.configuration.openAppCommand + " # app " + (++seq));
    }

    Timer {
        interval: root.expanded ? 3000 : 30000
        running: true
        repeat: true
        onTriggered: root.poll()
    }

    Connections {
        target: Plasmoid.configuration
        function onTodoPathChanged() { root.reload(); }
        function onArchivePathChanged() { root.reload(); }
    }

    Component.onCompleted: reload()
}
