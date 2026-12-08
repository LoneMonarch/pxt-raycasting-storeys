# push wall

Slide the wall tile at a location along the floor, like a secret wall. It moves up to the given number of tiles and stops early at another wall or the map edge. Where it stops it becomes an ordinary wall tile again, and the tile it left becomes floor.

It returns false if the wall can't move at all. A wall waits if a sprite is in its way.

```sig
Render.pushWall(tiles.getTileLocation(7, 2), 0, Render.WallDirection.East, 2, 0.5)
```
