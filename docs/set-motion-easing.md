# set motion easing

Choose how a door, secret wall or lift moves:

* **linear**: a steady speed (the default)
* **smooth**: speeds up, then slows down to stop
* **speed up**: starts slowly and arrives fast
* **slow down**: starts fast and eases into place
* **bounce**: arrives, then bounces twice before settling

Each move is shaped on its own. A door that turns back half way doesn't jump.
The new easing applies from the next move. For a secret wall, use this block right after **push wall**.

```sig
Render.setMotionEasing(tiles.getTileLocation(13, 8), 0, Render.Easing.Smooth)
```

## Example

```blocks
let lift = tiles.getTileLocation(13, 8)
Render.makeLift(lift, 0, 0, 16, 2)
Render.setMotionEasing(lift, 0, Render.Easing.Smooth)
```
