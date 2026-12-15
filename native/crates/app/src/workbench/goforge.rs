//! GoForge's compact macOS workbench. Commands, launch state, focus traversal,
//! terminal sessions and movable panels remain owned by the RSCode workbench.
use super::*;
use crate::debug::session::State;
use crate::quick_input::{Entry, Item};

pub(super) const HEADER: f32 = 47.;
pub(super) const SIDEBAR: f32 = 249.;
pub(super) const TOOLS: f32 = 220.;
pub(super) const RAIL: f32 = 46.;
pub(super) const PANEL: f32 = 190.;
const SELECT: &str = "goforge.selectLaunch";
const TOOLS_BAR: &str = "goforge-tools";

impl Workbench {
    pub(super) fn forge_layout(&self) -> bool {
        cfg!(target_os = "macos") && self.setting("goforge.layout.enabled") == true
    }

    /// The stock "select and start" picker runs a configuration on Enter.
    /// A choice in the title bar must only change what the next Run or Debug starts.
    fn choose_launch(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let folders = self.workspace_folders();
        let mut choices = Vec::new();
        let mut entries = Vec::new();
        for folder in &folders {
            for name in self.folder_launch(folder).configuration_names() {
                let description = (folders.len() > 1).then(|| folder.display().to_string());
                entries.push(Entry::Item(Item {
                    handle: choices.len() as i64,
                    label: name.clone(),
                    description,
                    ..Item::default()
                }));
                choices.push((folder.clone(), name));
            }
        }
        entries.push(Entry::Item(Item {
            handle: choices.len() as i64,
            label: "Run Configurations…".into(),
            description: Some("Terminal commands".into()),
            ..Item::default()
        }));
        entries.push(Entry::Item(Item {
            handle: choices.len() as i64 + 1,
            label: "Edit Debug Configurations…".into(),
            ..Item::default()
        }));
        let picked = self.debug_pick("Select a Run Configuration", entries, window, cx);
        cx.spawn_in(window, async move |this, cx| {
            let Ok(Some(value)) = picked.await else {
                return;
            };
            let Ok(index) = value.parse::<usize>() else {
                return;
            };
            let _ = this.update_in(cx, |workbench, window, cx| {
                if let Some((folder, name)) = choices.get(index) {
                    workbench.debug.selected = Some((Some(folder.clone()), name.clone()));
                    workbench.debug.selected_type = None;
                    workbench.store_selected_configuration();
                    cx.notify();
                } else if index == choices.len() {
                    workbench.execute_command("goforge.run.manage", Vec::new(), window, cx);
                } else if index == choices.len() + 1 {
                    workbench.execute_command(
                        "workbench.action.debug.configure",
                        Vec::new(),
                        window,
                        cx,
                    );
                }
            });
        })
        .detach();
    }

