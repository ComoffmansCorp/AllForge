# Settings evaluated by dmgbuild on the build host.
import os

app = os.environ["GOFORGE_APP"]
format = "UDZO"
filesystem = "HFS+"
files = [app]
symlinks = {"Applications": "/Applications"}
window_rect = ((180, 160), (640, 360))
background = os.environ["GOFORGE_BACKGROUND"]
icon = os.path.join(app, "Contents/Resources/AppIcon.icns")
icon_size = 108
text_size = 14
icon_locations = {"AllForge.app": (156, 181), "Applications": (484, 181)}
default_view = "icon-view"
show_toolbar = False
show_sidebar = False
show_status_bar = False
show_pathbar = False
