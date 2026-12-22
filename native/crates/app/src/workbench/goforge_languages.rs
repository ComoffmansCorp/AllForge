use super::Workbench;
use crate::{commands::Outcome, theme::parse_hex};
use gpui::Rgba;
use serde_json::{Value, json};

#[derive(PartialEq)]
pub(super) struct Identity {
    pub name: String,
    pub badge: String,
    dark: Rgba,
    light: Rgba,
}

fn profile(data: &Value) -> Option<Identity> {
    let label = |key: &str, max| {
        data[key]
            .as_str()
            .filter(|s| {
                !s.is_empty()
                    && s.len() <= max
                    && s.chars()
                        .all(|c| c.is_ascii_alphanumeric() || "+#".contains(c))
            })
            .map(str::to_owned)
    };
    let color = |key: &str| {
        let hex = data[key].as_str()?;
        (hex.len() == 7 && hex.is_ascii() && hex.starts_with('#'))
            .then(|| parse_hex(hex))
            .flatten()
    };
    Some(Identity {
        name: label("name", 16)?,
        badge: label("badge", 3)?,
        dark: color("dark")?,
        light: color("light")?,
    })
}

impl Workbench {
    pub(super) fn register_languages(&mut self) {
        self.commands
            .register("_allforge.languages.display", |wb, args, window, cx| {
                let next = args.first().and_then(profile);
                if wb.language_profile != next {
                    wb.language_profile = next;
                    wb.sync_window_title(window);
                    cx.notify();
                }
                Outcome::Ready(Ok(json!(wb.forge_brand())))
            });
        // The extension host alone cannot distinguish absent from disabled.
        self.commands
            .register("_allforge.languages.missing", |wb, args, _, _| {
                let view = &wb.extensions_viewlet;
                if view.disable_all_in_env
                    || (wb.workspace_trust.enabled && !wb.workspace_trust.is_trusted())
                {
                    return Outcome::Ready(Ok(json!([])));
                }
                let missing: Vec<_> = args
                    .first()
                    .and_then(Value::as_array)
                    .into_iter()
                    .flatten()
                    .take(16)
                    .filter_map(Value::as_str)
                    .filter(|id| {
                        !view
                            .installed
                            .iter()
                            .chain(wb.extensions.iter())
                            .any(|e| e.id.eq_ignore_ascii_case(id))
                            && !view
                                .disabled_in_env
                                .iter()
                                .chain(&view.installing)
                                .any(|s| s.eq_ignore_ascii_case(id))
                    })
                    .collect();
                Outcome::Ready(Ok(json!(missing)))
            });
    }
    pub(super) fn forge_brand(&self) -> String {
        self.language_profile
            .as_ref()
            .map(|p| format!("AllForge · {}", p.name))
            .unwrap_or_else(|| "AllForge".into())
    }
    pub(super) fn forge_accent(&self) -> Rgba {
        match &self.language_profile {
            Some(p) if !self.theme.kind.is_high_contrast() => {
                if self.theme.kind.is_light() {
                    p.light
                } else {
                    p.dark
                }
            }
            _ => self.foreground_or("textLink.foreground"),
        }
    }
}

#[test]
fn goforge_profile_constrains_window_labels_and_colors() {
    let mut data = json!({"name":"C++","badge":"C++","dark":"#abcdef","light":"#124578"});
    assert!(profile(&data).is_some());
    data["name"] = json!("Rust\nproject");
    assert!(profile(&data).is_none());
}