    pub(super) fn forge_title(&self, width: f32, window: &Window, cx: &mut Context<Self>) -> Div {
        let [center, _, bar] = self.title_bar_toolbars(window);
        self.forget_action_bar_items(center);
        self.forget_action_bar_items(bar);
        let fg = self.foreground_or("titleBar.activeForeground");
        let muted = self.foreground_or("descriptionForeground");
        let accent = self.foreground_or("textLink.foreground");
        let border = self.color("surface.border");
        let hover = self.color("toolbar.hoverBackground");
        let project = self.workspace().map(Workspace::label).unwrap_or_default();
        let mut controls = div().flex().items_center().gap(px(4.));
        if self.folder.is_some() && width >= 680. {
            let selected = self
                .selected_launch()
                .1
                .unwrap_or_else(|| "Configurations".to_owned());
            let picker = div()
                .id(SELECT)
                .role(gpui::Role::Button)
                .aria_label("Select Run Configuration")
                .flex()
                .items_center()
                .pl(px(9.))
                .pr(px(6.))
                .gap(px(6.))
                .h(px(29.))
                .w(px(if width >= 960. { 157. } else { 132. }))
                .rounded(px(6.))
                .text_color(fg)
                .text_size(px(12.))
                .cursor_pointer()
                .hover(move |d| d.bg(hover))
                .child(self.icon("play-circle", 15., 15., muted))
                .child(div().min_w_0().flex_1().truncate().child(selected))
                .child(self.icon("chevron-down", 14., 14., muted))
                .on_click(
                    cx.listener(|workbench, _, window, cx| workbench.choose_launch(window, cx)),
                );
            controls = controls.child(self.action_bar_item(bar, SELECT, picker, cx));
        }
        let running = self.debug.state() != State::Inactive;
        for (icon, label, command, color, visible) in [
            (
                "play",
                "Run Without Debugging",
                "workbench.action.debug.run",
                self.foreground_or("testing.iconPassed"),
                self.folder.is_some(),
            ),
            (
                "debug-stop",
                "Stop",
                "workbench.action.debug.stop",
                self.foreground_or("debugIcon.stopForeground"),
                running,
            ),
            (
                "terminal",
                "Run Configurations",
                "goforge.run.manage",
                muted,
                self.folder.is_some() && width >= 900.,
            ),
            (
                "search",
                "GoForge Search",
                "goforge.search",
                fg,
                width < 1100.,
            ),
            (
                "layout-panel",
                "Toggle Bottom Panel",
                "workbench.action.togglePanel",
                muted,
                width >= 760.,
            ),
            (
                "layout-sidebar-right",
                "Toggle Tools",
                "workbench.action.toggleAuxiliaryBar",
                muted,
                width >= 760.,
            ),
            (
                "settings-gear",
                "Settings",
                "workbench.action.openSettings",
                fg,
                !self.is_part_visible(layout::Part::ActivityBar),
            ),
        ] {
            if !visible {
                continue;
            }
            let button = self
                .icon(icon, 31., 17., color)
                .id(command)
                .role(gpui::Role::Button)
                .aria_label(label)
                .rounded(px(9.))
                .cursor_pointer()
                .when(icon == "layout-panel", |b| b.ml(px(9.)))
                .hover(move |d| d.bg(hover))
                .child(self.action_hover(label, command, HoverOptions::instant()))
                .on_click(cx.listener(move |workbench, _, window, cx| {
                    workbench.execute_command(command, Vec::new(), window, cx);
                }));
            controls = controls.child(self.action_bar_item(bar, command, button, cx));
        }
        let controls = self.action_bar(bar, false, controls, cx);
        let mut identity = div()
            .flex()
            .flex_1()
            .items_center()
            .min_w_0()
            .gap(px(8.))
            .child(
                svg()
                    .external_path(letterpress_path())
                    .size(px(21.))
                    .flex_shrink_0()
                    .text_color(accent),
            )
            .when(width >= 675., |d| {
                d.child(
                    div()
                        .text_size(px(14.))
                        .font_weight(FontWeight::SEMIBOLD)
                        .text_color(fg)
                        .child("GoForge"),
                )
            });
        if width >= 735. && !project.is_empty() {
            identity = identity.child(div().mx(px(5.)).w(px(1.)).h(px(17.)).bg(border));
            let branch = self
                .status_entries
                .iter()
                .filter(|e| e.entry_id == "status.scm.0" && e.text.starts_with("$(git-branch"))
                .find_map(|e| e.text.split_once(')').map(|(_, text)| text))
                .map(str::trim);
            for (icon, text, cmd) in [
                ("folder-opened", project.as_str(), "goforge.projects.pick"),
                ("git-branch", branch.unwrap_or(""), "git.checkout"),
            ] {
                if text.is_empty() || (icon == "git-branch" && width < 1300.) {
                    continue;
                }
                let selector = div()
                    .id(cmd)
                    .role(gpui::Role::Button)
                    .aria_label(text.to_owned())
                    .flex()
                    .min_w_0()
                    .items_center()
                    .max_w(px(if width > 1400. { 175. } else { 138. }))
                    .px(px(6.))
                    .gap(px(6.))
                    .h(px(29.))
                    .cursor_pointer()
                    .rounded(px(9.))
                    .text_size(px(13.))
                    .text_color(fg)
                    .hover(move |d| d.bg(hover))
                    .when(icon == "git-branch", |d| {
                        d.child(self.icon(icon, 16., 15., muted))
                    })
                    .child(div().min_w_0().truncate().child(text.to_owned()))
                    .child(self.icon("chevron-down", 14., 13., muted))
                    .on_mouse_down(MouseButton::Left, |_, _, cx| cx.stop_propagation())
                    .on_click(cx.listener(move |wb, _, window, cx| {
                        wb.execute_command(cmd, Vec::new(), window, cx);
                    }));
                identity = identity.child(self.action_bar_item(center, cmd, selector, cx));
            }
        }
        if width >= 1100. {
            let search = div()
                .id("goforge.search")
                .role(gpui::Role::Button)
                .aria_label("Search Everywhere")
                .flex()
                .min_w_0()
                .flex_1()
                .max_w(px(358.))
                .h(px(29.))
                .items_center()
                .gap(px(9.))
                .px(px(12.))
                .rounded(px(8.))
                .bg(self.color("input.background"))
                .cursor_pointer()
                .hover(move |d| d.bg(hover))
                .child(self.icon("search", 16., 15., muted))
                .child(
                    div()
                        .flex_1()
                        .min_w_0()
                        .truncate()
                        .text_size(px(13.))
                        .text_color(muted)
                        .child("Search everywhere"),
                )
                .child(div().text_size(px(12.)).text_color(muted).child("⇧ ⇧"))
                .on_mouse_down(MouseButton::Left, |_, _, cx| cx.stop_propagation())
                .on_click(cx.listener(|wb, _, window, cx| {
                    wb.execute_command("goforge.search", Vec::new(), window, cx);
                }));
            identity = identity
                .child(div().flex_grow(0.25))
                .child(self.action_bar_item(center, "goforge.search", search, cx))
                .child(div().flex_grow(0.25));
        }
        let identity = self.action_bar(center, false, identity, cx);
        div()
            .debug_selector(|| "titlebar".into())
            .h(px(HEADER))
            .flex_none()
            .flex()
            .items_center()
            .gap(px(12.))
            .pl(px(if window.is_fullscreen() { 14. } else { 84. }))
            .pr(px(10.))
            .bg(self.color(if window.is_window_active() {
                "titleBar.activeBackground"
            } else {
                "titleBar.inactiveBackground"
            }))
            .child(identity)
            .child(
                div()
                    .flex_none()
                    .child(controls)
                    .on_mouse_down(MouseButton::Left, |_, _, cx| cx.stop_propagation()),
            )
            .on_mouse_down(MouseButton::Left, |event, window, _| {
                match event.click_count {
                    2 => window.titlebar_double_click(),
                    _ => window.start_window_move(),
                }
            })
            .on_mouse_down(
                MouseButton::Right,
                cx.listener(|workbench, event: &MouseDownEvent, window, cx| {
                    workbench.show_title_bar_context_menu(
                        MenuId::TitleBarContext,
                        event.position,
                        window,
                        cx,
                    );
                }),
            )
    }

