// Builds the static nebruma.com website into dist/ from @nebruma/palette.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { theme, flavorList, darkFlavor, lightFlavor, version, contrast } from "@nebruma/palette";

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
mkdirSync(dist, { recursive: true });

// Copy static brand assets & CNAME
for (const file of ["logo.svg", "apple-touch-icon.png", "favicon-32.png"]) {
  copyFileSync(join(root, "assets", file), join(dist, file));
}
copyFileSync(join(root, "assets", "logo.svg"), join(dist, "favicon.svg"));
writeFileSync(join(dist, "CNAME"), "nebruma.com\n");
writeFileSync(join(dist, ".nojekyll"), "");

// Resolve generated palette.css via @nebruma/palette (works locally and in standalone CI)
const paletteCssPath = require.resolve("@nebruma/palette/palette.css");
copyFileSync(paletteCssPath, join(dist, "palette.css"));
const paletteCssInline = readFileSync(paletteCssPath, "utf8");
const logoSvgInline = readFileSync(join(root, "assets", "logo.svg"), "utf8");

// Generate 1200x630 OpenGraph preview image using Python PIL
const ogScript = `
import json, math, sys
from PIL import Image, ImageDraw

cfg = json.loads(sys.stdin.read())
c = cfg["colors"]
w, h = 1200, 630

def hex_rgb(hx):
    hx = hx.lstrip("#")
    return tuple(int(hx[i:i+2], 16) for i in (0, 2, 4))

canvas = Image.new("RGBA", (w, h), (*hex_rgb(c["base"]), 255))

def glow(cx_f, cy_f, r_f, hx, amax):
    sw, sh = 150, 79
    rgb = hex_rgb(hx)
    cx, cy = sw * cx_f, sh * cy_f
    rad = sw * r_f
    img = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    px = img.load()
    for y in range(sh):
        dy = y - cy
        for x in range(sw):
            dx = x - cx
            d = math.hypot(dx, dy) / rad
            if d < 1.0:
                a = int(round(255 * amax * ((1.0 - d * d) ** 2)))
                if a > 0:
                    px[x, y] = (*rgb, a)
    return img.resize((w, h), Image.Resampling.BICUBIC)

for g in [
    (0.24, 0.45, 0.55, c["nebula"], 0.25),
    (0.78, 0.28, 0.45, c["comet"], 0.16),
    (0.58, 0.78, 0.42, c["nova"], 0.15),
]:
    canvas = Image.alpha_composite(canvas, glow(*g))

logo = Image.open(cfg["logoPng"]).convert("RGBA")
th = 320
tw = int(round(logo.size[0] * (th / logo.size[1])))
logo = logo.resize((tw, th), Image.Resampling.LANCZOS)
canvas.alpha_composite(logo, ((w - tw) // 2, 105))

# Palette spectrum bar along the bottom
draw = ImageDraw.Draw(canvas)
accents = ["mars", "flare", "nova", "sun", "mint", "comet", "sky", "ion", "lavender", "nebula", "plasma", "pink"]
bar_w = 720
bar_h = 14
x0 = (w - bar_w) // 2
y0 = 510
seg = bar_w / len(accents)
for i, k in enumerate(accents):
    draw.rectangle([x0 + i * seg, y0, x0 + (i + 1) * seg, y0 + bar_h], fill=(*hex_rgb(c[k]), 255))

canvas.convert("RGB").save(cfg["outPath"], "PNG", optimize=True)
`;

execFileSync("python3", ["-c", ogScript], {
  input: JSON.stringify({
    colors: darkFlavor.colors,
    logoPng: join(root, "assets", "logo.png"),
    outPath: join(dist, "og.png"),
  }),
  stdio: ["pipe", "inherit", "inherit"],
});

