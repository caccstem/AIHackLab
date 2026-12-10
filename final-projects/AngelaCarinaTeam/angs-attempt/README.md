# Crafting Fieldnotes

A React and TypeScript crafting trainer for Minecraft Java Edition **26.3**.

## Run and verify

Open [index.html](index.html) directly with the adjacent `standalone/` and `public/` directories, or run `npm run dev` with Node 22.18 or newer. File URLs and localhost use separate browser storage. If saving is unavailable, the trainer displays a warning.

```sh
npm run build
npm run test:all
```

The build refreshes the direct-file bundle and writes the hosted build to `dist/`. The tests cover canonical grids for every crafting recipe, mirrored and offset patterns, shapeless ordering, ingredient alternatives, inventory controls, progression and migration, survival, icons, direct-file loading, and mode interactions.

## Modes

- **Learn Mode** draws from the full crafting catalog. The weights in `src/preferences.ts` default to 1.1 for speedrunning recipes and 1 for other recipes. Approved English and Norwegian search hints and the supplied vocabulary pairings use the literal strings in the same file.
- **Review Mode** starts from **Start Review** once at least ten distinct recipes have been answered in Learn or Game and remain unmastered. Each session samples ten unique recipes, giving the missed category 12 times the weight of the previously correct category when both have eligible recipes. The final score reports correct first answers out of ten and the corresponding percentage.
- **Game Mode** retains the existing survival, scoring, armor, hunger and first-attempt food rules. Every five resolved Game questions costs one hunger point. Earned food stays in the survival panel across questions until eaten or stored. Starting a new Game run resets its survival state. Game nutrition and saturation retain the trainer’s existing food table.

All three modes use the same validation. The grid shows quantities above one and accepts submission with any arrangement. Correct results display feedback and advance automatically. Learn retries never overwrite the original answer. Missing a Review question brings up the correction and the session moves on to a different recipe.

## Progress

A recipe begins with three required consecutive correct Review appearances. Only an unrevealed correct first answer in Review adds to the streak. A first failed answer, giving up, or revealing before answering resets the streak and adds two required successes. A miss after mastery opens a fresh cycle at three. Mastered recipes remain available in Learn and Game.

Schema 5 keeps the existing `crafting-fieldnotes-v1` storage key, settings, per-recipe history, and explicit mastery. Old Practice history appears as Learn. Earlier aggregate review counts do not become consecutive streaks. Current streaks already stored under the consecutive-review schema are retained. Earlier saves combined attempt counts across modes. When an older save allowed Review to introduce a recipe, an ambiguous record stays in history and becomes eligible after a verified Learn or Game answer. Mistake history for retired recipe IDs stays visible as archived history.

## Minecraft 26.3 catalog

Mojang released [Minecraft Java Edition 26.3](https://www.minecraft.net/en-us/article/minecraft-java-edition-26-3) on September 15, 2026. The site uses all **1,266 crafting recipes** and **776 other station recipes** from that release’s client data. Other stations are labeled in the Recipe Book and never assigned as grid questions.

The installed launcher’s [Mojang version metadata](https://piston-meta.mojang.com/v1/packages/1b9e8c024b5f63994b6fe842d1adec0ea25bc264/26.3.json) identifies the client SHA-1 as `e877b6a07acd633fb3bb475002175cec036e7b87`. The importer verifies metadata, the client, the launcher asset index and the Norwegian translation asset. Creative sections and stack order come from the verified client’s `CreativeModeTabs` registry. Items that appear in multiple sections retain those placements. Search keeps the source order. The final group contains crafting inputs that lack a creative-tab placement, including the trainer’s explicit stateful inputs.

There are **2,081 captured item and component-variant icons**. The unmodified item rendering path draws each icon using Mojang’s models, textures and renderer. Static captures share a manifest across prompts, the Recipe Book, crafting slots and inventories. Crafting exercises represent stateful rules with labeled inputs, such as a patterned banner or a map with a known scale. Full world state simulation, including arbitrary map data, enchantments, durability calculations and custom item contents, remains outside the trainer’s scope.

## Regenerate release data

These commands use an installed 26.3 client on Apple silicon macOS with a display, its Java 25 runtime and local libraries, and Pillow. The capture runs with a temporary profile and placeholder credentials.

```sh
minecraft_install="$HOME/Library/Application Support/minecraft"
capture_dir="$(mktemp -d)"
python3 scripts/import-26.3.py "$minecraft_install"
python3 scripts/capture-26.3.py "$minecraft_install" "$capture_dir"
python3 scripts/render-icons.py "$capture_dir"
node --experimental-strip-types scripts/audit-icon-coverage.mjs
npm run build
npm run test:all
```

Minecraft assets and game data belong to Mojang and Microsoft. Crafting Fieldnotes is an unofficial trainer.
