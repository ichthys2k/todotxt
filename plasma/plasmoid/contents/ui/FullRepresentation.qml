/*
 * The task list. Everything works with the keyboard; press ? for the overview.
 *
 * One line for everything: typing filters the list, Enter adds the text as a task
 * (natural dates like "morgen", "freitag", "in 3 tagen" become due:). Arrow down
 * moves into the list, where single keys act on the selected task.
 */
import QtQuick
import QtQuick.Layouts
import QtQuick.Controls as QQC2
import org.kde.plasma.plasmoid
import org.kde.plasma.components as PlasmaComponents3
import org.kde.plasma.extras as PlasmaExtras
import org.kde.kirigami as Kirigami
import "../code/core.js" as Core

PlasmaExtras.Representation {
    id: full

    Layout.minimumWidth: Kirigami.Units.gridUnit * 20
    Layout.minimumHeight: Kirigami.Units.gridUnit * 20
    Layout.preferredWidth: Kirigami.Units.gridUnit * 28
    Layout.preferredHeight: Kirigami.Units.gridUnit * 34

    collapseMarginsHint: true
    focus: true

    // ---------- state ----------
    readonly property var views: [
        // icons and colours as in the web app's sidebar (lucide, Tailwind 500 shades)
        { key: "heute", label: "Heute", icon: "sun", color: "#f59e0b" },
        { key: "woche", label: "Woche", icon: "calendar", color: "#6366f1" },
        { key: "ueberfaellig", label: "Überfällig", icon: "alarm-clock", color: "#ef4444" },
        { key: "wichtig", label: "Wichtig", icon: "star", color: "#f43f5e" },
        { key: "offen", label: "Alle", icon: "file-text", color: "#14b8a6" },
        { key: "wiedervorlage", label: "Später", icon: "clock", color: "#f97316" },
        { key: "ohneprojekt", label: "Ohne Projekt", icon: "inbox", color: "#6366f1" },
        { key: "erledigt", label: "Erledigt", icon: "circle-check", color: "#10b981" }
    ]
    property string view: Plasmoid.configuration.startView || "offen"
    property string project: ""
    property string context: ""
    // normal | edit | due | threshold | confirmDelete | confirmArchive | pickProject | pickContext
    property string mode: "normal"
    property var target: null           // task the mode acts on
    property bool help: false
    property var groupCounts: ({})
    property int suggestionIndex: 0
    // With enough room (e.g. on the desktop) a sidebar lists views, projects and contexts
    readonly property bool wide: width >= Kirigami.Units.gridUnit * 36

    function appIcon(name) { return Qt.resolvedUrl("../icons/" + name + ".svg"); }

    readonly property var groupOrder: ["überfällig", "heute", "morgen", "diese Woche", "später", "ohne Datum"]

    // Hidden (h:1) and not-yet-due (t: in the future) tasks only show in "Später", unless shown in the settings
    readonly property bool showHidden: Plasmoid.configuration.showHidden
    onShowHiddenChanged: rebuild()

    // Completed tasks stay in the views they belonged to (struck through, group "erledigt") until archived
    function inView(t, v) {
        if (!showHidden) {
            const later = t.done ? !!(t.was && t.was.later) : t.later;
            if (t.hidden || (later && v !== "wiedervorlage" && v !== "erledigt")) return false;
        }
        if (t.done && t.was && v !== "erledigt") {
            const w = t.was;
            switch (v) {
            case "heute": return w.today;
            case "woche": return w.week;
            case "ueberfaellig": return w.overdue;
            case "wichtig": return !w.later && ["A", "B", "C"].indexOf(w.pri || "") >= 0;
            case "wiedervorlage": return w.later;
            case "ohneprojekt": return t.projects.length === 0;
            default: return true;
            }
        }
        switch (v) {
        case "heute": return t.today;
        case "woche": return t.week;
        case "ueberfaellig": return t.overdue;
        case "wichtig": return !t.done && !t.later && ["A", "B", "C"].indexOf(t.pri || "") >= 0;
        case "wiedervorlage": return t.later;
        case "ohneprojekt": return !t.done && t.projects.length === 0;
        case "erledigt": return t.done;
        default: return !t.done;
        }
    }

    function viewCount(v) {
        let n = 0;
        for (const t of root.tasks) if ((v === "erledigt" || !t.done) && inView(t, v)) n++;
        return n;
    }

    /** Rebuilds the list from root.tasks, keeping the selected task selected. */
    function rebuild() {
        const keep = list.currentIndex >= 0 && list.currentIndex < taskModel.count ? taskModel.get(list.currentIndex).line : null;
        const q = mode === "normal" ? input.text.trim().toLowerCase() : "";
        let shown = root.tasks.filter(t =>
            inView(t, view)
            && (!project || t.projects.indexOf(project) >= 0)
            && (!context || t.contexts.indexOf(context) >= 0)
            && (!q || t.line.toLowerCase().indexOf(q) >= 0));
        if (view === "erledigt") {
            shown.sort((a, b) => String(b.doneDate || "").localeCompare(String(a.doneDate || "")));
        } else {
            shown.sort((a, b) =>
                (a.done ? 1 : 0) - (b.done ? 1 : 0)
                || (a.done && b.done ? String(b.doneDate || "").localeCompare(String(a.doneDate || "")) : 0)
                || groupOrder.indexOf(a.group) - groupOrder.indexOf(b.group)
                || String(a.due || "9999").localeCompare(String(b.due || "9999"))
                || String(a.pri || "~").localeCompare(String(b.pri || "~"))
                || a.idx - b.idx);
        }
        const gc = {};
        taskModel.clear();
        for (const t of shown) {
            const section = view === "erledigt" || t.done ? "erledigt" : t.group;
            gc[section] = (gc[section] || 0) + 1;
            taskModel.append({
                line: t.line, idx: t.idx, done: t.done, pri: t.pri || "", text: t.text,
                dueLabel: t.dueLabel || "", overdue: t.overdue, later: t.later, rec: t.rec || "",
                threshold: t.t || "", doneDate: t.doneDate || "", section: section
            });
        }
        groupCounts = gc;
        let i = -1;
        if (keep) for (let k = 0; k < taskModel.count; k++) if (taskModel.get(k).line === keep) { i = k; break; }
        list.currentIndex = i >= 0 ? i : (taskModel.count ? Math.min(Math.max(list.currentIndex, 0), taskModel.count - 1) : -1);
    }

    function current() {
        return list.currentIndex >= 0 && list.currentIndex < taskModel.count ? taskModel.get(list.currentIndex) : null;
    }

    function act(cmd, t, value) {
        const args = [cmd, String(t.idx), root.enc(t.line)];
        if (value !== undefined) args.push(root.enc(value));
        root.change(args);
    }

    function setMode(m, t) {
        mode = m;
        target = t || null;
        suggestionIndex = 0;
        if (m === "edit") input.text = t.line;
        else input.text = "";
        input.forceActiveFocus();
        if (m === "edit") input.cursorPosition = input.text.length;
        rebuild();
    }

    function cancelMode() {
        const wasPicking = mode !== "normal";
        mode = "normal";
        target = null;
        if (wasPicking) input.text = "";
        rebuild();
    }

    function setView(v) {
        view = v;
        rebuild();
    }

    // ---------- autocomplete (as in the web app's input) ----------
    readonly property string lastWord: {
        const parts = input.text.split(/\s+/);
        return parts[parts.length - 1] || "";
    }
    readonly property var suggestions: {
        const lw = lastWord.toLowerCase();
        let items = [];
        if (mode === "pickProject" || mode === "pickContext") {
            const src = mode === "pickProject" ? root.projects : root.contexts;
            const q = input.text.trim().toLowerCase().replace(/^[+@]/, "");
            items = src.filter(p => p.name.toLowerCase().indexOf(q) >= 0)
                .map(p => ({ display: (mode === "pickProject" ? "+" : "@") + p.name, hint: String(p.count), value: p.name }));
        } else if (mode === "normal" || mode === "edit") {
            if (lw.startsWith("+")) {
                items = root.projects.filter(p => p.name.toLowerCase().indexOf(lw.slice(1)) >= 0)
                    .map(p => ({ display: "+" + p.name, hint: String(p.count), insert: "+" + p.name + " " }));
            } else if (lw.startsWith("@")) {
                items = root.contexts.filter(c => c.name.toLowerCase().indexOf(lw.slice(1)) >= 0)
                    .map(c => ({ display: "@" + c.name, hint: String(c.count), insert: "@" + c.name + " " }));
            } else if (lw.startsWith("who:")) {
                items = root.people.filter(p => p.toLowerCase().indexOf(lw.slice(4)) >= 0)
                    .map(p => ({ display: "who:" + p, hint: "", insert: "who:" + p + " " }));
            } else if (lw.startsWith("due:") || lw.startsWith("t:")) {
                const key = lw.startsWith("due:") ? "due:" : "t:";
                const q = lw.slice(key.length);
                items = Core.dateOptions().filter(o => o.label.indexOf(q) >= 0 && !/^\d{4}-\d{2}-\d{2}$/.test(q))
                    .map(o => ({ display: o.label, hint: o.value, insert: key + o.value + " " }));
            }
        }
        return items.slice(0, 8);
    }
    readonly property bool showSuggestions: input.activeFocus && suggestions.length > 0

    function acceptSuggestion() {
        const s = suggestions[Math.min(suggestionIndex, suggestions.length - 1)];
        if (!s) return false;
        if (mode === "pickProject") { project = s.value; cancelMode(); list.forceActiveFocus(); return true; }
        if (mode === "pickContext") { context = s.value; cancelMode(); list.forceActiveFocus(); return true; }
        const parts = input.text.split(/(\s+)/);
        parts[parts.length - 1] = s.insert;
        input.text = parts.join("");
        input.cursorPosition = input.text.length;
        suggestionIndex = 0;
        return true;
    }

    /** Enter in the input line, depending on the mode. */
    function submit() {
        const text = input.text.trim();
        switch (mode) {
        case "edit":
            if (text && target) act("edit", target, text);
            cancelMode();
            list.forceActiveFocus();
            return;
        case "due":
        case "threshold":
            if (target) act(mode, target, text || "-");
            cancelMode();
            list.forceActiveFocus();
            return;
        case "pickProject":
        case "pickContext":
            if (!acceptSuggestion()) cancelMode();
            return;
        case "confirmDelete":
            if (target) act("delete", target);
            cancelMode();
            return;
        case "confirmArchive":
            root.change(["archive"]);
            cancelMode();
            return;
        default:
            if (!text) return;
            root.change(["add", root.enc(text)]);
            input.text = "";
        }
    }

    /** Shortcuts that work in the input line and in the list. */
    function globalKey(event) {
        const ctrl = event.modifiers & Qt.ControlModifier;
        const shift = event.modifiers & Qt.ShiftModifier;
        if (event.key === Qt.Key_F1) { help = !help; return true; }
        if (ctrl && event.key >= Qt.Key_1 && event.key <= Qt.Key_8) { setView(views[event.key - Qt.Key_1].key); return true; }
        if (ctrl && event.key === Qt.Key_0) { project = ""; context = ""; input.text = mode === "normal" ? "" : input.text; rebuild(); return true; }
        if (ctrl && event.key === Qt.Key_Z) { root.change(["undo"]); return true; }
        if (ctrl && shift && event.key === Qt.Key_A) { setMode("confirmArchive"); return true; }
        if (ctrl && event.key === Qt.Key_O) { root.openFullApp(); return true; }
        if (ctrl && event.key === Qt.Key_F) { if (mode !== "normal") cancelMode(); input.forceActiveFocus(); input.selectAll(); return true; }
        return false;
    }

    function quickDate(which) {
        if (!target) return;
        const v = which === 0 ? "heute" : which === 1 ? "morgen" : which === 2 ? "+7" : "-";
        act(mode, target, v);
        cancelMode();
        list.forceActiveFocus();
    }

    // ---------- layout ----------
    ListModel { id: taskModel }

    Connections {
        target: root
        function onTasksChanged() { full.rebuild(); }
        function onExpandedChanged() {
            if (root.expanded) {
                if (full.mode !== "normal") full.cancelMode();
                input.forceActiveFocus();
                input.selectAll();
                root.reload();
            }
        }
    }

    Component.onCompleted: { rebuild(); input.forceActiveFocus(); }

    header: PlasmaExtras.PlasmoidHeading {
        ColumnLayout {
            anchors.fill: parent
            spacing: Kirigami.Units.smallSpacing

            PlasmaComponents3.TextField {
                id: input
                Layout.fillWidth: true
                clearButtonShown: true
                placeholderText: full.mode === "edit" ? "Zeile bearbeiten – Enter speichert, Esc bricht ab"
                    : full.mode === "due" ? "Fällig: heute, morgen, freitag, in 3 tagen, 2026-12-24 … (leer: entfernen)"
                    : full.mode === "threshold" ? "Wiedervorlage ab: morgen, montag, in 2 wochen … (leer: entfernen)"
                    : full.mode === "pickProject" ? "Projekt filtern – tippen, ↑/↓, Enter"
                    : full.mode === "pickContext" ? "Kontext filtern – tippen, ↑/↓, Enter"
                    : full.mode === "confirmDelete" ? "Wirklich löschen? Enter = ja, Esc = nein"
                    : full.mode === "confirmArchive" ? "Erledigte nach archive.txt verschieben? Enter = ja, Esc = nein"
                    : "Aufgabe eingeben oder suchen …  (? = Hilfe)"
                onTextChanged: { full.suggestionIndex = 0; if (full.mode === "normal") full.rebuild(); }

                Keys.onPressed: event => {
                    if (full.globalKey(event)) { event.accepted = true; return; }
                    if (full.showSuggestions) {
                        if (event.key === Qt.Key_Down) { full.suggestionIndex = (full.suggestionIndex + 1) % full.suggestions.length; event.accepted = true; return; }
                        if (event.key === Qt.Key_Up) { full.suggestionIndex = (full.suggestionIndex + full.suggestions.length - 1) % full.suggestions.length; event.accepted = true; return; }
                        if (event.key === Qt.Key_Tab || event.key === Qt.Key_Return || event.key === Qt.Key_Enter) {
                            if (full.acceptSuggestion()) { event.accepted = true; return; }
                        }
                    }
                    if ((full.mode === "due" || full.mode === "threshold") && (event.modifiers & Qt.AltModifier) && event.key >= Qt.Key_1 && event.key <= Qt.Key_4) {
                        full.quickDate(event.key - Qt.Key_1); event.accepted = true; return;
                    }
                    if (event.key === Qt.Key_Return || event.key === Qt.Key_Enter) { full.submit(); event.accepted = true; return; }
                    if (event.key === Qt.Key_Escape) {
                        if (full.help) full.help = false;
                        else if (full.mode !== "normal") { full.cancelMode(); list.forceActiveFocus(); }
                        else if (input.text) input.text = "";
                        else root.expanded = false;
                        event.accepted = true;
                        return;
                    }
                    if (event.key === Qt.Key_Down && full.mode === "normal" && taskModel.count) {
                        list.forceActiveFocus();
                        if (list.currentIndex < 0) list.currentIndex = 0;
                        event.accepted = true;
                    }
                }
            }

            // Preview of the line Enter would add, or what the mode does
            PlasmaComponents3.Label {
                Layout.fillWidth: true
                visible: text !== ""
                elide: Text.ElideRight
                opacity: 0.75
                font: Kirigami.Theme.smallFont
                text: {
                    if (full.mode === "normal" && input.text.trim()) {
                        const p = Core.preview(input.text);
                        return "Enter fügt hinzu: " + p.line + (p.label ? "   (" + p.label + ")" : "");
                    }
                    if ((full.mode === "due" || full.mode === "threshold") && full.target)
                        return "Alt+1 heute · Alt+2 morgen · Alt+3 +1 Woche · Alt+4 entfernen  —  " + full.target.text;
                    if ((full.mode === "edit" || full.mode === "confirmDelete") && full.target) return full.target.text;
                    return "";
                }
            }

            // Suggestions (projects, contexts, people, dates)
            ListView {
                id: suggestionList
                Layout.fillWidth: true
                Layout.preferredHeight: contentHeight
                visible: full.showSuggestions
                interactive: false
                model: full.suggestions
                currentIndex: full.suggestionIndex
                delegate: PlasmaComponents3.ItemDelegate {
                    required property var modelData
                    required property int index
                    width: suggestionList.width
                    highlighted: index === full.suggestionIndex
                    contentItem: RowLayout {
                        PlasmaComponents3.Label { text: modelData.display; Layout.fillWidth: true; elide: Text.ElideRight }
                        PlasmaComponents3.Label { text: modelData.hint; opacity: 0.6 }
                    }
                    onClicked: { full.suggestionIndex = index; full.acceptSuggestion(); input.forceActiveFocus(); }
                }
            }

            // Views 1–8 (in the sidebar when it is shown)
            Flow {
                Layout.fillWidth: true
                visible: !full.wide
                spacing: Kirigami.Units.smallSpacing
                Repeater {
                    model: full.views
                    PlasmaComponents3.ToolButton {
                        required property var modelData
                        required property int index
                        checkable: true
                        checked: full.view === modelData.key
                        text: (index + 1) + " " + modelData.label + " " + full.viewCount(modelData.key)
                        font: Kirigami.Theme.smallFont
                        icon.source: full.appIcon(modelData.icon)
                        icon.color: modelData.color
                        onClicked: full.setView(modelData.key)
                        focusPolicy: Qt.NoFocus
                    }
                }
            }

            // Active filters
            RowLayout {
                Layout.fillWidth: true
                visible: full.project !== "" || full.context !== ""
                PlasmaComponents3.Label { text: "Filter:"; opacity: 0.7 }
                PlasmaComponents3.ToolButton {
                    visible: full.project !== ""
                    text: "+" + full.project + "  ✕"
                    onClicked: { full.project = ""; full.rebuild(); }
                    focusPolicy: Qt.NoFocus
                }
                PlasmaComponents3.ToolButton {
                    visible: full.context !== ""
                    text: "@" + full.context + "  ✕"
                    onClicked: { full.context = ""; full.rebuild(); }
                    focusPolicy: Qt.NoFocus
                }
                Item { Layout.fillWidth: true }
            }
        }
    }

    contentItem: Item {
    RowLayout {
        anchors.fill: parent
        spacing: 0

        // ---------- sidebar: views, projects, contexts ----------
        PlasmaComponents3.ScrollView {
            id: sidebar
            visible: full.wide
            Layout.preferredWidth: Kirigami.Units.gridUnit * 12
            Layout.fillHeight: true

            ColumnLayout {
                width: sidebar.availableWidth
                spacing: 0

                SidebarHeading { label: "Ansichten"; iconSource: full.appIcon("layers"); Layout.topMargin: Kirigami.Units.smallSpacing }
                Repeater {
                    model: full.views
                    SidebarEntry {
                        required property var modelData
                        required property int index
                        label: (index + 1) + "  " + modelData.label
                        iconSource: full.appIcon(modelData.icon)
                        iconColor: modelData.color
                        count: full.viewCount(modelData.key)
                        active: full.view === modelData.key
                        onPicked: full.setView(modelData.key)
                    }
                }

                SidebarHeading { label: "Kontexte"; iconSource: full.appIcon("tags"); visible: root.contexts.length > 0; Layout.topMargin: Kirigami.Units.largeSpacing }
                Repeater {
                    model: root.contexts
                    SidebarEntry {
                        required property var modelData
                        label: "@" + modelData.name
                        iconSource: full.appIcon("tag")
                        iconColor: "#10b981"
                        count: modelData.count
                        active: full.context === modelData.name
                        onPicked: { full.context = full.context === modelData.name ? "" : modelData.name; full.rebuild(); }
                    }
                }
                SidebarHeading { label: "Projekte"; iconSource: full.appIcon("folder"); visible: root.projects.length > 0; Layout.topMargin: Kirigami.Units.largeSpacing }
                Repeater {
                    model: root.projects
                    SidebarEntry {
                        required property var modelData
                        label: "+" + modelData.name
                        iconSource: full.appIcon("folder")
                        iconColor: "#a855f7"
                        count: modelData.count
                        active: full.project === modelData.name
                        onPicked: { full.project = full.project === modelData.name ? "" : modelData.name; full.rebuild(); }
                    }
                }

                Item { Layout.fillHeight: true }
            }
        }

        Kirigami.Separator {
            visible: full.wide
            Layout.fillHeight: true
        }

    PlasmaComponents3.ScrollView {
        id: scroll
        Layout.fillWidth: true
        Layout.fillHeight: true

        ListView {
            id: list
            model: taskModel
            clip: true
            keyNavigationEnabled: true
            highlightMoveDuration: 0
            currentIndex: -1
            highlight: PlasmaExtras.Highlight {}

            section.property: "section"
            section.delegate: PlasmaComponents3.Label {
                required property string section
                width: list.width
                topPadding: Kirigami.Units.smallSpacing
                leftPadding: Kirigami.Units.smallSpacing
                text: section.toUpperCase() + "  (" + (full.groupCounts[section] || 0) + ")"
                font.bold: true
                font.pointSize: Kirigami.Theme.smallFont.pointSize
                color: section === "überfällig" ? Kirigami.Theme.negativeTextColor
                    : section === "heute" ? Kirigami.Theme.neutralTextColor
                    : Kirigami.Theme.disabledTextColor
            }

            delegate: TaskItem {
                width: list.width
                current: ListView.isCurrentItem
                onToggle: full.act("done", { idx: idx, line: line })
                onSelect: { list.currentIndex = index; list.forceActiveFocus(); }
                onEdit: full.setMode("edit", { idx: idx, line: line })
                onCyclePriority: full.act("priority", { idx: idx, line: line }, ["-", "A", "B", "C"][(["", "A", "B", "C"].indexOf(pri) + 1) % 4])
            }

            PlasmaExtras.PlaceholderMessage {
                anchors.centerIn: parent
                width: parent.width - Kirigami.Units.gridUnit * 2
                visible: list.count === 0
                iconName: root.error ? "dialog-warning" : "checkmark"
                text: root.error ? root.error
                    : !root.loaded ? "Lade …"
                    : input.text.trim() && full.mode === "normal" ? "Keine Treffer – Enter trägt die Aufgabe ein"
                    : full.view === "heute" ? "Heute ist nichts fällig"
                    : "Keine Aufgaben in dieser Ansicht"
            }

            Keys.onPressed: event => {
                if (full.globalKey(event)) { event.accepted = true; return; }
                const t = full.current();
                const k = event.key;
                const plain = !(event.modifiers & (Qt.ControlModifier | Qt.AltModifier | Qt.MetaModifier));
                event.accepted = true;
                if (full.mode === "confirmDelete" && (k === Qt.Key_Delete || k === Qt.Key_Return || k === Qt.Key_Enter)) { full.submit(); return; }
                if (full.mode === "confirmArchive" && (k === Qt.Key_Return || k === Qt.Key_Enter)) { full.submit(); return; }
                if (k === Qt.Key_Escape) {
                    if (full.help) full.help = false;
                    else if (full.mode !== "normal") full.cancelMode();
                    input.forceActiveFocus();
                    return;
                }
                if ((k === Qt.Key_Up || k === Qt.Key_K) && plain) {
                    if (list.currentIndex <= 0) input.forceActiveFocus(); else list.decrementCurrentIndex();
                    return;
                }
                if ((k === Qt.Key_Down || k === Qt.Key_J) && plain) { list.incrementCurrentIndex(); return; }
                if (k === Qt.Key_Home) { list.currentIndex = 0; return; }
                if (k === Qt.Key_End) { list.currentIndex = list.count - 1; return; }
                if (k === Qt.Key_PageDown) { list.currentIndex = Math.min(list.count - 1, list.currentIndex + 10); return; }
                if (k === Qt.Key_PageUp) { list.currentIndex = Math.max(0, list.currentIndex - 10); return; }
                if (plain && k >= Qt.Key_1 && k <= Qt.Key_8) { full.setView(full.views[k - Qt.Key_1].key); return; }
                if (event.text === "?") { full.help = !full.help; return; }
                if (event.text === "+") { full.setMode("pickProject"); return; }
                if (event.text === "@") { full.setMode("pickContext"); return; }
                if (t) {
                    if ((k === Qt.Key_Space || k === Qt.Key_X) && plain) { full.act("done", t); return; }
                    if (plain && (k === Qt.Key_A || k === Qt.Key_B || k === Qt.Key_C) && !t.done) { full.act("priority", t, event.text.toUpperCase()); return; }
                    if (plain && k === Qt.Key_0) { full.act("priority", t, "-"); return; }
                    if ((k === Qt.Key_E && plain) || k === Qt.Key_F2) { full.setMode("edit", t); return; }
                    if (k === Qt.Key_D && plain && !t.done) { full.setMode("due", t); return; }
                    if (k === Qt.Key_T && plain && !t.done) { full.setMode("threshold", t); return; }
                    if (k === Qt.Key_Delete) { full.setMode("confirmDelete", t); list.forceActiveFocus(); return; }
                }
                // Any other text goes to the input line
                if (plain && event.text && event.text.trim() !== "") {
                    input.forceActiveFocus();
                    input.text += event.text;
                    return;
                }
                event.accepted = false;
            }
        }
    }

    }
    }

    footer: PlasmaExtras.PlasmoidHeading {
        position: PlasmaComponents3.ToolBar.Footer
        RowLayout {
            anchors.fill: parent
            PlasmaComponents3.Label {
                Layout.fillWidth: true
                elide: Text.ElideRight
                font: Kirigami.Theme.smallFont
                text: root.message !== "" ? root.message
                    : `${root.counts.open} offen · ${root.counts.overdue} überfällig · ${root.counts.done} erledigt`
                opacity: 0.8
            }
            PlasmaComponents3.ToolButton {
                icon.name: "edit-undo"
                enabled: root.canUndo
                onClicked: root.change(["undo"])
                PlasmaComponents3.ToolTip { text: "Rückgängig (Strg+Z)" }
                focusPolicy: Qt.NoFocus
            }
            PlasmaComponents3.ToolButton {
                icon.name: "archive-insert"
                enabled: root.counts.done > 0
                onClicked: full.setMode("confirmArchive")
                PlasmaComponents3.ToolTip { text: "Erledigte archivieren (Strg+Umschalt+A)" }
                focusPolicy: Qt.NoFocus
            }
            PlasmaComponents3.ToolButton {
                icon.name: "help-keyboard-shortcuts"
                onClicked: full.help = !full.help
                PlasmaComponents3.ToolTip { text: "Tastenkürzel (? oder F1)" }
                focusPolicy: Qt.NoFocus
            }
            PlasmaComponents3.ToolButton {
                icon.name: "window-new"
                onClicked: root.openFullApp()
                PlasmaComponents3.ToolTip { text: "Volle App öffnen (Strg+O, Mittelklick aufs Symbol)" }
                focusPolicy: Qt.NoFocus
            }
        }
    }

    // ---------- first start: choose or create the todo.txt ----------
    Rectangle {
        id: setup
        anchors.fill: parent
        visible: root.loaded && root.missingFile && root.error === ""
        color: Kirigami.Theme.backgroundColor
        z: 9
        onVisibleChanged: if (visible) { setupPath.text = root.filePath.replace(/^\/home\/[^/]+/, "~"); setupPath.forceActiveFocus(); }

        ColumnLayout {
            anchors.centerIn: parent
            width: Math.min(parent.width - Kirigami.Units.gridUnit * 2, Kirigami.Units.gridUnit * 24)
            spacing: Kirigami.Units.largeSpacing

            Kirigami.Icon { source: "view-task"; Layout.alignment: Qt.AlignHCenter; implicitWidth: Kirigami.Units.iconSizes.huge; implicitHeight: implicitWidth }
            PlasmaExtras.Heading { level: 3; text: "Willkommen bei Todo.txt"; Layout.alignment: Qt.AlignHCenter }
            PlasmaComponents3.Label {
                Layout.fillWidth: true
                wrapMode: Text.WordWrap
                horizontalAlignment: Text.AlignHCenter
                text: "Wo liegt deine todo.txt? Gib eine vorhandene Datei an, oder übernimm den Vorschlag – dann lege ich sie an. Andere todo.txt-Apps und Sync-Dienste (Syncthing, Nextcloud …) können dieselbe Datei nutzen."
            }
            PlasmaComponents3.TextField {
                id: setupPath
                Layout.fillWidth: true
                placeholderText: "~/todo.txt"
                Keys.onReturnPressed: setupButton.clicked()
                Keys.onEnterPressed: setupButton.clicked()
            }
            PlasmaComponents3.Button {
                id: setupButton
                Layout.alignment: Qt.AlignHCenter
                icon.name: "dialog-ok-apply"
                text: "Übernehmen (Datei bei Bedarf anlegen)"
                onClicked: root.useFile(setupPath.text.trim() || "~/todo.txt", true)
            }
        }
    }

    // ---------- keyboard overview ----------
    Rectangle {
        anchors.fill: parent
        visible: full.help
        color: Kirigami.Theme.backgroundColor
        z: 10
        MouseArea { anchors.fill: parent; onClicked: full.help = false }

        PlasmaComponents3.ScrollView {
            anchors.fill: parent
            anchors.margins: Kirigami.Units.largeSpacing
            PlasmaComponents3.Label {
                width: parent.width
                wrapMode: Text.WordWrap
                textFormat: Text.StyledText
                text: "<b>Eingabezeile</b><br>"
                    + "Tippen = suchen · <b>Enter</b> = als Aufgabe eintragen<br>"
                    + "„morgen“, „freitag“, „in 3 tagen“, „am 5.12.“ … werden zu due:<br>"
                    + "<b>+ @ who: due: t:</b> → Vorschläge, <b>↑/↓</b> wählen, <b>Tab/Enter</b> übernehmen<br>"
                    + "<b>↓</b> = in die Liste · <b>Esc</b> = leeren / schließen<br><br>"
                    + "<b>Liste</b><br>"
                    + "<b>↑/↓ j/k Pos1/Ende Bild↑/↓</b> = bewegen<br>"
                    + "<b>Leertaste / X</b> = erledigt bzw. wieder offen<br>"
                    + "<b>A B C</b> = Priorität · <b>0</b> = Priorität entfernen<br>"
                    + "<b>E / F2</b> oder Klick = Zeile bearbeiten<br>"
                    + "<b>D</b> = Fälligkeit · <b>T</b> = Wiedervorlage (dann tippen oder Alt+1…4)<br>"
                    + "<b>Entf</b> = löschen (bestätigen mit Entf/Enter)<br>"
                    + "<b>+</b> / <b>@</b> = nach Projekt / Kontext filtern<br>"
                    + "<b>1–8</b> = Ansicht · andere Buchstaben springen in die Eingabe<br><br>"
                    + "<b>Überall</b><br>"
                    + "<b>Strg+1…8</b> = Ansicht · <b>Strg+0</b> = Filter zurücksetzen · <b>Strg+F</b> = Suche<br>"
                    + "<b>Strg+Z</b> = rückgängig · <b>Strg+Umschalt+A</b> = Erledigte archivieren<br>"
                    + "<b>Strg+O</b> = volle App · <b>? / F1</b> = diese Hilfe<br><br>"
                    + "Ein Tastenkürzel zum Öffnen des Widgets (z. B. Meta+T) legst du unter „Einrichten → Tastenkürzel“ fest."
            }
        }
    }
}
