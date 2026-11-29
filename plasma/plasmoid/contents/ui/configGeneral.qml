import QtQuick
import QtQuick.Controls as QQC2
import QtQuick.Layouts
import org.kde.kirigami as Kirigami
import org.kde.kcmutils as KCM

KCM.SimpleKCM {
    property alias cfg_todoPath: todoPath.text
    property alias cfg_archivePath: archivePath.text
    property string cfg_startView
    property string cfg_badgeMode
    property alias cfg_openAppCommand: openApp.text

    readonly property var views: [
        { value: "heute", text: "Heute" },
        { value: "woche", text: "Diese Woche" },
        { value: "ueberfaellig", text: "Überfällig" },
        { value: "wichtig", text: "Wichtig (A–C)" },
        { value: "offen", text: "Alle offenen" },
        { value: "wiedervorlage", text: "Wiedervorlage (t:)" },
        { value: "ohneprojekt", text: "Ohne Projekt" },
        { value: "erledigt", text: "Erledigt" }
    ]
    readonly property var badges: [
        { value: "today", text: "Heute fällig und überfällig" },
        { value: "overdue", text: "Nur überfällig" },
        { value: "none", text: "Keine Zahl" }
    ]

    Kirigami.FormLayout {
        QQC2.TextField {
            id: todoPath
            Kirigami.FormData.label: "todo.txt:"
            placeholderText: "~/sync/todotxt/todo.txt"
            Layout.fillWidth: true
        }
        QQC2.TextField {
            id: archivePath
            Kirigami.FormData.label: "archive.txt:"
            placeholderText: "neben der todo.txt"
            Layout.fillWidth: true
        }
        QQC2.ComboBox {
            Kirigami.FormData.label: "Ansicht beim Öffnen:"
            model: views
            textRole: "text"
            valueRole: "value"
            Component.onCompleted: currentIndex = Math.max(0, indexOfValue(cfg_startView))
            onActivated: cfg_startView = currentValue
        }
        QQC2.ComboBox {
            Kirigami.FormData.label: "Zahl am Symbol:"
            model: badges
            textRole: "text"
            valueRole: "value"
            Component.onCompleted: currentIndex = Math.max(0, indexOfValue(cfg_badgeMode))
            onActivated: cfg_badgeMode = currentValue
        }
        QQC2.TextField {
            id: openApp
            Kirigami.FormData.label: "„Volle App öffnen“:"
            Layout.fillWidth: true
        }
        QQC2.Label {
            Layout.fillWidth: true
            wrapMode: Text.WordWrap
            opacity: 0.7
            text: "Ein Tastenkürzel zum Öffnen (z. B. Meta+T) legst du im Reiter „Tastenkürzel“ dieses Dialogs fest."
        }
    }
}
