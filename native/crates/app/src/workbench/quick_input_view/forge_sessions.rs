//! A session switcher backed by the native quick input. The host owns the
//! terminal references, the renderer only sees visible labels and button IDs.
use super::*;

pub(super) const ROW: f32 = 34.;
const TABS: [(&str, &str); 4] = [
    ("Sessions", "⌃E"),
    ("Agents", "⌃A"),
    ("Recent", "⌃R"),
    ("Find", "⌃F"),
];

pub(super) fn owns(input: &QuickInput) -> bool {
    input.kind == Kind::QuickPick
        && input
            .title
            .as_deref()
            .is_some_and(|s| s.starts_with("GoForge Sessions · "))
}

fn shortcut(input: &QuickInput, position: usize) -> Option<usize> {
    if position > 9 {
        return None;
    }
    let current = |i: usize| input.rows[input.order[i]].item.icon.as_deref() == Some("check");
    if current(position) {
        return None;
    }
    let n = (0..=position).filter(|i| !current(*i)).count();
    (n <= 9).then_some(n)
}

pub(super) fn max_height(window: &Window) -> f32 {
    ((f32::from(window.viewport_size().height) - 156.) / ROW)
        .floor()
        .clamp(1., 12.)
        * ROW
}

impl Workbench {
    pub(super) fn register_forge_sessions(&mut self) {
        self.commands
            .register("goforge.live.jump", |wb, args, window, cx| {
                let Some(number) = args.first().and_then(Value::as_u64) else {
                    return Outcome::done();
                };
                wb.with_current_quick_input(window, cx, |input| {
                    if owns(input)
                        && let Some(i) = (0..input.order.len().min(10))
                            .find(|i| shortcut(input, *i) == Some(number as usize))
                    {
                        input.click_row(input.order[i]);
                    }
                })
            });
        // Use the effective resolver, so removed defaults stay removed. Command
        // arguments can contain private text and do not belong on a help page.
        self.commands.register("_goforge.shortcuts.list", |wb,_,_,_|{
            let labels=wb.quick_access.menu.iter().map(|m|(m.id.as_str(),m)).collect::<std::collections::HashMap<_,_>>();
            let rows=wb.keybindings.resolver.keybindings().iter().filter(|item|!item.keybinding.is_empty() && !item.command.is_empty()).map(|item|{
                let id=item.command.as_str();
                let title=labels.get(id).filter(|m|m.source.is_some()).map(|m|m.label())
                    .or_else(||crate::command_palette::reference_label(id).map(str::to_string))
                    .or_else(||labels.get(id).map(|m|m.label())).unwrap_or_default();
                let caps=item.keybinding.iter().map(|chord|chord.key_caps()).collect::<Vec<_>>();
                let when=item.when.as_ref().map(|expr|expr.serialize()).unwrap_or_default();
                let number=if matches!(id,"goforge.live.jump"|"goforge.live.tab"){item.args.as_ref().and_then(Value::as_u64)}else{None};
                serde_json::json!({"id":id,"number":number,"title":title,"caps":caps,"keys":crate::keybindings::user_settings_label(&item.keybinding),"when":when,"custom":!item.is_default})
            }).collect();
            Outcome::Ready(Ok(Value::Array(rows)))
        });
    }

