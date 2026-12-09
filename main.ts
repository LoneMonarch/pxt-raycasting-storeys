// "Facility" - test game for the Storeys raycasting extension.
// Three storeys: ground floor with an open atrium, a first floor with a balcony
// that looks down into the atrium, and a rooftop open to the sky.
// Up/Down walk, Left/Right turn, A shoot, B jump. Doors open as you near them, the lift
// by the stairs toggles when you step on it, and one wall in the west room hides a secret.
// Goal: reach the roof and grab the briefcase. Guards on every floor shoot back.

namespace SpriteKind {
    export const EnemyShot = SpriteKind.create()
    export const Goal = SpriteKind.create()
    export const Hud = SpriteKind.create()
}

const T = 16

// ---------------------------------------------------------------- textures
function tex(bg: number, draw: (img: Image) => void): Image {
    const img = image.create(T, T)
    img.fill(bg)
    draw(img)
    return img
}

const wallGround = tex(11, img => {          // grey concrete blocks
    for (let y = 0; y < T; y += 8) img.drawLine(0, y, T - 1, y, 12)
    img.drawLine(0, 4, 0, 7, 12); img.drawLine(8, 0, 8, 3, 12)
    img.drawLine(4, 8, 4, 11, 12); img.drawLine(12, 12, 12, 15, 12)
    img.setPixel(3, 2, 1); img.setPixel(11, 10, 1)
})
const wallUpper = tex(13, img => {           // beige office panels
    img.drawRect(0, 0, T, T, 14)
    img.fillRect(2, 2, 12, 5, 1)
    img.drawLine(0, 10, T - 1, 10, 14)
})
const wallRoof = tex(12, img => {            // dark rooftop hut
    for (let x = 0; x < T; x += 4) img.drawLine(x, 0, x, T - 1, 11)
})
const floorGround = tex(1, img => {          // white tiles
    img.drawLine(0, 0, T - 1, 0, 11); img.drawLine(0, 0, 0, T - 1, 11)
    img.drawLine(0, 8, T - 1, 8, 11); img.drawLine(8, 0, 8, T - 1, 11)
})
const floorUpper = tex(8, img => {           // blue carpet
    for (let i = 0; i < 12; i++) img.setPixel((i * 7) % T, (i * 5) % T, 6)
})
const floorRoof = tex(12, img => {           // rooftop gravel
    for (let i = 0; i < 20; i++) img.setPixel((i * 11) % T, (i * 7) % T, 11)
})
// stair treads: three slightly different images, because heights are set per tile image
function stairTile(step: number) {
    return tex(13, img => {
        img.fillRect(0, 0, T, 3, 14)
        img.drawLine(0, 8, T - 1, 8, 14)
        for (let i = 0; i < step; i++) img.setPixel(2 + i * 2, 12, 14)
    })
}
const stair1 = stairTile(1)
const stair2 = stairTile(2)
const stair3 = stairTile(3)
const crate = tex(4, img => {                // wooden crate, too tall to step onto
    img.drawRect(0, 0, T, T, 14)
    img.drawLine(0, 0, T - 1, T - 1, 14); img.drawLine(T - 1, 0, 0, T - 1, 14)
})
const rail = tex(11, img => {                // balcony railing / parapet
    img.fillRect(0, 0, T, 3, 12)
    for (let x = 1; x < T; x += 5) img.drawLine(x, 3, x, T - 1, 12)
})
const hole = tex(15, img => { img.drawRect(0, 0, T, T, 2) }) // only seen in the 2D view
const ceiling = tex(1, img => {              // ceiling tiles with a light
    img.drawRect(0, 0, T, T, 13)
    img.fillRect(5, 5, 6, 6, 5)
})

// ---------------------------------------------------------------- map builder
// Build a tilemap from text rows. legend[i] is the character for images[i]; walls[i] says if it is a wall.
function buildMap(rows: string[], legend: string, images: Image[], walls: boolean[]): tiles.TileMapData {
    const w = rows[0].length, h = rows.length
    const data = control.createBuffer(4 + w * h)
    data.setNumber(NumberFormat.UInt16LE, 0, w)
    data.setNumber(NumberFormat.UInt16LE, 2, h)
    const wallLayer = image.create(w, h)
    const tileset = [image.create(T, T)].concat(images)
    for (let r = 0; r < h; r++) {
        for (let c = 0; c < w; c++) {
            const i = legend.indexOf(rows[r].charAt(c))
            if (i < 0) continue
            data.setUint8(4 + c + r * w, i + 1)
            if (walls[i]) wallLayer.setPixel(c, r, 2)
        }
    }
    return tiles.createTilemap(data, wallLayer, tileset, TileScale.Sixteen)
}

