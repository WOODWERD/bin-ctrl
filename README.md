# Bin Ctrl

Labels for small hardware bins.

**[Open Bin Ctrl](https://woodwerd.github.io/bin-ctrl/)** · [User guide](https://woodwerd.github.io/bin-ctrl/guide.html)

Bin Ctrl makes 36 mm wide labels, 6, 9 or 12 mm tall, for Gridfinity bins of screws, nuts, washers, inserts and standoffs. You keep one list of what each bin holds. Bin Ctrl lays out each label, checks that it reads, and prints the ones you choose.

- Type a label, duplicate it at the next length, add a run of lengths at once, or paste a list such as `M3x20 SHCS A2`.
- Screws can take Wera's drive colours, with a size bar in Wera's hex-key colours.
- Prints full-bleed sheets for the Liene PixCut S1, a Letter or A4 PDF with crop marks for any printer, or 15 × 30 stickers for a NIIMBOT D11, over Bluetooth in Chrome or Edge.
- Draws its own head, drive and part marks, drawn with Icon Ctrl. It never uses Icon Ctrl's general part icons.

> **Marks.** `site/marks/icons/` holds Bin Ctrl's 16 head, drive and part marks, drawn with Icon Ctrl (REV N) and approved by Drew on 2026-12-22. A new mark not yet approved goes in `site/marks/draft/` with status `'draft'` in `site/label/marks.js`, and the app tags it as a draft.
- Optional Inventory: mark each part Plenty, Few or Need to order, keep a history with Undo, and get a To order list grouped by seller. No counts. Parts can have no bin label. A hardware skill for Claude can read the record and leave proposals (what a design took, what an order brought) for you to accept in Inventory.
- Runs in your browser and works offline. Your list stays on your device.
- Optional: keep the list in a private GitHub repo of your own, to sync it between devices and keep a history of every change. `labels.json` holds the labels; `hardware-record.json`, `uses.csv` and `proposals/` hold the parts, and can live in a second repo of their own so other tools can use them. The guide walks through it.

Status: public beta. What changed in each version is in the [CHANGELOG](CHANGELOG.md).

Part of the WOODWERD Toolkit. MIT licence. An independent project, not affiliated with or endorsed by Gridfinity, Festool, Liene, NIIMBOT, Wera or GitHub. Third-party parts are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Running it locally

```bash
npm run serve
```

Then open http://localhost:8149. `npm test` runs the checks in `test/`.
