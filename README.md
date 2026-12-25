# JANFU Menu Editor

Edit the **JANTAC_UI** main menu and pause menu for Arma 3, then build `jantac_ui.pbo`. It all runs in your browser, with nothing to install.

**Open the editor:** https://deggery121.github.io/JANTAC-Menu-Editor/

## What you can change

- **Main menu:** crest, title, tagline, the DEPLOY button (server, port, colour), link buttons, the top bar, and which other mods' logos to hide
- **Button styles:** DEPLOY in JANTAC (the original slanted look), Solid, Pill, Tonal, Block, Terminal, Stencil tag or Ribbon, and links in JANTAC, Arrow, Pill, Plate, Bracket, Typewriter, Sign or Field. Every style keeps the same click area in Arma.
- **Themes:** Terminal (green phosphor), WW2 stencil, Retro signs and Jungle restyle both menus at once: DEPLOY, links, colours, and Arma's own pause buttons, which get a texture per button for normal, hover and greyed out. Arma still draws the button labels in Purista.  The simpler looks (JANTAC, Field, Night ops, Desert, Steel) keep the flat pause buttons.
- **Game Paused heading:** has its own tab, separate from the button looks and presets. Themes never change it. Pick one of nine finished designs (Diner script, Red stars, Dripping stencil, War paint, Night vision and more), keep Arma's plain text with your own words and colour, or use Retro script, Stencil, Terminal or Stamp with your own words and colours. Every picture can be resized and moved.
- **Overlay (optional):** a picture that sits above the background and under the buttons, on the main menu, pause menu or both. Pick a built-in one (country flags: United States, Canada, United Kingdom, Australia, Germany, Russia, China, Ukraine, Brazil, Mexico and Kuwait; Arma 3 flags: NATO, CSAT, FIA, AAF, CTRG, Livonia, Green rays, Red star and Crossed swords; or the Vietnam and Cold War scenes), import your own (a see-through PNG as it is, or any picture with the worn look: move, rotate, resize and crop it, and the editor adds the torn edge and rubbed paint of the flags), or leave it at None, the default. You can set its opacity (50% to start), move it left and fade its right edge. Three themes turn on a matching one: Terminal uses Cold War, WW2 stencil the American flag and Jungle Vietnam; themes never replace a picture you imported. A separate switch adds scanlines over the whole screen (the Terminal theme turns them on).
- **Backgrounds:** add screenshots. The editor applies the JANFU grade, crops them to 16:9 and sizes them for Arma. You can reorder them, remove them, or keep one ungraded.
- **Pause menu:** your additions to the Escape menu
- **Other menus (off by default):** recolours Arma's options, multiplayer and scenario screens to match the preset on your main menu, or any one look you pick. Choose which groups to restyle, the accent colour, and how dark panels and buttons are. Layout and labels stay Arma's.
- **Music & sound:** menu music (OGG, MP3, WAV, FLAC or M4A, converted to Ogg Vorbis), plus the quiet menu scene and backdrop
- **Build:** packs everything into a PBO. You don't need pboProject or Arma 3 Tools.

## Building the PBO

The PBO lives in the JANTAC Core mod in Arma 3's Workshop folder, usually:

```
C:\Program Files (x86)\Steam\steamapps\common\Arma 3\!Workshop\@JANTAC Core\addons
```

- **Chrome or Edge:** on the Build page, press **Choose @JANTAC Core folder…** and pick the Arma 3 folder, `!Workshop`, `@JANTAC Core` or `addons`. The editor finds `addons\jantac_ui.pbo` from there. After that, every build replaces the PBO in place and keeps a `.pbo.bak` backup.
- **Firefox, Safari, or a protected folder:** Chrome may refuse folders under Program Files. In that case, or in browsers that can't save into folders, **Build PBO** downloads `jantac_ui.pbo`. Copy it into the folder above, replacing the old one.

Then restart Arma. If your server checks signatures, re-sign the PBO; the editor doesn't sign.

> Workshop note: Steam can overwrite files in `!Workshop` when JANTAC Core updates or you verify game files. To change the PBO for everyone, publish the built PBO in the JANTAC Core Workshop item.

## Projects

Projects save automatically **in your browser** (IndexedDB). Clearing site data deletes them, so back up anything you care about.

- **Open project:** switch, delete, or import projects (`.zip`, or a project folder from the old desktop editor)
- **Save as…:** copy the project under a new name
- **Export:** download the project as a `.zip` to back it up or send it to someone
- **New from JANTAC:** start over from the current JANTAC_UI menu

## For maintainers

The default project, meaning the menu everyone starts from, is `web/defaults/project.json` plus `web/defaults/assets/`. To change what ships in the official PBO, edit it in the editor, **Export** the project, and copy its `project.json` and any new assets into `web/defaults/`.

### Layout

```
web/                  the whole site (GitHub Pages serves this folder)
  index.html, style.css
  app.js              UI: preview, panels, build steps
  gen.js              generates config.cpp and the SQF scripts
  core.js             PAA read/write (DXT1/DXT5), background grade, crop/resize
  buttons.js          draws the DEPLOY and link button textures
  worker.js           background processing off the UI thread
  webapi.js           browser back end: storage, file pickers, zip, PBO packer, addons folder
  lib/                Ogg Vorbis encoder (WASM) and fonts
  defaults/           the JANTAC_UI project everyone starts from
serve.js              local test server
.github/workflows/    deploys web/ to GitHub Pages on every push to main
```

### Run it locally

You need Node.js. Then run:

```
node serve.js
```

and open http://localhost:8123. The editor needs to be served over http(s); opening `index.html` straight from disk won't work.

### Fonts

Texture fonts in `web/lib/fonts` (drawn into button pictures only; Arma never loads them): Barlow Semi Condensed, Inter, Stardos Stencil, Share Tech Mono and Alfa Slab One under the SIL Open Font License 1.1, and Special Elite and Yellowtail under the Apache License 2.0, all from Fontsource.

Pause-menu themes for mod-added Options buttons (CBA Addon Options, ACE) aren't covered: those are made in code by their own mods and keep their own look.

### Publish

In the repo, go to **Settings > Pages > Source** and choose **GitHub Actions**. You only do this once. After that, every push to `main` redeploys the site.
