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

        constructor() { }

        setStorey(index: number, map: tiles.TileMapData) {
            if (index < 0) return
            while (this.storeys.length < index) this.storeys.push(undefined)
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
            this.dirty = false
            for (let r = 0; r < this.rows; r++)
                for (let c = 0; c < this.cols; c++)
                    this.cells.push(this.buildCell(c, r, lookups))
        }

        /** Rebuild one column after a tile change (no tilemap size changes). */
        refreshCell(c: number, r: number) {
            if (this.dirty) { this.rebuild(); return }
            if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return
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
            this.cells[r * this.cols + c] = this.buildCell(c, r, lookups)
        }

        protected buildCell(c: number, r: number, lookups: StoreyTileProps[][]): SolidSpan[] {
            const H = this.storeyHeight
            const raw: SolidSpan[] = []
            for (let s = 0; s < this.storeys.length; s++) {
                const m = this.storeys[s]
                if (!m) continue
                const baseZ = s * H
                const t = m.getTile(c, r)
                const img = m.getTileImage(t)
                const p = lookups[s][t]
                if (m.isWall(c, r)) {
                    if (!img) continue // a transparent wall would be invisible; ignore it
                    const sp = new SolidSpan(baseZ, baseZ + H, img, img)
                    sp.parts.push(new SpanPart(baseZ, baseZ + H, img))
                    raw.push(sp)
                } else {
                    if (s > 0 && (!img || t == 0 || (p && p.hole))) continue // open: nothing on this storey
                    if (s == 0 && !img) continue
                    let h = p ? p.floorHeight : 0
                    if (h > H) h = H
                    if (h < 0) h = 0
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
                    const sp = new SolidSpan(a, baseZ + h, img, under)
                    if (thick > 0) {
                        const edgePart = new SpanPart(baseZ - thick, baseZ, darkTexture((p && p.edge) ? p.edge : under))
                        edgePart.shade = true
                        sp.parts.push(edgePart)
                    }
                    if (h > 0) sp.parts.push(new SpanPart(baseZ, baseZ + h, img))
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
            const spans = this.spansAt(c, r)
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
    }
}