    pub(super) fn forge_rail(&self) -> bool {
        self.forge_layout()
            && !self.is_auxiliary_bar_maximized()
            && self
                .active_container_in(layout::Part::AuxiliaryBar)
                .is_none()
    }

    fn go_actions(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let file = self
            .editors
            .active()
            .is_some_and(|e| e.document().language_id == "go");
        let choices = [
            ("Switch Test File", "go.toggle.test.file", file),
            ("Test Package", "go.test.package", file),
            ("Toggle Coverage", "go.test.coverage", file),
            ("Build Package", "go.build.package", file),
            (
                "Run All Tests",
                "testing.runAll",
                self.testing_container_shown(),
            ),
            (
                "Run Configurations…",
                "goforge.run.manage",
                self.folder.is_some(),
            ),
            ("Run Task…", "workbench.action.tasks.runTask", true),
            ("Project Symbols", "workbench.action.showAllSymbols", true),
            (
                "Git Output",
                "git.showOutput",
                self.commands.get("git.showOutput").is_some(),
            ),
            ("Go Tools", "go.locate.tools", true),
            ("New Go Module…", "goforge.newModule", true),
        ];
        let entries = choices
            .iter()
            .enumerate()
            .filter(|(_, (_, _, show))| *show)
            .map(|(i, (label, _, _))| {
                Entry::Item(Item {
                    handle: i as i64,
                    label: (*label).into(),
                    ..Item::default()
                })
            })
            .collect();
        let picked = self.debug_pick("Go · Project actions", entries, window, cx);
        cx.spawn_in(window, async move |wb, cx| {
            let Ok(Some(value)) = picked.await else {
                return;
            };
            let Some((_, command, true)) = value.parse::<usize>().ok().and_then(|i| choices.get(i))
            else {
                return;
            };
            let _ = wb.update_in(cx, |wb, window, cx| {
                wb.execute_command(command, Vec::new(), window, cx);
            });
        })
        .detach();
    }