const LEGEND = "#.123cro"
const WALLS = [true, false, false, false, false, false, false, false]

// Storey 0: ground floor. Stairs 1-2-3 at the east side climb south to the first floor.
const ground = buildMap([
    "################",
    "#......#.......#",
    "#......#.......#",
    "#..c...#...c...#",
    "#......#.......#",
    "#......#########",
    "#..............#",
    "#..............#",
    "#..............#",
    "#..............#",
    "#.............1#",
    "##########....2#",
    "#.........#...3#",
    "#.........#....#",
    "#..c......#....#",
    "################",
], LEGEND, [wallGround, floorGround, stair1, stair2, stair3, crate, rail, hole], WALLS)

// Storey 1: first floor. 'o' holes open the atrium and the stairwell below.
// Second staircase (west side) climbs north to the roof.
const first = buildMap([
    "################",
    "#......#.......#",
    "#......#.......#",
    "#......#...c...#",
    "#..............#",
    "#......#.......#",
    "#...rrrrrr.....#",
    "#...roooor.....#",
    "#...roooor...o.#",
    "#...roooor.....#",
    "#.3.rrrrrr....o#",
    "#.2...........o#",
    "#.1...........o#",
    "#..............#",
    "#..............#",
    "################",
], LEGEND, [wallUpper, floorUpper, stair1, stair2, stair3, crate, rail, hole], WALLS)

// Storey 2: the roof. Skylight over the atrium, a small hut and a low parapet.
const roof = buildMap([
    "rrrrrrrrrrrrrrrr",
    "r..............r",
    "r..####........r",
    "r..#..#........r",
    "r..#..#....c...r",
    "r..##.#........r",
    "r...rrrrrr.....r",
    "r...roooor.....r",
    "r...roooor.....r",
    "r...roooor.....r",
    "r.o.rrrrrr.....r",
    "r.o............r",
    "r.o............r",
    "r..............r",
    "r..............r",
    "rrrrrrrrrrrrrrrr",
], LEGEND, [wallRoof, floorRoof, stair1, stair2, stair3, crate, rail, hole], WALLS)

// ---------------------------------------------------------------- set up the storeys
scene.setBackgroundImage(tex(9, img => { }))   // replaced below with a full-size sky
const sky = image.create(160, 120)
sky.fill(9)
sky.fillRect(0, 60, 160, 60, 6)
for (let i = 0; i < 6; i++) sky.fillRect(i * 29 + 4, 10 + (i % 3) * 9, 16, 4, 1)
scene.setBackgroundImage(sky)

Render.setStoreyTilemap(0, ground)
Render.setStoreyTilemap(1, first)
Render.setStoreyTilemap(2, roof)

// stairs: three tiles in a row with floors at 4, 8 and 12 pixels. The 4th step is the next storey (16).
Render.setTileFloorHeight(stair1, 4)
Render.setTileFloorHeight(stair2, 8)
Render.setTileFloorHeight(stair3, 12)
Render.setTileFloorHeight(crate, 10)     // too high to step onto (max step is 6)
Render.setTileFloorHeight(rail, 7)       // low enough to see over, too high to climb
Render.setTileHole(hole)
Render.setTileUnderside(floorUpper, ceiling)
Render.setTileUnderside(floorRoof, ceiling)
// floors have weight: 3 px slabs hanging below each upper floor, with a concrete edge band
const slabEdge = tex(11, img => {
    img.drawLine(0, 0, T - 1, 0, 1)
    for (let x = 0; x < T; x += 5) img.setPixel(x, 2, 12)
})
Render.setFloorThickness(3)
Render.setTileEdge(floorUpper, slabEdge)
Render.setTileEdge(floorRoof, slabEdge)
Render.setTileThickness(rail, 2)          // the balcony rail's base is a thinner lip
Render.setSideShade([0, 13, 12, 2, 14, 4, 8, 6, 12, 8, 12, 12, 15, 14, 15, 15])

