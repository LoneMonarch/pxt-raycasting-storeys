// Multi-storey world model for the raycasting render.
//
// A level is a stack of tilemaps ("storeys"), all the same size. Storey 0 is the
// scene's current tilemap; storey n sits n * storeyHeight pixels above it.
// For each map cell we pre-compute a vertical column of solid spans:
//   - a wall tile on storey n is solid from n*H to (n+1)*H
//   - a floor tile on storey n is a slab whose top is n*H + floorHeight(tile)
//     (storey 0's floor extends down forever)
//   - a hole tile on storey n (n > 0) has nothing in it, so you can see and fall
//     down to the storey below - this is how stairwells and balconies are made
//   - an optional roof tilemap closes the top of the highest storey
// The renderer draws these spans front-to-back; collision uses the gaps between them.

namespace Render {
    export const Z_INF = 1000000
    export const Z_BLOCKED = -1000000

    export class StoreyTileProps {
        floorHeight = 0
        hole = false
        underside: Image = undefined
        /** slab thickness below the floor line; undefined = the world's slabThickness */
        thickness: number = undefined
        /** texture for the exposed side band of the slab (balconies, holes) */
        edge: Image = undefined
        constructor(public tile: Image) { }
    }

    /** One textured vertical piece of a solid span, used for wall faces. */
    export class SpanPart {
        cols: Buffer[]
        /** draw darkened (slab edges) */
        shade = false
        /** height of the texture's top row; undefined = top of the storey band the part is in */
        anchor: number = undefined
        constructor(public a: number, public b: number, public tex: Image) {
            this.cols = textureColumns(tex)
        }
    }

    // Textures split into one Buffer per column (fast to read while drawing)
    const texCacheImg: Image[] = []
    const texCacheCols: Buffer[][] = []
    export function textureColumns(img: Image): Buffer[] {
        if (!img) return undefined
        const i = texCacheImg.indexOf(img)
        if (i >= 0) return texCacheCols[i]
        const cols: Buffer[] = []
        for (let x = 0; x < img.width; x++) {
            const b = control.createBuffer(img.height)
            img.getRows(x, b)
            cols.push(b)
        }
        texCacheImg.push(img)
        texCacheCols.push(cols)
        return cols
    }

    /**
     * Colour remap (16 entries) for slab undersides and edges, so floors above read as heavy.
     * Default darkens each colour one step; undefined turns it off.
     */
    export let undersideShade: number[] = [0, 13, 14, 2, 14, 4, 8, 6, 12, 8, 12, 10, 15, 14, 15, 15]
    const darkSrc: Image[] = []
    const darkImg: Image[] = []
    export function darkTexture(img: Image): Image {
        const sh = undersideShade
        if (!img || !sh || sh.length < 16) return img
        const i = darkSrc.indexOf(img)
        if (i >= 0) return darkImg[i]
        const out = img.clone()
        for (let y = 0; y < img.height; y++)
            for (let x = 0; x < img.width; x++)
                out.setPixel(x, y, sh[img.getPixel(x, y)])
        darkSrc.push(img)
        darkImg.push(out)
        return out
    }
    export function clearDarkTextures() {
        darkSrc.length = 0
        darkImg.length = 0
    }

    /** A merged solid span [a, b] in one map cell's column. */
    export class SolidSpan {
        parts: SpanPart[]
        topCols: Buffer[]
        bottomCols: Buffer[]
        constructor(public a: number, public b: number, public top: Image, public bottom: Image) {
            this.parts = []
        }
        prepare() {
            this.topCols = textureColumns(this.top)
            this.bottomCols = textureColumns(darkTexture(this.bottom))
        }
    }

