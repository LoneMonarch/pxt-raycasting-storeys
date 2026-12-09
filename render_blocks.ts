enum RCSpriteAttribute {
    ZOffset,
    ZPosition,
    ZVelocity,
    ZAcceleration
}
/**
 * A 2.5D Screen Render, using Raycasting algorithm
 **/
//% color=#03AA74 weight=1 icon="\uf1b2" //cube f1b2 , fold f279
//% groups='["Instance","Basic","Storeys","Dimension Z","Animate","Advanced"]'
//% block="3D Render"
namespace Render {
    export enum attribute {
        dirX,
        dirY,
        fov,
        wallZScale,
        //% block="pitch (look up/down)"
        pitch,
        //% block="eye height"
        eyeHeight,
        //% block="max step height"
        maxStep,
    }

    export class Animations {
        constructor(public frameInterval: number, public animations: Image[][]) {
        }

        msLast = 0
        index = 0
        iAnimation = 0
        getFrameByDir(dir: number): Image {
            if (control.millis() - this.msLast > this.frameInterval) {
                this.msLast = control.millis()
                this.index++
                this.iAnimation = Math.round((dir * this.animations.length)) % this.animations.length
                if (this.index >= this.animations[this.iAnimation].length)
                    this.index = 0
            }
            return this.animations[this.iAnimation][this.index]
        }
    }

    /**
     * Apply a directional image animations on a sprite
     * @param sprite the sprite to animate on
     * @param animations the directional animates
     */
    //% blockId=set_animation
    //% block="set $sprite=variables_get(mySprite) with animations$animations"
    //% animations.shadow=create_animation
    //% group="Animate"
    //% weight=101
    //% help=github:pxt-raycasting/docs/set-sprite-animations
    export function setSpriteAnimations(sprite: Sprite, animations: Animations) {
        raycastingRender.spriteAnimations[sprite.id] = animations
    }

    /**
     * Create a directional image animations, multi animations will applied to one round dirctions averagely, start from the left. 
     * The reason that directions start from left, is almost all Arcade out-of-box 1 or 2-dirction images are facing left, so that would be convient for using.
     * @param frameInterval the time between changes, eg: 150
     * @param frames1 animation, if this is the first of multi animation it will be used as left, others will 
     * @param frames2 optional, used for 2 or more dirctional
     * @param frames3 optional, used for 3 or more dirctional
     * @param frames4 optional, used for 4 or more dirctional
     */
    //% blockId=create_animation
    //% block="interval$frameInterval=timePicker animates:$frames1=animation_editor|| $frames2=animation_editor $frames3=animation_editor $frames4=animation_editor"
    //% inlineInputMode=inline
    //% group="Animate"
    //% weight=100
    //% help=github:pxt-raycasting/docs/create-animations
    export function createAnimations(frameInterval: number, frames1: Image[], frames2?: Image[], frames3?: Image[], frames4?: Image[]): Animations {
        const animationList = [frames1]
        if (frames2) animationList.push(frames2)
        if (frames3) animationList.push(frames3)
        if (frames4) animationList.push(frames4)
        return new Animations(frameInterval, animationList)
    }

    /**
     * Get the Render
     * @param img the image
     */
    //% group="Instance"
    //% blockId=rcRender_getRCRenderInstance block="raycasting render"
    //% expandableArgumentMode=toggle
    //% weight=100 
    //% blockHidden=true
    //% hidden=1
    export function getRCRenderInstance(): RayCastingRender {
        return raycastingRender
    }

    /**
     * Get the render Sprite, which create automatically, for physical collisions, and holding the view point.
     * You can consider it as "myself", and operate it like a usual sprite, eg.: position, speed, scale, collision, ...
     * But properties relative 3D, eg. ZOffset, ZPosition, viewAngle, and etc. are not in the Sprite class.
     */
    //% group="Instance"
    //% blockId=rcRender_getRenderSpriteVariable block="myself sprite"
    //% expandableArgumentMode=toggle
    //% blockSetVariable=mySprite
    //% weight=99
    //% help=github:pxt-raycasting/get-render-sprite-variable
    export function getRenderSpriteVariable(): Sprite {
        return raycastingRender.sprSelf
    }

    /**
     * Get the render Sprite, which create automatically, for physical collisions, and holding the view point.(but get/set view direction with dirX/dirY, which not in the Sprite class) 
     * You can consider it as "myself", and operate it like a usual sprite.
     * eg: position, speed, scale, collision, ...
     */
    //% group="Instance"
    //% blockId=rcRender_getRenderSpriteInstance block="myself sprite"
    //% expandableArgumentMode=toggle
    //% weight=98
    //% help=github:pxt-raycasting/docs/get-render-sprite-instance
    export function getRenderSpriteInstance(): Sprite {
        return raycastingRender.sprSelf
    }