    pub(super) fn forge_sessions_widget(
        &mut self,
        input: &QuickInput,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let viewport = window.viewport_size();
        let width = (f32::from(viewport.width) - 28.).clamp(250., 620.);
        let height = (input.order.len().max(1) as f32 * ROW).min(max_height(window)) + 120.;
        let top = ((f32::from(viewport.height) - height) * 0.41).max(4.);
        let bg = self.color("quickInput.background");
        let fg = self.foreground_or("quickInput.foreground");
        let dim = self.foreground_or("descriptionForeground");
        let accent = self.foreground_or("textLink.foreground");
        let field = self.color("input.background");
        let border = self
            .theme
            .color("goforge.overlay.border")
            .unwrap_or(self.color("widget.border"));
        let hover = self.color("toolbar.hoverBackground");
        let tab = input
            .title
            .as_deref()
            .unwrap_or("")
            .rsplit(" · ")
            .next()
            .unwrap_or("");
        let mut tabs = div()
            .flex()
            .flex_none()
            .items_center()
            .gap(px(4.))
            .h(px(46.));
        for (index, (name, key)) in TABS.into_iter().enumerate() {
            let selected = tab == name;
            tabs = tabs.child(
                div()
                    .id(("session-tab", index))
                    .role(gpui::Role::Button)
                    .aria_label(name)
                    .flex()
                    .items_center()
                    .justify_center()
                    .gap(px(7.))
                    .h(px(28.))
                    .px(px(if width > 460. { 14. } else { 6. }))
                    .rounded(px(14.))
                    .text_size(px(if width > 375. { 13. } else { 11. }))
                    .font_weight(FontWeight::SEMIBOLD)
                    .text_color(if selected { accent } else { dim })
                    .cursor_pointer()
                    .when(selected, |d| {
                        d.bg(self.color("list.activeSelectionBackground"))
                    })
                    .when(!selected, |d| d.hover(move |d| d.bg(hover).text_color(fg)))
                    .child(name)
                    .when(width > 460., |d| {
                        d.child(div().text_size(px(11.)).opacity(0.65).child(key))
                    })
                    .on_click(cx.listener(move |wb, _, window, cx| {
                        wb.execute_command(
                            "goforge.live.tab",
                            vec![Value::from(index)],
                            window,
                            cx,
                        );
                    })),
            );
        }
        let header = div()
            .flex()
            .items_center()
            .h(px(42.))
            .px(px(12.))
            .rounded(px(12.))
            .bg(field)
            .child(self.icon("search", 19., 18., accent))
            .child(
                self.quick_input_box(input, true, window, cx)
                    .border_0()
                    .h(px(36.))
                    .ml(px(4.))
                    .text_size(px(16.)),
            )
            .child(
                self.icon("add", 26., 17., dim)
                    .id("new-session")
                    .role(gpui::Role::Button)
                    .aria_label("New Session from Folder")
                    .rounded(px(8.))
                    .cursor_pointer()
                    .hover(move |d| d.bg(hover))
                    .child(self.hover_target(
                        "new-session-help",
                        HoverContent::Text("New Session from Folder".into()),
                        HoverOptions::quick_input(),
                    ))
                    .on_click(cx.listener(|wb, _, window, cx| {
                        wb.execute_command("goforge.live.createFromSearch", vec![], window, cx);
                    })),
            );
        let panel = div()
            .id("forge-sessions")
            .absolute()
            .occlude()
            .left(px(((f32::from(viewport.width) - width) * 0.5).round()))
            .top(px(top.round()))
            .w(px(width))
            .p(px(8.))
            .pb(px(2.))
            .rounded(px(19.))
            .overflow_hidden()
            .bg(gpui::linear_gradient(
                158.,
                gpui::linear_color_stop(bg, 0.),
                gpui::linear_color_stop(self.color("sideBar.background"), 1.),
            ))
            .text_color(fg)
            .border_1()
            .border_color(border)
            .shadow(vec![BoxShadow {
                color: rgba(0x00000080).into(),
                offset: point(px(0.), px(16.)),
                blur_radius: px(36.),
                spread_radius: px(0.),
                inset: false,
            }])
            .on_mouse_down_out(
                cx.listener(|wb, _, window, cx| wb.quick_input_focus_lost(window, cx)),
            )
            .child(header)
            .child(tabs)
            .when(input.order.is_empty(), |d| {
                d.child(
                    div()
                        .px(px(14.))
                        .py(px(12.))
                        .text_size(px(13.))
                        .text_color(dim)
                        .child(if input.busy {
                            "Finding folders…"
                        } else {
                            "No matches. Use + to create a session."
                        }),
                )
            })
            .child(self.quick_input_list(input, true, window, cx));
        div()
            .absolute()
            .w(viewport.width)
            .h(viewport.height)
            .bg(rgba(0x080a0c65))
            .child(panel)
            .into_any_element()
    }

