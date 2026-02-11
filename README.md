# India Agri Budget Infographic

Interactive, infographic-style blog page that summarizes verified findings from an agri-rural budget survey.

## What this contains
- `index.html`: main infographic/blog page
- `assets/`: styles and interactive chart logic
- `data/verified/`: cleaned, chart-ready verified datasets and source registry

## Key characteristics
- Chart-first narrative for budget, safety-net, credit/output, and production mix trends
- Source-aware tooltips and a sources registry table
- Excludes disputed/unverified claims from rendered views

## Run locally
```bash
python3 -m http.server 4173
```
Then open `http://localhost:4173`.

## Publish
This project can be hosted directly on GitHub Pages from the `main` branch root.
