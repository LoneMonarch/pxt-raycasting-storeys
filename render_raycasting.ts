//% shim=pxt::updateScreen
function updateScreen(img: Image) { }

enum ViewMode {
    //% block="TileMap Mode"
    tilemapView,
    //% block="Raycasting Mode"
    raycastingView,
}

namespace Render {
    const SH = screen.height, SHHalf = SH / 2
    const SW = screen.width, SWHalf = SW / 2
    const fpx = 8
    const fpx_scale = 2 ** fpx
    export function tofpx(n: number) { return (n * fpx_scale) | 0 }
    const one = 1 << fpx
    const one2 = 1 << (fpx + fpx)
    const FPX_MAX = (1 << fpx) - 1

    class MotionSet1D {
        p: number
        v: number = 0
        a: number = 0
        constructor(public offset: number) {
            this.p = offset
        }
    }

    export const defaultFov = SW / SH / 2  //Wall just fill screen height when standing 1 tile away

    export class RayCastingRender {
        private tempScreen: Image = image.create(SW, SH)

        velocityAngle: number = 2
        velocity: number = 3
        protected _viewMode = ViewMode.raycastingView
        protected dirXFpx: number
        protected dirYFpx: number
        protected planeX: number
        protected planeY: number
        protected _angle: number
        protected _fov: number
        protected _wallZScale: number = 1
        cameraSway = 0
        protected isWalking = false
        protected cameraOffsetX = 0
        protected cameraOffsetZ_fpx = 0

        //sprites & accessories
        sprSelf: Sprite
        sprites: Sprite[] = []
        sprites2D: Sprite[] = []
        spriteParticles: particles.ParticleSource[] = []
        spriteLikes: SpriteLike[] = []
        spriteAnimations: Animations[] = []
        protected spriteMotionZ: MotionSet1D[] = []
        protected sayRederers: sprites.BaseSpriteSayRenderer[] = []
        protected sayEndTimes: number[] = []

        //reference
        protected tilemapScaleSize = 1 << TileScale.Sixteen
        map: tiles.TileMapData
        bg: Image
        textures: Image[]
        ceilingTextures: Image[]
        protected oldRender: scene.Renderable
        protected myRender: scene.Renderable
        protected _ceilingMap: tiles.TileMapData

        //render
        protected wallHeightInView: number
        protected wallWidthInView: number
        protected dist: number[] = []
        protected tilemapRows: number
        protected tilemapCols: number

        //render perf const
        cameraRangeAngle: number
        viewZPos: number
        selfXFpx: number
        selfYFpx: number

        //for drawing sprites
        protected invDet: number //required for correct matrix multiplication
        camera: scene.Camera
        tempSprite: Sprite = sprites.create(img`0`)
        protected transformX: number[] = []
        protected transformY: number[] = []
        protected angleSelfToSpr: number[] = []

        onSpriteDirectionUpdateHandler: (spr: Sprite, dir: number) => void

        get xFpx(): number {
            return Fx.add(this.sprSelf._x, Fx.div(this.sprSelf._width, Fx.twoFx8)) as any as number / this.tilemapScaleSize
        }

        // set xFpx(v: number) {
        //     this.sprSelf._x = v * this.tilemapScaleSize as any as Fx8
        // }

        get yFpx(): number {
            return Fx.add(this.sprSelf._y, Fx.div(this.sprSelf._height, Fx.twoFx8)) as any as number / this.tilemapScaleSize
        }

        // set yFpx(v: number) {
        //     this.sprSelf._y = v * this.tilemapScaleSize as any as Fx8
        // }

        get dirX(): number {
            return this.dirXFpx / fpx_scale
        }

        get dirY(): number {
            return this.dirYFpx / fpx_scale
        }

        set dirX(v: number) {
            this.dirXFpx = v * fpx_scale
        }

        set dirY(v: number) {
            this.dirYFpx = v * fpx_scale
        }

        sprXFx8(spr: Sprite) {
            return Fx.add(spr._x, Fx.div(spr._width, Fx.twoFx8)) as any as number / this.tilemapScaleSize
        }

        sprYFx8(spr: Sprite) {
            return Fx.add(spr._y, Fx.div(spr._height, Fx.twoFx8)) as any as number / this.tilemapScaleSize
        }

        get fov(): number {
            return this._fov
        }

        set fov(fov: number) {
            this._fov = fov
            this.wallHeightInView = (SW << (fpx - 1)) / this._fov
            this.wallWidthInView = this.wallHeightInView >> fpx // not fpx  // wallSize / this.fov * 4 / 3 * 2
            this.cameraRangeAngle = Math.atan(this.fov) + .1 //tolerance for spr center just out of camera

            this.setVectors()
        }

        get viewAngle(): number {
            return this._angle
        }
        set viewAngle(angle: number) {
            this._angle = angle
            this.setVectors()
            this.updateSelfImage()
        }

        get wallZScale(): number {
            return this._wallZScale
        }
        set wallZScale(v: number) {
            this._wallZScale = v
        }

        get ceilingMap(): tiles.TileMapData {
            return this._ceilingMap
        }
        set ceilingMap(ceilingMap: tiles.TileMapData) {
            this._ceilingMap = ceilingMap
            this.world.roof = ceilingMap
            this.world.dirty = true
        }

        getMotionZ(spr: Sprite, offsetZ: number = 0) {
            let motionZ = this.spriteMotionZ[spr.id]
            if (!motionZ) {
                motionZ = new MotionSet1D(tofpx(offsetZ))
                this.spriteMotionZ[spr.id] = motionZ
            }
            return motionZ
        }

        getZOffset(spr: Sprite) {
            return this.getMotionZ(spr).offset / fpx_scale
        }

        setZOffset(spr: Sprite, offsetZ: number, duration: number = 500) {
            const motionZ = this.getMotionZ(spr, offsetZ)

            motionZ.offset = tofpx(offsetZ)
            if (motionZ.p != motionZ.offset) {
                if (duration === 0)
                    motionZ.p = motionZ.offset
                else if (motionZ.v == 0)
                    this.move(spr, (motionZ.offset - motionZ.p) / fpx_scale * 1000 / duration, 0)
            }
        }

        getMotionZPosition(spr: Sprite) {
            return this.getMotionZ(spr).p / fpx_scale
        }

        //todo, use ZHeight(set from sprite.Height when takeover, then sprite.Height will be replace with width)
        isOverlapZ(sprite1: Sprite, sprite2: Sprite): boolean {
            const p1 = this.spriteBottomZ(sprite1)
            const p2 = this.spriteBottomZ(sprite2)
            // "myself" is invisible; its body is as tall as its eye
            const h1 = sprite1 === this.sprSelf ? this.eyeHeight + 2 : sprite1.height
            const h2 = sprite2 === this.sprSelf ? this.eyeHeight + 2 : sprite2.height
            if (p1 < p2) {
                if (p1 + h1 > p2) return true
            } else {
                if (p2 + h2 > p1) return true
            }
            return false
        }

        move(spr: Sprite, v: number, a: number) {
            const motionZ = this.getMotionZ(spr)

            motionZ.v = tofpx(v)
            motionZ.a = tofpx(a)
        }

        jump(spr: Sprite, v: number, a: number) {
            const motionZ = this.getMotionZ(spr)
            if (motionZ.p != motionZ.offset)
                return

            motionZ.v = tofpx(v)
            motionZ.a = tofpx(a)
        }

