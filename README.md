# Tommy's table

A 3D portfolio demo for a chef who cooks Nigerian and international food.

See it at https://hartplug.github.io/tommy-culinary/

- `site/` is the whole website. It has no build step: change a file and refresh.
- `site/index.html` holds the words, `site/dishes.js` the 3D food, and `site/main.js` the camera and the booking message.

To open it on your own computer:

```bash
python3 -m http.server 5195 --directory site
```

This is a demo. The dishes, services and wording are samples. The 3D library is three.js, used under the MIT License.

To put a change online, commit it and then run:

```bash
git push origin main && git subtree push --prefix site origin gh-pages
```
