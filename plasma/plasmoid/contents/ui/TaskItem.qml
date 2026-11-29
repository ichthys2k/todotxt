/* One task row: check box, priority, text and the due/threshold/recurrence line. */
import QtQuick
import QtQuick.Layouts
import org.kde.plasma.components as PlasmaComponents3
import org.kde.kirigami as Kirigami

Item {
    id: item

    required property int index
    required property string line
    required property int idx
    required property bool done
    required property string pri
    required property string text
    required property string dueLabel
    required property bool overdue
    required property bool later
    required property string rec
    required property string threshold
    required property string doneDate
    property bool current: false

    signal toggle()
    signal select()
    signal edit()
    signal cyclePriority()

    readonly property string meta: [
        dueLabel,
        later && threshold ? "ab " + threshold.slice(8, 10) + "." + threshold.slice(5, 7) + "." : "",
        rec ? "↻ " + rec : "",
        done && doneDate ? "erledigt " + doneDate.slice(8, 10) + "." + doneDate.slice(5, 7) + "." : ""
    ].filter(s => s).join(" · ")

    implicitHeight: row.implicitHeight + Kirigami.Units.smallSpacing * 2

    // A click opens the line for editing in the input field (like E); the check box toggles
    MouseArea {
        anchors.fill: parent
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        onClicked: { item.select(); item.edit(); }
    }
    PlasmaComponents3.ToolTip { visible: hover.hovered && !item.current; text: "Klicken zum Bearbeiten"; delay: 1000 }
    HoverHandler { id: hover }

    RowLayout {
        id: row
        anchors.fill: parent
        anchors.leftMargin: Kirigami.Units.smallSpacing
        anchors.rightMargin: Kirigami.Units.smallSpacing
        spacing: Kirigami.Units.smallSpacing

        PlasmaComponents3.CheckBox {
            checked: item.done
            focusPolicy: Qt.NoFocus
            onToggled: item.toggle()
            Layout.alignment: Qt.AlignTop
        }

        PlasmaComponents3.ToolButton {
            visible: !item.done
            text: item.pri || "·"
            font.bold: item.pri !== ""
            focusPolicy: Qt.NoFocus
            implicitWidth: Kirigami.Units.gridUnit * 1.6
            Layout.alignment: Qt.AlignTop
            onClicked: item.cyclePriority()
            PlasmaComponents3.ToolTip { text: "Priorität wechseln (A, B, C, 0)" }
        }

        ColumnLayout {
            Layout.fillWidth: true
            spacing: 0
            PlasmaComponents3.Label {
                Layout.fillWidth: true
                text: item.text
                wrapMode: Text.Wrap
                font.strikeout: item.done
                opacity: item.done || item.later ? 0.6 : 1
            }
            PlasmaComponents3.Label {
                Layout.fillWidth: true
                visible: item.meta !== ""
                text: item.meta
                font: Kirigami.Theme.smallFont
                color: item.overdue ? Kirigami.Theme.negativeTextColor
                    : item.dueLabel === "heute fällig" ? Kirigami.Theme.neutralTextColor
                    : Kirigami.Theme.disabledTextColor
            }
        }
    }
}