    /**
     * Toggle current view mode
     */
    //% blockId=rcRender_toggleViewMode block="toggle current view mode"
    //% group="Basic"
    //% weight=90
    //% help=github:pxt-raycasting/docs/toggle-view-mode
    export function toggleViewMode() {
        raycastingRender.viewMode = raycastingRender.viewMode == ViewMode.tilemapView ? ViewMode.raycastingView : ViewMode.tilemapView
    }

    /**
     * Sets the ceiling tilemap to be rendered
     * @param ceillingMap The tilemap to be rendered as the ceiling.
     */
    //% blockId=rc_Render_setCeilingTilemap 
    //% block="set ceiling as $tilemap"
    //% group="Basic"
    //% weight=89
    //% tilemap.fieldEditor="tilemap"
    //% tilemap.fieldOptions.decompileArgumentAsString="true"
    //% tilemap.fieldOptions.filter="tile"
    //% tilemap.fieldOptions.taggedTemplate="tilemap"
    //% tilemap.fieldOptions.tileWidth=16
    //% help=tiles/set-tile-map
    export function setCeilingTilemap(tilemap: tiles.TileMapData) {
        if (tilemap && raycastingRender.map && (tilemap.width != raycastingRender.map.width || tilemap.height != raycastingRender.map.height)) {
            throw "ceiling tilemap dimensions do not match base map"
        }
        raycastingRender.ceilingMap = tilemap
        raycastingRender.ceilingTextures = tilemap ? tilemap.getTileset() : undefined
    }

    /**
     * Current view mode is the specific one?
     * @param viewMode
     */
    //% blockId=rcRender_isViewMode block="current is $viewMode"
    //% group="Basic"
    //% weight=88
    //% help=github:pxt-raycasting/docs/is-view-mode
    export function isViewMode(viewMode: ViewMode): boolean {
        return viewMode == raycastingRender.viewMode
    }

    /**
     * Set view mode
     * @param viewMode
     */
    //% blockId=rcRender_setViewMode block="set view mode $viewMode"
    //% group="Basic"
    //% weight=87
    //% help=github:pxt-raycasting/docs/set-view-mode
    export function setViewMode(viewMode: ViewMode) {
        raycastingRender.viewMode = viewMode
    }

    /**
     * Get render arribute
     * @param viewMode
     */
    //% group="Basic"
    //% block="get %attribute" 
    //% blockId=rcRender_getAttribute
    //% weight=83
    //% help=github:pxt-raycasting/docs/get-attribute
    export function getAttribute(attr: attribute): number {
        switch (attr) {
            case attribute.dirX:
                return raycastingRender.dirX
            case attribute.dirY:
                return raycastingRender.dirY
            case attribute.fov:
                return raycastingRender.fov
            case attribute.wallZScale:
                return raycastingRender.wallZScale
            case attribute.pitch:
                return raycastingRender.pitch
            case attribute.eyeHeight:
                return raycastingRender.eyeHeight
            case attribute.maxStep:
                return raycastingRender.maxStep
            default:
                return 0
        }
    }

    /**
     * Set render arribute
     * @param viewMode
     */
    //% group="Basic"
    //% block="set %attribute = %value" 
    //% blockId=rcRender_setAttribute
    //% weight=82
    //% help=github:pxt-raycasting/docs/set-attribute
    export function setAttribute(attr: attribute, value: number) {
        switch (attr) {
            case attribute.dirX:
                raycastingRender.dirX = value
                break
            case attribute.dirY:
                raycastingRender.dirY = value
                break
            case attribute.fov:
                if (value < 0) value = 0
                raycastingRender.fov = value
                break
            case attribute.wallZScale:
                if (value < 0) value = 0
                raycastingRender.wallZScale = value
                break
            case attribute.pitch:
                raycastingRender.pitch = Math.max(-60, Math.min(60, value))
                break
            case attribute.eyeHeight:
                raycastingRender.eyeHeight = Math.max(1, value)
                break
            case attribute.maxStep:
                raycastingRender.maxStep = Math.max(0, value)
                break
            default:
        }
    }

    /**
     * Get default FOV (field of view) value
     * @param viewMode
     */
    //% group="Basic"
    //% block="defaultFov"
    //% blockId=rcRender_getDefaultFov
    //% weight=81
    //% help=github:pxt-raycasting/docs/get-default-fov
    export function getDefaultFov(): number {
        return defaultFov
    }

