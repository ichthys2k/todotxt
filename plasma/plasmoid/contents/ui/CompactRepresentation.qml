import QtQuick
import org.kde.plasma.plasmoid
import org.kde.plasma.components as PlasmaComponents3
import org.kde.kirigami as Kirigami

MouseArea {
    id: compact

    readonly property string mode: Plasmoid.configuration.badgeMode
    readonly property int number: mode === "none" ? 0 : mode === "overdue" ? root.counts.overdue : root.counts.today

    hoverEnabled: true
    acceptedButtons: Qt.LeftButton | Qt.MiddleButton
    onClicked: mouse => {
        if (mouse.button === Qt.MiddleButton) root.openFullApp();
        else root.expanded = !root.expanded;
    }

    Kirigami.Icon {
        anchors.fill: parent
        source: Plasmoid.icon
        active: compact.containsMouse
    }

    Rectangle {
        visible: compact.number > 0 || root.error !== ""
        anchors.right: parent.right
        anchors.bottom: parent.bottom
        height: Math.round(Math.max(Kirigami.Units.iconSizes.small * 0.75, Math.min(parent.height, parent.width) * 0.5))
        width: Math.max(height, label.implicitWidth + Kirigami.Units.smallSpacing)
        radius: height / 2
        color: root.error !== "" ? Kirigami.Theme.disabledTextColor
            : root.counts.overdue > 0 ? Kirigami.Theme.negativeTextColor
            : Kirigami.Theme.highlightColor

        PlasmaComponents3.Label {
            id: label
            anchors.centerIn: parent
            text: root.error !== "" ? "!" : String(compact.number)
            color: Kirigami.Theme.highlightedTextColor
            font.pixelSize: Math.max(8, parent.height * 0.75)
            font.bold: true
        }
    }
}
