//! Dedicated Search Everywhere layout. Reuse QuickInput for IME composition,
//! keyboard navigation, focus restoration and accessibility. Other pickers
//! keep the upstream layout and never receive preview data.
use super::*;

const TABS: [(&str, &str); 7] = [
    ("All", ""),
    ("Files", "/"),
    ("Types", ":"),
    ("Symbols", "#"),
    ("Text", "?"),
    ("Actions", ">"),
    ("Run", "!"),
];

pub(super) fn owns(input: &QuickInput) -> bool {
    input.kind == Kind::QuickPick && input.title.as_deref() == Some("GoForge Search")
}

fn split(value: &str) -> (usize, &str) {
    for (index, (_, prefix)) in TABS.iter().enumerate().skip(1) {
        if let Some(text) = value.trim_start().strip_prefix(prefix) {
            return (index, text.trim_start());
        }
    }
    (0, value)
}

impl Workbench {
    fn choose_search_scope(&mut self, index: usize, window: &mut Window, cx: &mut Context<Self>) {
        let Some(input) = self.quick_inputs.current_mut().filter(|input| owns(input)) else {
            return;
        };
        let (prefix, query) = split(&input.input_box.value);
        if prefix != 0 {
            input.set_value(query.to_owned());
        }
        input.list_focused = false;
        self.quick_inputs.search_scope = index;
        self.quick_inputs.preview = None;
        self.execute_command(
            "_goforge.search.scope",
            vec![Value::from(TABS[index].1)],
            window,
            cx,
        );
        self.flush_quick_input_events(window, cx);
    }
    fn toggle_search_preview(&mut self, cx: &mut Context<Self>) {
        if self.quick_inputs.current().is_some_and(owns) {
            self.quick_inputs.hide_preview = !self.quick_inputs.hide_preview;
            cx.notify();
        }
    }

    pub(super) fn register_forge_search(&mut self) {
        for (command, step) in [
            ("goforge.search.nextTab", 1),
            ("goforge.search.previousTab", TABS.len() - 1),
        ] {
            self.commands.register(command, move |wb, _, window, cx| {
                if let Some(input) = wb.quick_inputs.current().filter(|input| owns(input)) {
                    let prefix = split(&input.input_box.value).0;
                    let tab = if prefix > 0 {
                        prefix
                    } else {
                        wb.quick_inputs.search_scope
                    };
                    wb.choose_search_scope((tab + step) % TABS.len(), window, cx);
                }
                Outcome::done()
            });
        }
        self.commands
            .register("goforge.search.togglePreview", |wb, _, _, cx| {
                wb.toggle_search_preview(cx);
                Outcome::done()
            });
        // Capture the enabled palette before the picker takes editor focus.
        self.commands
            .register("_goforge.search.context", |wb, _, window, _| {
                use crate::command_palette;
                let context = wb.key_context(window);
                let mut commands = command_palette::enabled_commands(
                    &wb.quick_access.menu,
                    &context,
                    &wb.commands,
                );
                if wb.editors.active().is_some() {
                    commands.extend(command_palette::editor_action_picks(&context));
                }
                let actions=commands.into_iter().map(|command| {
                let shortcut=wb.keybindings.resolver.lookup_primary_keybinding(&command.id,&context)
                    .map(|item| crate::keybindings::label(&item.keybinding));
                serde_json::json!({"action": command.id,"label": command.label,"shortcut":shortcut})
            }).collect::<Vec<_>>();
                let recent = wb
                    .quick_access
                    .editor_history
                    .entries
                    .iter()
                    .filter(|path| {
                        wb.workspace()
                            .is_some_and(|ws| ws.folder_of_resource("file", path).is_some())
                    })
                    .take(40)
                    .collect::<Vec<_>>();
                Outcome::Ready(Ok(serde_json::json!({"actions":actions,"recent":recent})))
            });
        // The extension supplies just the visible source excerpt, never a path
        // for the renderer to open. Drop late replies after navigation.
        self.commands
            .register("_goforge.search.preview", |wb, args, _, cx| {
                if let Some(input) = wb.quick_inputs.current().filter(|input| owns(input))
                    && let Some(data) = args.into_iter().next()
                    && data["query"].as_str() == Some(input.input_box.value.as_str())
                {
                    wb.quick_inputs.preview = Some(data);
                    cx.notify();
                }
                Outcome::done()
            });
    }

