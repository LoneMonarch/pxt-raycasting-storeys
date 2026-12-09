# ease

Shape a progress value from 0 to 1 with an easing curve. The answer is 0 when progress is 0 and 1 when progress is 1, but in between it follows the curve, so you can animate your own things (a sprite's height, a camera turn, a fade) the same way doors and lifts move.

Progress below 0 counts as 0, and above 1 counts as 1.

```sig
Render.ease(0.5, Render.Easing.Smooth)
```