        jumpWithHeightAndDuration(spr: Sprite, height: number, duration: number) {
            const motionZ = this.getMotionZ(spr)
            if (motionZ.p != motionZ.offset)
                return

            // height= -v*v/a/2
            // duration = -v/a*2 *1000
            const v = height * 4000 / duration
            const a = -v * 2000 / duration
            motionZ.v = tofpx(v)
            motionZ.a = tofpx(a)
        }

        get viewMode(): ViewMode {
            return this._viewMode
        }

        set viewMode(v: ViewMode) {
            this._viewMode = v
        }

        updateViewZPos() {
            this.viewZPos = this.spriteMotionZ[this.sprSelf.id].p + (this.sprSelf._height as any as number) - (2 << fpx)
        }

        takeoverSceneSprites() {
            const sc_allSprites = game.currentScene().allSprites
            for (let i = 0; i < sc_allSprites.length;) {
                const spr = sc_allSprites[i]
                if (spr instanceof Sprite) {
                    const sprList = (spr.flags & sprites.Flag.RelativeToCamera) ? this.sprites2D : this.sprites
                    if (sprList.indexOf(spr) < 0) {
                        sprList.push(spr as Sprite)
                        this.getMotionZ(spr, 0)
                        spr.onDestroyed(() => {
                            this.sprites.removeElement(spr as Sprite)   //can be in one of 2 lists
                            this.sprites2D.removeElement(spr as Sprite) //can be in one of 2 lists
                            const sayRenderer = this.sayRederers[spr.id]
                            if (sayRenderer) {
                                this.sayRederers.removeElement(sayRenderer)
                                sayRenderer.destroy()
                            }
                        })
                    }
                } else if (spr instanceof particles.ParticleSource) {
                    const particle = (spr as particles.ParticleSource)
                    if (this.spriteParticles.indexOf(particle) < 0) {
                        this.spriteParticles[(particle.anchor as Sprite).id] = particle
                        particle.anchor = this.tempSprite
                    }
                } else {
                    if (this.spriteLikes.indexOf(spr) < 0)
                        this.spriteLikes.push(spr)
                }
                sc_allSprites.removeElement(spr)
            }
            this.sprites.forEach((spr) => {
                if (spr)
                    this.takeoverSayRenderOfSprite(spr)
            })
        }
        takeoverSayRenderOfSprite(sprite: Sprite) {
            const sprite_as_any = (sprite as any)
            if (sprite_as_any.sayRenderer) {
                this.sayRederers[sprite.id] = sprite_as_any.sayRenderer
                this.sayEndTimes[sprite.id] = sprite_as_any.sayEndTime;
                sprite_as_any.sayRenderer = undefined
                sprite_as_any.sayEndTime = undefined
            }
        }

        tilemapLoaded() {
            const sc = game.currentScene()
            this.map = sc.tileMap.data
            this.world.setStorey(0, sc.tileMap.data)
            this.baseZ = []
            this.textures = sc.tileMap.data.getTileset()
            this.tilemapScaleSize = 1 << sc.tileMap.data.scale
            this.oldRender = sc.tileMap.renderable
            this.spriteLikes.removeElement(this.oldRender)
            sc.allSprites.removeElement(this.oldRender)

            let frameCallback_update = sc.eventContext.registerFrameHandler(scene.PRE_RENDER_UPDATE_PRIORITY + 1, () => {
                const dt = sc.eventContext.deltaTime;
                // sc.camera.update();  // already did in scene
                for (const s of this.sprites)
                    s.__update(sc.camera, dt);
                this.sprSelf.__update(sc.camera, dt)
            })

            let frameCallback_resolve = sc.eventContext.registerFrameHandler(scene.PRE_RENDER_UPDATE_PRIORITY - 1, () => {
                this.resolveAll()
            })

            let frameCallback_draw = sc.eventContext.registerFrameHandler(scene.RENDER_SPRITES_PRIORITY + 1, () => {
                if (this._viewMode == ViewMode.tilemapView) {
                    // screen.drawImage(sc.background.image, 0, 0)
                    this.oldRender.__drawCore(sc.camera)
                    this.sprites.forEach(spr => spr.__draw(sc.camera))
                    this.sprSelf.__draw(sc.camera)
                } else {
                    //   this.tempScreen.drawImage(sc.background.image, 0, 0)
                    //debug
                    // const ms=control.micros()
                    const t0 = control.micros()
                    this.render()
                    this.renderMs = (control.micros() - t0) / 1000
                    // info.setScore(control.micros()-ms)
                    screen.fill(0)
                }
                this.sprites2D.forEach(spr => spr.__draw(sc.camera))
                this.spriteLikes.forEach(spr => spr.__draw(sc.camera))
                if (this._viewMode == ViewMode.raycastingView)
                    this.tempScreen.drawTransparentImage(screen, 0, 0)
            })

            sc.tileMap.addEventListener(tiles.TileMapEvent.Unloaded, data => {
                sc.eventContext.unregisterFrameHandler(frameCallback_update)
                sc.eventContext.unregisterFrameHandler(frameCallback_draw)
                sc.eventContext.unregisterFrameHandler(frameCallback_resolve)
            })

            // this.myRender = scene.createRenderable(
            //     scene.TILE_MAP_Z,
            //     (t, c) => this.trace(t, c)
            // )
            this.getTilemapDimensions()
        }

        constructor() {
            this._angle = 0
            this.fov = defaultFov
            this.camera = new scene.Camera()

            const sc = game.currentScene()
            if (!sc.tileMap) {
                sc.tileMap = new tiles.TileMap();
            } else {
                this.tilemapLoaded()
            }
            game.currentScene().tileMap.addEventListener(tiles.TileMapEvent.Loaded, data => this.tilemapLoaded())

            //self sprite
            this.sprSelf = sprites.create(image.create(this.tilemapScaleSize >> 1, this.tilemapScaleSize >> 1), SpriteKind.Player)
            this.takeoverSceneSprites()
            this.sprites.removeElement(this.sprSelf)
            this.updateViewZPos()
            scene.cameraFollowSprite(this.sprSelf)
            this.updateSelfImage()

            game.onUpdate(function () {
                this.updateControls()
            })

            game.onUpdateInterval(400, () => {
                for (let i = 0; i < this.sprites.length;) {
                    const spr = this.sprites[i]
                    if (spr.flags & sprites.Flag.RelativeToCamera) {
                        this.sprites.removeElement(spr)
                        this.sprites2D.push(spr)
                    } else { i++ }
                }
                for (let i = 0; i < this.sprites2D.length;) {
                    const spr = this.sprites2D[i]
                    if (!(spr.flags & sprites.Flag.RelativeToCamera)) {
                        this.sprites2D.removeElement(spr)
                        this.sprites.push(spr)
                    } else { i++ }
                }
                this.takeoverSceneSprites() // in case some one new
            })


            game.onUpdateInterval(25, () => {
                if (this.cameraSway && this.isWalking) {
                    this.cameraOffsetX = (Math.sin(control.millis() / 150) * this.cameraSway * 3) | 0
                    this.cameraOffsetZ_fpx = tofpx(Math.cos(control.millis() / 75) * this.cameraSway) | 0
                }
            });
            control.__screen.setupUpdate(() => {
                if (this.viewMode == ViewMode.raycastingView)
                    updateScreen(this.tempScreen)
                else
                    updateScreen(screen)
            })

            game.addScenePushHandler((oldScene) => {
                control.__screen.setupUpdate(() => { updateScreen(screen) })
            })
            game.addScenePopHandler((oldScene) => {
                control.__screen.setupUpdate(() => {
                    if (this.viewMode == ViewMode.raycastingView)
                        updateScreen(this.tempScreen)
                    else
                        updateScreen(screen)
                })
            })
        }

