# can push wall

Check whether the wall tile at a location could slide at least one tile in a direction right now. It is false if the tile isn't a wall, is already moving, or the next tile that way isn't free floor.

```sig
Render.canPushWall(tiles.getTileLocation(7, 2), 0, Render.WallDirection.East)
```