    pub(super) fn forge_tools(&self, cx: &mut Context<Self>) -> gpui::AnyElement {
        self.forget_action_bar_items(TOOLS_BAR);
        let fg = self.foreground_or("icon.foreground");
        let hover = self.color("list.hoverBackground");
        let mut list = div()
            .flex()
            .flex_col()
            .items_center()
            .pt(px(3.))
            .gap(px(7.));
        for (icon, title, command) in [
            ("list-tree", "Structure", "workbench.action.gotoSymbol"),
            ("database", "Database", "goforge.database.open"),
            ("book", "Documentation", "editor.action.showHover"),
            ("go", "Go actions", "goforge.goActions"),
            ("debug-alt", "Debug", "workbench.view.debug"),
            (
                "extensions-view-icon",
                "Add-ons",
                "workbench.view.extensions",
            ),
            ("keyboard", "Keyboard Shortcuts", "goforge.shortcuts"),
        ] {
            if self.editors.active().is_none() && matches!(icon, "book" | "list-tree") {
                continue;
            }
            let selected = self.side_bar_visible()
                && matches!(
                    (icon, self.side_bar_view),
                    ("debug-alt", SideBarView::Debug)
                        | ("extensions-view-icon", SideBarView::Extensions)
                );
            let key = if selected {
                self.foreground_or("textLink.foreground")
            } else {
                fg
            };
            let button = div()
                .id(command)
                .role(gpui::Role::Button)
                .aria_label(title)
                .size(px(32.))
                .when(icon == "debug-alt", |b| b.mt(px(11.)))
                .when(selected, |b| {
                    b.bg(self.color("list.activeSelectionBackground"))
                })
                .flex_none()
                .flex()
                .items_center()
                .justify_center()
                .rounded(px(7.))
                .cursor_pointer()
                .text_color(key)
                .hover(move |d| d.bg(hover))
                .map(|d| {
                    if icon == "go" {
                        d.text_size(px(14.))
                            .font_weight(FontWeight::BOLD)
                            .child("Go")
                    } else {
                        d.child(self.icon(icon, 20., 17., key))
                    }
                })
                .child(self.action_hover(
                    title,
                    command,
                    HoverOptions::composite_bar(HoverPosition::Left),
                ))
                .on_click(cx.listener(move |wb, _, window, cx| {
                    if icon == "go" {
                        wb.go_actions(window, cx);
                    } else {
                        wb.execute_command(command, Vec::new(), window, cx);
                    }
                }));
            list = list.child(self.action_bar_item(TOOLS_BAR, command, button, cx));
        }
        div()
            .id("goforge-tools-scroll")
            .overflow_y_scroll()
            .min_h_0()
            .child(self.action_bar(TOOLS_BAR, true, list, cx))
            .into_any_element()
    }