        private getTilemapDimensions(): void {
            let tm = game.currentScene().tileMap;

            this.tilemapCols = tm.areaWidth() >> tm.scale;
            this.tilemapRows = tm.areaHeight() >> tm.scale;
        }

        private setVectors() {
            const sin = Math.sin(this._angle)
            const cos = Math.cos(this._angle)
            this.dirXFpx = tofpx(cos)
            this.dirYFpx = tofpx(sin)
            this.planeX = tofpx(sin * this._fov)
            this.planeY = tofpx(cos * -this._fov)
        }

        //todo, pre-drawn dirctional image
        public updateSelfImage() {
            const img = this.sprSelf.image
            img.fill(6)
            const arrowLength = img.width / 2
            img.drawLine(arrowLength, arrowLength, arrowLength + this.dirX * arrowLength, arrowLength + this.dirY * arrowLength, 2)
            img.fillRect(arrowLength - 1, arrowLength - 1, 2, 2, 2)
        }

        updateControls() {
            if (this.velocityAngle !== 0) {
                const dx = controller.dx(this.velocityAngle)
                if (dx) {
                    this.viewAngle += dx
                }
            }
            if (this.velocity !== 0) {
                this.isWalking = true
                const dy = controller.dy(this.velocity)
                if (dy) {
                    const nx = this.xFpx - Math.round(this.dirXFpx * dy)
                    const ny = this.yFpx - Math.round(this.dirYFpx * dy)
                    this.sprSelf.setPosition((nx * this.tilemapScaleSize / fpx_scale), (ny * this.tilemapScaleSize / fpx_scale))
                } else {
                    this.isWalking = false
                }
            }

            for (const spr of this.sprites) {
                this.updateMotionZ(spr)
            }
            this.updateMotionZ(this.sprSelf)
        }

        updateMotionZ(spr: Sprite) {
            const dt = game.eventContext().deltaTime
            const motionZ = this.spriteMotionZ[spr.id]
            //if (!motionZ) continue

            if (motionZ.v != 0 || motionZ.p != motionZ.offset) {
                motionZ.v += motionZ.a * dt, motionZ.p += motionZ.v * dt
                //landing
                if ((motionZ.a >= 0 && motionZ.v > 0 && motionZ.p > motionZ.offset) ||
                    (motionZ.a <= 0 && motionZ.v < 0 && motionZ.p < motionZ.offset)) { motionZ.p = motionZ.offset, motionZ.v = 0 }
                if (spr === this.sprSelf)
                    this.updateViewZPos()
            }

        }


        //////////////////////////// storeys: world, height and collision ////////////////////////////

        world: StoreyWorld = new StoreyWorld()
        /** look up/down: positive moves the horizon down (look up), in pixels */
        pitch = 0
        /** eye height above the floor, in pixels */
        eyeHeight = 10
        /** highest step a sprite can walk up, in pixels */
        maxStep = 6
        /** speed for climbing onto a higher floor, pixels per second */
        climbSpeed = 80
        /** gravity for falling off ledges, pixels per second squared */
        gravity = 400
        /** optional colour remap (16 entries) applied to faces lit from the side */
        sideShade: number[] = undefined
        /** how many map cells a ray may travel */
        maxRaySteps = 48
        /** how long the last 3D frame took to draw, in milliseconds */
        renderMs = 0
        spriteMs = 0

        protected baseZ: number[] = []
        protected baseVz: number[] = []
        protected lastX: number[] = []
        protected lastY: number[] = []
        protected noClip: boolean[] = []
        protected storeyOf: number[] = []
        protected onStoreyChangedHandler: (spr: Sprite, storey: number) => void
        protected spT: number[] = []
        protected spB: number[] = []
        protected spN = 0

        get storeyHeight(): number {
            return this.world.storeyHeight
        }

        registerOnStoreyChanged(handler: (spr: Sprite, storey: number) => void) {
            this.onStoreyChangedHandler = handler
        }

        protected syncWorldScale() {
            const H = Math.max(1, Math.round(this.tilemapScaleSize * this._wallZScale))
            if (H != this.world.storeyHeight) {
                this.world.storeyHeight = H
                this.world.dirty = true
            }
        }

        /** The height of the floor a sprite is standing on (or falling towards), in pixels. */
        getBaseZ(spr: Sprite): number {
            const z = this.baseZ[spr.id]
            if (z === undefined) return this.initBaseZ(spr, spr === this.sprSelf ? 0 : this.defaultSpawnZ())
            return z
        }

        protected defaultSpawnZ(): number {
            const z = this.baseZ[this.sprSelf.id]
            return z === undefined ? 0 : z
        }

        protected clearanceOf(spr: Sprite) {
            if (spr === this.sprSelf) return this.eyeHeight + 2
            return Math.min(spr.height, this.world.storeyHeight * 0.75)
        }

        protected radiusOf(spr: Sprite) {
            return Math.min(Math.min(spr.width, spr.height) / 2, this.tilemapScaleSize * 0.4)
        }

        protected initBaseZ(spr: Sprite, guessZ: number): number {
            this.syncWorldScale()
            this.world.ensure()
            const id = spr.id
            const ts = this.tilemapScaleSize
            let z = this.world.floorAt(Math.floor(spr.x / ts), Math.floor(spr.y / ts), guessZ, this.clearanceOf(spr), this.maxStep)
            if (z == Z_BLOCKED) z = guessZ
            if (z < -this.world.storeyHeight) z = guessZ // don't start in a bottomless hole
            this.baseZ[id] = z
            this.baseVz[id] = 0
            this.lastX[id] = spr.x
            this.lastY[id] = spr.y
            this.storeyOf[id] = Math.floor((z + 0.5) / this.world.storeyHeight)
            return z
        }

        /** Put a sprite on a storey, standing on whatever floor is there. */
        setSpriteStorey(spr: Sprite, storey: number) {
            const before = this.storeyOf[spr.id]
            this.initBaseZ(spr, storey * this.world.storeyHeight)
            this.getMotionZ(spr)
            const after = this.storeyOf[spr.id]
            if (before !== undefined && before != after && this.onStoreyChangedHandler)
                this.onStoreyChangedHandler(spr, after)
        }

        getSpriteStorey(spr: Sprite): number {
            this.getBaseZ(spr)
            return this.storeyOf[spr.id]
        }

        protected canBeAt(spr: Sprite, x: number, y: number, z: number): boolean {
            const ts = this.tilemapScaleSize
            const r = this.radiusOf(spr)
            const clear = this.clearanceOf(spr)
            const c0 = Math.floor((x - r) / ts), c1 = Math.floor((x + r - 0.01) / ts)
            const r0 = Math.floor((y - r) / ts), r1 = Math.floor((y + r - 0.01) / ts)
            for (let c = c0; c <= c1; c++)
                for (let rr = r0; rr <= r1; rr++)
                    if (this.world.floorAt(c, rr, z, clear, this.maxStep) == Z_BLOCKED) return false
            return true
        }

        /** How deep (overlap area) a sprite at x, y, height z sits inside cells it can't be in. */
        protected penetration(spr: Sprite, x: number, y: number, z: number): number {
            const ts = this.tilemapScaleSize
            const r = this.radiusOf(spr)
            const clear = this.clearanceOf(spr)
            const c0 = Math.floor((x - r) / ts), c1 = Math.floor((x + r - 0.01) / ts)
            const r0 = Math.floor((y - r) / ts), r1 = Math.floor((y + r - 0.01) / ts)
            let sum = 0
            for (let c = c0; c <= c1; c++)
                for (let rr = r0; rr <= r1; rr++)
                    if (this.world.floorAt(c, rr, z, clear, this.maxStep) == Z_BLOCKED) {
                        const ox = Math.min(x + r, (c + 1) * ts) - Math.max(x - r, c * ts)
                        const oy = Math.min(y + r, (rr + 1) * ts) - Math.max(y - r, rr * ts)
                        if (ox > 0 && oy > 0) sum += ox * oy
                    }
            return sum
        }