    /**
     * Set view angle
     * @param angle, unit: degree 0~360
     */
    //% blockId=rcRender_setViewAngleInDegree block="set view angle$angle"
    //% angle.min=0 angle.max=360 angle.defl=90
    //% group="Basic"
    //% weight=80
    //% help=github:pxt-raycasting/docs/set-view-angle-in-degree
    export function setViewAngleInDegree(angle: number) {
        raycastingRender.viewAngle = angle * Math.PI / 180
    }

    /**
     * Set view angle by dirX and dirY
     * @param dirX
     * @param dirY
     */
    //% blockId=rcRender_setViewAngle block="set view angle by dirX%dirX and dirY%dirY"
    //% group="Basic"
    //% weight=79
    //% help=github:pxt-raycasting/docs/set-view-angle
    export function setViewAngle(dirX: number, dirY: number) {
        raycastingRender.viewAngle = Math.atan2(dirY, dirX)
    }

    /**
     * Set floating offset height for a sprite at Z direction
     * @param sprite
     * @param Zoffset Negative floats down, affirmative goes up
     * @param duration moving time, 0 for immediately, unit: ms
     */
    //% blockId=rcRender_setZOffset block="set Sprite %spr=variables_get(mySprite) floating %offset pixels|| duration $duration=timePicker|ms "
    //% offset.min=-100 offset.max=100 offset.defl=8
    //% duration.min=0 duration.max=5000 duration.defl=0
    //% group="Dimension Z"
    //% weight=77
    //% blockHidden
    //% help=github:pxt-raycasting/docs/set-z-offset
    export function setZOffset(sprite: Sprite, offset: number, duration?: number) {
        raycastingRender.setZOffset(sprite, offset, duration)
    }

    /**
     * Set arribute of a Sprite
     * @param spr Sprite
     * @param attr RCSpriteAttribute
     */
    //% group="Dimension Z"
    //% block="set Sprite %spr=variables_get(mySprite) %attribute = %value"
    //% blockId=rcRender_setSpriteAttribute
    //% weight=75
    //% help=github:pxt-raycasting/docs/set-sprite-attribute
    export function setSpriteAttribute(spr: Sprite, attr: RCSpriteAttribute, value: number) {
        switch (attr) {
            case RCSpriteAttribute.ZOffset:
                raycastingRender.setZOffset(spr, value, 0)
                break
            case RCSpriteAttribute.ZPosition:
                raycastingRender.getMotionZ(spr).p = tofpx(value)
                break
            case RCSpriteAttribute.ZVelocity:
                raycastingRender.getMotionZ(spr).v = tofpx(value)
                break
            case RCSpriteAttribute.ZAcceleration:
                raycastingRender.getMotionZ(spr).a = tofpx(value)
                break
            default:
        }
    }

    /**
     * Get arribute of a Sprite
     * @param spr Sprite
     * @param attr RCSpriteAttribute
     */
    //% group="Dimension Z"
    //% block="get Sprite %spr=variables_get(mySprite) %attribute"
    //% blockId=rcRender_getSpriteAttribute
    //% weight=74
    //% help=github:pxt-raycasting/docs/get-sprite-attribute
    export function getSpriteAttribute(spr: Sprite, attr: RCSpriteAttribute): number {
        switch (attr) {
            case RCSpriteAttribute.ZOffset:
                return raycastingRender.getMotionZ(spr).offset / 256
            case RCSpriteAttribute.ZPosition:
                return raycastingRender.getMotionZ(spr).p / 256
            case RCSpriteAttribute.ZVelocity:
                return raycastingRender.getMotionZ(spr).v / 256
            case RCSpriteAttribute.ZAcceleration:
                return raycastingRender.getMotionZ(spr).a / 256
            default:
                return 0
        }
    }

    /**
     * Check if 2 sprites overlaps each another in Z dimension
     * Best work together with sprites.onOverlap(kind1, kind2)
     * @param sprite1
     * @param sprite2
     */
    //% blockId=rcRender_isSpritesOverlapZ
    //% block="is sprites $sprite1=variables_get(mySprite) and $sprite2=variables_get(mySprite2) overlaps in Z dimension"
    //% group="Dimension Z"
    //% weight=71
    //% help=github:pxt-raycasting/docs/is-sprites-overlap-z
    export function isSpritesOverlapZ(sprite1: Sprite, sprite2: Sprite): boolean {
        return raycastingRender.isOverlapZ(sprite1, sprite2)
    }

