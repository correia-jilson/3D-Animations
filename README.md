# 3D word scenes

Animated 3D scenes built entirely out of words. Thousands of short phrases fly in, settle into a shape, and the camera moves in close enough to read them before pulling back for a closing message.

Each scene is a single `index.html` file. There's nothing to install and no build step: open it in a browser and it plays.

**On a computer:** double-click `index.html`. It opens in your default browser and starts playing.

**Requirements:** a browser with WebGL 2, which means any recent Chrome, Edge, Firefox or Safari.

**Internet:** the Christmas tree has its fonts built in and works offline. The flower loads its fonts from Google Fonts. It still plays offline, but in your system's fonts, and some scripts may show as boxes.

## Controls

| Action | Mouse / keyboard | Touch |
|---|---|---|
| Turn the scene | Drag | Drag with one finger |
| Zoom | Scroll | Pinch |
| Play / pause | Space or the Play button | Play button |
| Step one second | ← / → | Drag the timeline |
| Jump to a point | Timeline (the flower also has bud, stem, bloom and quote buttons) | Same |

After you let go, the camera eases back onto its path while the scene is playing. Once a scene ends, it keeps slowly turning, and **Replay** starts it again.

If the device's "reduce motion" setting is on, the scene opens on its finished frame and doesn't play by itself.

## Customising

All the settings live inside each `index.html`. Open it in any text editor, change it, save, and refresh the browser.

### I love you flower

- **Phrases:** edit the `LANGUAGES` list near the top of the scripts. Each entry has a `lang` and its `text`. Add, remove or change entries and the flower lays itself out again around them.
- **Closing line:** find the element with `id="quote"` and change its text.
- **Flower shape:** in the petal section, `PETALS` sets the number of petals and `TOTAL` sets how many phrases are used.
- **Camera moves:** the `SHOTS` list. Each row is a time, a point to look at, an angle, a height and a distance.

### Merry Christmas tree

Everything is in the block marked **Things you may want to change** at the top of the script:

| Setting | What it does |
|---|---|
| `PHRASE` | The words the tree is written with. They're also engraved on the satin ornaments. |
| `TIERS`, `TREE_WIDTH` | How many layers of branches there are, and how wide the tree is |
| `ORNAMENTS`, `BULBS` | How many ornaments and fairy lights there are |
| `SKY_STARS` | How many stars are in the sky |
| `LENGTH`, `CUE` | How long the scene runs, and when the ornaments, lights, star and message appear |

To change the closing title, edit the text of the element with `id="message"`.

The fonts built into the tree only cover basic English letters. If `PHRASE` uses other characters, such as accents or another script, those letters fall back to the system font.

## Hosting

Each scene is a static file, so any static host works. These all have free plans:

## Performance

Each scene draws tens of thousands of words every frame on the GPU. If a device struggles, the scene automatically lowers its resolution until it runs smoothly. Older phones and low-power laptops may still stutter in the close-ups.

To record one for social media, let the play bar fade out (it hides after a few seconds) and screen-record. Neither scene has sound, so add music in your editing app.

## How it works

- **Layout:** each shape (a petal, a leaf, a branch, the stem or trunk, the snow) is built from lines, and the phrase is written along each line, repeated as often as it fits.
- **Lettering:** every phrase is drawn once into a texture. Each word on screen is a small quad that shows a slice of that texture.
- **Motion:** shaders running on the GPU work out where each word flies in from, when it lands, and how the petals or branches bend, so the browser's main thread does very little.
- **Look:** a glow pass, soft lighting and fog finish the scene. The tree also adds shiny reflective ornaments, a lit star, twinkling bulbs and a procedural night sky.

Both scenes are plain JavaScript and WebGL 2, with no libraries.


## License

MIT. See `LICENSE`.