    export class StoreyWorld {
        storeys: tiles.TileMapData[] = []
        roof: tiles.TileMapData = undefined
        props: StoreyTileProps[] = []
        cells: SolidSpan[][] = []
        cols = 0
        rows = 0
        tileSize = 16
        storeyHeight = 16
        /** default thickness of upper-storey floor slabs, hanging down into the storey below */
        slabThickness = 3
        dirty = true
        /** doors, push walls and lifts */
        dynamics: DynamicCell[] = []
        /** sparse, by storey * cols * rows + cell index */
        overrides: CellOverride[] = []
        /** sparse, by cell index: panels drawn inside the cell */
        planes: DynPlane[][] = []
        /** sparse, by cell index: collision spans when they differ from the drawn ones */
        coll: SolidSpan[][] = []
        /** sparse, by cell index: the slide door in the cell (for jambs) */
        doorAt: DynamicCell[] = []
        /** default texture for the walls beside a sliding door; undefined = the wall's own */
        doorJamb: Image = undefined
        protected lookups: StoreyTileProps[][] = undefined
        protected touched: number[] = []

        constructor() { }

        setStorey(index: number, map: tiles.TileMapData) {
            if (index < 0) return
            while (this.storeys.length < index) this.storeys.push(undefined)
            if (index == 0 && this.storeys[0] !== map) this.clearDynamics()
            this.storeys[index] = map
            this.dirty = true
        }

        getProps(tile: Image, create: boolean): StoreyTileProps {
            if (!tile) return undefined
            for (const p of this.props) {
                if (p.tile === tile) return p
            }
            for (const p of this.props) {
                if (p.tile.equals(tile)) return p
            }
            if (!create) return undefined
            const p = new StoreyTileProps(tile)
            this.props.push(p)
            this.dirty = true
            return p
        }

        ensure() {
            if (this.dirty) this.rebuild()
        }

        rebuild() {
            this.dirty = false
            const base = this.storeys[0]
            this.cells = []
            if (!base) { this.cols = 0; this.rows = 0; return }
            this.cols = base.width
            this.rows = base.height
            this.tileSize = 1 << base.scale
            for (let i = 1; i < this.storeys.length; i++) {
                const m = this.storeys[i]
                if (m && (m.width != this.cols || m.height != this.rows))
                    throw "storey " + i + " tilemap size must match storey 0"
            }
            if (this.roof && (this.roof.width != this.cols || this.roof.height != this.rows))
                throw "ceiling tilemap dimensions do not match base map"
            // look up tile properties once per storey per tile index
            const lookups: StoreyTileProps[][] = []
            for (let s = 0; s < this.storeys.length; s++) {
                const m = this.storeys[s]
                const arr: StoreyTileProps[] = []
                if (m) {
                    const ts = m.getTileset()
                    for (let t = 0; t < ts.length; t++) arr.push(this.getProps(ts[t], false))
                }
                lookups.push(arr)
            }
            this.lookups = lookups
            this.dirty = false
            this.computeOverrides()
            for (let r = 0; r < this.rows; r++)
                for (let c = 0; c < this.cols; c++)
                    this.cells.push(this.buildCell(c, r, lookups))
            this.buildDynamicGeometry()
        }

        /** Rebuild one column after a tile change (no tilemap size changes). */
        refreshCell(c: number, r: number) {
            if (this.dirty) { this.rebuild(); return }
            if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return
            this.cells[r * this.cols + c] = this.buildCell(c, r, this.lookups)
            this.buildDynamicGeometry()
        }