    /**
     * Make sprite jump, with specific height and duration
     * Jump can only happened when sprite is standing, current height = its offset .
     * @param sprite
     * @param height jump height in pixel
     * @param duration hover time span, unit: ms
     */
    //% blockId=rcRender_jumpWithHeightAndDuration block="Sprite %spr=variables_get(mySprite) jump, with height $height duration $duration=timePicker|ms "
    //% height.min=0 height.max=100 height.defl=16
    //% duration.min=50 duration.max=5000 duration.defl=500
    //% group="Dimension Z"
    //% weight=70
    //% help=github:pxt-raycasting/docs/jump-with-height-and-duration
    export function jumpWithHeightAndDuration(sprite: Sprite, height: number, duration: number) {
        raycastingRender.jumpWithHeightAndDuration(sprite, height, duration)
    }

    /**
     * Make sprite jump, with specific speed and acceleration
     * Simular with Move block, but jump can only happened when sprite is standing, current height = its offset.
     * @param sprite
     * @param v vetical speed, unit: pixel/s
     * @param a vetical acceleration, unit: pixel/s²
     */
    //% blockId=rcRender_jump block="Sprite %spr=variables_get(mySprite) jump||, with speed $v=spriteSpeedPicker acceleration $a"
    //% v.min=-100 v.max=100 v.defl=60
    //% a.min=-1000 a.max=1000 a.defl=-250
    //% group="Dimension Z"
    //% weight=68
    //% help=github:pxt-raycasting/docs/jump
    export function jump(sprite: Sprite, v?: number, a?: number) {
        raycastingRender.jump(sprite, v, a)
    }

    /**
     * Make sprite jump, with specific speed and acceleration
     * @param sprite
     * @param v vetical speed, unit: pixel/s
     * @param a vetical acceleration, unit: pixel/s²
     */
    //% blockId=rcRender_move block="Sprite %spr=variables_get(mySprite) move, with speed $v=spriteSpeedPicker|| acceleration $a"
    //% v.min=-200 v.max=200 v.defl=60
    //% a.min=-1000 a.max=1000 a.defl=-250
    //% group="Dimension Z"
    //% weight=66
    //% help=github:pxt-raycasting/docs/move
    export function move(sprite: Sprite, v?: number, a?: number) {
        raycastingRender.move(sprite, v, a)
    }

    /**
     * Control the self sprite using the direction buttons from the controller. 
     * To stop controlling self sprite, pass 0 for v and va.
     *
     * @param v The velocity used for forward/backword movement when up/down is pressed, in pixel/s
     * @param va The angle velocity used for turn view direction when left/right is pressed, in radian/s.
     */
    //% blockId="rcRender_moveWithController" block="move with buttons velocity $v|| turn speed $va camera sway$cameraSway pixels"
    //% weight=60
    //% expandableArgumentMode="toggle"
    //% v.defl=2 va.defl=3
    //% group="Advanced"
    //% v.shadow="spriteSpeedPicker"
    //% va.shadow="spriteSpeedPicker"
    //% help=github:pxt-raycasting/docs/move-with-controller
    export function moveWithController(v: number = 2, va: number = 3, cameraSway?: number) {
        raycastingRender.velocity = v
        raycastingRender.velocityAngle = va
        if (cameraSway != undefined)
            raycastingRender.cameraSway = cameraSway | 0
    }

    /**
     * Render takeover all sprites in current scene
     * Render will call this automatically, but maybe not in time enough.
     * If you saw sprite draw at its tilemap position on screen, call this just after created the sprite.
     */
    //% blockId=rcRender_takeoverSceneSprites 
    //% block="takeover sprites in scene"
    //% group="Advanced"
    //% weight=49
    //% help=github:pxt-raycasting/docs/takeover-scene-sprites
    export function takeoverSceneSprites() {
        raycastingRender.takeoverSceneSprites()
    }

    /**
     * Run on sprite dirction updated, present view point to Sprite facing dirction, or which angle you see of the sprite.
     * Just using with other animation extensions, to set proper Image for sprite.
     * Not required, if you have used the set animations block provided.
     * @param dir It is a float number, 0~1 corresponds to 0~360°, suggest use Math.round(dir*dirAniTotalCount)%dirAniTotalCount to get index of direction
     */
    //% blockId=rcRender_registerOnSpriteDirectionUpdateHandler
    //% block="run code when sprite $spr dirction updated to $dir"
    //% draggableParameters
    //% group="Advanced"
    //% weight=48
    //% help=github:pxt-raycasting/docs/register-on-sprite-direction-update-handler
    export function registerOnSpriteDirectionUpdateHandler(handler: (spr: Sprite, dir: number) => void) {
        raycastingRender.registerOnSpriteDirectionUpdate(handler)
    }

    //////////////////////////// Storeys ////////////////////////////

