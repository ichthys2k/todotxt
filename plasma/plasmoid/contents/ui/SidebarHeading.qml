/* A sidebar section title with the web app's icon (e.g. layers, tags, folder). */
import QtQuick
import QtQuick.Layouts
import org.kde.kirigami as Kirigami

RowLayout {
    property string label
    property url iconSource

    Layout.leftMargin: Kirigami.Units.smallSpacing
    spacing: Kirigami.Units.smallSpacing
    opacity: 0.75

    Kirigami.Icon {
        source: parent.iconSource
        isMask: true
        color: "#6366f1"
        implicitWidth: Kirigami.Units.iconSizes.small
        implicitHeight: Kirigami.Units.iconSizes.small
    }
    Kirigami.Heading {
        level: 5
        text: parent.label
    }
}