        protected buildCell(c: number, r: number, lookups: StoreyTileProps[][]): SolidSpan[] {
            const H = this.storeyHeight
            const raw: SolidSpan[] = []
            const N = this.cols * this.rows
            const hasOv = this.overrides.length > 0
            for (let s = 0; s < this.storeys.length; s++) {
                const m = this.storeys[s]
                if (!m) continue
                const baseZ = s * H
                const t = m.getTile(c, r)
                let img = m.getTileImage(t)
                let p = lookups[s][t]
                let wall = m.isWall(c, r)
                let open = !img || t == 0 || (p && p.hole)
                const ov = hasOv ? this.overrides[s * N + r * this.cols + c] : undefined
                if (ov && ov.floor) { wall = false; open = false; img = ov.floor; p = ov.floorProps }
                if (wall) {
                    if (!img) continue // a transparent wall would be invisible; ignore it
                    const sp = new SolidSpan(baseZ, baseZ + H, img, img)
                    sp.parts.push(new SpanPart(baseZ, baseZ + H, img))
                    raw.push(sp)
                } else {
                    if (s > 0 && open) continue // open: nothing on this storey
                    if (s == 0 && !img) continue
                    let h = p ? p.floorHeight : 0
                    if (h > H) h = H
                    if (h < 0) h = 0
                    const lift = ov && ov.liftTop !== undefined
                    if (lift) h = ov.liftTop - baseZ
                    const under = (p && p.underside) ? p.underside : img
                    let thick = 0
                    if (s > 0) {
                        if (p && p.thickness !== undefined) thick = p.thickness
                        else if (this.bordersStairwell(s, c, r, lookups)) thick = 0 // top stair meets the floor cleanly
                        else thick = this.slabThickness
                        if (thick > H - 1) thick = H - 1
                        if (thick < 0) thick = 0
                    }
                    const a = s == 0 ? -Z_INF : baseZ - thick
                    if (lift && baseZ + h < a + 1) h = a + 1 - baseZ
                    const sp = new SolidSpan(a, baseZ + h, img, under)
                    if (thick > 0) {
                        const edgePart = new SpanPart(baseZ - thick, baseZ, darkTexture((p && p.edge) ? p.edge : under))
                        edgePart.shade = true
                        sp.parts.push(edgePart)
                    }
                    if (lift) {
                        // the platform's sides, one texture height at a time down from its top
                        let top = baseZ + h
                        while (top > baseZ + 0.01) {
                            const bot = Math.max(baseZ, top - H)
                            const pt = new SpanPart(bot, top, img)
                            pt.anchor = top
                            sp.parts.push(pt)
                            top = bot
                        }
                    } else if (h > 0) sp.parts.push(new SpanPart(baseZ, baseZ + h, img))
                    raw.push(sp)
                }
                if (ov && ov.panelB > ov.panelA + 0.01 && ov.panelTex) {
                    const sp = new SolidSpan(ov.panelA, ov.panelB, ov.panelTex, ov.panelTex)
                    const pt = new SpanPart(ov.panelA, ov.panelB, ov.panelTex)
                    pt.anchor = ov.panelAnchor
                    sp.parts.push(pt)
                    raw.push(sp)
                }
            }
            if (this.roof) {
                const top = this.storeys.length * H
                const t = this.roof.getTile(c, r)
                const img = this.roof.getTileImage(t)
                if (t != 0 && img) {
                    const sp = new SolidSpan(top, Z_INF, img, img)
                    raw.push(sp)
                }
            }
            // merge touching / overlapping spans (already in ascending order)
            const out: SolidSpan[] = []
            for (const sp of raw) {
                const last = out.length ? out[out.length - 1] : undefined
                if (last && sp.a <= last.b + 0.001) {
                    const prevB = last.b
                    if (sp.b > last.b) { last.b = sp.b; last.top = sp.top }
                    for (const pt of sp.parts) {
                        // a slab edge hanging over a wall below only shows above that wall
                        if (pt.shade && pt.a < prevB) {
                            if (pt.b <= prevB) continue
                            pt.a = prevB
                        }
                        last.parts.push(pt)
                    }
                } else {
                    out.push(sp)
                }
            }
            for (const sp of out) sp.prepare()
            return out
        }

        /** Is a storey-s floor tile next to an open stairwell (a hole with a raised floor below it)? */
        protected bordersStairwell(s: number, c: number, r: number, lookups: StoreyTileProps[][]): boolean {
            const m = this.storeys[s], below = this.storeys[s - 1]
            if (!m || !below) return false
            for (let i = 0; i < 4; i++) {
                const nc = c + (i == 0 ? 1 : i == 1 ? -1 : 0)
                const nr = r + (i == 2 ? 1 : i == 3 ? -1 : 0)
                if (nc < 0 || nr < 0 || nc >= this.cols || nr >= this.rows) continue
                if (m.isWall(nc, nr)) continue
                const t = m.getTile(nc, nr)
                const p = lookups[s][t]
                const open = t == 0 || !m.getTileImage(t) || (p && p.hole)
                if (!open) continue
                if (below.isWall(nc, nr)) continue
                const pb = lookups[s - 1][below.getTile(nc, nr)]
                if (pb && pb.floorHeight > 0) return true
            }
            return false
        }

