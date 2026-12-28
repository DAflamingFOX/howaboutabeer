# The Pub

> [!WARNING]
> This is complete slop, just a little placeholder site for [howabouta.beer](https://howabouta.beer)!

A tiny point-and-click pub floating in a dithered void. Pull the lamp chain, tune the radio, pour a pint, or try the service bell. Clues and ambient sound are off by default. The scene respects your reduced-motion setting.

Built with HTML, CSS, JavaScript, Canvas, and Web Audio. No dependencies, backend, or build step.

## Run locally

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open [localhost:4173](http://127.0.0.1:4173/) in a browser. Serve the files over HTTP rather than opening `index.html` directly so the JavaScript modules load.

## Deploy

Serve this directory as a static site, with `index.html` at the root. On Vercel, run `npx vercel@latest --prod` from this directory. If prompted, choose **Other**, leave the build command blank, and use `.` as the output directory. Check the generated URL before [connecting a custom domain](https://vercel.com/docs/domains/working-with-domains/add-a-domain).

## License

[MIT](LICENSE).
