# Leonida Loadout

A personal GTA 6 checklist. Plain HTML and JavaScript, no build step.

- `content/*.md` is what the page shows. Edit these files.
- After adding check boxes, run `python3 tools/add_ids.py`. Each box needs a permanent id, or its tick is lost when the text changes.
- Ticks are saved in the browser. With a GitHub token that has only the `gist` permission, they are also saved to a secret gist and shared between devices. The token stays in the browser and is never part of this repository.

Game details come from early guides and fan sites. Check them in your own game.
