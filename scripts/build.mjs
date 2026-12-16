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
for (const file of ["logo.svg", "apple-touch-icon.png", "favicon-32.png", "universe.webp", "universe-light.webp"]) {
  copyFileSync(join(root, "assets", file), join(dist, file));
}
const font = "@fontsource-variable/space-grotesk";
copyFileSync(require.resolve(font + "/files/space-grotesk-latin-wght-normal.woff2"), join(dist, "space-grotesk.woff2"));
copyFileSync(require.resolve(font + "/LICENSE"), join(dist, "space-grotesk-LICENSE.txt"));
copyFileSync(join(root, "assets", "logo.svg"), join(dist, "favicon.svg"));
writeFileSync(join(dist, "CNAME"), "nebruma.com\n");
writeFileSync(join(dist, ".nojekyll"), "");

// Resolve generated palette.css via @nebruma/palette (works locally and in standalone CI)
const paletteCssPath = require.resolve("@nebruma/palette/palette.css");
copyFileSync(paletteCssPath, join(dist, "palette.css"));
const paletteCssInline = readFileSync(paletteCssPath, "utf8");
const siteCss = readFileSync(join(root, "assets", "site.css"), "utf8");
const motionScript = readFileSync(join(root, "assets", "motion.js"), "utf8");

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
  <meta name="description" content="One space-inspired colour palette with Dark and Light modes across ${PORT_COUNT} editors, terminals and developer tools. Every syntax colour passes WCAG AA." />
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
        var mode = saved === "light" || saved === "dark" ? saved :
          (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
        document.documentElement.setAttribute("data-nebruma", mode);
      } catch (_) {}
    })();
  </script>
  <style>
${siteCss}
  </style>