        /** Push a sprite out of cells it can't be in at height z (e.g. after landing beside a crate). */
        protected pushOut(spr: Sprite, z: number) {
            const ts = this.tilemapScaleSize
            const r = this.radiusOf(spr)
            const clear = this.clearanceOf(spr)
            for (let iter = 0; iter < 3; iter++) {
                const x = spr.x, y = spr.y
                const c0 = Math.floor((x - r) / ts), c1 = Math.floor((x + r - 0.01) / ts)
                const r0 = Math.floor((y - r) / ts), r1 = Math.floor((y + r - 0.01) / ts)
                let found = false
                for (let c = c0; c <= c1 && !found; c++)
                    for (let rr = r0; rr <= r1 && !found; rr++) {
                        if (this.world.floorAt(c, rr, z, clear, this.maxStep) != Z_BLOCKED) continue
                        const ox = Math.min(x + r, (c + 1) * ts) - Math.max(x - r, c * ts)
                        const oy = Math.min(y + r, (rr + 1) * ts) - Math.max(y - r, rr * ts)
                        if (ox <= 0 || oy <= 0) continue
                        found = true
                        if (ox <= oy) spr.x += (x < (c + 0.5) * ts ? -ox : ox) + (x < (c + 0.5) * ts ? -0.01 : 0.01)
                        else spr.y += (y < (rr + 0.5) * ts ? -oy : oy) + (y < (rr + 0.5) * ts ? -0.01 : 0.01)
                    }
                if (!found) return
            }
        }

        /** Runs every frame after physics: height-aware wall collision, stairs and falling. */
        resolveAll() {
            this.syncWorldScale()
            this.world.ensure()
            if (!this.world.cols) return
            this.takeoverSceneSprites()
            const dt = game.eventContext().deltaTime
            this.updateDynamics(dt)
            this.resolveSprite(this.sprSelf, dt)
            for (const spr of this.sprites.slice()) {
                if (spr && !(spr.flags & sprites.Flag.Destroyed)) this.resolveSprite(spr, dt)
            }
        }

        /** Is a sprite (its footprint and body height) inside map cell c, r on a storey? */
        protected spriteInCell(spr: Sprite, c: number, r: number, storey: number): boolean {
            if (!spr || (spr.flags & sprites.Flag.Destroyed)) return false
            const ts = this.tilemapScaleSize
            const rad = this.radiusOf(spr)
            if (spr.x + rad <= c * ts || spr.x - rad >= (c + 1) * ts) return false
            if (spr.y + rad <= r * ts || spr.y - rad >= (r + 1) * ts) return false
            const H = this.world.storeyHeight
            const z = this.getBaseZ(spr)
            return z + this.clearanceOf(spr) > storey * H && z < (storey + 1) * H
        }

        /** Move doors, push walls and lifts; carry sprites standing on lifts. */
        protected updateDynamics(dt: number) {
            const W = this.world
            if (!W.dynamics.length) return
            const H = W.storeyHeight
            const ts = this.tilemapScaleSize
            const all = this.sprites.slice()
            all.push(this.sprSelf)
            const lifts: DynamicCell[] = []
            const tops: number[] = []
            const riders: Sprite[] = []
            const riderLift: number[] = []
            for (const d of W.dynamics) {
                d.held = false
                if (d.kind == DYN_LIFT) {
                    if (d.open == d.target) continue
                    const top = d.storey * H + d.low + (d.high - d.low) * d.pos()
                    lifts.push(d)
                    tops.push(top)
                    // headroom above the platform: a lift going up waits rather than squash a rider
                    let ceil = Z_INF
                    const spans = W.collAt(d.c, d.r)
                    if (spans) for (const sp of spans) if (sp.a > top + 0.01) { ceil = sp.a; break }
                    for (const spr of all) {
                        if (!spr || (spr.flags & sprites.Flag.Destroyed)) continue
                        if (Math.floor(spr.x / ts) != d.c || Math.floor(spr.y / ts) != d.r) continue
                        if (Math.abs(this.getBaseZ(spr) - top) > 1) continue
                        riders.push(spr)
                        riderLift.push(lifts.length - 1)
                        if (d.target > d.open && ceil - top < this.clearanceOf(spr) + 0.5) d.held = true
                    }
                    continue
                }
                if (d.open == d.target) continue
                // don't shut a door on someone, or push a wall into them
                let c = d.c, r = d.r
                if (d.kind == DYN_DOOR) {
                    if (d.target > d.open) continue
                } else {
                    const ahead = Math.floor(d.pos() * d.dist) + 1
                    if (ahead > d.dist) continue
                    c += d.dx * ahead
                    r += d.dy * ahead
                }
                for (const spr of all) {
                    if (this.spriteInCell(spr, c, r, d.storey)) { d.held = true; break }
                }
            }
            if (!W.updateDynamics(dt)) return
            for (let i = 0; i < riders.length; i++) {
                const d = lifts[riderLift[i]]
                const top = d.storey * H + d.low + (d.high - d.low) * d.pos()
                const spr = riders[i]
                this.baseZ[spr.id] += top - tops[riderLift[i]]
                this.baseVz[spr.id] = 0
            }
        }

        protected resolveSprite(spr: Sprite, dt: number) {
            const id = spr.id
            if (this.noClip[id] === undefined) {
                this.noClip[id] = !!(spr.flags & sprites.Flag.GhostThroughWalls)
                spr.setFlag(SpriteFlag.GhostThroughWalls, true) // walls are handled here, per storey
            }
            let z = this.getBaseZ(spr)
            const ox = this.lastX[id], oy = this.lastY[id]
            let nx = spr.x, ny = spr.y
            const ts0 = this.tilemapScaleSize
            const clear0 = this.clearanceOf(spr)
            // in the air: also check where we will land, so we can't drift over a ledge
            // that turns into a wall once we're down (that used to trap you beside crates and stairs)
            const ok = (x: number, y: number) => {
                if (!this.canBeAt(spr, x, y, z)) return false
                const land = this.world.floorAt(Math.floor(x / ts0), Math.floor(y / ts0), z, clear0, this.maxStep)
                if (land != Z_BLOCKED && land > -Z_INF && land < z - 0.5) return this.canBeAt(spr, x, y, land)
                return true
            }
            // already wedged where we stand? allow any move that gets us less stuck
            const escaping = () => {
                const pOld = this.penetration(spr, ox, oy, z)
                return pOld > 0 && this.penetration(spr, nx, ny, z) < pOld
            }
            if (!this.noClip[id] && (nx != ox || ny != oy) && !ok(nx, ny) && !escaping()) {
                const okX = ok(nx, oy)
                const okY = ok(ox, ny)
                if (okX) ny = oy
                else if (okY) nx = ox
                else { nx = ox; ny = oy }
                if (spr.flags & sprites.Flag.DestroyOnWall) {
                    spr.destroy()
                    return
                }
                if (spr.flags & sprites.Flag.BounceOnWall) {
                    if (nx == ox) spr.vx = -spr.vx
                    if (ny == oy) spr.vy = -spr.vy
                }
                spr.x = nx
                spr.y = ny
            }
            // follow the floor: climb steps smoothly, fall off ledges
            const ts = this.tilemapScaleSize
            const floor = this.world.floorAt(Math.floor(spr.x / ts), Math.floor(spr.y / ts), z, this.clearanceOf(spr), this.maxStep)
            if (floor != Z_BLOCKED) {
                if (floor > z) {
                    z = Math.min(floor, z + this.climbSpeed * dt)
                    this.baseVz[id] = 0
                } else if (floor < z) {
                    this.baseVz[id] -= this.gravity * dt
                    z += this.baseVz[id] * dt
                    if (z <= floor) { z = floor; this.baseVz[id] = 0 }
                }
            }
            if (z < -this.world.storeyHeight * 4) z = -this.world.storeyHeight * 4
            if (!this.noClip[id] && !(spr.flags & sprites.Flag.DestroyOnWall) && !this.canBeAt(spr, spr.x, spr.y, z))
                this.pushOut(spr, z)
            this.baseZ[id] = z
            this.lastX[id] = spr.x
            this.lastY[id] = spr.y
            const storey = Math.floor((z + 0.5) / this.world.storeyHeight)
            if (storey != this.storeyOf[id]) {
                this.storeyOf[id] = storey
                if (this.onStoreyChangedHandler) this.onStoreyChangedHandler(spr, storey)
            }
        }

