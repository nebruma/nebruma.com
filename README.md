<p align="center">
  <img src="assets/logo.svg" width="96" alt="Nebruma logo" />
</p>

<h1 align="center">nebruma.com</h1>

Website for the **Nebruma** colour scheme — live Dark and Light previews, interactive palette and WCAG contrast explorer, and installation guides for every port.

## Develop

`dist/` is generated straight from [`@nebruma/palette`](https://github.com/nebruma/palette) with zero runtime framework dependencies, ready to publish on GitHub Pages.

```sh
npm install
npm run build   # regenerate dist/ (HTML, CSS, assets, og.png, CNAME)
npm test        # verify output and assets
```

Preview locally:

```sh
npx serve dist
```

## Licence

MIT
