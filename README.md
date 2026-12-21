# Cyber Assets Graph


A Vue 3 + Canvas application for visualizing cyber assets and offensive lateral-movement paths.

See https://jfellus.github.io/cybergraph/

![screenshot](screenshot.png)

## Run locally

```bash
npm install
npm run dev
```

Create a production build with:

```bash
npm run build
```


## Features

- Dark, responsive SVG rendering with resolution-independent zoom.
- Hexagonal network zones with configurable labels and node shapes.
- Honeycomb-packed asset nodes with status colors and OS/service glyphs.
- Directed attack edges with clipped arrowheads.
- Mouse-wheel zoom, drag-to-pan, reset view, hover tooltips, and node selection.
- A deliberately complex example graph in `src/data/exampleGraph.js`.

## Data model

Pass a `graphData` object to `AssetsGraph`:

```js
{
  zones: [{
    id: 'corp',
    label: 'Corporate network',
    labelPosition: 'top',
    nodeShape: 'circle',
    nodes: [{
      id: 'workstation-01',
      label: 'Finance laptop',
      os: 'windows',
      status: 'critical',
      highlighted: true
    }, {
      id: 'tomcat-service',
      label: 'Tomcat service',
      type: 'tomcat',
      status: 'warning'
    }]
  }],
  edges: [{
    source: 'workstation-01',
    target: 'domain-user',
    status: 'critical',
    type: 'authentication'
  }]
}
```

Supported statuses are `normal`, `warning`, and `critical`; supported node shapes are `circle` and `diamond`.
Edges optionally support `type` values `direct`, `attack`, `authentication`, `data`, `traffic`, and `lateral`; each type controls the curve direction and amount. Edges without a type remain straight.

Machine assets declare an `os` (`windows`, `linux`, or `macos`). Other assets declare a `type`, such as `tomcat`, `ldap`, `mail`, `database`, `s3-bucket`, `iam-user`, or `network-gateway`. The graph renders a compact glyph for each OS or asset type.