        /** Solid spans for collision (includes closed slide doors and moving push walls). */
        collAt(c: number, r: number): SolidSpan[] {
            if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return undefined
            const i = r * this.cols + c
            const cl = this.coll[i]
            return cl ? cl : this.cells[i]
        }

        /** Solid spans of a map cell, or undefined outside the map. */
        spansAt(c: number, r: number): SolidSpan[] {
            if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return undefined
            return this.cells[r * this.cols + c]
        }

        /**
         * Where something standing at height baseZ, needing `clearance` pixels of headroom,
         * would stand in this cell: the top of the highest floor it can step onto
         * (at most maxStep above baseZ) whose open space above fits its body.
         * Returns Z_BLOCKED if it can't be there at all.
         */
        floorAt(c: number, r: number, baseZ: number, clearance: number, maxStep: number): number {
            const spans = this.collAt(c, r)
            if (!spans) return Z_BLOCKED
            let best = Z_BLOCKED
            if (spans.length == 0) {
                // nothing at all (only possible without a storey 0 floor): bottomless
                return -Z_INF
            }
            // gap below the first span (only if it isn't storey 0's infinite floor)
            if (spans[0].a > -Z_INF) {
                const g1 = spans[0].a
                if (g1 >= baseZ + clearance) best = -Z_INF
            }
            for (let i = 0; i < spans.length; i++) {
                const g0 = spans[i].b
                const g1 = i + 1 < spans.length ? spans[i + 1].a : Z_INF
                if (g0 > baseZ + maxStep) break
                // stepping down a small step: you end up standing on g0, so measure headroom from there
                // (measuring from the higher spot you're leaving made the last stair step impossible
                // to walk down under a thick slab)
                const stand = (g0 < baseZ && baseZ - g0 <= maxStep) ? g0 : Math.max(g0, baseZ)
                if (g1 >= stand + clearance) best = g0
            }
            return best
        }

        //////////////////////// doors, push walls and lifts ////////////////////////

        /** Called when a door, push wall or lift reaches where it was heading. */
        onArrive: (d: DynamicCell) => void = undefined
        protected pendingPlanes: DynPlane[] = []

        clearDynamics() {
            this.dynamics = []
            this.overrides = []
            this.planes = []
            this.coll = []
            this.doorAt = []
            this.touched = []
            this.pendingPlanes = []
        }

        findDynamic(storey: number, c: number, r: number): DynamicCell {
            for (const d of this.dynamics) if (d.storey == storey && d.c == c && d.r == r) return d
            return undefined
        }

        protected inMap(c: number, r: number) {
            return c >= 0 && r >= 0 && c < this.cols && r < this.rows
        }

        /** Is (c, r) a floor you can stand on, on storey s? */
        protected isFloorCell(s: number, c: number, r: number): boolean {
            const m = this.storeys[s]
            if (!m || !this.inMap(c, r) || m.isWall(c, r)) return false
            const t = m.getTile(c, r)
            const img = m.getTileImage(t)
            if (!img || (s > 0 && t == 0)) return false
            const p = this.getProps(img, false)
            return !(p && p.hole)
        }

        /** Pick the floor shown under a door: a neighbouring floor tile, along the way through first. */
        protected pickFloor(d: DynamicCell, s: number, c: number, r: number, alongX: boolean) {
            const m = this.storeys[s]
            const order = alongX ? [1, 0, -1, 0, 0, 1, 0, -1] : [0, 1, 0, -1, 1, 0, -1, 0]
            for (let i = 0; i < 8; i += 2) {
                const nc = c + order[i], nr = r + order[i + 1]
                if (!this.isFloorCell(s, nc, nr)) continue
                const t = m.getTile(nc, nr)
                d.floorIndex = t
                d.floorImg = m.getTileImage(t)
                d.floorProps = this.getProps(d.floorImg, false)
                return
            }
            d.floorIndex = -1
            d.floorImg = d.tex
            d.floorProps = undefined
        }

