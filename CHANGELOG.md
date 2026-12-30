# Changelog

What changed in each version of [Bin Ctrl](https://woodwerd.github.io/bin-ctrl/), newest first. Versions are x-numbers until Bin Ctrl is released.

## x0.0.15 · 2026-12-29
- The All WOODWERD tools menu lists Know 3D Printing under Know it, in place of the Support-free library.

## x0.0.14 · 2026-12-29
- Know Tools moved to Know it, a new group in the All WOODWERD tools menu.

## x0.0.13 · 2026-12-28
- The page's title says what the tool is for, so searches can find it.

## x0.0.12 · 2026-12-27
- The All WOODWERD tools menu lists Know Tools, guides to using hand tools correctly.

## x0.0.11 · 2026-12-27
- The All WOODWERD tools menu lists Tool Profiles, the shared library of tool profiles.

## x0.0.10 · 2026-12-27
- The guide calls the shared how-to site by its new name, the WOODWERD Toolkit site. The link is the same.

## x0.0.9 · 2026-12-27
- The All WOODWERD tools menu now sorts the tools by what you want to do: track, label, print, review, control or plan. It's in larger type, and it adds Trace Ctrl, Grid Ctrl, WOODWERD Loop, Redline Ctrl and the Support-free library.

## x0.0.8 · 2026-12-24
- Labels and parts are two files, and can be two repos (spec BN-R140 to BN-R149, approved by Drew). `labels.json` holds each label's part, height, colour, copies and New or Printed, with the label sizes and test results. `hardware-record.json` holds the parts and nothing about labels, so other tools can use them. Labels and Inventory stay two views of one page.
- One repo still works as before and holds both files. The GitHub area has a second card, Parts, to connect a parts repo of its own. One token can cover both.
- With a parts repo connected, Bin Ctrl asks before moving the parts, their history and the skill's proposals. It writes the parts repo, reads it back to check everything arrived, and only then removes them from the labels repo in one commit. A parts repo that already has a different record asks which to keep, with both counts.
- Each repo has its own token rights: a read-only parts token leaves Labels editing and printing while Inventory only shows, and the other way round.
- A part added by another tool shows in Inventory with no bin and no label, and fields Bin Ctrl doesn't know are kept on every save. Part ids are any text, not only Bin Ctrl's own.
- A label whose part is gone from the parts record is held (BN-K23) until you delete it or choose a part with no label for it. Delete part asks first when the part has a label.
- A repo from x0.0.7 or earlier is split into the two files on its first sync. Update every device: x0.0.7 can't read version 3 files, and says so without changing anything.

## x0.0.7 · 2026-12-24
- The selection bar has Mark printed and Mark new, so labels you printed before Bin Ctrl can be marked Printed in one step: Select all, then Mark printed. From then on, New means still to print. Only the button that changes something shows, and Undo takes it back.

## x0.0.6 · 2026-12-24
- Inventory, a second view beside Labels, keeps the hardware record (hardware record x0.0.6, Gate B approved by Drew). Each part is Plenty, Few or Need to order, or not tracked. There are no counts. One tap sets a level, and a new Inventory light in the top bar says how many need ordering.
- Every label is now a part, with its label inside it. A part can also have no bin label: Add part and Paste a list make them, and Give it a label sends one to Labels.
- Each part keeps a history: every change is a dated row, and Undo adds a row that puts the level back.
- To order lists every part at Need to order, grouped by source, with Copy part numbers and Plenty again.
- Review shows proposals the hardware skill leaves in your repo. A design's Accept logs what it took, then asks Still Plenty? for each part, and adds parts it needs that you don't have at Need to order. An order's Accept sets the parts that came to Plenty and adds new ones. Later and Decline change nothing, and the file stays marked with what you chose.
- The record file is now hardware-record.json, version 2, with stock, source and part number on each part. A file or repo from x0.0.5 reads as before, ids kept and stock empty, and the first sync copies bin-ctrl.json to the new name. uses.csv in the repo holds the history, and proposals/ holds the skill's proposals. Update every device: x0.0.5 only reads the old file.
- With no level set, the Labels page looks exactly as before. With one set, Few and Need to order rows carry a small tag, and a part at Need to order still prints. Deleting a tracked part's label keeps the part in Inventory.
- The CSV has stock, source, part_no and label columns, and the template has them. Export uses log saves the history as a CSV.
- Bin Ctrl Inventory has its own line in the All tools menu, opening Bin Ctrl at Inventory.

## x0.0.5 · 2026-12-23
- Screws have a Thread form (BN-R107): Machine, the default, or Plastic for thread-forming screws made for plastic (TXP, Plastite, PT, Delta PT). Plastic ends the head and drive on the detail line, as in Pan · T · Plastic, at 9 and 12 mm and on the D11. Machine prints nothing, so every existing label is unchanged.
- When the detail line is short of room, the grade and finish go first, then the drive, and Plastic stays.
- Thread form sits in the editor after Drive and in Add lengths. Paste a list and Search read txp, plastite, pt, delta pt, thread-forming and forming; plastic on its own still means Nylon. The CSV has a thread_form column after drive_size (empty or plastic, missing reads as Machine), and the template has it. It syncs and merges like any other field, and a copy synced before x0.0.5 isn't counted as a change.

## x0.0.4 · 2026-12-22
- The drive mark is coloured by its drive (BN-R105, BN-R106), on the Liene and the PDF, in Wera's drive colours: Phillips red, Pozidriv dark grey, 6-lobe green, slotted yellow, hex blue.
- On a white label the disc is in the drive colour and the recess is paper white. On a coloured label, from the list's rule or the label's own Colour, the disc is paper white and the recess is in the drive colour, so the mark stands out from the ground.
- Square drives have no Wera colour: all ink on a white label, a white disc with a black recess on a coloured one. Head and part marks stay in ink, and the D11 prints the drive mark black. The list, the proof and the print previews show the colour.

## x0.0.3 · 2026-12-22
- Bin Ctrl uses only its own marks. Part icon is gone from Settings: Marks at 9 and 12 mm is Head and drive or None, and a size saved as Part icon now reads as Head and drive.
- The nine general part icons from Icon Ctrl (socket, pan and set screws, bolt, nuts, washer, insert) are removed. A part with no Bin Ctrl mark prints text only and says so.

## x0.0.2 · 2026-12-22
- Head, drive and part marks are approved and published: the drive seen from above over the side profile of the head, nuts and washers from above, and inserts from above over a threaded side view. Every screw now carries its marks online, as it does in print, and the Draft marks tag is gone.
- Approved by Drew on 2026-12-22 from the PDF and his local copy, before Icon Ctrl's IC-R97 print check on the Liene.

## x0.0.1 · 2026-12-21
- First build. Labels 36 mm wide and 6, 9 or 12 mm tall for Gridfinity bins of small hardware.
- Labels: one list of what each bin holds, with the open label beside it, at true size underneath.
- Fast entry: ⌘D duplicates, ⌘⇧D duplicates at the next length, Add lengths makes a run of lengths at once, and Paste a list reads one label per line.
- Checks hold a label that can't print well and note anything worth knowing.
- Wera drive colours and a size bar in Wera's hex-key colours, set per device. Inch threads take the colour of the nearest metric thread, so #10 is orange with M5, and the legend names both.
- Print: Liene PixCut S1 sheets, full bleed with border −1; a Letter or A4 PDF with crop marks and a scale bar; and NIIMBOT D11 images, each label filling the sticker's 12 mm print band, centred. The D11 has no trim line: a straight cut across the sticker can't make it 12 mm, so the feature was withdrawn before release. Bluetooth printing to the D11, in Chrome or Edge, through niimbluelib 0.50.1; not yet tried on a real D11, so the page says to print one label first.
- A test sheet, and a place to type what you measure from it.
- Optional sync with a private GitHub repo of your own.
- Import and export as JSON or CSV.
- Paste a list also reads lines copied from a supplier's order history, such as "18-8 Stainless Steel Socket Head Screw, M3 x 0.5 mm Thread, 8 mm Long". A leading part number is kept in the label's note.
- D11 over a serial port: a printer paired in the computer's Bluetooth settings (code 0000) can be connected as a serial port, for computers that see the D11 only as classic Bluetooth.
- Renamed D11 printers: Show every device lists all nearby Bluetooth devices, so a printer renamed in the NIIMBOT app can still be picked.
- Marks on the labels: Icon Ctrl's head, drive and part marks, and its released part icons. Settings → Marks at 9 and 12 mm is Head and drive, Part icon or None, and each changes the labels. They print on the Liene, the PDF and the D11. A label with no mark for its part prints text only and says so.
  - **The head, drive and part marks are Icon Ctrl drafts (REV N), not approved, and are not published.** They are kept out of the public repo until Icon Ctrl's IC-R97 print check passes and Drew approves them. Until then the public app draws the released part icons, or prints text only and says which icon is missing.
- Your own Colour and Thread bar for any label (BN-R103): Auto, a drive colour or White; Auto, a bar colour or None. In the editor above Note and, for two or more labels, in the selection bar. A choice survives a rule change, reads "your choice", syncs, and travels in the CSV as the optional colour and thread_bar columns. The D11 ignores both.
- Select all and Select none in the list, and, with two or more selected, one label height (6, 9, 12 mm) for all of them at once.
- Clearer words: a label's Size is now its Label height; the thread's colour bar is the Thread bar, and the list sorts by thread.
- A starter template to download, with the columns Bin Ctrl reads and a few example rows, to fill in a spreadsheet and import.
- A short introduction at the top of the page: what the labels are for (Gridfinity bins, the small bins in a Festool Systainer organiser, any bin with a label face at least 36 mm wide) and the three steps. It can be closed, and stays closed on that device.
