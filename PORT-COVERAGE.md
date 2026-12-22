# Reference port coverage

These figures describe the historical source ledger. They do not measure feature parity or test coverage in AllForge.

<!-- coverage:start -->
**632 of 633 items done (99%).** 441 of the 442 parts of VS Code 1.150.0 the port covers match upstream 1:1. The other one works, with open gaps listed below. 156 more parts are left out on purpose. A part is one upstream folder: a feature, a service or a built-in extension; a work item is one row of a milestone's work (Linux, Windows, the uplift). Both are counted from the port's ledger, [port/ledger.md](port/ledger.md) and [port/ledger/](port/ledger).

```mermaid
%%{init: {"theme": "base", "themeVariables": {"pie1": "#2da44e", "pie2": "#d4a72c", "pie3": "#cf222e", "pie4": "#8c959f", "pieStrokeColor": "#ffffff", "pieOuterStrokeColor": "#ffffff", "pieSectionTextColor": "#ffffff", "pieLegendTextColor": "#8c959f", "pieTitleTextColor": "#8c959f"}}}%%
pie showData
    "Matches VS Code 1:1" : 441
    "Works, with open gaps" : 1
    "Work items still open" : 0
    "Left out on purpose" : 156
```

<details><summary>By area</summary>

| What | Matches 1:1 | With gaps | Left out | Done |
|---|---:|---:|---:|---|
| Platform services: files, configuration, keybindings, windows, updates | 68 | 1 | 43 | `███████████████████░` 98% |
| Workbench features: debug, Git, terminal, search, settings, extensions view | 73 | 0 | 34 | `████████████████████` 100% |
| Workbench services: editors, views, layout, themes, storage | 67 | 0 | 30 | `████████████████████` 100% |
| Built-in extensions: languages, themes, Git, Markdown, npm | 90 | 0 | 6 | `████████████████████` 100% |
| Extension API: the calls extensions make into the editor | 59 | 0 | 31 | `████████████████████` 100% |
| Editor features: find, folding, suggest, hover, multi-cursor | 57 | 0 | 3 | `████████████████████` 100% |
| Window parts: title bar, activity bar, side bar, panel, status bar | 12 | 0 | 2 | `████████████████████` 100% |
| Extension host: runs unmodified VS Code extensions | 7 | 0 | 0 | `████████████████████` 100% |
| Base library | 0 | 0 | 5 | all left out |
| Whole-app checks: look, memory, no telemetry, Open VSX gallery | 5 | 0 | 0 | `████████████████████` 100% |
| Text editor core: model, view, cursor | 2 | 0 | 2 | `████████████████████` 100% |
| Port-only features: settings import from VS Code | 1 | 0 | 0 | `████████████████████` 100% |
| **All** | **441** | **1** | **156** | `███████████████████░` 99% |

"Matches 1:1" means upstream's tests or a named check against VS Code pass. Parts that work with open gaps, by gap count:

`platform/globalKeybindings` 2.

| Milestone work | Done | Open | Progress |
|---|---:|---:|---|
| M23 Linux | 29 | 0 | `████████████████████` 100% |
| M24 Windows | 36 | 0 | `████████████████████` 100% |
| M21 uplift | 54 | 0 | `████████████████████` 100% |
| M29 uplift | 72 | 0 | `████████████████████` 100% |

</details>
<!-- coverage:end -->
