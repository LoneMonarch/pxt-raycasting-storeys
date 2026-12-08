# on storey set tile

Change a tile on any storey while the game runs (for example opening a door or a trapdoor) and update the 3D world. Pass wall to also change whether it is a wall.

```sig
Render.setStoreyTileAt(1, tiles.getTileLocation(3, 4), assets.tile`door`, false)
```