    pub(super) fn forge_search_widget(
        &mut self,
        input: &QuickInput,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let viewport = window.viewport_size();
        let width = (f32::from(viewport.width) - 36.).clamp(
            280.,
            if self.quick_inputs.hide_preview {
                720.
            } else {
                1030.
            },
        );
        let height = f32::from(viewport.height);
        let list_height = self
            .quick_input_list_max_height(window)
            .min(20. * ROW_HEIGHT)
            + 7.;
        let top = ((height - list_height - 125.) * 0.34).max(5.);
        let prefix = split(&input.input_box.value).0;
        let tab = if prefix > 0 {
            prefix
        } else {
            self.quick_inputs.search_scope
        };
        let accent = self.foreground_or("textLink.foreground");
        let fg = self.foreground_or("quickInput.foreground");
        let dim = self.foreground_or("descriptionForeground");
        let border = self.color("surface.border");
        let hover = self.color("toolbar.hoverBackground");
        let mut tabs = div()
            .flex()
            .items_center()
            .gap(px(3.))
            .h(px(42.))
            .px(px(12.));
        for (index, (label, _)) in TABS.iter().enumerate() {
            let selected = index == tab;
            let name = *label;
            tabs = tabs.child(
                div()
                    .id(("forge-tab", index))
                    .role(gpui::Role::Button)
                    .aria_label(name)
                    .px(px(if width > 500. { 12. } else { 4. }))
                    .h(px(27.))
                    .flex()
                    .items_center()
                    .text_size(px(if width > 450. { 13. } else { 11. }))
                    .text_color(if selected { accent } else { dim })
                    .rounded(px(8.))
                    .when(selected, |d| {
                        d.bg(self.color("list.activeSelectionBackground"))
                    })
                    .cursor_pointer()
                    .hover(move |d| d.bg(hover))
                    .child(name)
                    .on_click(cx.listener(move |wb, _, window, cx| {
                        wb.choose_search_scope(index, window, cx);
                    })),
            );
        }
        tabs = tabs.when(width > 680., |d| {
            d.child(div().flex_1())
                .child(
                    div()
                        .mr(px(6.))
                        .text_size(px(11.))
                        .text_color(dim)
                        .child("GoForge Search   ⇧ ⇧"),
                )
                .when(width >= 700., |d| {
                    d.child(
                        self.icon(
                            "layout-sidebar-right",
                            26.,
                            15.,
                            if self.quick_inputs.hide_preview {
                                dim
                            } else {
                                accent
                            },
                        )
                        .id("toggle-search-preview")
                        .role(gpui::Role::Button)
                        .aria_label("Toggle Preview")
                        .cursor_pointer()
                        .rounded(px(4.))
                        .hover(move |d| d.bg(hover))
                        .on_click(cx.listener(|wb, _, _, cx| wb.toggle_search_preview(cx))),
                    )
                })
        });
        let header = div()
            .flex()
            .items_center()
            .px(px(16.))
            .gap(px(9.))
            .h(px(42.))
            .border_y_1()
            .border_color(border)
            .bg(self.color("input.background"))
            .child(self.icon("search", 18., 17., accent))
            .child(
                self.quick_input_box(input, true, window, cx)
                    .border_0()
                    .h(px(32.)),
            )
            .child(
                div()
                    .text_size(px(11.))
                    .text_color(dim)
                    .child(if input.busy {
                        "Searching…".to_string()
                    } else {
                        format!("{}", input.order.len())
                    }),
            );
        let results = div()
            .flex_1()
            .min_w_0()
            .h_full()
            .overflow_hidden()
            .when(input.order.is_empty(), |d| {
                let message = if input.busy {
                    "Searching…"
                } else if split(&input.input_box.value).1.is_empty() {
                    "Type to search this project"
                } else {
                    "No matches in this project"
                };
                d.child(div().p(px(20.)).text_color(dim).child(message))
            })
            .child(self.quick_input_list(input, true, window, cx));
        let body = div()
            .flex()
            .h(px(list_height))
            .mt(px(4.))
            .child(results)
            .when(width >= 700. && !self.quick_inputs.hide_preview, |d| {
                d.child(self.forge_search_preview(input, width * 0.55, list_height))
            });
        let footer = div()
            .h(px(34.))
            .border_t_1()
            .border_color(border)
            .px(px(16.))
            .flex()
            .items_center()
            .text_color(dim)
            .text_size(px(11.))
            .child("↑ ↓  Navigate      ↵  Open      Tab  Switch scope")
            .when(width > 450., |d| {
                d.child(div().flex_1()).child("Esc  Close")
            });
        div()
            .id("forge-search")
            .absolute()
            .occlude()
            .left(px((f32::from(viewport.width) - width) * 0.5))
            .top(px(top))
            .w(px(width))
            .rounded(px(15.))
            .overflow_hidden()
            .bg(self.color("quickInput.background"))
            .text_color(fg)
            .border_1()
            .border_color(border)
            .shadow(vec![BoxShadow {
                color: rgba(0x00000066).into(),
                offset: point(px(0.), px(10.)),
                blur_radius: px(26.),
                spread_radius: px(0.),
                inset: false,
            }])
            .on_mouse_down_out(
                cx.listener(|wb, _, window, cx| wb.quick_input_focus_lost(window, cx)),
            )
            .child(header)
            .child(tabs)
            .child(body)
            .child(footer)
            .into_any_element()
    }

