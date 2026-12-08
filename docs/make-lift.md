# make lift

Make the floor tile at a location into a lift. Its floor moves between two heights, in pixels above the storey's floor (one storey is 16 pixels). Lifts start down. Move them with **move lift**.

To ride up to the storey above, put a hole tile directly above the lift. Sprites standing on a lift ride along with it.

```sig
Render.makeLift(tiles.getTileLocation(13, 7), 0, 0, 16, 2)
```
