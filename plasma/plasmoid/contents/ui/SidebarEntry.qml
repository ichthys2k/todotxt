/* One entry of the sidebar (view, project or context) with its count. */
import QtQuick
import QtQuick.Layouts
import org.kde.plasma.components as PlasmaComponents3
import org.kde.kirigami as Kirigami

PlasmaComponents3.ItemDelegate {
    id: entry

    property string label
    property int count: 0
    property bool active: false
    property url iconSource
    property color iconColor: Kirigami.Theme.textColor
    signal picked()

    Layout.fillWidth: true
    highlighted: active
    focusPolicy: Qt.NoFocus
    onClicked: entry.picked()

    contentItem: RowLayout {
        Kirigami.Icon {
            source: entry.iconSource
            isMask: true
            color: entry.iconColor
            implicitWidth: Kirigami.Units.iconSizes.small
            implicitHeight: Kirigami.Units.iconSizes.small
            visible: entry.iconSource.toString() !== ""
        }
        PlasmaComponents3.Label {
            Layout.fillWidth: true
            text: entry.label
            elide: Text.ElideRight
            font.bold: entry.active
        }
        PlasmaComponents3.Label {
            text: String(entry.count)
            opacity: 0.6
            font: Kirigami.Theme.smallFont
        }
    }
}
