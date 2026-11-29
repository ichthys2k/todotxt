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
    signal picked()

    Layout.fillWidth: true
    highlighted: active
    focusPolicy: Qt.NoFocus
    onClicked: entry.picked()

    contentItem: RowLayout {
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