    /**
     * Use a tilemap as one storey (floor level) of the 3D world. Storey 0 is the normal
     * scene tilemap; storey 1 sits one wall-height above it, and so on.
     * Every storey must be the same size as storey 0.
     * Wall tiles are full-height walls on that storey. Other tiles are floors,
     * except holes (see "set tile as hole"), which leave the storey open so you can
     * see and drop down to the storey below - use them over staircases and balconies.
     * @param storey storey number, 1 or more (0 sets the scene tilemap)
     * @param tilemap the tilemap for that storey
     */
    //% blockId=rcRender_setStoreyTilemap
    //% block="set storey $storey to $tilemap"
    //% storey.min=0 storey.max=7 storey.defl=1
    //% tilemap.fieldEditor="tilemap"
    //% tilemap.fieldOptions.decompileArgumentAsString="true"
    //% tilemap.fieldOptions.filter="tile"
    //% tilemap.fieldOptions.taggedTemplate="tilemap"
    //% tilemap.fieldOptions.tileWidth=16
    //% group="Storeys"
    //% weight=100
    //% help=github:pxt-raycasting/docs/set-storey-tilemap
    export function setStoreyTilemap(storey: number, tilemap: tiles.TileMapData) {
        storey = Math.max(0, storey | 0)
        if (storey == 0) {
            tiles.setCurrentTilemap(tilemap)
            return
        }
        raycastingRender.world.setStorey(storey, tilemap)
    }

    /**
     * Raise the floor of every tile that looks like this one. Use small heights
     * (for example 4, 8, 12) on a row of tiles to make stairs, or a height bigger than
     * the max step height to make a low block or crate you can't walk onto.
     * @param tile the tile
     * @param height floor height in pixels, 0 up to the storey height (16)
     */
    //% blockId=rcRender_setTileFloorHeight
    //% block="set tile $tile floor height to $height"
    //% tile.shadow=tileset_tile_picker
    //% tile.decompileIndirectFixedInstances=true
    //% height.min=0 height.max=16 height.defl=4
    //% group="Storeys"
    //% weight=95
    //% help=github:pxt-raycasting/docs/set-tile-floor-height
    export function setTileFloorHeight(tile: Image, height: number) {
        raycastingRender.world.getProps(tile, true).floorHeight = height
        raycastingRender.world.dirty = true
    }

    /**
     * Make every tile that looks like this one a hole: on storeys above storey 0 it has
     * no floor, so you can look down through it and fall to the storey below.
     * Put holes above staircases so you have room to climb up.
     * @param tile the tile
     */
    //% blockId=rcRender_setTileHole
    //% block="set tile $tile as hole"
    //% tile.shadow=tileset_tile_picker
    //% tile.decompileIndirectFixedInstances=true
    //% group="Storeys"
    //% weight=94
    //% help=github:pxt-raycasting/docs/set-tile-hole
    export function setTileHole(tile: Image) {
        raycastingRender.world.getProps(tile, true).hole = true
        raycastingRender.world.dirty = true
    }

    /**
     * Choose the image drawn on the underside of a floor tile - the ceiling you see
     * when you stand on the storey below it.
     * @param tile the floor tile
     * @param underside the image to show from below
     */
    //% blockId=rcRender_setTileUnderside
    //% block="set tile $tile underside to $underside"
    //% tile.shadow=tileset_tile_picker
    //% tile.decompileIndirectFixedInstances=true
    //% underside.shadow=tileset_tile_picker
    //% group="Storeys"
    //% weight=93
    //% help=github:pxt-raycasting/docs/set-tile-underside
    export function setTileUnderside(tile: Image, underside: Image) {
        raycastingRender.world.getProps(tile, true).underside = underside
        raycastingRender.world.dirty = true
    }

    /**
     * Set how thick the floors of upper storeys are. The slab hangs down from the floor
     * line into the storey below, so floors and stairs stay at the same height but ceilings
     * get weight. The player needs 12 pixels of headroom, so with the normal storey height
     * of 16, keep this at 4 or less where the player walks underneath.
     * @param thickness slab thickness in pixels, 0 for paper-thin floors
     */
    //% blockId=rcRender_setFloorThickness
    //% block="set floor thickness to $thickness"
    //% thickness.min=0 thickness.max=15 thickness.defl=3
    //% group="Storeys"
    //% weight=92
    //% help=github:pxt-raycasting/docs/set-floor-thickness
    export function setFloorThickness(thickness: number) {
        raycastingRender.world.slabThickness = thickness
        raycastingRender.world.dirty = true
    }