        /** World height of a sprite's feet: floor + jump/float offset, in pixels. */
        spriteBottomZ(spr: Sprite): number {
            return this.getBaseZ(spr) + this.getMotionZ(spr).p / fpx_scale
        }

        eyeZ(): number {
            let pz = this.spriteBottomZ(this.sprSelf) + this.eyeHeight + this.cameraOffsetZ_fpx / fpx_scale
            // keep the eye under the ceiling: an eye inside a slab sees surfaces pop in and out
            const ts = this.tilemapScaleSize
            const spans = this.world.spansAt(Math.floor(this.sprSelf.x / ts), Math.floor(this.sprSelf.y / ts))
            if (spans) {
                const base = this.getBaseZ(this.sprSelf)
                for (const sp of spans) {
                    if (sp.a > base + 0.01) {
                        if (pz > sp.a - 1) pz = sp.a - 1
                        break
                    }
                }
            }
            return pz
        }

        //////////////////////////// rendering ////////////////////////////

        // open (not yet drawn) vertical ranges of the current screen column
        protected tmpT: number[] = []
        protected tmpB: number[] = []
        protected col: Buffer = control.createBuffer(SH)
        protected tmpBg: Buffer = control.createBuffer(SH)
        protected shadeBuf: Buffer = undefined
        protected ord: number[] = []
        /** 1 = full resolution, 2 = draw every other column (faster, for handhelds) */
        columnWidth = 1
        resetShade() { this.shadeBuf = undefined; this.shadedSrc = []; this.shadedImg = [] }

        // Depth of what was drawn, as up to MAXSEG [y0, y1) segments per screen column (for hiding sprites)
        protected segA: Buffer = control.createBuffer(SW * 32)
        protected segB: Buffer = control.createBuffer(SW * 32)
        protected segQ: Buffer = control.createBuffer(SW * 32)
        protected segNum: number[] = []   // for floors/ceilings: depth at row y is segNum / (y + 0.5 - horizon)
        protected segHor = SHHalf
        protected segN: Buffer = control.createBuffer(SW)
        protected occ: Buffer = control.createBuffer(SH)

        // q: depth*8 for wall faces; flatNum != 0 marks a floor (> 0) or ceiling (< 0) with per-row depth
        protected addSeg(x: number, a: number, b: number, q: number, flatNum: number) {
            const n = this.segN[x]
            if (n >= 32) return
            const i = x * 32 + n
            this.segA[i] = a; this.segB[i] = b; this.segQ[i] = q
            this.segNum[i] = flatNum
            this.segN[x] = n + 1
        }

        // Wall faces and sky are copied with the fast built-in imageBlit after the column is written.
        protected qImg: Image[] = []
        protected qN = 0
        protected qY: number[] = []
        protected qH: number[] = []
        protected qSX: number[] = []
        protected qSY: number[] = []
        protected qSH: number[] = []
        protected shadedSrc: Image[] = []
        protected shadedImg: Image[] = []

        protected shadedTexture(img: Image): Image {
            const i = this.shadedSrc.indexOf(img)
            if (i >= 0) return this.shadedImg[i]
            const out = img.clone()
            const sh = this.sideShade
            for (let y = 0; y < img.height; y++)
                for (let x = 0; x < img.width; x++)
                    out.setPixel(x, y, sh[img.getPixel(x, y)])
            this.shadedSrc.push(img)
            this.shadedImg.push(out)
            return out
        }

        protected queueBlit(img: Image, y: number, h: number, sx: number, sy: number, sh: number) {
            const n = this.qN
            this.qImg[n] = img; this.qY[n] = y; this.qH[n] = h; this.qSX[n] = sx; this.qSY[n] = sy; this.qSH[n] = sh
            this.qN = n + 1
        }

        // Queue a vertical wall face between rows y0..y1, clipped to the open ranges of the column.
        protected paintFace(y0: number, y1: number, tex: Image, texU: number, d: number, pz: number, hor: number, k: number, shade: boolean, x: number, partA: number, partB: number, anchor: number) {
            const H = this.world.storeyHeight
            const th = tex.height
            let tx = (texU * tex.width) | 0
            if (tx >= tex.width) tx = tex.width - 1
            const img = shade && this.sideShade ? this.shadedTexture(tex) : tex
            const dq = d * 8 > 255 ? 255 : (d * 8) | 0
            const dtv = d / k * th / H              // texture rows per screen row
            for (let i = 0; i < this.spN; i++) {
                const a = y0 > this.spT[i] ? y0 : this.spT[i]
                const b = y1 < this.spB[i] ? y1 : this.spB[i]
                if (b <= a) continue
                this.addSeg(x, a, b, dq, 0)
                // texture row at the top of this piece, measured down from the top of the storey band
                // the part sits in (each band starts at row 0). Clamp to the part, because a rounded
                // screen row can land a fraction outside it and used to wrap to the wrong texture row.
                let zTop = pz - (a - hor) * d / k
                if (zTop > partB) zTop = partB
                if (zTop < partA) zTop = partA
                const bandTop = anchor !== undefined ? anchor : Math.ceil(partB / H - 0.001) * H
                let tv = (bandTop - zTop) * th / H
                if (tv < 0) tv = 0
                if (tv > th - 0.001) tv = th - 0.001
                let sh = (b - a) * dtv
                if (tv + sh > th) sh = th - tv
                const sy = Math.floor(tv)
                let shi = Math.round(tv + sh) - sy
                if (shi < 1) shi = 1
                if (sy + shi > th) shi = th - sy
                this.queueBlit(img, a, b - a, tx, sy, shi)
            }
        }

