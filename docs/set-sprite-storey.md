# put sprite on storey

Put a sprite on a storey, standing on the floor there. New sprites start at the same height as "myself", so use this for enemies and items that start on other storeys. If the tile there is a hole, the sprite drops to the floor below.

```sig
Render.setSpriteStorey(mySprite, 1)
```