    /**
     * Give every tile that looks like this one its own floor thickness, instead of the
     * one set with "set floor thickness". Use it for thin catwalks or heavy concrete.
     * @param tile the floor tile
     * @param thickness slab thickness in pixels
     */
    //% blockId=rcRender_setTileThickness
    //% block="set tile $tile floor thickness to $thickness"
    //% tile.shadow=tileset_tile_picker
    //% tile.decompileIndirectFixedInstances=true
    //% thickness.min=0 thickness.max=15 thickness.defl=1
    //% group="Storeys"
    //% weight=91
    //% help=github:pxt-raycasting/docs/set-tile-thickness
    export function setTileThickness(tile: Image, thickness: number) {
        raycastingRender.world.getProps(tile, true).thickness = thickness
        raycastingRender.world.dirty = true
    }

    /**
     * Choose the image drawn on the side of a floor slab, the band you see at the edge
     * of a balcony or around a hole. Without this, the underside image is used.
     * @param tile the floor tile
     * @param edge the image for the slab's side
     */
    //% blockId=rcRender_setTileEdge
    //% block="set tile $tile edge to $edge"
    //% tile.shadow=tileset_tile_picker
    //% tile.decompileIndirectFixedInstances=true
    //% edge.shadow=tileset_tile_picker
    //% group="Storeys"
    //% weight=91
    //% help=github:pxt-raycasting/docs/set-tile-edge
    export function setTileEdge(tile: Image, edge: Image) {
        raycastingRender.world.getProps(tile, true).edge = edge
        raycastingRender.world.dirty = true
    }

    /**
     * Put a sprite on a storey, standing on the floor there.
     * New sprites start at the same height as "myself", so call this for sprites
     * that should start on another storey.
     */
    //% blockId=rcRender_setSpriteStorey
    //% block="put $spr=variables_get(mySprite) on storey $storey"
    //% storey.min=0 storey.max=7 storey.defl=1
    //% group="Storeys"
    //% weight=90
    //% help=github:pxt-raycasting/docs/set-sprite-storey
    export function setSpriteStorey(spr: Sprite, storey: number) {
        raycastingRender.setSpriteStorey(spr, storey)
    }

    /**
     * The storey a sprite is on (0 is the ground storey).
     */
    //% blockId=rcRender_getSpriteStorey
    //% block="storey of $spr=variables_get(mySprite)"
    //% group="Storeys"
    //% weight=89
    //% help=github:pxt-raycasting/docs/get-sprite-storey
    export function getSpriteStorey(spr: Sprite): number {
        return raycastingRender.getSpriteStorey(spr)
    }

    /**
     * The height in pixels of the floor a sprite is standing on.
     */
    //% blockId=rcRender_getSpriteFloorZ
    //% block="floor height under $spr=variables_get(mySprite)"
    //% group="Storeys"
    //% weight=88
    //% help=github:pxt-raycasting/docs/get-sprite-floor-z
    export function getSpriteFloorZ(spr: Sprite): number {
        return raycastingRender.getBaseZ(spr)
    }

    /**
     * Run code when a sprite moves onto a different storey (by stairs or by falling).
     */
    //% blockId=rcRender_onStoreyChanged
    //% block="on $sprite moved to storey $storey"
    //% draggableParameters="reporter"
    //% group="Storeys"
    //% weight=87
    //% help=github:pxt-raycasting/docs/on-storey-changed
    export function onStoreyChanged(handler: (sprite: Sprite, storey: number) => void) {
        raycastingRender.registerOnStoreyChanged(handler)
    }

    /**
     * Change a tile on any storey while the game runs, then update the 3D world.
     */
    //% blockId=rcRender_setStoreyTileAt
    //% block="on storey $storey set $location=mapgettile to $tile||wall $wall"
    //% storey.min=0 storey.max=7 storey.defl=0
    //% tile.shadow=tileset_tile_picker
    //% tile.decompileIndirectFixedInstances=true
    //% group="Storeys"
    //% weight=80
    //% help=github:pxt-raycasting/docs/set-storey-tile-at
    export function setStoreyTileAt(storey: number, location: tiles.Location, tile: Image, wall?: boolean) {
        const w = raycastingRender.world
        const map = w.storeys[storey | 0]
        if (!map || !location) return
        const ts = map.getTileset()
        let index = ts.indexOf(tile)
        if (index < 0) {
            for (let i = 0; i < ts.length; i++) if (ts[i].equals(tile)) { index = i; break }
        }
        if (index < 0) { index = ts.length; ts.push(tile) }
        map.setTile(location.column, location.row, index)
        if (wall !== undefined) map.setWall(location.column, location.row, wall)
        w.dirty = true
    }

    /**
     * Update the 3D world after changing tiles with the normal tilemap blocks.
     */
    //% blockId=rcRender_refreshStoreys
    //% block="refresh storeys"
    //% group="Storeys"
    //% weight=79
    //% help=github:pxt-raycasting/docs/refresh-storeys
    export function refreshStoreys() {
        raycastingRender.world.dirty = true
    }

