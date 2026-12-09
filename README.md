# Raycasting Storeys: multi-level 3D for MakeCode Arcade

A fork of [The-Code-Zone/Raycasting-pxt-extension](https://github.com/The-Code-Zone/Raycasting-pxt-extension), which is itself AqeeAqee's [pxt-raycasting](https://github.com/AqeeAqee/pxt-raycasting) with neintoes' ceilings and MrFranko's floors. This fork adds **stacked tilemaps (storeys)**: stairs, balconies, holes, atriums and rooftops, like GoldenEye-era shooters, instead of one flat level.

![Facility test game screenshots](docs/facility-screenshots.png)

## Use as an extension
In MakeCode Arcade, open **Extensions** and paste `https://github.com/LoneMonarch/pxt-raycasting-storeys`. To open the test game, use **Import → Import URL** with the same link.

## Test game
The included `main.ts` is a test game called *Facility*. It has three storeys: a ground floor with an atrium, a first floor with a balcony, and a roof under the open sky. There are guards on every floor. Up/Down walk, Left/Right turn, A shoots, B jumps. Your goal is the briefcase on the roof.

## How it works
- **Storey 0** is your normal scene tilemap. Add more with **set storey 1 to [tilemap]**, **set storey 2 to [tilemap]** and so on. Each storey is one wall-height (16 px) above the last, and every storey must be the same size.
- On each storey:
  - **Wall tiles** are full-height walls.
  - **Floor tiles** are floors.
  - **Hole tiles** (set with **set tile as hole**) have no floor, so you can see and fall through them.
- **Stairs:** give 3 different tiles floor heights of 4, 8 and 12 with **set tile floor height**, and put them in a row. Put holes on the storey above them. The step after the top stair is a floor tile on the next storey.
- **Low blocks** (crates, railings, parapets): give a tile a floor height above the max step height (6). You can see over it but you can't walk onto it.
- **Ceilings:** a floor tile's underside is the ceiling of the room below it. Choose its image with **set tile underside**.
- **Thick floors:** upper-storey floors are solid slabs (3 px by default) that hang down into the storey below, so balcony edges and atrium openings show a real slab edge. Set the thickness with **set floor thickness** or per tile with **set tile floor thickness**, and the edge image with **set tile edge**. Undersides and edges are drawn darker (**set underside shading colours** changes or turns this off).
- **Doors, secret walls and lifts** (3D Render → Doors and lifts): turn a wall tile into a door that slides sideways, rises or sinks; slide a wall along the floor like a secret passage; or make a floor tile a lift that carries sprites up to the next storey.
- The **set ceiling as [tilemap]** block from the original extension still works. It puts a roof over the top storey; without it you see the sky (the scene background).

## New blocks (3D Render → Storeys)
| Block | JavaScript |
|---|---|
| set storey `n` to `tilemap` | `Render.setStoreyTilemap(1, tilemap\`level2\`)` |
| set tile `t` floor height to `h` | `Render.setTileFloorHeight(assets.tile\`step1\`, 4)` |
| set tile `t` as hole | `Render.setTileHole(assets.tile\`hole\`)` |
| set tile `t` underside to `img` | `Render.setTileUnderside(assets.tile\`carpet\`, assets.tile\`ceiling\`)` |
| set floor thickness to `n` | `Render.setFloorThickness(3)` |
| set tile `t` floor thickness to `n` | `Render.setTileThickness(assets.tile\`catwalk\`, 1)` |
| set tile `t` edge to `img` | `Render.setTileEdge(assets.tile\`carpet\`, assets.tile\`concrete\`)` |
| put `sprite` on storey `n` | `Render.setSpriteStorey(guard, 1)` |
| storey of `sprite` | `Render.getSpriteStorey(mySprite)` |
| floor height under `sprite` | `Render.getSpriteFloorZ(mySprite)` |
| on `sprite` moved to storey `storey` | `Render.onStoreyChanged((sprite, storey) => {})` |
| on storey `n` set `location` to `tile` (wall) | `Render.setStoreyTileAt(1, loc, tile, true)` |
| refresh storeys | `Render.refreshStoreys()` |
| set fast mode | `Render.setFastMode(true)` |
| set side shading colours | `Render.setSideShade([...16 colours])` |
| set underside shading colours | `Render.setUndersideShade([...16 colours])` |
| make door at `loc` on storey `n` (style, seconds) | `Render.makeDoor(loc, 0, Render.DoorStyle.Slide, 0.6)` |
| set door at `loc` on storey `n` open `on` | `Render.setDoorOpen(loc, 0, true)` |
| door at `loc` on storey `n` is open | `Render.isDoorOpen(loc, 0)` |
| set door frame texture `img` | `Render.setDoorFrame(assets.tile\`frame\`)` |
| push wall at `loc` on storey `n` `direction` by `tiles` | `Render.pushWall(loc, 0, Render.WallDirection.East, 2)` |
| can push wall at `loc` on storey `n` `direction` | `Render.canPushWall(loc, 0, Render.WallDirection.East)` |
| make lift at `loc` on storey `n` from height `a` to `b` | `Render.makeLift(loc, 0, 0, 16, 2)` |
| move lift at `loc` on storey `n` up/down | `Render.moveLift(loc, 0, Render.LiftPosition.Up)` |
| lift at `loc` on storey `n` is up | `Render.isLiftUp(loc, 0)` |
| set motion of door or lift at `loc` on storey `n` to `easing` | `Render.setMotionEasing(loc, 0, Render.Easing.Smooth)` |
| ease `progress` with `easing` | `Render.ease(0.5, Render.Easing.Bounce)` |
| set/get attribute: pitch, eye height, max step height | `Render.setAttribute(Render.attribute.pitch, 20)` |

## How sprites and collision behave
- Every sprite has a floor height. Sprites walk up steps up to the max step height, fall off ledges and drop through holes.
- New sprites start at the same height as "myself". Use **put sprite on storey** for sprites that start on other floors.
- Walls are handled by the extension per storey, not by Arcade's tilemap walls. The extension turns on `GhostThroughWalls` for every sprite it manages, and handles `BounceOnWall` and `DestroyOnWall` itself, so `on hit wall` events don't fire.
- Overlap events still happen in 2D, so a sprite upstairs "overlaps" one directly below it. Check **is sprites overlapping in Z** inside overlap events, as the test game does.
- Projectiles made with `createProjectileFromSprite` auto-destroy when they leave the 2D camera area, about 5 tiles away. Use `sprites.create` + `setVelocity` + `lifespan` instead, as the test game does.

## Performance
Measured in a headless Chrome simulator on a 2-core cloud machine; a normal PC will probably be faster.
- Full resolution takes about 45–60 ms per frame in open multi-storey views.
- **Fast mode** (half horizontal resolution) takes about 25–30 ms per frame.
- The original single-storey extension takes about 10 ms, but it has no ceilings or storeys.
- Turn on fast mode for handhelds. Smaller maps and fewer open views across many cells also help.
- `Render.raycastingRender.renderMs` shows how long the last frame took to draw.

## Changes in 0.6.2
- Easing: **set motion of door or lift** makes doors, secret walls and lifts move smoothly, speed up, slow down or bounce instead of at a steady speed. Turning back half way doesn't jump.
- **ease** shapes any 0 to 1 value with the same curves, for your own animations.
- The Facility test game's lift moves smoothly, the vault door bounces as it closes and opens, and the secret wall slows into place.

## Changes in 0.6.1
- **push wall** is now a normal step block you can snap into a sequence (it was a true/false value, so it only fitted inside an "if"). The new **can push wall** block checks whether a wall could move. In JavaScript, `Render.pushWall` no longer returns a value; use `Render.canPushWall` instead.

## Changes in 0.6.0
- Doors: **make door** turns a wall tile into a door that slides sideways (with a door frame on the walls beside it), rises into the ceiling or sinks into the floor. Doors don't close on a sprite standing in the doorway.
- Secret walls: **push wall** slides a wall tile along the floor and leaves it as a normal wall where it stops.
- Lifts: **make lift** and **move lift** move a floor tile's height; sprites standing on it ride along. Put a hole above it to reach the next storey.
- The Facility test game has a sliding door, a sinking door, a secret wall and a lift.

## Changes in 0.5.1
- Fixed stairs after 0.5.0: you can walk back down again (the last step off the stairs checked headroom from the wrong height).
- Floor slabs next to a stairwell are automatically 0 px thick, so the top stair meets the floor above without a hanging lip. A thickness set with **set tile floor thickness** still wins.

## Changes in 0.5.0
- Floors of upper storeys have thickness, a darker underside and a textured edge.
- Fixed flicker: wall textures could jump to the wrong row for a frame where a wall met a storey boundary, and the camera could poke through a ceiling when jumping under it.
- Fixed getting stuck after falling next to stairs or a crate: you can no longer drift over a ledge while falling, and a sprite that does end up inside a ledge is pushed out.

## Also fixed from the Code Zone fork
- The **set/get Sprite Z attribute** blocks are no longer 256× off (the upstream fix had been undone).
- The **set sprite with animations** block is back.

## Known limits
- Particle effects (`startEffect`, `destroy(effect)`) draw as large blocks in 3D. This was already the case in the original extension.
- The 2D tilemap view only shows storey 0.
- Tile textures should be 16×16 (any power of two works; other sizes are slower).
- A storey is always one tile tall: 16 px, or 16 × `wallZScale`.