    pub(super) fn forge_session_row(
        &self,
        input: &QuickInput,
        position: usize,
        index: usize,
        width: f32,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let row = &input.rows[index];
        let item = &row.item;
        let active = input.focused == Some(index);
        let hovered = self.quick_inputs.hovered == Some(index);
        let accent = self.foreground_or("textLink.foreground");
        let fg = self.foreground_or("quickInput.foreground");
        let dim = self.foreground_or("descriptionForeground");
        let selected = self
            .theme
            .color("goforge.session.selection")
            .unwrap_or(self.color("quickInputList.focusBackground"));
        let hover = self.color("list.hoverBackground");
        let current = item.icon.as_deref() == Some("check");
        let pinned = item.buttons.first().and_then(|b| b.codicon.as_deref()) == Some("pinned");
        let mut slot = div()
            .w(px(32.))
            .flex_none()
            .flex()
            .items_center()
            .text_color(if active { fg } else { dim })
            .text_size(px(12.));
        if current {
            slot = slot.child(self.icon("check", 17., 16., accent));
        } else if let Some(n) = shortcut(input, position) {
            slot = slot.child(format!("⌃{n}"));
        }
        let mut entry = div()
            .id(("session-row", index))
            .role(gpui::Role::Button)
            .aria_label(item.label.clone())
            .w(px(width - 18.))
            .h(px(ROW))
            .rounded(px(11.))
            .px(px(13.))
            .flex()
            .items_center()
            .cursor_pointer()
            .when(active, |d| d.bg(selected))
            .when(!active && hovered, |d| d.bg(hover))
            .text_size(px(15.))
            .text_color(if active {
                self.foreground_or("quickInputList.focusForeground")
            } else {
                fg
            })
            .child(slot)
            .when(pinned, |d| {
                d.child(self.icon("pinned", 16., 14., accent).mr(px(7.)))
            })
            .when_some(
                item.icon
                    .as_deref()
                    .filter(|icon| matches!(*icon, "terminal" | "add" | "folder-opened" | "hubot")),
                |d, icon| d.child(self.icon(icon, 16., 15., accent).mr(px(7.))),
            )
            .child(
                div()
                    .min_w_0()
                    .truncate()
                    .font_weight(if active || current {
                        FontWeight::SEMIBOLD
                    } else {
                        FontWeight::MEDIUM
                    })
                    .child(self.highlighted_label(
                        &item.label,
                        &row.label_highlights,
                        accent,
                        16.,
                        accent,
                    )),
            )
            .child(div().flex_1().min_w(px(10.)));
        if hovered {
            for (i, b) in item.buttons.iter().enumerate() {
                let handle = item.handle;
                let tip = b.tooltip.clone().unwrap_or_default();
                entry = entry.child(
                    self.icon(
                        b.codicon.as_deref().unwrap_or("pin"),
                        25.,
                        15.,
                        if active { fg } else { dim },
                    )
                    .id(("session-action", i))
                    .role(gpui::Role::Button)
                    .aria_label(tip.clone())
                    .rounded(px(7.))
                    .hover(move |d| d.bg(hover))
                    .child(self.hover_target(
                        ("session-button", index * 2 + i),
                        HoverContent::Text(tip),
                        HoverOptions::quick_input(),
                    ))
                    .on_click(cx.listener(
                        move |wb, _: &ClickEvent, window, cx| {
                            cx.stop_propagation();
                            wb.with_current_quick_input(window, cx, |input| {
                                input
                                    .events
                                    .push(Event::TriggerItemButton(handle, i as i64, None))
                            });
                        },
                    )),
                );
            }
        }
        if !hovered || item.buttons.is_empty() {
            entry = entry.when_some(item.description.clone(), |d, text| {
                d.child(
                    div()
                        .min_w_0()
                        .max_w(px(210.))
                        .truncate()
                        .text_size(px(11.))
                        .text_color(dim)
                        .child(text),
                )
            });
        }
        entry
            .on_hover(cx.listener(move |wb, on: &bool, _, cx| {
                if *on {
                    wb.quick_inputs.hovered = Some(index);
                } else if wb.quick_inputs.hovered == Some(index) {
                    wb.quick_inputs.hovered = None;
                }
                cx.notify();
            }))
            .on_click(cx.listener(move |wb, _, window, cx| {
                wb.with_current_quick_input(window, cx, |input| input.click_row(index));
            }))
            .into_any_element()
    }
}
