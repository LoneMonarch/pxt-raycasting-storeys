# set storey to tilemap

Use a tilemap as one storey (floor level) of the 3D world. Storey 0 is the normal scene tilemap; storey 1 sits one wall-height (16 pixels) above it, storey 2 above that, and so on.

* Every storey must be the same size as storey 0.
* Wall tiles are full-height walls on that storey.
* Other tiles are floors. Use **set tile as hole** for tiles that should leave the storey open, for example above a staircase or an atrium.

```sig
Render.setStoreyTilemap(1, tilemap`level2`)
```