    fn forge_search_preview(&self, input: &QuickInput, width: f32, height: f32) -> Div {
        let dim = self.foreground_or("descriptionForeground");
        let accent = self.foreground_or("textLink.foreground");
        let panel = div()
            .w(px(width))
            .h_full()
            .flex_none()
            .overflow_hidden()
            .border_l_1()
            .border_color(self.color("surface.border"))
            .bg(self.color("editor.background"))
            .text_size(px(12.))
            .text_color(dim);
        let Some(row) = input.focused.and_then(|i| input.rows.get(i)) else {
            return panel.child(div().p(px(16.)).child("Preview"));
        };
        let details = row.item.detail.as_deref().unwrap_or("");
        let panel = panel.child(
            div()
                .h(px(34.))
                .flex()
                .items_center()
                .px(px(14.))
                .gap(px(8.))
                .child(self.icon(row.item.icon.as_deref().unwrap_or("file"), 15., 14., accent))
                .child(div().min_w_0().truncate().child(details.to_owned())),
        );
        let Some(data) = self.quick_inputs.preview.as_ref().filter(|data| {
            data["query"].as_str() == Some(input.input_box.value.as_str())
                && data["label"].as_str() == Some(row.item.label.as_str())
                && data["detail"].as_str() == Some(details)
        }) else {
            return panel;
        };
        let Some(lines) = data["lines"].as_array() else {
            return panel.child(
                div()
                    .p(px(14.))
                    .child(data["message"].as_str().unwrap_or_default().to_owned()),
            );
        };
        let current = data["active"].as_u64().unwrap_or(0) as usize;
        let first = data["first"].as_u64().unwrap_or(1) as usize;
        let count = ((height - 38.) / 19.).floor().max(1.) as usize;
        let start = current
            .saturating_sub(count / 2)
            .min(lines.len().saturating_sub(count));
        let needle = split(&input.input_box.value).1.trim().to_ascii_lowercase();
        let foreground = self.foreground_or("editor.foreground");
        let mut content = div()
            .font_family("JetBrains Mono")
            .line_height(px(19.))
            .whitespace_nowrap();
        for (index, line) in lines.iter().enumerate().skip(start).take(count) {
            let text = line.as_str().unwrap_or_default();
            let selected = index == current;
            let highlights = text
                .to_ascii_lowercase()
                .match_indices(&needle)
                .filter(|(_, s)| !s.is_empty())
                .map(|(i, s)| {
                    (
                        i..i + s.len(),
                        HighlightStyle {
                            color: Some(accent.into()),
                            font_weight: Some(FontWeight::BOLD),
                            ..Default::default()
                        },
                    )
                })
                .collect::<Vec<_>>();
            let color = if text.trim_start().starts_with("//") {
                self.foreground_or("testing.iconPassed")
            } else {
                foreground
            };
            content =
                content.child(
                    div()
                        .flex()
                        .items_center()
                        .h(px(19.))
                        .text_color(color)
                        .when(selected, |d| {
                            d.bg(self.color("list.inactiveSelectionBackground"))
                        })
                        .child(
                            div()
                                .w(px(52.))
                                .pr(px(10.))
                                .text_right()
                                .flex_none()
                                .text_color(if selected { accent } else { dim })
                                .child(first.saturating_add(index).to_string()),
                        )
                        .child(
                            div().flex_1().min_w_0().truncate().child(
                                StyledText::new(text.to_owned()).with_highlights(highlights),
                            ),
                        ),
                );
        }
        panel.child(content)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn goforge_tabs_keep_unicode_and_position() {
        assert_eq!(
            split(" / internal/сервис.go:12"),
            (1, "internal/сервис.go:12")
        );
        assert_eq!(split("# GetUser"), (3, "GetUser"));
        assert_eq!(split("GetUser"), (0, "GetUser"));
    }
}