    pub(super) fn forge_test_actions(&self, cx: &mut Context<Self>) -> Div {
        let bar = "goforge-test-commands";
        self.forget_action_bar_items(bar);
        let mut actions = div().flex().gap(px(8.));
        for (command, label) in [
            ("testing.runAll", "Run All Tests"),
            ("testing.coverageAll", "Run with Coverage"),
            ("workbench.view.testing", "Test Explorer"),
        ] {
            let button = div()
                .id(command)
                .role(gpui::Role::Button)
                .aria_label(label)
                .text_size(px(12.))
                .rounded(px(9.))
                .px(px(12.))
                .py(px(6.))
                .bg(self.color("button.secondaryBackground"))
                .text_color(self.color("button.secondaryForeground"))
                .when(command == "testing.runAll", |b| {
                    b.bg(self.color("button.background"))
                        .text_color(self.color("button.foreground"))
                })
                .cursor_pointer()
                .hover(|b| b.opacity(0.82))
                .child(label)
                .on_click(cx.listener(move |workbench, _, window, cx| {
                    workbench.execute_command(command, Vec::new(), window, cx);
                }));
            actions = actions.child(self.action_bar_item(bar, command, button, cx));
        }
        div()
            .flex()
            .flex_col()
            .gap(px(12.))
            .p(px(18.))
            .text_color(self.color("descriptionForeground"))
            .child("No test run yet")
            .child(self.action_bar(bar, false, actions, cx))
    }
}

