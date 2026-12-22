# Bin Ctrl

Labels for small hardware bins.

**[Open Bin Ctrl](https://woodwerd.github.io/bin-ctrl/)** · [User guide](https://woodwerd.github.io/bin-ctrl/guide.html)

Bin Ctrl makes 36 mm wide labels, 6, 9 or 12 mm tall, for Gridfinity bins of screws, nuts, washers, inserts and standoffs. You keep one list of what each bin holds. Bin Ctrl lays out each label, checks that it reads, and prints the ones you choose.

- Type a label, duplicate it at the next length, add a run of lengths at once, or paste a list such as `M3x20 SHCS A2`.
- Screws can take Wera's drive colours, with a size bar in Wera's hex-key colours.
- Prints full-bleed sheets for the Liene PixCut S1, a Letter or A4 PDF with crop marks for any printer, or 15 × 30 stickers for a NIIMBOT D11, over Bluetooth in Chrome or Edge.
- Draws head and drive marks and part icons from Icon Ctrl.

> **Draft marks.** Icon Ctrl's REV N head, drive and part marks are not in this repo. They stay on the maker's computer in `site/marks/draft/` (ignored by git) until Icon Ctrl's IC-R97 print check passes and Drew approves them; then each file moves to `site/marks/icons/` and its status changes in `site/label/marks.js`. Without them, labels use the part icons in `site/marks/icons/` (Icon Ctrl's public x0.0.12 release) or print text only, and say so.
- Runs in your browser and works offline. Your list stays on your device.
- Optional: keep the list in a private GitHub repo of your own, to sync it between devices and keep a history of every change. The guide walks through it.

Status: x0.0.1, not yet released.

Part of the WOODWERD Toolkit. MIT licence. An independent project, not affiliated with or endorsed by Gridfinity, Festool, Liene, NIIMBOT, Wera or GitHub. Third-party parts are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Running it locally

```bash
npm run serve
```

Then open http://localhost:8149. `npm test` runs the checks in `test/`.