        // Paint a horizontal floor/ceiling surface at height planeZ between rows y0..y1.
        protected paintFlat(y0: number, y1: number, planeZ: number, cols: Buffer[], cellX: number, cellY: number, df: number,
            posX: number, posY: number, rdx: number, rdy: number, pz: number, hor: number, k: number, x: number) {
            const tw = cols.length, th = cols[0].length
            const num = (pz - planeZ) * k
            const ox = (posX - cellX) * tw, oy = (posY - cellY) * th
            const sx = rdx * tw, sy = rdy * th
            const mw = tw - 1, mh = th - 1
            const col = this.col
            const dq = df * 8 > 255 ? 255 : (df * 8) | 0
            const pow2 = (tw & mw) == 0 && (th & mh) == 0
            for (let i = 0; i < this.spN; i++) {
                const a = y0 > this.spT[i] ? y0 : this.spT[i]
                const b = y1 < this.spB[i] ? y1 : this.spB[i]
                if (b <= a) continue
                this.addSeg(x, a, b, dq, num)
                if (pow2 && b - a <= 12) {
                    // short piece: step the texture linearly between the exact end points
                    const d0 = num / (a + 0.5 - hor), d1 = num / (b - 0.5 - hor)
                    let u = ox + sx * d0, v = oy + sy * d0
                    const steps = b - a - 1
                    const du = steps > 0 ? (sx * d1 - sx * d0) / steps : 0
                    const dv = steps > 0 ? (sy * d1 - sy * d0) / steps : 0
                    for (let y = a; y < b; y++) { col[y] = cols[u & mw][v & mh]; u += du; v += dv }
                } else if (pow2) {
                    for (let y = a; y < b; y++) {
                        const d = num / (y + 0.5 - hor)
                        col[y] = cols[(ox + sx * d) & mw][(oy + sy * d) & mh]
                    }
                } else {
                    for (let y = a; y < b; y++) {
                        const d = num / (y + 0.5 - hor)
                        let tx = Math.floor(ox + sx * d), ty = Math.floor(oy + sy * d)
                        tx = tx < 0 ? 0 : tx > mw ? mw : tx
                        ty = ty < 0 ? 0 : ty > mh ? mh : ty
                        col[y] = cols[tx][ty]
                    }
                }
            }
        }

        render() {
            this.syncWorldScale()
            const W = this.world
            const wasDirty = W.dirty
            W.ensure()
            if (wasDirty && this.sideShade) {
                for (const cell of W.cells) for (const sp of cell) for (const pt of sp.parts) this.shadedTexture(pt.tex)
            }
            if (this.sideShade && !this.shadeBuf) {
                this.shadeBuf = control.createBuffer(16)
                for (let i = 0; i < 16; i++) this.shadeBuf[i] = this.sideShade[i]
            } else if (!this.sideShade) this.shadeBuf = undefined
            const sc = game.currentScene()
            const posX = this.xFpx / fpx_scale
            const posY = this.yFpx / fpx_scale
            const dirX = Math.cos(this._angle), dirY = Math.sin(this._angle)
            const planeX = Math.sin(this._angle) * this._fov, planeY = -Math.cos(this._angle) * this._fov
            const f = SWHalf / this._fov          // focal length in pixels
            const H = W.storeyHeight
            const k = f / H                       // screen pixels per world pixel at 1 tile distance
            const pz = this.eyeZ()
            const hor = SHHalf + this.pitch
            const bgImg = sc.background.image
            const bgCol = sc.background.color
            let bgOffset = (this._angle / Math.PI * 2) % 1
            if (bgOffset < 0) bgOffset++
            bgOffset = Math.floor(bgOffset * SW)
            const col = this.col
            const bgBuf = this.tmpBg
            const cells = W.cells, cols = W.cols, rows = W.rows
            const spT = this.spT, spB = this.spB, ord = this.ord
            const planes = W.planes, doorAt = W.doorAt
            const step = this.columnWidth >= 2 ? 2 : 1
            this.segHor = hor

            for (let x = 0; x < SW; x += step) {
                const cameraX = 1 - 2 * (x + step / 2 + this.cameraOffsetX) / SW
                const rdx = dirX + planeX * cameraX
                const rdy = dirY + planeY * cameraX
                spT[0] = 0; spB[0] = SH; this.spN = 1
                this.segN[x] = 0
                this.qN = 0

                let mapX = Math.floor(posX), mapY = Math.floor(posY)
                const ddx = rdx == 0 ? 1e30 : Math.abs(1 / rdx)
                const ddy = rdy == 0 ? 1e30 : Math.abs(1 / rdy)
                let stepX = 0, stepY = 0, sideX = 0, sideY = 0
                if (rdx < 0) { stepX = -1; sideX = (posX - mapX) * ddx }
                else { stepX = 1; sideX = (mapX + 1 - posX) * ddx }
                if (rdy < 0) { stepY = -1; sideY = (posY - mapY) * ddy }
                else { stepY = 1; sideY = (mapY + 1 - posY) * ddy }

                let dn = 0.0001
                let side = -1
                let first = true
                let prevDoor: DynamicCell = undefined
                for (let steps = 0; steps < this.maxRaySteps && this.spN > 0; steps++) {
                    const df = sideX < sideY ? sideX : sideY
                    if (mapX < 0 || mapY < 0 || mapX >= cols || mapY >= rows) break
                    const ci = mapY * cols + mapX
                    const spans = cells[ci]
                    const ns = spans.length
                    const pls = planes.length ? planes[ci] : undefined
                    // a door's frame: the walls on either side of the passage through a sliding door
                    const jambDoor = prevDoor && prevDoor.jamb && side != prevDoor.axis ? prevDoor : undefined
                    let facesDone = false
                    if (pls) {
                        // panels inside this cell: draw after the cell's near faces, before its floors
                        if (!first && ns) {
                            let texU0 = side == 0 ? posY + dn * rdy : posX + dn * rdx
                            texU0 -= Math.floor(texU0)
                            if ((side == 0 && rdx < 0) || (side == 1 && rdy > 0)) texU0 = 1 - texU0
                            const kn0 = k / dn
                            for (let i = 0; i < ns; i++) this.drawNearFaces(spans[i], texU0, dn, kn0, pz, hor, k, side == 1, x, jambDoor)
                        }
                        facesDone = true
                        this.drawPlanes(pls, dn, df, posX, posY, rdx, rdy, pz, hor, k, x)
                    }
                    if (ns) {
                        let texU = 0
                        if (!first) {
                            texU = side == 0 ? posY + dn * rdy : posX + dn * rdx
                            texU -= Math.floor(texU)
                            if ((side == 0 && rdx < 0) || (side == 1 && rdy > 0)) texU = 1 - texU
                        }
                        // draw order: spans around the eye first, then outward (nearer heights hide farther ones)
                        let firstAbove = ns
                        let lastBelow = -1
                        for (let i = 0; i < ns; i++) {
                            if (spans[i].b < pz) lastBelow = i
                            if (spans[i].a > pz) { firstAbove = i; break }
                        }
                        let n = 0
                        for (let i = lastBelow + 1; i < firstAbove; i++) ord[n++] = i
                        for (let i = firstAbove; i < ns; i++) ord[n++] = i
                        for (let i = lastBelow; i >= 0; i--) ord[n++] = i
                        const kn = k / dn, kf = k / df
                        for (let o = 0; o < n && this.spN > 0; o++) {
                            const sp = spans[ord[o]]
                            const spa = sp.a, spb = sp.b
                            // quick visibility test using only the outermost screen rows this span can cover
                            let occT = 0, occB = 0
                            if (spa > pz) { occT = spb >= Z_INF ? -1000 : hor - (spb - pz) * kn; occB = hor - (spa - pz) * kf }
                            else if (spb < pz) { occT = hor - (spb - pz) * kf; occB = spa <= -Z_INF ? 1000 : hor - (spa - pz) * kn }
                            else { occT = spb >= Z_INF ? -1000 : hor - (spb - pz) * kn; occB = spa <= -Z_INF ? 1000 : hor - (spa - pz) * kn }
                            occT = occT <= 0 ? 0 : occT >= SH ? SH : (occT + 0.5) | 0
                            occB = occB <= 0 ? 0 : occB >= SH ? SH : (occB + 0.5) | 0
                            if (occB <= spT[0] || occT >= spB[this.spN - 1] || occB <= occT) continue // hidden already
                            const bInf = spb >= Z_INF, aInf = spa <= -Z_INF
                            const ybn = bInf ? -1000 : hor - (spb - pz) * kn
                            const ybf = bInf ? -1000 : hor - (spb - pz) * kf
                            const yan = aInf ? 1000 : hor - (spa - pz) * kn
                            const yaf = aInf ? 1000 : hor - (spa - pz) * kf
                            if (!first && !facesDone) {
                                for (const pt of sp.parts) {
                                    let y0 = hor - (pt.b - pz) * kn, y1 = hor - (pt.a - pz) * kn
                                    y0 = y0 <= 0 ? 0 : y0 >= SH ? SH : (y0 + 0.5) | 0
                                    y1 = y1 <= 0 ? 0 : y1 >= SH ? SH : (y1 + 0.5) | 0
                                    if (y1 > y0) {
                                        const jt = jambDoor && pt.a >= jambDoor.storey * H - 0.01 && pt.b <= (jambDoor.storey + 1) * H + 0.01 ? jambDoor.jamb : pt.tex
                                        this.paintFace(y0, y1, jt, texU, dn, pz, hor, k, side == 1, x, pt.a, pt.b, pt.anchor)
                                    }
                                }
                            }
                            if (sp.b < pz && !aInf && sp.topCols || (aInf && sp.b < pz && sp.topCols)) {
                                let y0 = ybf <= 0 ? 0 : ybf >= SH ? SH : (ybf + 0.5) | 0
                                let y1 = ybn <= 0 ? 0 : ybn >= SH ? SH : (ybn + 0.5) | 0
                                if (y1 > y0) this.paintFlat(y0, y1, sp.b, sp.topCols, mapX, mapY, df, posX, posY, rdx, rdy, pz, hor, k, x)
                            }
                            if (sp.a > pz && !bInf && !aInf && sp.bottomCols) {
                                let y0 = yan <= 0 ? 0 : yan >= SH ? SH : (yan + 0.5) | 0
                                let y1 = yaf <= 0 ? 0 : yaf >= SH ? SH : (yaf + 0.5) | 0
                                if (y1 > y0) this.paintFlat(y0, y1, sp.a, sp.bottomCols, mapX, mapY, df, posX, posY, rdx, rdy, pz, hor, k, x)
                            }
                            if (sp.a > pz && bInf && sp.bottomCols) { // roof: infinite slab above
                                let y0 = yan <= 0 ? 0 : yan >= SH ? SH : (yan + 0.5) | 0
                                let y1 = yaf <= 0 ? 0 : yaf >= SH ? SH : (yaf + 0.5) | 0
                                if (y1 > y0) this.paintFlat(y0, y1, sp.a, sp.bottomCols, mapX, mapY, df, posX, posY, rdx, rdy, pz, hor, k, x)
                            }
                            this.occlude(occT, occB)
                        }
                    }
                    prevDoor = doorAt.length ? doorAt[ci] : undefined
                    dn = df
                    first = false
                    if (sideX < sideY) { sideX += ddx; mapX += stepX; side = 0 }
                    else { sideY += ddy; mapY += stepY; side = 1 }
                }
                this.tempScreen.setRows(x, col)
                if (step == 2 && x + 1 < SW) this.tempScreen.setRows(x + 1, col)
                // whatever is still open is sky
                const bx = (bgOffset + x) % SW
                for (let i = 0; i < this.spN; i++) {
                    const h = spB[i] - spT[i]
                    if (bgImg) helpers.imageBlit(this.tempScreen, x, spT[i], step, h, bgImg, bx, spT[i], 1, h, false, false)
                    else this.tempScreen.fillRect(x, spT[i], step, h, bgCol)
                }
                for (let i = 0; i < this.qN; i++)
                    helpers.imageBlit(this.tempScreen, x, this.qY[i], step, this.qH[i], this.qImg[i], this.qSX[i], this.qSY[i], 1, this.qSH[i], false, false)
                if (step == 2 && x + 1 < SW) {
                    const n = this.segN[x]
                    this.segN[x + 1] = n
                    for (let i = 0; i < n; i++) {
                        this.segA[(x + 1) * 32 + i] = this.segA[x * 32 + i]
                        this.segB[(x + 1) * 32 + i] = this.segB[x * 32 + i]
                        this.segQ[(x + 1) * 32 + i] = this.segQ[x * 32 + i]
                        this.segNum[(x + 1) * 32 + i] = this.segNum[x * 32 + i]
                    }
                }
            }
            const ts0 = control.micros()
            this.drawSprites()
            this.spriteMs = (control.micros() - ts0) / 1000
        }

