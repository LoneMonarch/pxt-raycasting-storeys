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
        /** shaping of the motion: maps 0..1 progress to 0..1 position; undefined = linear */
        easing: (t: number) => number = undefined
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
        pos(): number {
            const t = this.open
            if (!this.easing || t <= 0 || t >= 1) return t
            return this.easing(t)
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