impl Workbench {
    pub(super) fn forge_start(&self, cx: &mut Context<Self>) -> Div {
        let bar = "goforge-start";
        self.forget_action_bar_items(bar);
        let fg = self.foreground_or("editor.foreground");
        let muted = self.foreground_or("descriptionForeground");
        let accent = self.foreground_or("textLink.foreground");
        let hover = self.color("list.hoverBackground");
        let mut actions = div()
            .w_full()
            .flex()
            .flex_col()
            .gap(px(4.))
            .p(px(8.))
            .rounded(px(17.))
            .border_1()
            .border_color(self.color("surface.border"))
            .bg(self.color("sideBar.background"));
        let project = self.workspace().map(Workspace::label);
        let first = if project.is_some() {
            ("search", "Search Everywhere", "goforge.search")
        } else {
            (
                "folder-opened",
                "Open Go Project",
                "workbench.action.files.openFolder",
            )
        };
        for (icon, label, command) in [
            first,
            ("new-folder", "New Go Module", "goforge.newModule"),
            ("history", "Open Recent", "workbench.action.openRecent"),
            ("database", "Data Sources", "goforge.database.open"),
            ("keyboard", "Keyboard Shortcuts", "goforge.shortcuts"),
        ] {
            let primary = command == first.2;
            let button = div()
                .id(command)
                .role(gpui::Role::Button)
                .aria_label(label)
                .w_full()
                .h(px(36.))
                .flex()
                .items_center()
                .px(px(11.))
                .gap(px(11.))
                .text_size(px(13.))
                .rounded(px(10.))
                .cursor_pointer()
                .text_color(if primary { accent } else { fg })
                .when(primary, |b| {
                    b.bg(self.color("list.inactiveSelectionBackground"))
                })
                .hover(move |d| d.bg(hover))
                .child(self.icon(icon, 18., 16., if primary { accent } else { muted }))
                .child(div().flex_1().child(label))
                .child(self.icon("chevron-right", 14., 14., muted))
                .on_click(cx.listener(move |workbench, _, window, cx| {
                    workbench.execute_command(command, Vec::new(), window, cx);
                }));
            actions = actions.child(self.action_bar_item(bar, command, button, cx));
        }
        div()
            .w_full()
            .max_w(px(368.))
            .flex()
            .flex_col()
            .items_center()
            .gap(px(9.))
            .child(
                svg()
                    .external_path(letterpress_path())
                    .size(px(44.))
                    .text_color(accent),
            )
            .child(
                div()
                    .text_size(px(27.))
                    .font_weight(FontWeight::SEMIBOLD)
                    .text_color(fg)
                    .child("GoForge"),
            )
            .child(
                div()
                    .mb(px(13.))
                    .max_w_full()
                    .truncate()
                    .text_size(px(13.))
                    .text_color(muted)
                    .child(project.unwrap_or_else(|| "Go development environment".to_owned())),
            )
            .child(self.action_bar(bar, true, actions, cx))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{host_sync::HostSync, languages::Languages, theme::load_theme};
    use exthost::scan::scan_extension;
    use gpui::TestAppContext;
    use std::{
        path::Path,
        sync::{Arc, Mutex},
    };

    #[gpui::test]
    fn picking_a_go_configuration_does_not_run_it(cx: &mut TestAppContext) {
        let app_root = Path::new(env!("VSCODE_SRC")).to_path_buf();
        let themes = scan_extension(&app_root.join("extensions/theme-defaults"), true).unwrap();
        let theme = load_theme(&[themes], "Dark Modern").unwrap();
        let dir = std::env::temp_dir().join(format!("goforge-launch-{}", std::process::id()));
        let folder = dir.join("service");
        std::fs::create_dir_all(folder.join(".vscode")).unwrap();
        std::fs::create_dir_all(dir.join("User")).unwrap();
        let launch = serde_json::json!({"configurations":[
            {"type":"go","request":"launch","name":"Server"},
            {"type":"go","request":"launch","name":"Tests","mode":"test"}
        ]});
        std::fs::write(folder.join(".vscode/launch.json"), launch.to_string()).unwrap();
        let ws = config::workspace::Workspace::folder(folder.clone());
        let settings = Arc::new(Mutex::new(config::service::Settings::load(
            config::registry::Registry::with_extensions(&[]),
            dir.join("User"),
            Some(ws.clone()),
        )));
        let (wb, cx) = cx.add_window_view(|_, cx| {
            let mut wb = Workbench::new(
                theme,
                app_root,
                Some(ws),
                Languages::new(&[]),
                settings,
                HostSync::new(std::sync::mpsc::channel().0),
                cx,
            );
            wb.load_keybindings(
                crate::keybindings::default_keybindings(&[]),
                dir.join("User/keybindings.json"),
            );
            wb
        });
        cx.run_until_parked();
        wb.update_in(cx, |wb, window, cx| wb.choose_launch(window, cx));
        cx.simulate_input("Tests");
        cx.simulate_keystrokes("enter");
        cx.run_until_parked();
        wb.read_with(cx, |wb, _| {
            assert_eq!(wb.selected_launch().1.as_deref(), Some("Tests"));
            assert!(wb.debug.state() == State::Inactive && !wb.debug.first_session_started);
        });
        std::fs::remove_dir_all(dir).unwrap();
    }
}

// A small, consistent set of outline glyphs for the workbench. GPUI tints the masks.
pub(super) fn symbol(name: &str) -> Option<&'static str> {
    macro_rules! path { ($d:literal) => { concat!(r#"<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" d=""#, $d, r#""/></svg>"#) }; }
    Some(match name {
        "folder" | "folder-opened" => {
            path!("M2 7Q2 4 5 4H9L12 7H19Q22 7 22 10V17Q22 20 19 20H5Q2 20 2 17ZM3 10H21")
        }
        "search" | "search-view-icon" => path!("M17 10a7 7 0 1 1-14 0a7 7 0 1 1 14 0Zm-2 5 6 6"),
        "git-branch" | "source-control-view-icon" => path!(
            "M9 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM9 19a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM20 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM6.5 8v8m11-6.5c0 5.5-9 2-10.5 7"
        ),
        "run-view-icon" | "play" => path!("M6 4Q6 2 8 3L21 11Q22.5 12 21 13L8 21Q6 22 6 20Z"),
        "beaker" => path!("M9 3H15M10 3V10L3 20Q2.5 21 4 21H20Q21.5 21 21 20L14 10V3M7 15H17"),
        "database" => {
            path!("M3 6C3 1 21 1 21 6S3 11 3 6ZM3 6V18C3 23 21 23 21 18V6M3 12C3 17 21 17 21 12")
        }
        "keyboard" => path!(
            "M4 5H20Q22 5 22 7V17Q22 19 20 19H4Q2 19 2 17V7Q2 5 4 5ZM6 9H6.3M10 9H10.3M14 9H14.3M18 9H18.3M6 12H6.3M10 12H10.3M14 12H14.3M18 12H18.3M8 15H16"
        ),
        "book" => path!("M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20"),
        "list-tree" => path!("M4 5H5M10 5H21M4 12H5M10 12H21M4 19H5M10 19H21"),
        "terminal" => {
            path!("M4 4H20Q22 4 22 6V18Q22 20 20 20H4Q2 20 2 18V6Q2 4 4 4ZM6 9L9 12L6 15M12 15H17")
        }
        "extensions-view-icon" => {
            path!("M3 4H10V11H3ZM3 14H10V21H3ZM13 14H20V21H13ZM12 6L17 1L22 6L17 11Z")
        }
        _ => return None,
    })
}

impl Workbench {
    pub(super) fn forge_run_summary(&self, run: &crate::testing::TestResult) -> Div {
        use crate::testing::ResultState::*;
        let passed = run.count(Passed);
        let failed = run.count(Failed) + run.count(Errored);
        let skipped = run.count(Skipped);
        let (icon, label, key) = if run.completed_at.is_none() {
            ("sync", "Running tests", "textLink.foreground")
        } else if failed > 0 {
            ("error", "Tests failed", "testing.iconFailed")
        } else if run.count(Queued) + run.count(Running) > 0 {
            ("circle-slash", "Run interrupted", "descriptionForeground")
        } else if passed > 0 && skipped == 0 {
            ("pass", "All tests passed", "testing.iconPassed")
        } else {
            ("circle-outline", "Test results", "descriptionForeground")
        };
        let color = self.foreground_or(key);
        let mut detail = format!("{passed} passed   ·   {failed} failed");
        if skipped > 0 {
            detail.push_str(&format!("   ·   {skipped} skipped"));
        }
        let mut row = div()
            .flex_none()
            .h(px(42.))
            .flex()
            .items_center()
            .gap(px(10.))
            .px(px(15.))
            .border_b_1()
            .border_color(self.color("surface.border"))
            .text_size(px(12.))
            .text_color(self.foreground_or("descriptionForeground"))
            .overflow_hidden()
            .child(self.icon(icon, 21., 19., color))
            .child(
                div()
                    .text_size(px(13.))
                    .font_weight(FontWeight::SEMIBOLD)
                    .text_color(color)
                    .whitespace_nowrap()
                    .child(label),
            )
            .child(div().flex_1().min_w_0().truncate().child(detail));
        if let Some(coverage) = run.tasks.iter().find_map(|task| task.coverage.as_ref()) {
            let (mut n, mut total) = (0, 0);
            for item in coverage
                .tree
                .children
                .values()
                .filter_map(|n| n.value.as_ref())
            {
                n += item.statement.covered;
                total += item.statement.total;
            }
            if total > 0 {
                let fraction = (n as f32 / total as f32).clamp(0., 1.);
                row = row
                    .child(format!("Coverage {:.1}%", fraction * 100.))
                    .child(
                        div()
                            .rounded(px(3.))
                            .w(px(128.))
                            .h(px(6.))
                            .bg(self.color("list.inactiveSelectionBackground"))
                            .child(
                                div()
                                    .rounded(px(3.))
                                    .h_full()
                                    .w(px(128. * fraction))
                                    .bg(self.foreground_or("testing.iconPassed")),
                            ),
                    );
            }
        }
        row
    }
}