        /** Turn a wall tile into a door. Returns undefined if there is no wall there. */
        addDoor(storey: number, c: number, r: number, style: DoorStyle, duration: number): DynamicCell {
            this.ensure()
            const m = this.storeys[storey]
            if (!m || !this.inMap(c, r)) return undefined
            let d = this.findDynamic(storey, c, r)
            if (d) {
                if (d.kind != DYN_DOOR) return undefined
                d.style = style
                d.duration = duration
                this.applyDynamics()
                return d
            }
            if (!m.isWall(c, r)) return undefined
            const t = m.getTile(c, r)
            const img = m.getTileImage(t)
            if (!img) return undefined
            d = new DynamicCell()
            d.kind = DYN_DOOR
            d.storey = storey; d.c = c; d.r = r
            d.style = style
            d.duration = duration
            d.tex = img
            d.wallIndex = t
            d.jamb = this.doorJamb
            // walls left and right: you walk through north-south, so the panel lies east-west
            const wallsX = (!this.inMap(c - 1, r) || m.isWall(c - 1, r)) && (!this.inMap(c + 1, r) || m.isWall(c + 1, r))
            d.axis = wallsX ? 1 : 0
            this.pickFloor(d, storey, c, r, !wallsX)
            this.dynamics.push(d)
            this.applyDynamics()
            return d
        }

        /** Make a floor tile into a lift whose floor moves between two heights. */
        addLift(storey: number, c: number, r: number, low: number, high: number, duration: number): DynamicCell {
            this.ensure()
            const m = this.storeys[storey]
            if (!m || !this.inMap(c, r) || m.isWall(c, r)) return undefined
            let d = this.findDynamic(storey, c, r)
            if (d && d.kind != DYN_LIFT) return undefined
            if (!d) {
                d = new DynamicCell()
                d.kind = DYN_LIFT
                d.storey = storey; d.c = c; d.r = r
                this.dynamics.push(d)
            }
            d.low = low
            d.high = high
            d.duration = duration
            this.applyDynamics()
            return d
        }

        /**
         * How many tiles (0..cells) the wall at (c, r) could slide in a direction right now:
         * 0 if it isn't a plain wall tile or the next tile is blocked.
         */
        pushDistance(storey: number, c: number, r: number, dir: WallDirection, cells: number): number {
            this.ensure()
            const m = this.storeys[storey]
            if (!m || !this.inMap(c, r) || !m.isWall(c, r) || this.findDynamic(storey, c, r)) return 0
            if (!m.getTileImage(m.getTile(c, r))) return 0
            const dx = dir == WallDirection.East ? 1 : dir == WallDirection.West ? -1 : 0
            const dy = dir == WallDirection.South ? 1 : dir == WallDirection.North ? -1 : 0
            let dist = 0
            for (let i = 1; i <= cells; i++) {
                const nc = c + dx * i, nr = r + dy * i
                if (!this.isFloorCell(storey, nc, nr) || this.findDynamic(storey, nc, nr)) break
                dist = i
            }
            return dist
        }

        /**
         * Slide a wall tile up to `cells` tiles in a direction (a secret wall). It stops early at a
         * wall or the map edge. Returns false if it can't move at all.
         */
        pushWall(storey: number, c: number, r: number, dir: WallDirection, cells: number, duration: number): boolean {
            const dist = this.pushDistance(storey, c, r, dir, cells)
            if (dist == 0) return false
            const m = this.storeys[storey]
            const t = m.getTile(c, r)
            const img = m.getTileImage(t)
            const dx = dir == WallDirection.East ? 1 : dir == WallDirection.West ? -1 : 0
            const dy = dir == WallDirection.South ? 1 : dir == WallDirection.North ? -1 : 0
            const d = new DynamicCell()
            d.kind = DYN_PUSHWALL
            d.storey = storey; d.c = c; d.r = r
            d.dx = dx; d.dy = dy; d.dist = dist
            d.tex = img
            d.wallIndex = t
            d.duration = duration * dist
            const nt = m.getTile(c + dx, r + dy)
            d.floorIndex = nt
            d.floorImg = m.getTileImage(nt)
            d.floorProps = this.getProps(d.floorImg, false)
            d.target = 1
            this.dynamics.push(d)
            this.applyDynamics()
            return true
        }