    /**
     * Turn the wall tile at a location into a door. Doors start closed.
     * Sliding doors move sideways like in classic 3D shooters; the other styles go up into the
     * ceiling or down into the floor.
     */
    //% blockId=rcRender_makeDoor
    //% block="make door at $location=mapgettile on storey $storey||style $style seconds to open $seconds"
    //% storey.min=0 storey.max=7 storey.defl=0
    //% seconds.defl=0.6
    //% group="Doors and lifts"
    //% weight=60
    //% help=github:pxt-raycasting/docs/make-door
    export function makeDoor(location: tiles.Location, storey: number, style?: DoorStyle, seconds?: number) {
        if (!location) return
        if (style === undefined) style = DoorStyle.Slide
        if (seconds === undefined) seconds = 0.6
        raycastingRender.world.addDoor(storey | 0, location.column, location.row, style, Math.max(0, seconds))
    }

    /**
     * Open or close a door made with "make door".
     */
    //% blockId=rcRender_setDoorOpen
    //% block="set door at $location=mapgettile on storey $storey open $open"
    //% storey.min=0 storey.max=7 storey.defl=0
    //% open.shadow=toggleOnOff open.defl=true
    //% group="Doors and lifts"
    //% weight=59
    //% help=github:pxt-raycasting/docs/set-door-open
    export function setDoorOpen(location: tiles.Location, storey: number, open: boolean) {
        if (!location) return
        const d = raycastingRender.world.findDynamic(storey | 0, location.column, location.row)
        if (d && d.kind == DYN_DOOR) d.target = open ? 1 : 0
    }

    /**
     * Is a door open (or opening)?
     */
    //% blockId=rcRender_isDoorOpen
    //% block="door at $location=mapgettile on storey $storey is open"
    //% storey.min=0 storey.max=7 storey.defl=0
    //% group="Doors and lifts"
    //% weight=58
    //% help=github:pxt-raycasting/docs/is-door-open
    export function isDoorOpen(location: tiles.Location, storey: number): boolean {
        if (!location) return false
        const d = raycastingRender.world.findDynamic(storey | 0, location.column, location.row)
        return !!d && d.kind == DYN_DOOR && d.target > 0.5
    }

    /**
     * Texture for the walls either side of a sliding door (its frame).
     * Applies to doors made after this block.
     */
    //% blockId=rcRender_setDoorFrame
    //% block="set door frame texture $frame=screen_image_picker"
    //% group="Doors and lifts"
    //% weight=57
    //% help=github:pxt-raycasting/docs/set-door-frame
    export function setDoorFrame(frame: Image) {
        raycastingRender.world.doorJamb = frame
    }

    /**
     * Slide the wall tile at a location along the floor, like a secret wall.
     * It stops early at another wall. It becomes an ordinary wall where it stops.
     * Nothing happens if it can't move (use "can push wall" to check first).
     */
    //% blockId=rcRender_pushWall
    //% block="push wall at $location=mapgettile on storey $storey $direction by $tiles tiles||seconds per tile $seconds"
    //% storey.min=0 storey.max=7 storey.defl=0
    //% tiles.min=1 tiles.defl=2
    //% seconds.defl=0.5
    //% group="Doors and lifts"
    //% weight=56
    //% help=github:pxt-raycasting/docs/push-wall
    export function pushWall(location: tiles.Location, storey: number, direction: WallDirection, tiles: number, seconds?: number) {
        if (!location) return
        if (seconds === undefined) seconds = 0.5
        raycastingRender.world.pushWall(storey | 0, location.column, location.row, direction, Math.max(1, tiles | 0), Math.max(0, seconds))
    }

    /**
     * Could the wall tile at a location slide at least one tile in a direction right now?
     * False if it isn't a wall, is already moving, or the next tile isn't free floor.
     */
    //% blockId=rcRender_canPushWall
    //% block="can push wall at $location=mapgettile on storey $storey $direction"
    //% storey.min=0 storey.max=7 storey.defl=0
    //% group="Doors and lifts"
    //% weight=55
    //% help=github:pxt-raycasting/docs/can-push-wall
    export function canPushWall(location: tiles.Location, storey: number, direction: WallDirection): boolean {
        if (!location) return false
        return raycastingRender.world.pushDistance(storey | 0, location.column, location.row, direction, 1) > 0
    }

