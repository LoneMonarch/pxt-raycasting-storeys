# set tile floor height

Raise the floor of every tile that looks like this one, in pixels (0 to 16).

* **Stairs:** a row of tiles with floor heights 4, 8 and 12. The next tile after the top step is a floor on the storey above (height 16). Each step must be a different tile image.
* **Low blocks:** a height above the max step height (6 by default) makes a crate or railing you can see over but can't walk onto.

```sig
Render.setTileFloorHeight(assets.tile`step1`, 4)
```