        removeDynamic(d: DynamicCell) {
            if (this.dynamics.removeElement(d)) this.applyDynamics()
        }

        /** Move doors, push walls and lifts on by dt seconds. Returns true if anything changed. */
        updateDynamics(dt: number): boolean {
            if (!this.dynamics.length) return false
            let changed = false
            const arrived: DynamicCell[] = []
            for (const d of this.dynamics) {
                d.syncMove()
                if (!d.moving()) continue
                const st = d.duration > 0 ? dt / d.duration : 1
                d.open = d.open < d.target ? Math.min(d.target, d.open + st) : Math.max(d.target, d.open - st)
                changed = true
                if (d.open == d.target) arrived.push(d)
            }
            if (!changed) return false
            for (const d of arrived) {
                if (d.kind == DYN_PUSHWALL && d.open >= 1) this.commitPushWall(d)
            }
            this.applyDynamics()
            if (this.onArrive) for (const d of arrived) this.onArrive(d)
            return true
        }

        /** A push wall that has arrived becomes an ordinary wall tile again. */
        protected commitPushWall(d: DynamicCell) {
            const m = this.storeys[d.storey]
            this.dynamics.removeElement(d)
            if (!m) return
            if (d.floorIndex >= 0) m.setTile(d.c, d.r, d.floorIndex)
            m.setWall(d.c, d.r, false)
            const ec = d.c + d.dx * d.dist, er = d.r + d.dy * d.dist
            m.setTile(ec, er, d.wallIndex)
            m.setWall(ec, er, true)
        }

        /** Recompute what the dynamic cells change and rebuild only the map cells involved. */
        applyDynamics() {
            if (this.dirty || !this.lookups) { this.rebuild(); return }
            const old = this.touched
            this.computeOverrides()
            const N = this.cols * this.rows
            const seen: boolean[] = []
            const keys = old.concat(this.touched)
            for (const key of keys) {
                const i = key % N
                if (seen[i]) continue
                seen[i] = true
                this.cells[i] = this.buildCell(i % this.cols, Math.floor(i / this.cols), this.lookups)
            }
            this.buildDynamicGeometry()
        }

        protected ovAt(s: number, c: number, r: number): CellOverride {
            if (!this.inMap(c, r)) return new CellOverride()
            const key = s * this.cols * this.rows + r * this.cols + c
            let ov = this.overrides[key]
            if (!ov) {
                ov = new CellOverride()
                this.overrides[key] = ov
                this.touched.push(key)
            }
            return ov
        }

        protected computeOverrides() {
            this.overrides = []
            this.touched = []
            this.pendingPlanes = []
            this.doorAt = []
            if (!this.dynamics.length || !this.cols) return
            const H = this.storeyHeight
            for (const d of this.dynamics) {
                const baseZ = d.storey * H
                const p = d.pos()
                if (d.kind == DYN_DOOR) {
                    const ov = this.ovAt(d.storey, d.c, d.r)
                    ov.floor = d.floorImg
                    ov.floorProps = d.floorProps
                    if (d.style == DoorStyle.Slide) {
                        if (p < 0.999) {
                            const pl = d.axis == 0
                                ? new DynPlane(0, d.c + 0.5, d.r, d.r + 1, baseZ, baseZ + H, d.tex)
                                : new DynPlane(1, d.r + 0.5, d.c, d.c + 1, baseZ, baseZ + H, d.tex)
                            pl.gap = p
                            this.pendingPlanes.push(pl)
                        }
                        if (p < 0.8) { ov.blockA = baseZ; ov.blockB = baseZ + H }
                        this.doorAt[d.r * this.cols + d.c] = d
                    } else if (d.style == DoorStyle.Rise) {
                        ov.panelA = baseZ + H * p
                        ov.panelB = baseZ + H
                        ov.panelAnchor = baseZ + H + H * p
                        ov.panelTex = d.tex
                    } else {
                        ov.panelA = baseZ
                        ov.panelB = baseZ + H * (1 - p)
                        ov.panelAnchor = ov.panelB
                        ov.panelTex = d.tex
                    }
                } else if (d.kind == DYN_LIFT) {
                    this.ovAt(d.storey, d.c, d.r).liftTop = baseZ + d.low + (d.high - d.low) * p
                } else if (d.kind == DYN_PUSHWALL) {
                    if (p <= 0) continue
                    const P = p * d.dist
                    let k = Math.floor(P)
                    let frac = P - k
                    if (k >= d.dist) { k = d.dist; frac = 0 }
                    const last = frac > 0.0001 ? k + 1 : k
                    for (let i = 0; i <= last; i++) {
                        const ov = this.ovAt(d.storey, d.c + d.dx * i, d.r + d.dy * i)
                        if (i == 0) { ov.floor = d.floorImg; ov.floorProps = d.floorProps }
                        if (i >= k) { ov.blockA = baseZ; ov.blockB = baseZ + H }
                    }
                    // the moving block's four faces
                    const bx = d.c + d.dx * P, by = d.r + d.dy * P
                    this.pendingPlanes.push(new DynPlane(0, bx, by, by + 1, baseZ, baseZ + H, d.tex))
                    this.pendingPlanes.push(new DynPlane(0, bx + 1, by, by + 1, baseZ, baseZ + H, d.tex))
                    this.pendingPlanes.push(new DynPlane(1, by, bx, bx + 1, baseZ, baseZ + H, d.tex))
                    this.pendingPlanes.push(new DynPlane(1, by + 1, bx, bx + 1, baseZ, baseZ + H, d.tex))
                }
            }
        }

