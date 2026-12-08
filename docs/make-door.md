# make door

Turn the wall tile at a location into a door. Doors start closed. Open and close them with **set door open**.

Styles:
- **slide sideways:** a thin panel in the middle of the doorway that slides into the wall, as in classic 3D shooters. The walls either side show the door frame texture (see **set door frame texture**).
- **rise into ceiling:** the whole wall moves up, like a portcullis.
- **sink into floor:** the whole wall moves down into the floor.

The door uses the wall tile's own image. The floor under it is copied from a floor tile next to it.

A sliding door lets you through once it is 80% open. A door that is closing waits if a sprite is standing in the doorway.

```sig
Render.makeDoor(tiles.getTileLocation(10, 5), 0, Render.DoorStyle.Slide, 0.6)
```