</head>
<body>
  <div class="sky" aria-hidden="true">
    <div class="vista"></div>
  </div>
  <canvas id="stars" aria-hidden="true"></canvas>

  <header>
    <div class="wrap nav">
      <a class="brand" href="#">
        <img src="logo.svg" width="36" height="38" alt="" />
        Nebruma
      </a>
      <nav class="nav-links" aria-label="Primary">
        <a href="#preview">Preview</a>
        <a href="#palette">Palette</a>
        <a href="#ports">Ports</a>
        <a href="https://github.com/nebruma" class="github">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" d="M12 .7a11.6 11.6 0 0 0-3.66 22.61c.58.1.79-.25.79-.56v-2.16c-3.23.7-3.91-1.37-3.91-1.37-.52-1.34-1.29-1.7-1.29-1.7-1.06-.72.08-.71.08-.71 1.17.08 1.79 1.2 1.79 1.2 1.04 1.78 2.73 1.26 3.4.96.1-.75.4-1.26.74-1.55-2.58-.29-5.3-1.29-5.3-5.74 0-1.27.46-2.3 1.2-3.11-.12-.29-.52-1.47.12-3.07 0 0 .98-.31 3.2 1.19a11 11 0 0 1 5.82 0C17.2 5.19 18.18 5.5 18.18 5.5c.64 1.6.24 2.78.12 3.07.74.81 1.2 1.84 1.2 3.11 0 4.46-2.72 5.44-5.31 5.73.42.36.79 1.07.79 2.16v3.18c0 .31.21.67.8.56A11.6 11.6 0 0 0 12 .7Z"/></svg>
          GitHub
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18 18 6M6 6h12v12"/></svg>
        </a>
      </nav>
      <div class="settings">
        <div class="mode-switch" role="group" aria-label="Theme mode">
          <button type="button" data-set-mode="dark" aria-pressed="true" aria-label="Dark">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10Z"/></svg><span>Dark</span>
          </button>
          <button type="button" data-set-mode="light" aria-pressed="false" aria-label="Light">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41m0-14.14-1.41 1.41M6.34 17.66l-1.41 1.41"/></svg><span>Light</span>
          </button>
        </div>
        <button id="motion" type="button" aria-label="Pause animations" title="Pause animations">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path class="pause" d="M8 5v14m8-14v14"/><path class="play" d="M7 5v14l11-7Z"/></svg>
        </button>
      </div>
    </div>
  </header>

  <main class="wrap">
    <div class="hero">
      <h1>The theme of the
        <span class="universe">
          <svg class="orbit" viewBox="0 0 620 156" aria-hidden="true">
            <defs>
              <linearGradient id="trail">
                <stop stop-color="var(--nebruma-sky)"/><stop offset=".34" stop-color="var(--nebruma-lavender)" stop-opacity=".2"/>
                <stop offset=".7" stop-color="var(--nebruma-plasma)" stop-opacity=".12"/><stop offset="1" stop-color="var(--nebruma-pink)"/>
              </linearGradient>
            </defs>
            <ellipse cx="310" cy="78" rx="310" ry="45" transform="rotate(-10 310 78)" stroke="url(#trail)" stroke-width="1"/>
            <path class="glint" d="M44 86q1 14 13 15-12 1-13 15-1-14-13-15 12-1 13-15Z"/>
            <path class="glint" d="M578 -10q2 19 17 20-15 2-17 20-2-18-17-20 15-1 17-20Z"/>
          </svg>
          <span>Universe</span>
        </span>
      </h1>
      <p class="lead">A space-inspired colour scheme for your editor, terminal and developer tools. Available in Dark and Light.</p>
      <div class="hero-actions">
        <a class="btn btn-primary" href="#ports">
          Browse ${PORT_COUNT} ports
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16m-7-7 7 7 7-7"/></svg>
        </a>
        <a class="btn" href="#palette">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c2.6 0 3-1.9 1.9-3.4-.9-1.4 0-3.1 1.7-3.1H18c2 0 3-1.5 3-3.4C21 6.7 16.9 3 12 3Z"/><path stroke-width="2.8" d="M7.4 14h0m.7-4.9h0m4.2-1.9h0m4.1 2.2h0"/></svg>
          Explore palette
        </a>
      </div>

      <div class="editor-frame" id="preview">
        <div class="editor-bar">
          <div class="traffic" aria-hidden="true">
            <span style="background:var(--nebruma-mars)"></span>
            <span style="background:var(--nebruma-nova)"></span>
            <span style="background:var(--nebruma-mint)"></span>
          </div>
          <div class="tabs mono" role="tablist" aria-label="Code language preview">
            <button type="button" role="tab" data-lang="ts" aria-selected="true"><span class="ts-icon" aria-hidden="true">TS</span>orbit.ts</button>
            <button type="button" role="tab" data-lang="rs" aria-selected="false"><svg viewBox="0 0 24 24" aria-hidden="true" class="rs-icon"><circle cx="12" cy="12" r="9" stroke-width="2.5"/><circle cx="12" cy="12" r="11" stroke-dasharray="2 2"/><path d="M9 17V7h4a3 3 0 1 1 0 6H9m4 0 3 4"/></svg>nebula.rs</button>
            <button type="button" role="tab" data-lang="py" aria-selected="false"><svg viewBox="0 0 24 24" aria-hidden="true" class="py-icon"><path fill="var(--nebruma-sky)" d="M12 1C6 1 6 3 6 6h6v1H4c-4 0-5 10 0 10h1v-2a4 4 0 0 1 4-4h6a3 3 0 0 0 3-3V4c0-2-2-3-6-3ZM9 3a1 1 0 1 1 0 2 1 1 0 1 1 0-2Z"/><path fill="var(--nebruma-sun)" d="M12 23c6 0 6-2 6-5h-6v-1h8c4 0 5-10 0-10h-1v2a4 4 0 0 1-4 4H9a3 3 0 0 0-3 3v4c0 2 2 3 6 3Zm3-2a1 1 0 1 1 0-2 1 1 0 1 1 0 2Z"/></svg>contrast.py</button>
            <button type="button" role="tab" data-lang="diff" aria-selected="false"><svg viewBox="0 0 24 24" aria-hidden="true" class="diff-icon"><path d="M6 4v10M2 9h8m3 7h9"/></svg>git diff</button>
          </div>
          <span id="preview-flavour-label" class="mono">Nebruma Dark</span>
        </div>
        <div class="editor-content">
          <div class="editor-body mono" id="code-preview" role="tabpanel" tabindex="0"></div>
          <div class="solar-system" aria-hidden="true">
            <div class="sun"></div>
            <div class="planet"></div>
            <div class="planet"></div>
            <div class="planet"></div>
          </div>
        </div>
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
            <span class="mono">nebruma/${esc(p.id)}</span>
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
          '<span class="tk-cm">// Three planets, one star</span>',
          '<span class="tk-kw">const</span> <span class="tk-va">planets</span> <span class="tk-op">=</span> <span class="tk-pu">[</span>',
          '  <span class="tk-pu">{</span> <span class="tk-pr">radius</span><span class="tk-pu">:</span> <span class="tk-nu">50</span><span class="tk-pu">,</span> <span class="tk-pr">colour</span><span class="tk-pu">:</span> <span class="tk-st">"sky"</span> <span class="tk-pu">},</span>',
          '  <span class="tk-pu">{</span> <span class="tk-pr">radius</span><span class="tk-pu">:</span> <span class="tk-nu">80</span><span class="tk-pu">,</span> <span class="tk-pr">colour</span><span class="tk-pu">:</span> <span class="tk-st">"plasma"</span> <span class="tk-pu">},</span>',
          '  <span class="tk-pu">{</span> <span class="tk-pr">radius</span><span class="tk-pu">:</span> <span class="tk-nu">114</span><span class="tk-pu">,</span> <span class="tk-pr">colour</span><span class="tk-pu">:</span> <span class="tk-st">"comet"</span> <span class="tk-pu">},</span>',
          '<span class="tk-pu">];</span>',
          '',
          '<span class="tk-kw">function</span> <span class="tk-fn">orbit</span><span class="tk-pu">(</span><span class="tk-pm">r</span><span class="tk-pu">:</span> <span class="tk-ty">number</span><span class="tk-pu">,</span> <span class="tk-pm">t</span><span class="tk-pu">:</span> <span class="tk-ty">number</span><span class="tk-pu">) {</span>',
          '  <span class="tk-flw">return</span> <span class="tk-pu">{</span>',
          '    <span class="tk-pr">x</span><span class="tk-pu">:</span> <span class="tk-va">r</span> <span class="tk-op">*</span> <span class="tk-bi">Math</span><span class="tk-pu">.</span><span class="tk-fn">cos</span><span class="tk-pu">(</span><span class="tk-pm">t</span><span class="tk-pu">),</span>',
          '    <span class="tk-pr">y</span><span class="tk-pu">:</span> <span class="tk-va">r</span> <span class="tk-op">*</span> <span class="tk-bi">Math</span><span class="tk-pu">.</span><span class="tk-fn">sin</span><span class="tk-pu">(</span><span class="tk-pm">t</span><span class="tk-pu">),</span>',
          '  <span class="tk-pu">};</span>',
          '<span class="tk-pu">}</span>',
        ],
        active: 8,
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
      document.querySelector(".solar-system").hidden = currentLang !== "ts";
      host.setAttribute("aria-label", s.file);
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
        return \`<button type="button" class="swatch" style="--ink:\${hex}" data-copy="\${hex}" data-label="\${key}">
          <span class="swatch-chip"></span>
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

    const tabs = [...document.querySelectorAll("[data-lang]")];
    tabs.forEach((b, index) => {
      b.tabIndex = index === 0 ? 0 : -1;
      b.setAttribute("aria-controls", "code-preview");
      b.addEventListener("click", () => {
        currentLang = b.dataset.lang;
        tabs.forEach((x) => {
          x.setAttribute("aria-selected", String(x === b));
          x.tabIndex = x === b ? 0 : -1;
        });
        renderCode();
      });
      b.addEventListener("keydown", (event) => {
        const target = {
          ArrowRight: tabs[(index + 1) % tabs.length],
          ArrowLeft: tabs[(index + tabs.length - 1) % tabs.length],
          Home: tabs[0],
          End: tabs[tabs.length - 1],
        }[event.key];
        if (!target) return;
        event.preventDefault();
        target.focus();
        target.click();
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
  <script>
${motionScript}
  </script>
</body>
</html>
`;

writeFileSync(join(dist, "index.html"), html);
console.log(`nebruma.com: built dist/ (${PORT_COUNT} ports, og.png, palette v${version})`);