        /** Collision bands and in-cell panels, from the overrides and the rebuilt cells. */
        protected buildDynamicGeometry() {
            this.planes = []
            this.coll = []
            if (!this.dynamics.length || !this.cols) return
            const N = this.cols * this.rows
            for (const key of this.touched) {
                const ov = this.overrides[key]
                if (!ov || ov.blockB <= ov.blockA) continue
                const i = key % N
                this.coll[i] = mergeBand(this.coll[i] || this.cells[i], ov.blockA, ov.blockB)
            }
            for (const pl of this.pendingPlanes) {
                const fixed = Math.floor(pl.coord + 0.0001)
                const v0 = Math.floor(pl.lo + 0.0001), v1 = Math.ceil(pl.hi - 0.0001) - 1
                for (let v = v0; v <= v1; v++) {
                    const c = pl.axis == 0 ? fixed : v
                    const r = pl.axis == 0 ? v : fixed
                    if (!this.inMap(c, r)) continue
                    const i = r * this.cols + c
                    // fit the panel into the open gap of this cell (under the ceiling, over the floor)
                    const mid = (pl.z0 + pl.z1) / 2
                    let g0 = -Z_INF, g1 = Z_INF, inside = false
                    for (const sp of this.cells[i]) {
                        if (sp.b <= mid) g0 = sp.b
                        else if (sp.a >= mid) { g1 = sp.a; break }
                        else { inside = true; break }
                    }
                    if (inside) continue
                    const z0 = Math.max(pl.z0, g0), z1 = Math.min(pl.z1, g1)
                    if (z1 <= z0 + 0.01) continue
                    const q = new DynPlane(pl.axis, pl.coord, pl.lo, pl.hi, z0, z1, pl.tex)
                    q.gap = pl.gap
                    if (!this.planes[i]) this.planes[i] = []
                    this.planes[i].push(q)
                }
            }
        }
    }

    /** Spans plus a solid band, merged (new objects; only a and b are used, for collision). */
    function mergeBand(spans: SolidSpan[], a: number, b: number): SolidSpan[] {
        const all: SolidSpan[] = []
        let placed = false
        for (const sp of spans) {
            if (!placed && a < sp.a) { all.push(new SolidSpan(a, b, undefined, undefined)); placed = true }
            all.push(new SolidSpan(sp.a, sp.b, undefined, undefined))
        }
        if (!placed) all.push(new SolidSpan(a, b, undefined, undefined))
        const out: SolidSpan[] = []
        for (const sp of all) {
            const last = out.length ? out[out.length - 1] : undefined
            if (last && sp.a <= last.b + 0.001) { if (sp.b > last.b) last.b = sp.b }
            else out.push(sp)
        }
        return out
    }
}