const PORTS = [
  // Editors
  {
    id: "nvim",
    name: "Neovim",
    category: "editors",
    format: "Lua",
    summary: "Treesitter, LSP semantic tokens, 20+ plugins and lualine.",
    install: `{
  "nebruma/nvim",
  name = "nebruma",
  lazy = false,
  priority = 1000,
  config = function()
    require("nebruma").setup({})
    vim.cmd.colorscheme("nebruma")
  end,
}`,
  },
  {
    id: "vim",
    name: "Vim",
    category: "editors",
    format: "Vimscript",
    summary: "Vim 8.2+/9 truecolour with automatic 256-colour fallback and lightline.",
    install: `Plug 'nebruma/vim', { 'as': 'nebruma' }
set termguicolors
colorscheme nebruma`,
  },
  {
    id: "vscode",
    name: "VS Code / Cursor",
    category: "editors",
    format: "Theme JSON",
    summary: "Covers VS Code, Cursor, Windsurf and VSCodium with full semantic highlighting.",
    install: `mkdir -p ~/.vscode/extensions
git clone https://github.com/nebruma/vscode ~/.vscode/extensions/nebruma.nebruma
# Reload VS Code and select Nebruma Dark or Light in Preferences → Color Theme.
# For Cursor, use ~/.cursor/extensions instead.`,
  },
  {
    id: "jetbrains",
    name: "JetBrains IDEs",
    category: "editors",
    format: ".theme.json + .icls",
    summary: "IntelliJ IDEA, WebStorm, PyCharm, GoLand, RustRover and Android Studio.",
    install: `# Download themes/Nebruma Dark.icls or themes/Nebruma Light.icls.
# Settings → Editor → Color Scheme → Import Scheme → IntelliJ IDEA color scheme`,
  },
  {
    id: "zed",
    name: "Zed",
    category: "editors",
    format: "Theme JSON",
    summary: "Native Zed extension with Nebruma Dark, Nebruma Light and multiplayer cursors.",
    install: `mkdir -p ~/.config/zed/themes
curl -fsSL https://raw.githubusercontent.com/nebruma/zed/main/themes/nebruma.json -o ~/.config/zed/themes/nebruma.json
# Select Nebruma Dark or Light in the theme selector.`,
  },
  {
    id: "sublime-text",
    name: "Sublime Text",
    category: "editors",
    format: ".sublime-color-scheme",
    summary: "Modern Sublime color scheme plus legacy .tmTheme files.",
    install: `# Copy themes/Nebruma Dark.sublime-color-scheme & Nebruma Light.sublime-color-scheme
# into your Sublime Text Packages/User/ directory`,
  },
  {
    id: "emacs",
    name: "Emacs",
    category: "editors",
    format: "Emacs Lisp",
    summary: "deftheme with font-lock, tree-sitter, Magit, Org, Vertico and Corfu.",
    install: `(add-to-list 'custom-theme-load-path "/path/to/nebruma/emacs")
(load-theme 'nebruma-dark t)`,
  },
  {
    id: "helix",
    name: "Helix",
    category: "editors",
    format: "TOML",
    summary: "Full tree-sitter scopes, diagnostics, diff gutter and statusline.",
    install: `cp themes/nebruma_*.toml ~/.config/helix/themes/
# In ~/.config/helix/config.toml:
theme = "nebruma_dark"`,
  },
  {
    id: "xcode",
    name: "Xcode",
    category: "editors",
    format: ".xccolortheme",
    summary: "Native Xcode syntax and console themes for Dark and Light.",
    install: `cp themes/*.xccolortheme ~/Library/Developer/Xcode/UserData/FontAndColorThemes/`,
  },

  {
    id: "notepad-plus-plus",
    name: "Notepad++",
    category: "editors",
    format: "Style XML",
    summary: "All 93 built-in languages, editor margins, search marks and tab colours.",
    install: `# Copy themes/Nebruma *.xml into %APPDATA%\\Notepad++\\themes\\
# Then Settings → Style Configurator → Select theme`,
  },

  // Terminals
  {
    id: "ghostty",
    name: "Ghostty / Rex",
    category: "terminals",
    format: "Theme file",
    summary: "All 16 ANSI colours, nebula cursor and selection for Ghostty and Rex.",
    install: `cp themes/nebruma-* ~/.config/ghostty/themes/
# In ~/.config/ghostty/config:
theme = dark:nebruma-dark,light:nebruma-light
# Rex: Settings → Themes → Import Theme → select themes/nebruma-dark`,
  },
  {
    id: "iterm2",
    name: "iTerm2",
    category: "terminals",
    format: ".itermcolors",
    summary: "sRGB XML colour presets for iTerm2 Dark and Light.",
    install: `# Double-click themes/Nebruma Dark.itermcolors (and Light)
# Then select in iTerm2 → Settings → Profiles → Colors → Color Presets`,
  },
  {
    id: "kitty",
    name: "kitty",
    category: "terminals",
    format: ".conf",
    summary: "Complete kitty theme covering tabs, borders, marks and ANSI 16.",
    install: `cp themes/nebruma-*.conf ~/.config/kitty/
# In ~/.config/kitty/kitty.conf:
include nebruma-dark.conf`,
  },
  {
    id: "alacritty",
    name: "Alacritty",
    category: "terminals",
    format: "TOML",
    summary: "Alacritty v0.13+ TOML with search, hints, vi cursor and dim/bright ANSI.",
    install: `# In ~/.config/alacritty/alacritty.toml:
[general]
import = ["~/.config/alacritty/themes/nebruma-dark.toml"]`,
  },
  {
    id: "wezterm",
    name: "WezTerm",
    category: "terminals",
    format: "TOML",
    summary: "Color scheme TOML including native tab bar and split borders.",
    install: `cp themes/nebruma-*.toml ~/.config/wezterm/colors/
-- In ~/.config/wezterm/wezterm.lua:
config.color_scheme = "Nebruma Dark"`,
  },
  {
    id: "windows-terminal",
    name: "Windows Terminal",
    category: "terminals",
    format: "JSON",
    summary: "Ready-to-paste schemes array for Windows Terminal settings.json.",
    install: `# Paste the objects from themes/nebruma.json into the "schemes" array
# of your Windows Terminal settings.json, then set "colorScheme": "Nebruma Dark"`,
  },
  {
    id: "warp",
    name: "Warp",
    category: "terminals",
    format: "YAML",
    summary: "Native Warp YAML themes for darker and lighter modes.",
    install: `mkdir -p ~/.warp/themes
cp themes/nebruma_*.yaml ~/.warp/themes/`,
  },
  {
    id: "terminal-app",
    name: "Terminal.app",
    category: "terminals",
    format: ".terminal",
    summary: "macOS Terminal profiles with NSKeyedArchiver sRGB colours.",
    install: `open "themes/Nebruma Dark.terminal"
# Set as Default in Terminal → Settings → Profiles`,
  },
  {
    id: "tmux",
    name: "tmux",
    category: "terminals",
    format: "TPM plugin",
    summary: "Status bar, tabs, pane borders and copy mode with dark/light toggle.",
    install: `# In ~/.tmux.conf (with TPM):
set -g @nebruma_flavour 'dark'
set -g @plugin 'nebruma/tmux'`,
  },

  {
    id: "hyper",
    name: "Hyper",
    category: "terminals",
    format: "Hyper plugin",
    summary: "Background, cursor, selection, ANSI 16 and tab bar for the Hyper terminal.",
    install: `git clone https://github.com/nebruma/hyper ~/.hyper_plugins/local/hyper-nebruma
// In ~/.hyper.js:
config: { nebruma: { flavor: "dark" } },
localPlugins: ["hyper-nebruma"],`,
  },

  // Tools & Web
  {
    id: "t3code",
    name: "T3 Code",
    category: "tools",
    format: "Theme JSON",
    summary: "All 61 T3 Code colour roles with automatic Dark and Light variants.",
    install: `# Ask T3 Code to apply themes/nebruma.json as "nebruma"`,
  },
  {
    id: "claude-code",
    name: "Claude Code",
    category: "tools",
    format: "Claude Code plugin",
    summary: "A Dark and Light look for the Claude desktop and mobile apps, following the app's mode.",
    install: `# In a Claude Code terminal session:
/plugin install nebruma --marketplace nebruma/claude-code
# Terminal: use a Nebruma terminal theme, then /theme → an ANSI colours theme`,
  },
  {
    id: "highlightjs",
    name: "highlight.js",
    category: "tools",
    format: "CSS",
    summary: "Dark, Light and automatic prefers-color-scheme stylesheets.",
    install: `<link rel="stylesheet" href="themes/nebruma.css" />
<!-- Or import themes/nebruma-dark.css / themes/nebruma-light.css -->`,
  },
  {
    id: "prism",
    name: "Prism.js",
    category: "tools",
    format: "CSS",
    summary: "Dark, Light and adaptive stylesheets for Prism syntax highlighting.",
    install: `<link rel="stylesheet" href="themes/nebruma.css" />`,
  },
  {
    id: "bat",
    name: "bat & delta",
    category: "tools",
    format: ".tmTheme + gitconfig",
    summary: "TextMate themes for bat and paired git-delta presets.",
    install: `mkdir -p "$(bat --config-dir)/themes"
cp themes/*.tmTheme "$(bat --config-dir)/themes/"
bat cache --build
# Use with: bat --theme="Nebruma Dark"`,
  },
  {
    id: "fzf",
    name: "fzf",
    category: "tools",
    format: "Shell / Fish",
    summary: "Drop-in bash, zsh and fish snippets for FZF_DEFAULT_OPTS.",
    install: `# bash / zsh:
source /path/to/nebruma/fzf/themes/nebruma-dark.sh
# fish:
source /path/to/nebruma/fzf/themes/nebruma-dark.fish`,
  },
  {
    id: "lazygit",
    name: "lazygit",
    category: "tools",
    format: "YAML",
    summary: "Clean borders, selection states and commit highlights for lazygit.",
    install: `# Copy the gui.theme block from themes/nebruma-dark.yml
# into ~/.config/lazygit/config.yml`,
  },
  {
    id: "btop",
    name: "btop",
    category: "tools",
    format: ".theme",
    summary: "System monitor gradients for CPU, memory, network and temperature.",
    install: `cp themes/nebruma-*.theme ~/.config/btop/themes/
# Select "nebruma-dark" in btop Options → Color theme`,
  },
  {
    id: "obsidian",
    name: "Obsidian",
    category: "tools",
    format: "CSS theme",
    summary: "Complete Obsidian theme covering editor, callouts, tags and graph.",
    install: `# Copy manifest.json and theme.css into:
# <vault>/.obsidian/themes/Nebruma/`,
  },
  {
    id: "opencode",
    name: "OpenCode",
    category: "tools",
    format: "Theme JSON",
    summary: "Adaptive Dark & Light JSON theme for the OpenCode agent TUI.",
    install: `mkdir -p ~/.config/opencode/themes
cp themes/nebruma.json ~/.config/opencode/themes/
# Set "theme": "nebruma" in ~/.config/opencode/opencode.json`,
  },

  {
    id: "chrome",
    name: "Chrome",
    category: "tools",
    format: "Theme extension",
    summary: "Frame, tabs, toolbar, address bar and New Tab page for Chrome and Chromium browsers.",
    install: `# chrome://extensions → Developer mode → Load unpacked
# Select themes/dark or themes/light`,
  },
  {
    id: "slack",
    name: "Slack",
    category: "tools",
    format: "Theme string",
    summary: "Sidebar, top bar, selection, presence and mention colours.",
    install: `# Preferences → Themes → Import theme, then paste:
# themes/nebruma-dark.txt or themes/nebruma-light.txt`,
  },
  {
    id: "raycast",
    name: "Raycast",
    category: "tools",
    format: "Theme link",
    summary: "One-click raycast://theme links for Dark and Light (Raycast Pro).",
    install: `# Open the "add to Raycast" links in the README,
# then Raycast Settings → Appearance → Nebruma Dark / Light`,
  },
  {
    id: "monkeytype",
    name: "Monkeytype",
    category: "tools",
    format: "Custom theme",
    summary: "Typing test colours with a comet caret, as one-click custom theme links.",
    install: `# Open the "apply on monkeytype.com" links in the README,
# then Settings → Theme → Custom → Save`,
  },

  // Brand & Core
  {
    id: "palette",
    name: "Palette",
    category: "core",
    format: "JSON / CSS / SCSS / Lua",
    summary: "Single source of truth with 16 WCAG & CIEDE2000 quality gates.",
    install: `npm install @nebruma/palette`,
  },
  {
    id: "wallpapers",
    name: "Wallpapers",
    category: "core",
    format: "4K PNG & SVG",
    summary: "Desktop 4K, ultrawide, mobile and minimal wallpapers in Dark & Light.",
    install: `# Browse and download PNG/SVG files from:
# https://github.com/nebruma/wallpapers`,
  },
  {
    id: "nebruma.com",
    name: "nebruma.com",
    category: "core",
    format: "Static HTML",
    summary: "This website, generated directly from @nebruma/palette.",
    install: `git clone https://github.com/nebruma/nebruma.com
cd nebruma.com
npm install && npm run build`,
  },
];