        /** Remove screen rows [occT, occB) from the open ranges of the current column. */
        protected occlude(occT: number, occB: number) {
            if (occB <= occT) return
            const spT = this.spT, spB = this.spB
            let m = 0
            const NT = this.tmpT, NB = this.tmpB
            for (let i = 0; i < this.spN; i++) {
                const t = spT[i], b = spB[i]
                if (occB <= t || occT >= b) { NT[m] = t; NB[m] = b; m++; continue }
                if (occT > t) { NT[m] = t; NB[m] = occT; m++ }
                if (occB < b) { NT[m] = occB; NB[m] = b; m++ }
            }
            for (let i = 0; i < m; i++) { spT[i] = NT[i]; spB[i] = NB[i] }
            this.spN = m
        }

        /** The faces of one span on the near side of a cell, hiding what is behind them. */
        protected drawNearFaces(sp: SolidSpan, texU: number, dn: number, kn: number, pz: number, hor: number, k: number,
            shade: boolean, x: number, jambDoor: DynamicCell) {
            const H = this.world.storeyHeight
            for (const pt of sp.parts) {
                let y0 = hor - (pt.b - pz) * kn, y1 = hor - (pt.a - pz) * kn
                y0 = y0 <= 0 ? 0 : y0 >= SH ? SH : (y0 + 0.5) | 0
                y1 = y1 <= 0 ? 0 : y1 >= SH ? SH : (y1 + 0.5) | 0
                if (y1 > y0) {
                    const jt = jambDoor && pt.a >= jambDoor.storey * H - 0.01 && pt.b <= (jambDoor.storey + 1) * H + 0.01 ? jambDoor.jamb : pt.tex
                    this.paintFace(y0, y1, jt, texU, dn, pz, hor, k, shade, x, pt.a, pt.b, pt.anchor)
                }
            }
            let y0 = sp.b >= Z_INF ? 0 : hor - (sp.b - pz) * kn
            let y1 = sp.a <= -Z_INF ? SH : hor - (sp.a - pz) * kn
            y0 = y0 <= 0 ? 0 : y0 >= SH ? SH : (y0 + 0.5) | 0
            y1 = y1 <= 0 ? 0 : y1 >= SH ? SH : (y1 + 0.5) | 0
            // only parts were drawn; a span without parts (a plain slab side) still hides what's behind
            if (sp.parts.length) this.occlude(y0, y1)
        }

        protected plT: number[] = []
        protected plOrder: number[] = []

