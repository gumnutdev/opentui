import type { GumnutFloor, FloorReadApi, InoChanges } from "foiled/client/lib/gumnut/floor.ts"
import { InoPosRef } from "foiled/client/lib/gumnut/types.ts"
import type { EditBuffer } from "../edit-buffer.js"
import type { EditorView } from "../editor-view.js"
import { stringIndexToDisplayWidth } from "./collaborative-adapter.js"

export interface RemoteCursor {
  userId: string
  displayOffset: number
}

export interface CursorSyncOptions {
  /** The inode name for cursor positions */
  cursorsInoName: string
  /** The inode name for the text content (to resolve InoPosRef) */
  textInoName: string
  /** AbortSignal for cleanup */
  signal: AbortSignal
  /** Called when remote cursors change, with resolved positions */
  onCursorsChanged?: (cursors: RemoteCursor[]) => void
}

/**
 * CursorSync tracks remote user cursors stored in a foiled inode
 * and resolves them to display-width offsets for rendering in OpenTUI.
 *
 * Each user's cursor is stored as an InoPosRef in the cursors inode.
 * The local user's cursor is identified by its cursorRef position.
 */
export class CursorSync {
  private floor: GumnutFloor
  private cursorsIno: FloorReadApi
  private textInoName: string
  private cursorsInoName: string
  private cursorRef: InoPosRef | null = null
  private destroyed = false
  private onCursorsChanged?: (cursors: RemoteCursor[]) => void

  constructor(
    floor: GumnutFloor,
    private editBuffer: EditBuffer,
    private editorView: EditorView,
    options: CursorSyncOptions,
  ) {
    this.floor = floor
    this.textInoName = options.textInoName
    this.cursorsInoName = options.cursorsInoName
    this.cursorsIno = floor.byIno(options.cursorsInoName)
    this.onCursorsChanged = options.onCursorsChanged

    // Listen for changes to cursors inode
    floor.addListener(options.signal, (changes: InoChanges) => {
      if (this.destroyed) return
      if (changes.has(this.cursorsInoName) || changes.has(this.textInoName)) {
        this.reconcileRemoteCursors()
      }
    })

    options.signal.addEventListener("abort", () => {
      this.destroyed = true
    })
  }

  /**
   * Update the local user's cursor position in the cursors inode.
   */
  public updateLocalCursor(displayOffset: number): void {
    if (this.destroyed) return

    const floor = this.floor
    const cursorsInoName = this.cursorsInoName
    const textInoName = this.textInoName
    const cursorRef = this.cursorRef

    floor.perform(function* (t) {
      const cursors = t.byIno(cursorsInoName)
      const text = t.byIno(textInoName)

      // Convert display offset to string index for the ref
      const textModel = floor.byIno(textInoName)
      const textContent = textModel.string()
      const stringIndex = Math.min(
        displayOffset < textContent.length ? displayOffset : textContent.length,
        text.length(),
      )

      let pos = cursorRef ? t.resolveRef(cursorRef) : 0
      if (pos === 0) {
        // Insert self into cursors inode
        cursors.dataUpdate(0, 0, null)
        pos = 1
      }

      cursors.set(pos, text.refAt(stringIndex))
    })

    // Update our stored ref
    if (!this.cursorRef) {
      this.cursorRef = this.floor.byIno(this.cursorsInoName).refAt(1)
    }
  }

  /**
   * Resolve all remote cursor positions and notify the callback.
   */
  private reconcileRemoteCursors(): void {
    if (!this.onCursorsChanged) return

    const cursors: RemoteCursor[] = []
    const data = this.cursorsIno.data()
    const selfIndex = this.cursorRef ? this.floor.resolveRef(this.cursorRef) - 1 : -1
    const textContent = this.floor.byIno(this.textInoName).string()

    data.forEach((v, index) => {
      if (index === selfIndex || !(v instanceof InoPosRef)) return

      const stringPos = this.floor.resolveRef(v)
      const displayOffset = stringIndexToDisplayWidth(textContent, Math.min(stringPos, textContent.length))

      cursors.push({
        userId: String(index),
        displayOffset,
      })
    })

    this.onCursorsChanged(cursors)
  }

  public destroy(): void {
    this.destroyed = true
  }
}