// Real ports only: "core" entries (palette, wallpapers, this website) are not ports.
const PORT_COUNT = PORTS.filter((p) => p.category !== "core").length;

const NEUTRAL_KEYS = [
  "crust", "mantle", "base", "surface0", "surface1", "surface2",
  "overlay0", "overlay1", "comment", "subtext", "text", "bright", "sel",
];
const ACCENT_KEYS = [
  "mars", "flare", "nova", "sun", "mint", "comet",
  "sky", "ion", "lavender", "nebula", "plasma", "pink",
];
const ACCENT_NOTES = {
  mars: "Errors, exceptions, deletions",
  flare: "Built-ins",
  nova: "Numbers, constants, headings, search",
  sun: "Types, changed lines",
  mint: "Additions & success only",
  comet: "Control flow, escapes, hints",
  sky: "Strings, links, info",
  ion: "Properties",
  lavender: "Functions, attributes",
  nebula: "Keywords, tags, primary accent",
  plasma: "Return, import, export",
  pink: "Parameters, decorators",
};

const palettePayload = Object.fromEntries(
  flavorList.map((f) => [
    f.id,
    {
      id: f.id,
      name: f.name,
      appearance: f.appearance,
      colors: f.colors,
      syntax: f.syntax,
      ui: f.ui,
      state: f.state,
      modes: f.modes,
      ansi: f.ansi,
      contrasts: Object.fromEntries(
        Object.entries(f.colors).map(([k, hex]) => [k, Number(contrast(hex, f.colors.base).toFixed(2))])
      ),
    },
  ])
);

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const html = `<!doctype html>
<html lang="en" data-nebruma="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Nebruma — A dark, vibrant space colour scheme</title>
  <meta name="description" content="One space-inspired colour palette with Dark and Light modes across 30 editors, terminals and developer tools. Every syntax colour passes WCAG AA." />
  <meta property="og:title" content="Nebruma — One palette, every editor and terminal" />
  <meta property="og:description" content="Nebruma Dark and Nebruma Light. Electric turquoise, sky-blue strings, gold numbers and nebula purple on a deep violet-black void." />
  <meta property="og:image" content="https://nebruma.com/og.png" />
  <meta property="og:url" content="https://nebruma.com" />
  <meta property="og:type" content="website" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="icon" type="image/svg+xml" href="favicon.svg" />
  <link rel="icon" type="image/png" sizes="32x32" href="favicon-32.png" />
  <link rel="apple-touch-icon" href="apple-touch-icon.png" />
  <style>
${paletteCssInline}
  </style>
  <script>
    (function () {
      try {
        var saved = localStorage.getItem("nebruma-mode");
        var mode = saved || (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
        document.documentElement.setAttribute("data-nebruma", mode);
      } catch (_) {}
    })();
  </script>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      background: var(--nebruma-base);
      color: var(--nebruma-text);
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", system-ui, sans-serif;
      line-height: 1.6;
      -webkit-font-smoothing: antialiased;
      transition: background-color 180ms ease, color 180ms ease;
    }
    code, pre, .mono {
      font-family: "JetBrains Mono", "Berkeley Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    a { color: var(--nebruma-sky); text-decoration: none; }
    a:hover { text-decoration: underline; }

    /* Ambient top nebula glow */
    .nebula-bg {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: -1;
      background:
        radial-gradient(60% 45% at 22% 8%, color-mix(in srgb, var(--nebruma-nebula) 15%, transparent), transparent 70%),
        radial-gradient(50% 40% at 82% 12%, color-mix(in srgb, var(--nebruma-comet) 10%, transparent), transparent 70%),
        radial-gradient(45% 35% at 52% 0%, color-mix(in srgb, var(--nebruma-pink) 9%, transparent), transparent 70%);
    }

    .wrap { max-width: 1120px; margin: 0 auto; padding: 0 24px; }

    /* Header */
    header {
      position: sticky;
      top: 0;
      z-index: 40;
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      background: color-mix(in srgb, var(--nebruma-base) 82%, transparent);
      border-bottom: 1px solid var(--nebruma-surface1);
    }
    .nav {
      display: flex;
      align-items: center;
      justify-content: space-between;
      height: 64px;
      gap: 16px;
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-weight: 700;
      font-size: 1.05rem;
      letter-spacing: -0.02em;
      color: var(--nebruma-bright);
    }
    .brand:hover { text-decoration: none; }
    .brand svg { width: 28px; height: 30px; display: block; }
    .nav-links {
      display: flex;
      align-items: center;
      gap: 20px;
      font-size: 0.92rem;
    }
    .nav-links a { color: var(--nebruma-subtext); font-weight: 500; }
    .nav-links a:hover { color: var(--nebruma-bright); text-decoration: none; }

    .mode-switch {
      display: inline-flex;
      background: var(--nebruma-surface0);
      border: 1px solid var(--nebruma-surface2);
      border-radius: 999px;
      padding: 3px;
      gap: 2px;
    }
    .mode-switch button {
      border: 0;
      background: transparent;
      color: var(--nebruma-subtext);
      font-size: 0.82rem;
      font-weight: 600;
      padding: 5px 12px;
      border-radius: 999px;
      cursor: pointer;
      transition: background 140ms ease, color 140ms ease;
    }
    .mode-switch button[aria-pressed="true"] {
      background: var(--nebruma-nebula);
      color: var(--nebruma-crust);
    }

    /* Hero */
    .hero {
      padding: 64px 0 48px;
      text-align: center;
    }
    .hero-emblem {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 20px;
    }
    .hero-emblem::before {
      content: "";
      position: absolute;
      width: 190px;
      height: 190px;
      border-radius: 50%;
      background: radial-gradient(circle, color-mix(in srgb, var(--nebruma-nebula) 34%, transparent), color-mix(in srgb, var(--nebruma-nova) 14%, transparent) 55%, transparent 72%);
      filter: blur(18px);
      z-index: -1;
    }
    .hero-emblem svg { width: 112px; height: auto; display: block; }
    .hero h1 {
      margin: 0;
      font-size: clamp(2.4rem, 5vw, 3.6rem);
      letter-spacing: -0.04em;
      line-height: 1.08;
      color: var(--nebruma-bright);
    }
    .hero p.lead {
      max-width: 620px;
      margin: 16px auto 28px;
      font-size: 1.12rem;
      color: var(--nebruma-subtext);
    }
    .hero-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 12px;
      margin-bottom: 40px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 10px 18px;
      border-radius: 10px;
      font-weight: 600;
      font-size: 0.94rem;
      border: 1px solid var(--nebruma-surface2);
      background: var(--nebruma-surface0);
      color: var(--nebruma-text);
      cursor: pointer;
      transition: transform 120ms ease, border-color 140ms ease, background 140ms ease;
    }
    .btn:hover { text-decoration: none; border-color: var(--nebruma-nebula); transform: translateY(-1px); }
    .btn-primary {
      background: var(--nebruma-nebula);
      border-color: var(--nebruma-nebula);
      color: var(--nebruma-crust);
    }
    .btn-primary:hover { filter: brightness(1.06); color: var(--nebruma-crust); }

    .badges {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 10px;
      margin-bottom: 36px;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 11px;
      border-radius: 999px;
      background: var(--nebruma-mantle);
      border: 1px solid var(--nebruma-surface1);
      font-size: 0.8rem;
      color: var(--nebruma-subtext);
    }
    .badge .dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }

    /* Editor preview window */
    .editor-frame {
      text-align: left;
      background: var(--nebruma-mantle);
      border: 1px solid var(--nebruma-surface2);
      border-radius: 14px;
      overflow: hidden;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.28);
    }
    .editor-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 16px;
      background: var(--nebruma-crust);
      border-bottom: 1px solid var(--nebruma-surface1);
      flex-wrap: wrap;
    }
    .traffic { display: flex; gap: 7px; }
    .traffic span { width: 11px; height: 11px; border-radius: 50%; display: block; }
    .tabs { display: flex; gap: 4px; flex-wrap: wrap; }
    .tabs button {
      border: 1px solid transparent;
      background: transparent;
      color: var(--nebruma-subtext);
      font-size: 0.82rem;
      font-family: inherit;
      padding: 5px 12px;
      border-radius: 8px;
      cursor: pointer;
    }
    .tabs button[aria-selected="true"] {
      background: var(--nebruma-surface0);
      border-color: var(--nebruma-surface2);
      color: var(--nebruma-bright);
    }
    .editor-body {
      background: var(--nebruma-base);
      padding: 18px 0;
      overflow-x: auto;
      font-size: 0.9rem;
      line-height: 1.65;
    }
    .code-line {
      display: grid;
      grid-template-columns: 48px 1fr;
      padding: 0 20px 0 8px;
    }
    .code-line.active { background: var(--nebruma-surface0); }
    .code-line .ln {
      text-align: right;
      padding-right: 16px;
      color: var(--nebruma-ui-line_nr);
      user-select: none;
    }
    .code-line.active .ln { color: var(--nebruma-ui-line_nr_active); font-weight: 600; }
    .code-line .src { white-space: pre; }
    .editor-status {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 6px 16px;
      background: var(--nebruma-crust);
      border-top: 1px solid var(--nebruma-surface1);
      font-size: 0.78rem;
      color: var(--nebruma-subtext);
    }
    .mode-pill {
      background: var(--nebruma-nebula);
      color: var(--nebruma-crust);
      font-weight: 700;
      padding: 1px 8px;
      border-radius: 4px;
      margin-right: 10px;
      letter-spacing: 0.04em;
    }

    /* Syntax token classes mapped strictly to Nebruma roles */
    .tk-kw { color: var(--nebruma-syntax-keyword); font-style: italic; }
    .tk-ctl { color: var(--nebruma-syntax-control); }
    .tk-flw { color: var(--nebruma-syntax-flow); }
    .tk-exc { color: var(--nebruma-syntax-exception); }
    .tk-fn { color: var(--nebruma-syntax-function); }
    .tk-ty { color: var(--nebruma-syntax-type); }
    .tk-pm { color: var(--nebruma-syntax-param); font-style: italic; }
    .tk-st { color: var(--nebruma-syntax-string); }
    .tk-es { color: var(--nebruma-syntax-escape); }
    .tk-nu { color: var(--nebruma-syntax-number); }
    .tk-pr { color: var(--nebruma-syntax-property); }
    .tk-bi { color: var(--nebruma-syntax-builtin); }
    .tk-op { color: var(--nebruma-syntax-operator); }
    .tk-pu { color: var(--nebruma-syntax-punct); }
    .tk-cm { color: var(--nebruma-syntax-comment); font-style: italic; }
    .tk-va { color: var(--nebruma-syntax-variable); }
    .tk-mt { color: var(--nebruma-syntax-meta); }
    .tk-add { color: var(--nebruma-state-added); }
    .tk-del { color: var(--nebruma-state-removed); }
    .tk-sel { background: var(--nebruma-sel); border-radius: 3px; padding: 0 2px; }

    /* Sections */
    section { padding: 56px 0; border-top: 1px solid var(--nebruma-surface1); }
    .section-head {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 24px;
    }
    .section-head h2 {
      margin: 0;
      font-size: 1.7rem;
      letter-spacing: -0.03em;
      color: var(--nebruma-bright);
    }
    .section-head p { margin: 6px 0 0; color: var(--nebruma-subtext); max-width: 620px; }

    /* Palette swatches */
    .swatch-group-label {
      font-size: 0.78rem;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--nebruma-overlay1);
      margin: 22px 0 10px;
      font-weight: 700;
    }
    .swatch-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
      gap: 10px;
    }
    .swatch {
      background: var(--nebruma-mantle);
      border: 1px solid var(--nebruma-surface1);
      border-radius: 10px;
      padding: 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      cursor: pointer;
      text-align: left;
      color: inherit;
      transition: border-color 120ms ease, transform 120ms ease;
    }
    .swatch:hover { border-color: var(--nebruma-nebula); transform: translateY(-1px); }
    .swatch-chip {
      height: 44px;
      border-radius: 7px;
      border: 1px solid color-mix(in srgb, var(--nebruma-text) 12%, transparent);
    }
    .swatch-top { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; }
    .swatch-name { font-weight: 600; font-size: 0.88rem; color: var(--nebruma-bright); }
    .swatch-hex { font-size: 0.78rem; color: var(--nebruma-subtext); }
    .swatch-meta { display: flex; justify-content: space-between; align-items: center; gap: 6px; font-size: 0.74rem; color: var(--nebruma-comment); }
    .ratio-pill {
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--nebruma-surface0);
      color: var(--nebruma-subtext);
      font-weight: 600;
    }
    .ratio-pill.aa { color: var(--nebruma-mint); }

    /* ANSI strip */
    .ansi-strip {
      display: grid;
      grid-template-columns: repeat(8, 1fr);
      gap: 6px;
      margin-top: 10px;
    }
    .ansi-cell {
      height: 36px;
      border-radius: 7px;
      border: 1px solid color-mix(in srgb, var(--nebruma-text) 14%, transparent);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 0.72rem;
      font-weight: 700;
      cursor: pointer;
    }

    /* Ports directory */
    .port-controls {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 20px;
    }
    .filter-pills { display: flex; flex-wrap: wrap; gap: 6px; }
    .filter-pills button {
      border: 1px solid var(--nebruma-surface2);
      background: var(--nebruma-mantle);
      color: var(--nebruma-subtext);
      padding: 6px 13px;
      border-radius: 999px;
      font-size: 0.84rem;
      font-weight: 600;
      cursor: pointer;
    }
    .filter-pills button[aria-pressed="true"] {
      background: var(--nebruma-sel);
      border-color: var(--nebruma-nebula);
      color: var(--nebruma-bright);
    }
    .search-input {
      background: var(--nebruma-mantle);
      border: 1px solid var(--nebruma-surface2);
      border-radius: 9px;
      color: var(--nebruma-text);
      padding: 7px 12px;
      font-size: 0.88rem;
      min-width: 220px;
    }
    .search-input::placeholder { color: var(--nebruma-overlay1); }
    .ports-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
      gap: 14px;
    }
    .port-card {
      background: var(--nebruma-mantle);
      border: 1px solid var(--nebruma-surface1);
      border-radius: 12px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      transition: border-color 140ms ease;
    }
    .port-card:hover { border-color: var(--nebruma-surface2); }
    .port-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
    .port-head h3 { margin: 0; font-size: 1.02rem; color: var(--nebruma-bright); }
    .port-format {
      font-size: 0.72rem;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--nebruma-surface0);
      color: var(--nebruma-lavender);
      border: 1px solid var(--nebruma-surface1);
      white-space: nowrap;
    }
    .port-card p { margin: 0; font-size: 0.86rem; color: var(--nebruma-subtext); }
    .port-card details { margin-top: auto; }
    .port-card summary {
      cursor: pointer;
      font-size: 0.82rem;
      font-weight: 600;
      color: var(--nebruma-comet);
      user-select: none;
    }
    .port-code {
      margin: 10px 0 0;
      padding: 10px 12px;
      background: var(--nebruma-crust);
      border: 1px solid var(--nebruma-surface1);
      border-radius: 8px;
      font-size: 0.78rem;
      overflow-x: auto;
      color: var(--nebruma-text);
    }
    .port-foot {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.8rem;
      padding-top: 6px;
      border-top: 1px solid var(--nebruma-surface1);
    }

    footer {
      padding: 36px 0 56px;
      border-top: 1px solid var(--nebruma-surface1);
      color: var(--nebruma-comment);
      font-size: 0.86rem;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 12px;
    }

    .toast {
      position: fixed;
      bottom: 24px;
      right: 24px;
      background: var(--nebruma-surface1);
      color: var(--nebruma-bright);
      border: 1px solid var(--nebruma-nebula);
      padding: 9px 14px;
      border-radius: 10px;
      font-size: 0.84rem;
      opacity: 0;
      transform: translateY(8px);
      pointer-events: none;
      transition: opacity 160ms ease, transform 160ms ease;
      z-index: 60;
    }
    .toast.show { opacity: 1; transform: translateY(0); }

    @media (max-width: 680px) {
      .nav-links { display: none; }
      .ansi-strip { grid-template-columns: repeat(4, 1fr); }
    }
  </style>
</head>
<body>
  <div class="nebula-bg" aria-hidden="true"></div>

  <header>
    <div class="wrap nav">
      <a class="brand" href="#">
        ${logoSvgInline.replace(/id="(title|desc)"/g, 'id="nav-$1"').replace('aria-labelledby="title desc"', 'aria-hidden="true"')}
        <span>Nebruma</span>
      </a>
      <nav class="nav-links" aria-label="Primary">
        <a href="#preview">Preview</a>
        <a href="#palette">Palette</a>
        <a href="#ports">Ports (${PORT_COUNT})</a>
        <a href="https://github.com/nebruma">GitHub</a>
      </nav>
      <div class="mode-switch" role="group" aria-label="Theme mode">
        <button type="button" data-set-mode="dark" aria-pressed="true">Dark</button>
        <button type="button" data-set-mode="light" aria-pressed="false">Light</button>
      </div>
    </div>
  </header>

  <main class="wrap">
    <div class="hero" id="preview">
      <div class="hero-emblem">
        ${logoSvgInline.replace(/id="(title|desc|rim|wall|shadow|glow|mist|side|side-clip|side-lit|high|high-clip|pillar-base)"/g, 'id="hero-$1"').replace(/url\(#([^)]+)\)/g, 'url(#hero-$1)').replace(/href="#([^"]+)"/g, 'href="#hero-$1"').replace('aria-labelledby="title desc"', 'aria-labelledby="hero-title hero-desc"')}
      </div>
      <h1>The theme of the Universe</h1>
      <p class="lead">
        <strong>Nebruma Dark</strong> pairs a deep violet-black void with electric turquoise control flow, sky-blue strings, gold numbers and nebula purple. <strong>Nebruma Light</strong> keeps every semantic role crisp on a pale mist base.
      </p>
      <div class="badges">
        <span class="badge"><span class="dot" style="background:var(--nebruma-mint)"></span>WCAG AA ≥ 4.5:1 (comments included)</span>
        <span class="badge"><span class="dot" style="background:var(--nebruma-comet)"></span>${PORT_COUNT} ports</span>
        <span class="badge"><span class="dot" style="background:var(--nebruma-nova)"></span>@nebruma/palette v${version}</span>
      </div>
      <div class="hero-actions">
        <a class="btn btn-primary" href="#ports">Browse all ${PORT_COUNT} ports</a>
        <a class="btn" href="#palette">Inspect palette &amp; contrast</a>
        <a class="btn" href="https://github.com/nebruma">github.com/nebruma</a>
      </div>

      <div class="editor-frame">
        <div class="editor-bar">
          <div class="traffic" aria-hidden="true">
            <span style="background:var(--nebruma-mars)"></span>
            <span style="background:var(--nebruma-nova)"></span>
            <span style="background:var(--nebruma-mint)"></span>
          </div>
          <div class="tabs" role="tablist" aria-label="Code language preview">
            <button type="button" role="tab" data-lang="ts" aria-selected="true">orbit.ts</button>
            <button type="button" role="tab" data-lang="rs" aria-selected="false">nebula.rs</button>
            <button type="button" role="tab" data-lang="py" aria-selected="false">contrast.py</button>
            <button type="button" role="tab" data-lang="diff" aria-selected="false">git diff</button>
          </div>
          <span class="mono" style="font-size:0.78rem;color:var(--nebruma-comment)" id="preview-flavour-label">Nebruma Dark</span>
        </div>
        <div class="editor-body mono" id="code-preview"></div>
        <div class="editor-status mono">
          <div><span class="mode-pill">NORMAL</span><span id="status-file">orbit.ts</span></div>
          <div>UTF-8 · LF · @nebruma/palette v${version}</div>
        </div>
      </div>
    </div>

    <section id="palette">
      <div class="section-head">
        <div>
          <h2>Palette &amp; contrast</h2>
          <p>Click any swatch to copy its hex value. Contrast ratios are measured against the active mode’s <code class="mono">base</code> background — every code role and comment passes WCAG AA (≥ 4.5:1).</p>
        </div>
      </div>

      <div class="swatch-group-label">Accents (12)</div>
      <div class="swatch-grid" id="accent-swatches"></div>

      <div class="swatch-group-label">Neutrals &amp; selection (13)</div>
      <div class="swatch-grid" id="neutral-swatches"></div>

      <div class="swatch-group-label">Terminal ANSI 16</div>
      <div class="ansi-strip" id="ansi-strip"></div>
    </section>

    <section id="ports">
      <div class="section-head">
        <div>
          <h2>Ports &amp; installation</h2>
          <p>Every port is generated from <code class="mono">@nebruma/palette</code> and committed ready to install.</p>
        </div>
      </div>

      <div class="port-controls">
        <div class="filter-pills" role="group" aria-label="Filter ports">
          <button type="button" data-cat="all" aria-pressed="true">All (${PORTS.length})</button>
          <button type="button" data-cat="editors" aria-pressed="false">Editors</button>
          <button type="button" data-cat="terminals" aria-pressed="false">Terminals</button>
          <button type="button" data-cat="tools" aria-pressed="false">Tools &amp; Web</button>
          <button type="button" data-cat="core" aria-pressed="false">Core &amp; Extras</button>
        </div>
        <input class="search-input" type="search" id="port-search" placeholder="Filter ports…" aria-label="Filter ports" />
      </div>

      <div class="ports-grid" id="ports-grid">
${PORTS.map((p) => `        <article class="port-card" data-cat="${p.category}" data-search="${esc((p.name + " " + p.id + " " + p.format + " " + p.summary).toLowerCase())}">
          <div class="port-head">
            <h3>${esc(p.name)}</h3>
            <span class="port-format mono">${esc(p.format)}</span>
          </div>
          <p>${esc(p.summary)}</p>
          <details>
            <summary>Install instructions</summary>
            <pre class="port-code mono"><code>${esc(p.install)}</code></pre>
          </details>
          <div class="port-foot">
            <span class="mono" style="color:var(--nebruma-overlay1)">nebruma/${esc(p.id)}</span>
            <a href="https://github.com/nebruma/${esc(p.id)}">Repository →</a>
          </div>
        </article>`).join("\n")}
      </div>
    </section>
  </main>

  <footer class="wrap">
    <div>Nebruma · Designed by <a href="https://github.com/dciccale">Denis Ciccale</a> · MIT Licence</div>
    <div>Generated from <a href="https://github.com/nebruma/palette">@nebruma/palette</a> v${version}</div>
  </footer>

  <div class="toast mono" id="toast" role="status" aria-live="polite"></div>

  <script>
    const PALETTE = ${JSON.stringify(palettePayload)};
    const NEUTRAL_KEYS = ${JSON.stringify(NEUTRAL_KEYS)};
    const ACCENT_KEYS = ${JSON.stringify(ACCENT_KEYS)};
    const ACCENT_NOTES = ${JSON.stringify(ACCENT_NOTES)};

    const SAMPLES = {
      ts: {
        file: "orbit.ts",
        lines: [
          '<span class="tk-cm">// Nebruma: italic declaration keywords, parameters and comments.</span>',
          '<span class="tk-flw">import</span> <span class="tk-pu">{</span> <span class="tk-ty">Spectrum</span><span class="tk-pu">,</span> <span class="tk-fn">measureContrast</span> <span class="tk-pu">}</span> <span class="tk-flw">from</span> <span class="tk-st">"@nebruma/palette"</span><span class="tk-pu">;</span>',
          '',
          '<span class="tk-kw">export interface</span> <span class="tk-ty">StarField</span> <span class="tk-pu">{</span>',
          '  <span class="tk-pr">name</span><span class="tk-pu">:</span> <span class="tk-ty">string</span><span class="tk-pu">;</span>',
          '  <span class="tk-pr">luminance</span><span class="tk-pu">:</span> <span class="tk-ty">number</span><span class="tk-pu">;</span>',
          '  <span class="tk-pr">accessible</span><span class="tk-pu">:</span> <span class="tk-ty">boolean</span><span class="tk-pu">;</span>',
          '<span class="tk-pu">}</span>',
          '',
          '<span class="tk-kw">export function</span> <span class="tk-fn">resolveFlavour</span><span class="tk-pu">(</span><span class="tk-pm">id</span><span class="tk-pu">:</span> <span class="tk-ty">string</span><span class="tk-pu">,</span> <span class="tk-pm">minRatio</span> <span class="tk-op">=</span> <span class="tk-nu">4.5</span><span class="tk-pu">):</span> <span class="tk-ty">StarField</span> <span class="tk-pu">{</span>',
          '  <span class="tk-kw">const</span> <span class="tk-va">ratio</span> <span class="tk-op">=</span> <span class="tk-fn">measureContrast</span><span class="tk-pu">(</span><span class="tk-pm">id</span><span class="tk-pu">,</span> <span class="tk-st">"#0d0c16"</span><span class="tk-pu">);</span>',
          '  <span class="tk-ctl">if</span> <span class="tk-pu">(</span><span class="tk-va">ratio</span> <span class="tk-op">&lt;</span> <span class="tk-pm">minRatio</span><span class="tk-pu">)</span> <span class="tk-exc">throw</span> <span class="tk-kw">new</span> <span class="tk-bi">Error</span><span class="tk-pu">(</span><span class="tk-st">\`Contrast too low: <span class="tk-es">\${ratio}</span>\`</span><span class="tk-pu">);</span>',
          '  <span class="tk-flw">return</span> <span class="tk-pu">{</span> <span class="tk-pr">name</span><span class="tk-pu">:</span> <span class="tk-sel"><span class="tk-st">"Nebruma"</span></span><span class="tk-pu">,</span> <span class="tk-pr">luminance</span><span class="tk-pu">:</span> <span class="tk-va">ratio</span><span class="tk-pu">,</span> <span class="tk-pr">accessible</span><span class="tk-pu">:</span> <span class="tk-nu">true</span> <span class="tk-pu">};</span>',
          '<span class="tk-pu">}</span>',
        ],
        active: 11,
      },
      rs: {
        file: "nebula.rs",
        lines: [
          '<span class="tk-cm">/// Violet-black void with turquoise control flow and sky-blue strings.</span>',
          '<span class="tk-mt">#[derive(Debug, Clone)]</span>',
          '<span class="tk-kw">pub struct</span> <span class="tk-ty">Arch</span> <span class="tk-pu">{</span> <span class="tk-pr">height</span><span class="tk-pu">:</span> <span class="tk-ty">u32</span><span class="tk-pu">,</span> <span class="tk-pr">label</span><span class="tk-pu">:</span> <span class="tk-ty">&amp;&#39;static str</span> <span class="tk-pu">}</span>',
          '',
          '<span class="tk-kw">pub fn</span> <span class="tk-fn">glow_intensity</span><span class="tk-pu">(</span><span class="tk-pm">arch</span><span class="tk-pu">:</span> <span class="tk-op">&amp;</span><span class="tk-ty">Arch</span><span class="tk-pu">)</span> <span class="tk-op">-&gt;</span> <span class="tk-ty">f64</span> <span class="tk-pu">{</span>',
          '    <span class="tk-ctl">match</span> <span class="tk-pm">arch</span><span class="tk-pu">.</span><span class="tk-pr">height</span> <span class="tk-pu">{</span>',
          '        <span class="tk-nu">0</span> <span class="tk-op">=&gt;</span> <span class="tk-nu">0.0</span><span class="tk-pu">,</span>',
          '        <span class="tk-va">h</span> <span class="tk-ctl">if</span> <span class="tk-va">h</span> <span class="tk-op">&gt;</span> <span class="tk-nu">200</span> <span class="tk-op">=&gt;</span> <span class="tk-pu">(</span><span class="tk-va">h</span> <span class="tk-kw">as</span> <span class="tk-ty">f64</span><span class="tk-pu">)</span> <span class="tk-op">*</span> <span class="tk-nu">1.618</span><span class="tk-pu">,</span>',
          '        <span class="tk-va">h</span> <span class="tk-op">=&gt;</span> <span class="tk-pu">(</span><span class="tk-va">h</span> <span class="tk-kw">as</span> <span class="tk-ty">f64</span><span class="tk-pu">)</span> <span class="tk-op">*</span> <span class="tk-nu">0.85</span><span class="tk-pu">,</span>',
          '    <span class="tk-pu">}</span>',
          '<span class="tk-pu">}</span>',
        ],
        active: 8,
      },
      py: {
        file: "contrast.py",
        lines: [
          '<span class="tk-flw">from</span> <span class="tk-va">dataclasses</span> <span class="tk-flw">import</span> <span class="tk-ty">dataclass</span>',
          '',
          '<span class="tk-mt">@dataclass</span>',
          '<span class="tk-kw">class</span> <span class="tk-ty">Gate</span><span class="tk-pu">:</span>',
          '    <span class="tk-pr">role</span><span class="tk-pu">:</span> <span class="tk-bi">str</span>',
          '    <span class="tk-pr">minimum</span><span class="tk-pu">:</span> <span class="tk-bi">float</span> <span class="tk-op">=</span> <span class="tk-nu">4.5</span>',
          '',
          '<span class="tk-kw">def</span> <span class="tk-fn">verify_palette</span><span class="tk-pu">(</span><span class="tk-pm">gates</span><span class="tk-pu">:</span> <span class="tk-bi">list</span><span class="tk-pu">[</span><span class="tk-ty">Gate</span><span class="tk-pu">])</span> <span class="tk-op">-&gt;</span> <span class="tk-bi">bool</span><span class="tk-pu">:</span>',
          '    <span class="tk-cm"># Mint is reserved for diffs and success states — never syntax.</span>',
          '    <span class="tk-ctl">for</span> <span class="tk-va">gate</span> <span class="tk-ctl">in</span> <span class="tk-pm">gates</span><span class="tk-pu">:</span>',
          '        <span class="tk-bi">print</span><span class="tk-pu">(</span><span class="tk-st">f"Checking <span class="tk-es">{gate.role}</span> &gt;= <span class="tk-es">{gate.minimum}</span>"</span><span class="tk-pu">)</span>',
          '    <span class="tk-flw">return</span> <span class="tk-nu">True</span>',
        ],
        active: 10,
      },
      diff: {
        file: "palette.json (git diff)",
        lines: [
          '<span class="tk-cm">diff --git a/palette.json b/palette.json</span>',
          '<span class="tk-mt">@@ -18,6 +18,6 @@</span>',
          '   <span class="tk-pr">"base"</span><span class="tk-pu">:</span> <span class="tk-st">"#0d0c16"</span><span class="tk-pu">,</span>',
          '<span class="tk-del">-  "comment": "#9c9c9c",</span>',
          '<span class="tk-add">+  "comment": "#857fa2",  // tinted violet neutral, 5.1:1 AA</span>',
          '<span class="tk-del">-  "comet": "#99ffce",</span>',
          '<span class="tk-add">+  "comet": "#22e6f2",    // electric turquoise control flow</span>',
          '   <span class="tk-pr">"sky"</span><span class="tk-pu">:</span> <span class="tk-st">"#74c7ff"</span><span class="tk-pu">,</span>',
          '   <span class="tk-pr">"nova"</span><span class="tk-pu">:</span> <span class="tk-st">"#ffc263"</span>',
        ],
        active: 5,
      },
    };

    let currentMode = document.documentElement.getAttribute("data-nebruma") || "dark";
    let currentLang = "ts";

    function showToast(msg) {
      const t = document.getElementById("toast");
      t.textContent = msg;
      t.classList.add("show");
      clearTimeout(t._timer);
      t._timer = setTimeout(() => t.classList.remove("show"), 1600);
    }

    function copyHex(hex, label) {
      if (navigator.clipboard) navigator.clipboard.writeText(hex).catch(() => {});
      showToast(\`Copied \${label}: \${hex}\`);
    }

    function renderCode() {
      const s = SAMPLES[currentLang];
      const host = document.getElementById("code-preview");
      document.getElementById("status-file").textContent = s.file;
      host.innerHTML = s.lines.map((line, i) => {
        const n = i + 1;
        return \`<div class="code-line\${n === s.active ? " active" : ""}"><span class="ln">\${n}</span><span class="src">\${line || " "}</span></div>\`;
      }).join("");
    }

    function renderSwatches() {
      const f = PALETTE[currentMode];
      document.getElementById("preview-flavour-label").textContent = "Nebruma " + f.name;

      const card = (key, note) => {
        const hex = f.colors[key];
        const ratio = f.contrasts[key];
        const aa = ratio >= 4.5;
        return \`<button type="button" class="swatch" data-copy="\${hex}" data-label="\${key}">
          <span class="swatch-chip" style="background:\${hex}"></span>
          <span class="swatch-top"><span class="swatch-name">\${key}</span><span class="swatch-hex mono">\${hex}</span></span>
          <span class="swatch-meta"><span>\${note || "Neutral"}</span><span class="ratio-pill mono\${aa ? " aa" : ""}">\${ratio}:1</span></span>
        </button>\`;
      };

      document.getElementById("accent-swatches").innerHTML = ACCENT_KEYS.map((k) => card(k, ACCENT_NOTES[k])).join("");
      document.getElementById("neutral-swatches").innerHTML = NEUTRAL_KEYS.map((k) => card(k, k === "sel" ? "Selection" : k === "comment" ? "Comments (AA)" : "Neutral")).join("");

      const ansiHost = document.getElementById("ansi-strip");
      ansiHost.innerHTML = f.ansi.map((hex, i) => {
        const textCol = currentMode === "dark"
          ? ((i === 0 || i === 8) ? f.colors.text : f.colors.crust)
          : ((i === 7 || i === 15) ? f.colors.text : f.colors.base);
        return \`<button type="button" class="ansi-cell mono" style="background:\${hex};color:\${textCol}" data-copy="\${hex}" data-label="ANSI \${i}" title="ANSI \${i}: \${hex}">\${i}</button>\`;
      }).join("");

      document.querySelectorAll("[data-copy]").forEach((el) => {
        el.addEventListener("click", () => copyHex(el.dataset.copy, el.dataset.label));
      });
    }

    function setMode(mode) {
      currentMode = mode;
      document.documentElement.setAttribute("data-nebruma", mode);
      try { localStorage.setItem("nebruma-mode", mode); } catch (_) {}
      document.querySelectorAll("[data-set-mode]").forEach((b) => {
        b.setAttribute("aria-pressed", String(b.dataset.setMode === mode));
      });
      renderSwatches();
    }

    document.querySelectorAll("[data-set-mode]").forEach((b) => {
      b.addEventListener("click", () => setMode(b.dataset.setMode));
    });

    document.querySelectorAll("[data-lang]").forEach((b) => {
      b.addEventListener("click", () => {
        currentLang = b.dataset.lang;
        document.querySelectorAll("[data-lang]").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
        renderCode();
      });
    });

    // Port filtering
    let activeCat = "all";
    function filterPorts() {
      const q = document.getElementById("port-search").value.trim().toLowerCase();
      document.querySelectorAll(".port-card").forEach((card) => {
        const okCat = activeCat === "all" || card.dataset.cat === activeCat;
        const okQ = !q || card.dataset.search.includes(q);
        card.style.display = okCat && okQ ? "" : "none";
      });
    }
    // Only the filter buttons: port cards also carry data-cat (their category).
    const catButtons = document.querySelectorAll(".filter-pills [data-cat]");
    catButtons.forEach((b) => {
      b.addEventListener("click", () => {
        activeCat = b.dataset.cat;
        catButtons.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        filterPorts();
      });
    });
    document.getElementById("port-search").addEventListener("input", filterPorts);

    setMode(currentMode);
    renderCode();
  </script>
</body>
</html>
`;

writeFileSync(join(dist, "index.html"), html);
console.log(`nebruma.com: built dist/ (${PORT_COUNT} ports, og.png, palette v${version})`);