        /** Panels inside a cell (sliding doors, moving push walls), nearest first. */
        protected drawPlanes(pls: DynPlane[], dn: number, df: number, posX: number, posY: number, rdx: number, rdy: number,
            pz: number, hor: number, k: number, x: number) {
            const n = pls.length
            const T = this.plT, O = this.plOrder
            let m = 0
            for (let i = 0; i < n; i++) {
                const q = pls[i]
                let t = 0
                if (q.axis == 0) { if (rdx == 0) continue; t = (q.coord - posX) / rdx }
                else { if (rdy == 0) continue; t = (q.coord - posY) / rdy }
                if (t < dn - 0.0001 || t > df + 0.0001 || t <= 0.02) continue
                // insertion by distance
                let j = m
                while (j > 0 && T[j - 1] > t) { T[j] = T[j - 1]; O[j] = O[j - 1]; j-- }
                T[j] = t; O[j] = i
                m++
            }
            for (let o = 0; o < m && this.spN > 0; o++) {
                const q = pls[O[o]], t = T[o]
                const v = q.axis == 0 ? posY + t * rdy : posX + t * rdx
                if (v < q.lo || v > q.hi) continue
                let u = v - q.lo
                if (u < q.gap) continue // slid out of the way
                u -= q.gap
                if ((q.axis == 0 && rdx < 0) || (q.axis == 1 && rdy > 0)) u = 1 - u
                if (u < 0) u = 0
                const kt = k / t
                let y0 = hor - (q.z1 - pz) * kt, y1 = hor - (q.z0 - pz) * kt
                y0 = y0 <= 0 ? 0 : y0 >= SH ? SH : (y0 + 0.5) | 0
                y1 = y1 <= 0 ? 0 : y1 >= SH ? SH : (y1 + 0.5) | 0
                if (y1 <= y0) continue
                this.paintFace(y0, y1, q.tex, u, t, pz, hor, k, q.axis == 1, x, q.z0, q.z1, undefined)
                this.occlude(y0, y1)
            }
        }

        protected rowOf(y: number): number {
            if (y < 0) return 0
            if (y > SH) return SH
            return Math.ceil(y - 0.5)
        }

        drawSprites() {
            const posX = this.xFpx / fpx_scale
            const posY = this.yFpx / fpx_scale
            const dirX = Math.cos(this._angle), dirY = Math.sin(this._angle)
            const planeX = Math.sin(this._angle) * this._fov, planeY = -Math.cos(this._angle) * this._fov
            const invDet = 1 / (planeX * dirY - dirX * planeY)
            const visible: Sprite[] = []
            for (const spr of this.sprites) {
                if (!spr || (spr.flags & sprites.Flag.Invisible)) continue
                const sx = this.sprXFx8(spr) / fpx_scale - posX
                const sy = this.sprYFx8(spr) / fpx_scale - posY
                const tX = invDet * (dirY * sx - dirX * sy)
                const tY = invDet * (-planeY * sx + planeX * sy)
                this.angleSelfToSpr[spr.id] = Math.atan2(sx * fpx_scale, sy * fpx_scale)
                this.transformX[spr.id] = tX
                this.transformY[spr.id] = tY
                if (tY > 0.05) visible.push(spr)
            }
            visible.sort((a, b) => this.transformY[b.id] - this.transformY[a.id])
            for (const spr of visible)
                this.drawSprite(spr, 0, this.transformX[spr.id], this.transformY[spr.id], this.angleSelfToSpr[spr.id])
        }

        registerOnSpriteDirectionUpdate(handler: (spr: Sprite, dir: number) => void) {
            this.onSpriteDirectionUpdateHandler = handler
        }

        drawSprite(spr: Sprite, index: number, tX: number, tY: number, myAngle: number) {
            const H = this.world.storeyHeight
            const f = SWHalf / this._fov
            const k = f / H
            const pz = this.eyeZ()
            const hor = SHHalf + this.pitch
            const screenX = SWHalf * (1 - tX / tY) - this.cameraOffsetX
            const scale = k / tY                          // screen pixels per world pixel
            const sw = spr.width * scale
            const shH = spr.height * scale
            const left = screenX - sw / 2
            if (left >= SW || left + sw <= 0) return
            const bottomZ = this.spriteBottomZ(spr)
            const top = hor - (bottomZ + spr.height - pz) * scale

            const dirValue = ((Math.atan2(spr._vx as any as number, spr._vy as any as number) - myAngle) / Math.PI / 2 + 2 - .25)
            if (this.onSpriteDirectionUpdateHandler)
                this.onSpriteDirectionUpdateHandler(spr, dirValue)
            const texSpr = !this.spriteAnimations[spr.id] ? spr.image : this.spriteAnimations[spr.id].getFrameByDir(dirValue)

            const dq = Math.min(255, tY * 8) | 0
            const x0 = Math.max(0, Math.ceil(left - 0.5)), x1 = Math.min(SW, Math.ceil(left + sw - 0.5))
            const y0 = Math.max(0, this.rowOf(top)), y1 = Math.min(SH, this.rowOf(top + shH))
            const tw = texSpr.width, th = texSpr.height
            const occ = this.occ
            for (let x = x0; x < x1; x++) {
                let u = Math.floor((x + 0.5 - left) / sw * tw)
                if (u < 0) u = 0; else if (u >= tw) u = tw - 1
                // mark rows hidden by anything drawn nearer than the sprite
                occ.fill(0, y0, y1 - y0)
                const n = this.segN[x], base = x * 32
                const sh = this.segHor
                for (let i = 0; i < n; i++) {
                    const a = Math.max(y0, this.segA[base + i]), b = Math.min(y1, this.segB[base + i])
                    if (b <= a) continue
                    const num = this.segNum[base + i]
                    if (num == 0) {
                        if (this.segQ[base + i] > dq) continue
                        for (let y = a; y < b; y++) occ[y] = 1
                    } else {
                        // floors hide a sprite only if clearly nearer (so feet resting on them still show);
                        // ceilings hide it as soon as they are as near (so sprites upstairs don't poke through)
                        const margin = num > 0 ? 1 : 0
                        for (let y = a; y < b; y++) {
                            const q = (num / (y + 0.5 - sh) * 8) | 0
                            if (q + margin <= dq) occ[y] = 1
                        }
                    }
                }
                for (let y = y0; y < y1; y++) {
                    if (occ[y]) continue
                    let v = Math.floor((y + 0.5 - top) / shH * th)
                    if (v < 0) v = 0; else if (v >= th) v = th - 1
                    const c = texSpr.getPixel(u, v)
                    if (c) this.tempScreen.setPixel(x, y, c)
                }
            }

            // sayText and particles: drawn into the full screen at sprite position, then scaled into the view
            const sayRender = this.sayRederers[spr.id]
            const particle = this.spriteParticles[spr.id]
            if (!sayRender && !particle) return
            screen.fill(0)
            if (sayRender) {
                if (this.sayEndTimes[spr.id] && control.millis() > this.sayEndTimes[spr.id]) {
                    this.sayRederers[spr.id] = undefined
                } else {
                    this.tempSprite.x = SWHalf
                    this.tempSprite.y = SHHalf + 2
                    this.camera.drawOffsetX = 0
                    this.camera.drawOffsetY = 0
                    sayRender.draw(screen, this.camera, this.tempSprite)
                }
            }
            if (particle) {
                if (particle.lifespan) {
                    this.tempSprite.x = SWHalf
                    this.tempSprite.y = SHHalf + spr.height
                    this.camera.drawOffsetX = 0
                    this.camera.drawOffsetY = 0
                    particle.__draw(this.camera)
                } else {
                    this.spriteParticles[spr.id] = undefined
                }
            }
            const ratio = Math.roundWithPrecision(tY / 4, 2)   // world-to-screen ratio used by the original code
            if (ratio <= 0) return
            const height = SH / ratio
            helpers.imageBlit(
                this.tempScreen,
                screenX - SWHalf / ratio, top - height / 2, SW / ratio, height,
                screen,
                0, 0, SW, SH, true, false)
        }
    }

    //%fixedinstance
    export const raycastingRender = new Render.RayCastingRender()
}
