// Dynamic cells: doors, secret (push) walls and lifts.
//
// Each one animates a value `open` from 0 to 1 over `duration` seconds. While it moves,
// the world rebuilds only the map cells it touches:
//   - door, style slide: a thin panel in the middle of the cell that slides sideways
//     (drawn as a "plane" inside the cell, Wolfenstein style), with an optional jamb texture
//   - door, style rise / sink: the wall itself moves up into the ceiling or down into the floor
//   - push wall: a whole wall block slides one or more tiles along a corridor, then becomes
//     an ordinary wall tile again at its new place
//   - lift: a floor whose height moves between two values; sprites standing on it ride along

namespace Render {
    export enum DoorStyle {
        //% block="slide sideways"
        Slide = 0,
        //% block="rise into ceiling"
        Rise = 1,
        //% block="sink into floor"
        Sink = 2
    }

    export enum WallDirection {
        //% block="up (north)"
        North = 0,
        //% block="right (east)"
        East = 1,
        //% block="down (south)"
        South = 2,
        //% block="left (west)"
        West = 3
    }

    export enum LiftPosition {
        //% block="up"
        Up = 1,
        //% block="down"
        Down = 0
    }

    export enum Easing {
        //% block="linear"
        Linear = 0,
        //% block="smooth"
        Smooth = 1,
        //% block="speed up"
        EaseIn = 2,
        //% block="slow down"
        EaseOut = 3,
        //% block="bounce"
        Bounce = 4
    }

    /** Shape a 0..1 progress value with an easing curve. Always 0 at 0 and 1 at 1. */
    export function easeValue(easing: Easing, t: number): number {
        if (t <= 0) return 0
        if (t >= 1) return 1
        switch (easing) {
            case Easing.Smooth: return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)
            case Easing.EaseIn: return t * t
            case Easing.EaseOut: return 1 - (1 - t) * (1 - t)
            case Easing.Bounce: {
                // the classic "bounce out": lands, then two smaller hops
                const n = 7.5625, k = 2.75
                if (t < 1 / k) return n * t * t
                if (t < 2 / k) { t -= 1.5 / k; return n * t * t + 0.75 }
                if (t < 2.5 / k) { t -= 2.25 / k; return n * t * t + 0.9375 }
                t -= 2.625 / k
                return n * t * t + 0.984375
            }
            default: return t
        }
    }

    export const DYN_DOOR = 1
    export const DYN_PUSHWALL = 2
    export const DYN_LIFT = 3

    export class DynamicCell {
        kind = 0
        storey = 0
        c = 0
        r = 0
        style = DoorStyle.Slide
        /** slide doors: 0 = panel is the plane x = c + 0.5 (you walk through along x), 1 = plane y = r + 0.5 */
        axis = 0
        /** 0..1 progress, and where it is heading */
        open = 0
        target = 0
        /** seconds for a full move */
        duration = 1
        /** held still (something is in the way) */
        held = false
        /** shaping of each move (from wherever it was to its target) */
        easing = Easing.Linear
        // the current move: where it started (raw progress and shaped position) and where it goes
        segOpen = 0
        segPos = 0
        segTarget = 0
        tex: Image = undefined
        jamb: Image = undefined
        floorImg: Image = undefined
        floorProps: StoreyTileProps = undefined
        floorIndex = -1
        wallIndex = -1
        // lifts: floor height at open = 0 and open = 1, above the storey's base
        low = 0
        high = 0
        // push walls
        dx = 0
        dy = 0
        dist = 0
        constructor() { }
        /**
         * Shaped position 0..1. Each move is eased on its own, from the position it started at
         * to its target, so reversing half way doesn't jump.
         */
        pos(): number {
            if (this.easing == Easing.Linear) return this.open
            const span = this.segTarget - this.segOpen
            if (span == 0) return this.open
            const s = (this.open - this.segOpen) / span
            if (s >= 1) return this.segTarget
            return this.segPos + (this.segTarget - this.segPos) * easeValue(this.easing, s)
        }
        /** Start a new eased move if the target changed. */
        syncMove() {
            if (this.target == this.segTarget) return
            this.segPos = this.pos()
            this.segOpen = this.open
            this.segTarget = this.target
        }
        moving(): boolean {
            return this.open != this.target && !this.held
        }
    }

    /** What a dynamic cell changes about one map cell on one storey. */
    export class CellOverride {
        /** treat the cell as open floor with this texture (instead of a wall) */
        floor: Image = undefined
        floorProps: StoreyTileProps = undefined
        /** extra solid panel (rise / sink doors) */
        panelA = 0
        panelB = 0
        panelTex: Image = undefined
        panelAnchor = 0
        /** lift: absolute height of the floor top */
        liftTop: number = undefined
        /** collision-only solid band (slide doors and push walls, which are drawn as planes) */
        blockA = 0
        blockB = 0
        constructor() { }
    }

    /** A flat vertical panel inside a map cell: x = coord (axis 0) or y = coord (axis 1), in tile units. */
    export class DynPlane {
        /** part of the panel (from lo) that has slid away */
        gap = 0
        constructor(public axis: number, public coord: number, public lo: number, public hi: number,
            public z0: number, public z1: number, public tex: Image) { }
    }
}