    /**
     * Make the floor tile at a location into a lift that moves between two floor heights
     * (in pixels above the storey's floor; one storey is 16). Lifts start down.
     * To ride up to the storey above, put a hole tile above the lift.
     */
    //% blockId=rcRender_makeLift
    //% block="make lift at $location=mapgettile on storey $storey from height $low to $high||seconds $seconds"
    //% storey.min=0 storey.max=7 storey.defl=0
    //% low.defl=0 high.defl=16
    //% seconds.defl=2
    //% group="Doors and lifts"
    //% weight=54
    //% help=github:pxt-raycasting/docs/make-lift
    export function makeLift(location: tiles.Location, storey: number, low: number, high: number, seconds?: number) {
        if (!location) return
        if (seconds === undefined) seconds = 2
        raycastingRender.world.addLift(storey | 0, location.column, location.row, low, high, Math.max(0, seconds))
    }

    /**
     * Send a lift up or down. Anything standing on it rides along.
     */
    //% blockId=rcRender_moveLift
    //% block="move lift at $location=mapgettile on storey $storey $position"
    //% storey.min=0 storey.max=7 storey.defl=0
    //% group="Doors and lifts"
    //% weight=53
    //% help=github:pxt-raycasting/docs/move-lift
    export function moveLift(location: tiles.Location, storey: number, position: LiftPosition) {
        if (!location) return
        const d = raycastingRender.world.findDynamic(storey | 0, location.column, location.row)
        if (d && d.kind == DYN_LIFT) d.target = position == LiftPosition.Up ? 1 : 0
    }

    /**
     * Is a lift at the top (or heading there)?
     */
    //% blockId=rcRender_isLiftUp
    //% block="lift at $location=mapgettile on storey $storey is up"
    //% storey.min=0 storey.max=7 storey.defl=0
    //% group="Doors and lifts"
    //% weight=52
    //% help=github:pxt-raycasting/docs/is-lift-up
    export function isLiftUp(location: tiles.Location, storey: number): boolean {
        if (!location) return false
        const d = raycastingRender.world.findDynamic(storey | 0, location.column, location.row)
        return !!d && d.kind == DYN_LIFT && d.target > 0.5
    }

    /**
     * Choose how a door, secret wall or lift moves: at a steady speed, smoothly,
     * speeding up, slowing down, or bouncing at the end. It applies from its next move.
     */
    //% blockId=rcRender_setMotionEasing
    //% block="set motion of door or lift at $location=mapgettile on storey $storey to $easing"
    //% storey.min=0 storey.max=7 storey.defl=0
    //% group="Doors and lifts"
    //% weight=51
    //% help=github:pxt-raycasting/docs/set-motion-easing
    export function setMotionEasing(location: tiles.Location, storey: number, easing: Easing) {
        if (!location) return
        const d = raycastingRender.world.findDynamic(storey | 0, location.column, location.row)
        if (d) d.easing = easing
    }

    /**
     * Shape a progress value from 0 to 1 with an easing curve, for your own animations.
     * The result is 0 at 0 and 1 at 1.
     */
    //% blockId=rcRender_ease
    //% block="ease $progress with $easing"
    //% progress.defl=0.5
    //% group="Doors and lifts"
    //% weight=50
    //% help=github:pxt-raycasting/docs/ease
    export function ease(progress: number, easing: Easing): number {
        return easeValue(easing, progress)
    }

    /**
     * Darken faces seen from one side, to make corners easier to see.
     * Give a list of 16 colours: entry n is the colour used instead of colour n.
     */
    //% blockId=rcRender_setSideShade
    //% block="set side shading colours $colours"
    //% group="Storeys"
    //% weight=70
    //% advanced=true
    export function setSideShade(colours: number[]) {
        raycastingRender.sideShade = colours && colours.length >= 16 ? colours : undefined
        raycastingRender.resetShade()
    }

    /**
     * Darken the undersides and edges of floor slabs so ceilings look heavy.
     * Give a list of 16 colours: entry n is the colour used instead of colour n.
     * An empty list turns it off.
     */
    //% blockId=rcRender_setUndersideShade
    //% block="set underside shading colours $colours"
    //% group="Storeys"
    //% weight=69
    //% advanced=true
    export function setUndersideShade(colours: number[]) {
        Render.undersideShade = colours && colours.length >= 16 ? colours : undefined
        Render.clearDarkTextures()
        raycastingRender.resetShade()
        raycastingRender.world.dirty = true
    }

    /**
     * Fast mode draws every other screen column (twice as wide). It is about twice as fast:
     * use it on handheld consoles or slow computers.
     */
    //% blockId=rcRender_setFastMode
    //% block="set fast mode $on"
    //% on.shadow=toggleOnOff on.defl=true
    //% group="Basic"
    //% weight=78
    //% help=github:pxt-raycasting/docs/set-fast-mode
    export function setFastMode(on: boolean) {
        raycastingRender.columnWidth = on ? 2 : 1
    }
}
