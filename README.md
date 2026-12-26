# data-rack

The **Rack view** of a data pipeline, extracted from [Vendo](https://vendodata.com)'s Data → Overview page
as a standalone React component. Sources, models, functions and destinations
are drawn as server cabinets; each node is a 1U unit with a status LED, and
the dependencies between nodes are patch cables routed through a cable tray.

It ships with synthetic sample data (`demo/sample-data.ts`): a small
e-commerce stack with healthy, warning, failing, paused and never-run nodes.

## Run the demo

```bash
npm install
npm run dev        # http://localhost:5173
```

## What it does

- **Cabinets by category**: Sources → Vendo functions → Models → Destinations.
- **Health on every unit**: status LED, last run, schedule and the first issue.
  Cables take the colour of the node that feeds them.
- **Hover / click a unit** to light up its full upstream and downstream lineage.
  Click opens a detail panel (issues, last run, trigger, reads from / feeds).
- **Search** dims every unit whose name doesn't match.
- **Issues-only filter** keeps nodes with issues plus their direct neighbours.
- **Exports to one destination collapse** into a single card (`groupKey`).
- **Download** the whole graph as PNG or PDF, **fullscreen**, minimap, zoom.
- Light and dark mode (`class="dark"` on `<html>`), keyboard navigation.

## Use it in your app

```tsx
import { RackView, type DataGraphData } from 'data-rack';
import 'data-rack/style.css'; // after `npm run build:lib`

<RackView data={data} toolbarStart={<h1>Pipeline</h1>} height={640} />;
```

`RackView` = toolbar (search, issues filter, download, fullscreen) + canvas.
For your own toolbar, use `RackCanvas` and `GraphHeaderActions` directly.

### Data shape

```ts
interface DataGraphData {
  nodes: DataGraphNode[];
  edges?: { source: string; target: string }[]; // producer → consumer
}
```

Each node needs an `id`, `name`, `nodeType` (decides the cabinet), `state`
and a `run` (`health`, `issues`, `lastRunAt`, …). See `src/rack/types.ts` for
every field and `demo/sample-data.ts` for a complete example.
`buildNodeRunState()` (exported) derives `run` from raw job/connection signals
if you'd rather not compute health yourself.

| `nodeType`                                                   | Cabinet         |
| ------------------------------------------------------------ | --------------- |
| `source`                                                     | Sources         |
| `model` (with `modelType: 'grouping'` → Vendo functions)     | Models          |
| `identity`, `attribution`, `channel_grouping`, `feature_store` | Vendo functions |
| `integration`, `export`                                      | Destinations    |

## Scripts

| Script              | What it does                                         |
| ------------------- | ---------------------------------------------------- |
| `npm run dev`       | Demo app with hot reload                             |
| `npm run build`     | Static demo build in `dist-demo/`                    |
| `npm run build:lib` | Library build in `dist/` (`data-rack.js` + `.css`)   |
| `npm run typecheck` | TypeScript check                                     |

## Stack

React 19, [React Flow](https://reactflow.dev) (`@xyflow/react`) for the canvas,
Tailwind CSS v4, Radix UI (sheet, dropdown, tooltip), lucide icons,
`html-to-image` + `jspdf` for export. All dependencies are listed in
`package.json`; nothing else is needed.

## Layout

```
src/
  index.ts              public exports
  styles.css            Tailwind + theme tokens (light/dark)
  rack/
    rack-view.tsx       toolbar + canvas
    rack-canvas.tsx     React Flow canvas: filtering, focus, export
    nodes/              rack unit (node) and rack lane (cabinet)
    edges/              patch-cable edge
    lib/                layout, cable routing, health, collapse, viewport
  ui/                   small UI kit (button, sheet, dropdown, tooltip, …)
demo/                   demo app, sample data and platform logos
```

Platform logos in `demo/public/icons` belong to their respective owners and
are included only to make the demo look realistic.

## About

Built by [Ali Yalcin Kaya](https://aliyalcinkaya.com) and the [Vendo](https://vendodata.com) team. Explore more libraries on the [Vendo Open Source hub](https://vendodata.com/open-source).
