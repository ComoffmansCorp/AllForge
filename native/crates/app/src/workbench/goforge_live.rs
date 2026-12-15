//! The watcher and history belong to the built-in Live Changes extension. Keep
//! only a bounded set of display labels and model line ranges in the renderer.
use std::collections::HashMap;
use std::path::{Path, PathBuf};

use gpui::{Div, Rgba, SharedString, div, prelude::*, px};
use serde_json::{Value, json};

use super::Workbench;
use crate::commands::Outcome;
use crate::editor::OpenEditor;

const MAX_FILES: usize = 80;
const MAX_HUNKS: usize = 128;
const MAX_BYTES: usize = 256 * 1024;

#[derive(Default)]
pub(super) struct LiveChanges(HashMap<PathBuf, Activity>);

struct Activity {
    age: SharedString,
    recent: bool,
    kind: &'static str,
    lines: Vec<(usize, usize, &'static str)>,
}

fn color_key(kind: &str) -> &'static str {
    match kind {
        "added" => "testing.iconPassed",
        "deleted" => "errorForeground",
        "conflict" => "editorWarning.foreground",
        _ => "textLink.foreground",
    }
}

fn activity(row: &Value) -> Option<(PathBuf, Activity)> {
    let path = PathBuf::from(row["file"].as_str()?);
    if !path.is_absolute() {
        return None;
    }
    let age = row["age"].as_str()?;
    if age.len() > 10 || age.contains(char::is_control) {
        return None;
    }
    let lines = row["lines"]
        .as_array()?
        .iter()
        .take(MAX_HUNKS)
        .filter_map(|line| {
            let first = line[0].as_u64()? as usize;
            let last = line[1].as_u64()? as usize;
            (first <= last).then_some((first, last, color_key(line[2].as_str()?)))
        })
        .collect();
    Some((
        path,
        Activity {
            age: age.to_owned().into(),
            recent: row["recent"] == true,
            kind: color_key(row["kind"].as_str()?),
            lines,
        },
    ))
}

// Convert the same engine used by the diff editor into zero-based half-open
// ranges for the host. A time-limited comparison cannot supply authoritative counts.
fn compare(before: &str, after: &str) -> Value {
    let lines = |s: &str| s.split('\n').map(String::from).collect::<Vec<_>>();
    let result = diff::compute_diff(
        &lines(before),
        &lines(after),
        diff::DiffOptions {
            max_computation_time_ms: 100,
            ..Default::default()
        },
    );
    if result.hit_timeout || result.changes.len() > MAX_HUNKS {
        return Value::Null;
    }
    Value::Array(
        result
            .changes
            .into_iter()
            .map(|change| {
                json!([
                    change.original.start - 1,
                    change.original.end - 1,
                    change.modified.start - 1,
                    change.modified.end - 1
                ])
            })
            .collect(),
    )
}

impl Workbench {
    pub(super) fn register_live_changes(&mut self) {
        self.commands
            .register("_goforge.live.compare", |_, args, _, cx| {
                if args.len() != 2
                    || !args
                        .iter()
                        .all(|v| v.as_str().is_some_and(|s| s.len() <= MAX_BYTES))
                {
                    return Outcome::error("Expected two small text snapshots");
                }
                let (send, recv) = futures::channel::oneshot::channel();
                cx.background_spawn(async move {
                    let value = compare(args[0].as_str().unwrap(), args[1].as_str().unwrap());
                    let _ = send.send(Ok(value));
                })
                .detach();
                Outcome::Pending(recv)
            });
        self.commands
            .register("_goforge.live.display", |wb, args, _, cx| {
                let Some(rows) = args.first().and_then(Value::as_array) else {
                    return Outcome::error("Expected activity entries");
                };
                wb.live_changes.0 = rows.iter().take(MAX_FILES).filter_map(activity).collect();
                cx.notify();
                Outcome::done()
            });
    }

    pub(super) fn live_badge(&self, path: &Path) -> Option<Div> {
        let activity = self.live_changes.0.get(path)?;
        let color = self.foreground_or(activity.kind);
        Some(
            div()
                .flex()
                .flex_none()
                .items_center()
                .gap(px(4.))
                .mx(px(6.))
                .text_size(px(10.))
                .text_color(if activity.recent {
                    color
                } else {
                    self.foreground_or("descriptionForeground")
                })
                .child(div().size(px(5.)).rounded_full().bg(color))
                .child(activity.age.clone()),
        )
    }

    pub(super) fn live_minimap_lines(
        &self,
        editor: &OpenEditor,
        marks: &mut Vec<(usize, usize, Rgba)>,
    ) {
        if self.live_changes.0.is_empty() || editor.is_dirty() {
            return;
        }
        let doc = editor.document();
        if doc.scheme != "file" {
            return;
        }
        let Some(activity) = self.live_changes.0.get(&doc.path) else {
            return;
        };
        for &(start, end, key) in &activity.lines {
            if end < doc.lines.len() {
                marks.push((start, end, self.foreground_or(key)));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn goforge_live_changes_retain_separate_hunks_and_deletion_anchors() {
        assert_eq!(
            compare("a\nb\nc\nd\ne\nf\ng", "a\nB\nc\nd\ne\nf\ng\nh"),
            json!([[1, 2, 1, 2], [7, 7, 7, 8]])
        );
        assert_eq!(compare("a\nb\nc", "a\nc"), json!([[1, 2, 1, 1]]));
        assert_eq!(compare("a", "a"), json!([]));
    }
    #[test]
    fn goforge_live_badges_ignore_invalid_lines() {
        let path = std::env::temp_dir().join("activity.go");
        let (_,row)=activity(&json!({"age":"8s","file":path,"kind":"added","lines":[[1,2,"added"],[-1,0,"added"],[8,1,"added"]]})).unwrap();
        assert_eq!(row.lines, vec![(1, 2, "testing.iconPassed")]);
    }
}