// ---------------------------------------------------------------- doors, a secret wall and a lift
const doorFrame = tex(12, img => { img.drawLine(0, 0, 0, T - 1, 11); img.drawLine(T - 1, 0, T - 1, T - 1, 11) })
Render.setDoorFrame(doorFrame)
const officeDoor = tiles.getTileLocation(10, 5)   // slides open into the north-east office
const vaultDoor = tiles.getTileLocation(4, 11)    // sinks into the floor, south-west room
Render.makeDoor(officeDoor, 0, Render.DoorStyle.Slide, 0.5)
Render.makeDoor(vaultDoor, 0, Render.DoorStyle.Sink, 0.8)
Render.setMotionEasing(vaultDoor, 0, Render.Easing.Bounce)
const secretWall = tiles.getTileLocation(7, 2)    // walk up to it from the west and it slides away
const liftSpot = tiles.getTileLocation(13, 8)     // ground floor up to floor 1 (hole above)
Render.makeLift(liftSpot, 0, 0, 16, 2)
Render.setMotionEasing(liftSpot, 0, Render.Easing.Smooth)

// ---------------------------------------------------------------- player
const me = Render.getRenderSpriteVariable()
tiles.placeOnTile(me, tiles.getTileLocation(3, 8))
Render.setViewAngleInDegree(0)
Render.moveWithController(3, 2.5, 1)
info.setLife(5)
info.setScore(0)

// HUD: which floor you are on
const hud = sprites.create(image.create(60, 9), SpriteKind.Hud)
hud.setFlag(SpriteFlag.RelativeToCamera, true)
hud.setPosition(80, 6)
const FLOOR_NAMES = ["GROUND", "FLOOR 1", "ROOF"]
function showFloor(n: number) {
    const img = hud.image
    img.fill(15)
    const name = n >= 0 && n < FLOOR_NAMES.length ? FLOOR_NAMES[n] : "FLOOR " + n
    img.print(name, Math.idiv(60 - name.length * 6, 2), 1, 5)
}
showFloor(Render.getSpriteStorey(me))

// ---------------------------------------------------------------- guards and goal
const guardImg = img`
    . . . . . . f f f f . . . . . .
    . . . . . f e e e e f . . . . .
    . . . . . f e d d e f . . . . .
    . . . . . f d f d d f . . . . .
    . . . . . . d d d d . . . . . .
    . . . . 7 7 7 7 7 7 7 7 . . . .
    . . . 7 7 7 7 7 7 7 7 7 7 . . .
    . . . d 7 7 7 6 6 7 7 7 d . . .
    . . . d 7 7 7 7 7 7 7 7 d . . .
    . . . . 7 7 7 7 7 7 7 7 . . . .
    . . . . 7 7 7 7 7 7 7 7 . . . .
    . . . . 6 6 6 . . 6 6 6 . . . .
    . . . . 6 6 6 . . 6 6 6 . . . .
    . . . . 6 6 . . . . 6 6 . . . .
    . . . . f f . . . . f f . . . .
    . . . . f f . . . . f f . . . .
`
const guardHp: number[] = []
function addGuard(col: number, row: number, storey: number, vx: number, vy: number) {
    const g = sprites.create(guardImg.clone(), SpriteKind.Enemy)
    tiles.placeOnTile(g, tiles.getTileLocation(col, row))
    g.setScale(0.75)
    Render.setSpriteStorey(g, storey)
    g.setVelocity(vx, vy)
    g.setBounceOnWall(true)
    guardHp[g.id] = 2
    return g
}
addGuard(3, 13, 0, 20, 0)     // ground floor, south-west room
addGuard(12, 2, 1, 0, 18)     // first floor, north-east office
addGuard(11, 13, 1, 22, 0)    // first floor, near the top of the stairs
addGuard(10, 6, 2, 0, 20)     // roof

const briefcase = sprites.create(img`
    . . . . . . . . . . . . . . . .
    . . . . . . . . . . . . . . . .
    . . . . . . . . . . . . . . . .
    . . . . . . . . . . . . . . . .
    . . . . . . f f f f . . . . . .
    . . . . . . f . . f . . . . . .
    . . e e e e e e e e e e e e . .
    . . e 4 4 4 4 4 4 4 4 4 4 e . .
    . . e 4 4 4 4 5 5 4 4 4 4 e . .
    . . e e e e e 5 5 e e e e e . .
    . . e 4 4 4 4 4 4 4 4 4 4 e . .
    . . e 4 4 4 4 4 4 4 4 4 4 e . .
    . . e 4 4 4 4 4 4 4 4 4 4 e . .
    . . e e e e e e e e e e e e . .
    . . . . . . . . . . . . . . . .
    . . . . . . . . . . . . . . . .
`, SpriteKind.Goal)
tiles.placeOnTile(briefcase, tiles.getTileLocation(4, 4))
briefcase.setScale(0.6)
Render.setSpriteStorey(briefcase, 2)
Render.setSpriteAttribute(briefcase, RCSpriteAttribute.ZOffset, 2)

