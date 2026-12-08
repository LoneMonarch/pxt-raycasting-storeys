# set floor thickness

Set how thick the floors of upper storeys are, in pixels. The slab hangs down from the floor line into the storey below, so floor heights and stairs don't change, but ceilings and balcony edges get weight. The default is 3. Use 0 for the old paper-thin floors.

The player needs 12 pixels of headroom (eye height 10 + 2). With the normal storey height of 16, keep the thickness at 4 or less above places the player walks.

```sig
Render.setFloorThickness(3)
```