// ---------------------------------------------------------------- shooting
const bullet = img`
    . 5 5 .
    5 1 1 5
    5 1 1 5
    . 5 5 .
`
controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
    const s = sprites.create(bullet, SpriteKind.Projectile)
    s.setPosition(me.x, me.y)
    s.setVelocity(Render.getAttribute(Render.attribute.dirX) * 120, Render.getAttribute(Render.attribute.dirY) * 120)
    s.lifespan = 1500
    s.setFlag(SpriteFlag.DestroyOnWall, true)
    Render.setSpriteStorey(s, Render.getSpriteStorey(me))
    // fire from just below eye level
    Render.setSpriteAttribute(s, RCSpriteAttribute.ZOffset, Render.getAttribute(Render.attribute.eyeHeight) - 3)
    music.pewPew.play()
})
controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
    Render.jumpWithHeightAndDuration(me, 10, 450)
})

sprites.onOverlap(SpriteKind.Projectile, SpriteKind.Enemy, function (shot, guard) {
    if (!Render.isSpritesOverlapZ(shot, guard)) return   // bullets pass over/under guards on other floors
    shot.destroy()
    guardHp[guard.id] -= 1
    guard.image.replace(7, 2)   // shirt turns red when hit
    if (guardHp[guard.id] <= 0) {
        guard.destroy()
        info.changeScoreBy(100)
        music.baDing.play()
    }
})

// guards shoot at you if you're on the same storey and close enough
game.onUpdateInterval(1400, function () {
    const myStorey = Render.getSpriteStorey(me)
    for (const g of sprites.allOfKind(SpriteKind.Enemy)) {
        if (Render.getSpriteStorey(g) != myStorey) continue
        const dx = me.x - g.x, dy = me.y - g.y
        const dist = Math.sqrt(dx * dx + dy * dy)
        if (dist > 6 * T || dist < 1) continue
        const s = sprites.create(img`
            2 2
            2 2
        `, SpriteKind.EnemyShot)
        s.setPosition(g.x, g.y)
        s.setVelocity(dx / dist * 70, dy / dist * 70)
        s.lifespan = 2000
        s.setFlag(SpriteFlag.DestroyOnWall, true)
        Render.setSpriteStorey(s, myStorey)
        Render.setSpriteAttribute(s, RCSpriteAttribute.ZOffset, 8)
    }
})
sprites.onOverlap(SpriteKind.Player, SpriteKind.EnemyShot, function (player, shot) {
    if (!Render.isSpritesOverlapZ(player, shot)) return
    shot.destroy()
    info.changeLifeBy(-1)
    scene.cameraShake(3, 200)
})
sprites.onOverlap(SpriteKind.Player, SpriteKind.Goal, function (player, goal) {
    if (!Render.isSpritesOverlapZ(player, goal)) return
    goal.destroy()
    info.changeScoreBy(500)
    game.gameOver(true)
})

// doors open when you come near; the lift goes up or down each time you step onto it
let lastCol = -1, lastRow = -1
let secretFound = false
game.onUpdate(function () {
    const col = Math.floor(me.x / T), row = Math.floor(me.y / T)
    const storey = Render.getSpriteStorey(me)
    for (const d of [officeDoor, vaultDoor]) {
        const near = storey == 0 && Math.abs(col - d.column) + Math.abs(row - d.row) <= 1
        if (near != Render.isDoorOpen(d, 0)) Render.setDoorOpen(d, 0, near)
    }
    if (!secretFound && storey == 0 && col == secretWall.column - 1 && row == secretWall.row) {
        if (Render.canPushWall(secretWall, 0, Render.WallDirection.East)) {
            Render.pushWall(secretWall, 0, Render.WallDirection.East, 2, 0.6)
            Render.setMotionEasing(secretWall, 0, Render.Easing.EaseOut)
            music.magicWand.play()
            secretFound = true
        }
    }
    if ((col != lastCol || row != lastRow) && col == liftSpot.column && row == liftSpot.row) {
        Render.moveLift(liftSpot, 0, Render.isLiftUp(liftSpot, 0) ? Render.LiftPosition.Down : Render.LiftPosition.Up)
    }
    lastCol = col
    lastRow = row
})

Render.onStoreyChanged(function (sprite, storey) {
    if (sprite == me) showFloor(storey)
})
