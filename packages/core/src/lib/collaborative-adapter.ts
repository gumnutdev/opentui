import type { EditBuffer } from "../edit-buffer.js"
import type { EditorView } from "../editor-view.js"
import type { SyntaxStyle } from "../syntax-style.js"
import { RGBA } from "./RGBA.js"
import { GumnutFloor, type FloorReadApi, type InoChanges } from "foiled/client/lib/gumnut/floor.ts"
import { InoPosRef } from "foiled/client/lib/gumnut/types.ts"

/**
 * Distinct cursor colors for remote users.
 * Chosen for visibility against both dark and light backgrounds.
 */
const CURSOR_COLORS: [number, number, number][] = [
  [0.2, 0.71, 1.0], // blue
  [1.0, 0.44, 0.37], // red/coral
  [0.3, 0.87, 0.56], // green
  [0.78, 0.49, 1.0], // purple
  [1.0, 0.76, 0.03], // yellow/gold
  [1.0, 0.47, 0.78], // pink
  [0.0, 0.84, 0.78], // teal
  [1.0, 0.6, 0.2], // orange
]

/**
 * Convert a display-width offset (used by OpenTUI's EditBuffer) to a JS string index.
 * Display-width counts wide characters (CJK, etc.) as 2, newlines as 1, control chars as 0.
 */
export function displayWidthToStringIndex(text: string, displayOffset: number): number {
  let widthSoFar = 0
  let i = 0

  while (i < text.length && widthSoFar < displayOffset) {
    if (text[i] === "\n") {
      widthSoFar++
      i++
      continue
    }

    const cp = text.codePointAt(i)!
    const charLen = cp > 0xffff ? 2 : 1
    const w = codepointDisplayWidth(cp)
    widthSoFar += w
    i += charLen
  }

  return i
}

/**
 * Convert a JS string index to a display-width offset (used by OpenTUI's EditBuffer).
 */
export function stringIndexToDisplayWidth(text: string, stringIndex: number): number {
  let widthSoFar = 0
  let i = 0

  while (i < stringIndex && i < text.length) {
    if (text[i] === "\n") {
      widthSoFar++
      i++
      continue
    }

    const cp = text.codePointAt(i)!
    const charLen = cp > 0xffff ? 2 : 1
    widthSoFar += codepointDisplayWidth(cp)
    i += charLen
  }

  return widthSoFar
}

/**
 * Compute the display width of a single Unicode codepoint.
 * Matches the Zig eawToWidth logic in utf8.zig.
 */
function codepointDisplayWidth(cp: number): number {
  if (cp === 0) return 0
  // Control characters
  if (cp < 32 || (cp >= 0x7f && cp < 0xa0)) return 0
  // Zero-width characters
  if (cp === 0x200b || cp === 0x200c || cp === 0x200d || cp === 0x2060 || cp === 0x034f || cp === 0xfeff) return 0
  // Mongolian variation selectors
  if (cp >= 0x180b && cp <= 0x180d) return 0
  // Variation selectors
  if (cp >= 0xfe00 && cp <= 0xfe0f) return 0
  // Supplementary variation selectors
  if (cp >= 0xe0100 && cp <= 0xe01ef) return 0

  // East Asian Fullwidth and Wide characters
  // CJK Unified Ideographs
  if (cp >= 0x4e00 && cp <= 0x9fff) return 2
  // CJK Unified Ideographs Extension A
  if (cp >= 0x3400 && cp <= 0x4dbf) return 2
  // CJK Compatibility Ideographs
  if (cp >= 0xf900 && cp <= 0xfaff) return 2
  // CJK Unified Ideographs Extension B-F
  if (cp >= 0x20000 && cp <= 0x2fa1f) return 2
  // Hangul Syllables
  if (cp >= 0xac00 && cp <= 0xd7af) return 2
  // Fullwidth Forms
  if (cp >= 0xff01 && cp <= 0xff60) return 2
  if (cp >= 0xffe0 && cp <= 0xffe6) return 2
  // CJK Radicals Supplement, Kangxi Radicals
  if (cp >= 0x2e80 && cp <= 0x2fdf) return 2
  // CJK Symbols and Punctuation, Hiragana, Katakana
  if (cp >= 0x3000 && cp <= 0x33ff) return 2
  // Katakana Phonetic Extensions
  if (cp >= 0x31f0 && cp <= 0x31ff) return 2
  // Enclosed CJK Letters and Months
  if (cp >= 0x3200 && cp <= 0x32ff) return 2
  // CJK Compatibility
  if (cp >= 0x3300 && cp <= 0x33ff) return 2
  // Bopomofo
  if (cp >= 0x3100 && cp <= 0x312f) return 2
  if (cp >= 0x31a0 && cp <= 0x31bf) return 2

  // Common emoji ranges that are width 2
  if (cp >= 0x1f000 && cp <= 0x1f02b) return 2
  if (cp >= 0x1f030 && cp <= 0x1f093) return 2
  if (cp >= 0x1f0a0 && cp <= 0x1f0f5) return 2
  if (cp === 0x231a || cp === 0x231b) return 2
  if (cp === 0x2329 || cp === 0x232a) return 2
  if (cp >= 0x23e9 && cp <= 0x23ec) return 2
  if (cp === 0x23f0 || cp === 0x23f3) return 2
  if (cp >= 0x25fd && cp <= 0x25fe) return 2
  if (cp >= 0x2614 && cp <= 0x2615) return 2
  if (cp >= 0x2648 && cp <= 0x2653) return 2
  if (cp === 0x267f || cp === 0x2693) return 2
  if (cp >= 0x26aa && cp <= 0x26ab) return 2
  if (cp >= 0x26bd && cp <= 0x26be) return 2
  if (cp >= 0x26c4 && cp <= 0x26c5) return 2
  if (cp === 0x26d4) return 2
  if (cp === 0x26ea || cp === 0x26f2 || cp === 0x26f3) return 2
  if (cp === 0x26f5 || cp === 0x26fa || cp === 0x26fd) return 2
  if (cp === 0x2702 || cp === 0x2705) return 2
  if (cp >= 0x270a && cp <= 0x270b) return 2
  if (cp >= 0x2728 && cp <= 0x274c) return 2
  if (cp === 0x274e) return 2
  if (cp >= 0x2753 && cp <= 0x2755) return 2
  if (cp === 0x2757) return 2
  if (cp >= 0x2795 && cp <= 0x2797) return 2
  if (cp === 0x27b0 || cp === 0x27bf) return 2
  if (cp >= 0x2934 && cp <= 0x2935) return 2
  if (cp >= 0x2b05 && cp <= 0x2b07) return 2
  if (cp === 0x2b1b || cp === 0x2b1c) return 2
  if (cp === 0x2b50 || cp === 0x2b55) return 2
  if (cp === 0x3030 || cp === 0x303d) return 2
  if (cp === 0x3297 || cp === 0x3299) return 2
  // Emoticons
  if (cp >= 0x1f300 && cp <= 0x1f64f) return 2
  // Transport and Map Symbols
  if (cp >= 0x1f680 && cp <= 0x1f6ff) return 2
  // Supplemental Symbols and Pictographs
  if (cp >= 0x1f900 && cp <= 0x1f9ff) return 2
  // Symbols and Pictographs Extended-A
  if (cp >= 0x1fa00 && cp <= 0x1fa6f) return 2
  if (cp >= 0x1fa70 && cp <= 0x1faff) return 2
  // Regional Indicator Symbols (flags)
  if (cp >= 0x1f1e6 && cp <= 0x1f1ff) return 2

  // Halfwidth forms
  if (cp >= 0xff61 && cp <= 0xffdc) return 1
  if (cp >= 0xffe8 && cp <= 0xffee) return 1

  return 1
}

/**
 * Count the number of newline characters before a given string index.
 */
function countNewlinesBefore(text: string, stringIndex: number): number {
  let count = 0
  for (let i = 0; i < stringIndex && i < text.length; i++) {
    if (text[i] === "\n") count++
  }
  return count
}

export interface CollaborativeAdapterOptions {
  /** The inode name for the text content in the GumnutFloor */
  inoName: string
  /** Optional inode name for cursor tracking */
  cursorsInoName?: string
  /** AbortSignal to clean up listeners */
  signal: AbortSignal
}

/**
 * CollaborativeAdapter bridges an OpenTUI TextareaRenderable's EditBuffer/EditorView
 * to a foiled GumnutFloor for real-time collaborative editing.
 *
 * It monkey-patches EditBuffer and EditorView mutation methods (same pattern as ExtmarksController)
 * to intercept local edits, send them to foiled, and apply remote changes back.
 *
 * IMPORTANT: Do NOT call floor.update() directly. Use adapter.applyServerUpdate() instead,
 * which wraps floor.update() with InoPosRef-based cursor preservation.
 */
export class CollaborativeAdapter {
  private editBuffer: EditBuffer
  private editorView: EditorView
  private floor: GumnutFloor
  private model: FloorReadApi
  private inoName: string
  private cursorsInoName: string | undefined
  private _applyingRemote = false
  private destroyed = false
  private requestRenderFn: () => void

  // Saved original methods
  private originalInsertText: typeof EditBuffer.prototype.insertText
  private originalInsertChar: typeof EditBuffer.prototype.insertChar
  private originalDeleteChar: typeof EditBuffer.prototype.deleteChar
  private originalDeleteCharBackward: typeof EditBuffer.prototype.deleteCharBackward
  private originalDeleteRange: typeof EditBuffer.prototype.deleteRange
  private originalNewLine: typeof EditBuffer.prototype.newLine
  private originalDeleteLine: typeof EditBuffer.prototype.deleteLine
  private originalDeleteSelectedText: typeof EditorView.prototype.deleteSelectedText
  private originalUndo: typeof EditBuffer.prototype.undo
  private originalRedo: typeof EditBuffer.prototype.redo
  private originalSetText: typeof EditBuffer.prototype.setText
  private originalReplaceText: typeof EditBuffer.prototype.replaceText
  private originalClear: typeof EditBuffer.prototype.clear

  // Remote cursor rendering
  private static readonly REMOTE_CURSOR_HLREF = 60000
  private remoteCursorStyleIds: number[] = []
  // Our slot ref in the cursors inode (so we can filter self out)
  private localCursorSlotRef: InoPosRef | null = null
  // Last broadcast cursor offset to avoid redundant updates
  private lastBroadcastOffset = -1

  constructor(
    editBuffer: EditBuffer,
    editorView: EditorView,
    floor: GumnutFloor,
    options: CollaborativeAdapterOptions,
    requestRender: () => void,
  ) {
    this.editBuffer = editBuffer
    this.editorView = editorView
    this.floor = floor
    this.inoName = options.inoName
    this.cursorsInoName = options.cursorsInoName
    this.model = floor.byIno(options.inoName)
    this.requestRenderFn = requestRender

    // Save originals
    this.originalInsertText = editBuffer.insertText.bind(editBuffer)
    this.originalInsertChar = editBuffer.insertChar.bind(editBuffer)
    this.originalDeleteChar = editBuffer.deleteChar.bind(editBuffer)
    this.originalDeleteCharBackward = editBuffer.deleteCharBackward.bind(editBuffer)
    this.originalDeleteRange = editBuffer.deleteRange.bind(editBuffer)
    this.originalNewLine = editBuffer.newLine.bind(editBuffer)
    this.originalDeleteLine = editBuffer.deleteLine.bind(editBuffer)
    this.originalDeleteSelectedText = editorView.deleteSelectedText.bind(editorView)
    this.originalUndo = editBuffer.undo.bind(editBuffer)
    this.originalRedo = editBuffer.redo.bind(editBuffer)
    this.originalSetText = editBuffer.setText.bind(editBuffer)
    this.originalReplaceText = editBuffer.replaceText.bind(editBuffer)
    this.originalClear = editBuffer.clear.bind(editBuffer)

    // Sync initial content from floor
    this.syncFromFloor()

    // Patch methods
    this.patchMutationMethods()
    this.patchUndoRedo()

    options.signal.addEventListener("abort", () => {
      this.destroy()
    })
  }

  /**
   * Get the current text from the floor model as the source of truth.
   */
  private getFloorText(): string {
    return this.model.string()
  }

  /**
   * Sync EditBuffer content from the floor model.
   */
  private syncFromFloor(): void {
    this._applyingRemote = true
    try {
      this.originalSetText(this.getFloorText())
    } finally {
      this._applyingRemote = false
    }
  }

  /**
   * Apply a local edit to the floor and sync the result back to the EditBuffer.
   * lo/hi are in display-width offsets, insert is the text to insert.
   */
  private applyLocalEdit(displayLo: number, displayHi: number, insert: string): void {
    if (this._applyingRemote || this.destroyed) return

    const currentText = this.getFloorText()
    const stringLo = displayWidthToStringIndex(currentText, displayLo)
    const stringHi = displayWidthToStringIndex(currentText, displayHi)
    const deleteCount = stringHi - stringLo

    // Send to foiled
    const inoName = this.inoName
    this.floor.perform(function* (t) {
      const api = t.byIno(inoName)
      api.stringUpdate(stringLo, deleteCount, insert)
    })

    // Sync text back from floor (floor is source of truth)
    const newText = this.getFloorText()
    const newCursorStringIndex = stringLo + insert.length
    const newCursorDisplayOffset = stringIndexToDisplayWidth(newText, newCursorStringIndex)

    this._applyingRemote = true
    try {
      this.originalSetText(newText)
      this.editorView.setCursorByOffset(newCursorDisplayOffset)
    } finally {
      this._applyingRemote = false
    }

    // Broadcast our cursor position to other users
    this.broadcastLocalCursor()

    // Re-render remote cursors (originalSetText clears all highlights)
    this.renderRemoteCursors()

    this.requestRenderFn()
  }

  /**
   * Get the current cursor display-width offset, accounting for selection.
   * If there's a selection, returns {lo: selStart, hi: selEnd}.
   * Otherwise returns {lo: cursorOffset, hi: cursorOffset}.
   */
  private getCursorRange(): { lo: number; hi: number } {
    const selection = this.editorView.getSelection()
    if (selection) {
      return { lo: selection.start, hi: selection.end }
    }
    const offset = this.editorView.getVisualCursor().offset
    return { lo: offset, hi: offset }
  }

  private patchMutationMethods(): void {
    const self = this

    this.editBuffer.insertText = (text: string): void => {
      if (self._applyingRemote || self.destroyed) {
        self.originalInsertText(text)
        return
      }
      const range = self.getCursorRange()
      self.applyLocalEdit(range.lo, range.hi, text)
    }

    this.editBuffer.insertChar = (char: string): void => {
      if (self._applyingRemote || self.destroyed) {
        self.originalInsertChar(char)
        return
      }
      const range = self.getCursorRange()
      self.applyLocalEdit(range.lo, range.hi, char)
    }

    this.editBuffer.deleteChar = (): void => {
      if (self._applyingRemote || self.destroyed) {
        self.originalDeleteChar()
        return
      }
      const range = self.getCursorRange()
      if (range.lo !== range.hi) {
        // Has selection - delete selection
        self.applyLocalEdit(range.lo, range.hi, "")
      } else {
        // Delete forward one character
        const text = self.getFloorText()
        const stringIndex = displayWidthToStringIndex(text, range.lo)
        if (stringIndex < text.length) {
          const cp = text.codePointAt(stringIndex)!
          const charLen = cp > 0xffff ? 2 : 1
          const nextDisplayOffset = stringIndexToDisplayWidth(text, stringIndex + charLen)
          self.applyLocalEdit(range.lo, nextDisplayOffset, "")
        }
      }
    }

    this.editBuffer.deleteCharBackward = (): void => {
      if (self._applyingRemote || self.destroyed) {
        self.originalDeleteCharBackward()
        return
      }
      const range = self.getCursorRange()
      if (range.lo !== range.hi) {
        // Has selection - delete selection
        self.applyLocalEdit(range.lo, range.hi, "")
      } else if (range.lo > 0) {
        // Delete backward one character
        const text = self.getFloorText()
        const stringIndex = displayWidthToStringIndex(text, range.lo)
        // Find the previous character
        let prevStringIndex = stringIndex - 1
        if (prevStringIndex > 0) {
          // Check for surrogate pair
          const prevCode = text.charCodeAt(prevStringIndex)
          if (prevCode >= 0xdc00 && prevCode <= 0xdfff && prevStringIndex > 0) {
            prevStringIndex--
          }
        }
        const prevDisplayOffset = stringIndexToDisplayWidth(text, prevStringIndex)
        self.applyLocalEdit(prevDisplayOffset, range.lo, "")
      }
    }

    this.editBuffer.deleteRange = (startLine: number, startCol: number, endLine: number, endCol: number): void => {
      if (self._applyingRemote || self.destroyed) {
        self.originalDeleteRange(startLine, startCol, endLine, endCol)
        return
      }
      const startOffset = self.editBuffer.positionToOffset(startLine, startCol)
      const endOffset = self.editBuffer.positionToOffset(endLine, endCol)
      self.applyLocalEdit(startOffset, endOffset, "")
    }

    this.editBuffer.newLine = (): void => {
      if (self._applyingRemote || self.destroyed) {
        self.originalNewLine()
        return
      }
      const range = self.getCursorRange()
      self.applyLocalEdit(range.lo, range.hi, "\n")
    }

    this.editBuffer.deleteLine = (): void => {
      if (self._applyingRemote || self.destroyed) {
        self.originalDeleteLine()
        return
      }
      const cursor = self.editBuffer.getCursorPosition()
      const lineStart = self.editBuffer.getLineStartOffset(cursor.row)
      const lineCount = self.editBuffer.getLineCount()
      let lineEnd: number
      if (cursor.row < lineCount - 1) {
        // Not the last line: delete up to and including the newline
        lineEnd = self.editBuffer.getLineStartOffset(cursor.row + 1)
      } else {
        // Last line: delete from previous newline (if any) to end
        const text = self.getFloorText()
        lineEnd = stringIndexToDisplayWidth(text, text.length)
        // If there's a preceding newline, include it
        if (cursor.row > 0) {
          const prevLineEnd = self.editBuffer.getLineStartOffset(cursor.row) - 1
          self.applyLocalEdit(prevLineEnd, lineEnd, "")
          return
        }
      }
      self.applyLocalEdit(lineStart, lineEnd, "")
    }

    this.editorView.deleteSelectedText = (): void => {
      if (self._applyingRemote || self.destroyed) {
        self.originalDeleteSelectedText()
        return
      }
      const selection = self.editorView.getSelection()
      if (selection) {
        self.applyLocalEdit(selection.start, selection.end, "")
      }
    }

    // setText/replaceText/clear should go through floor when not applying remote
    this.editBuffer.setText = (text: string): void => {
      if (self._applyingRemote || self.destroyed) {
        self.originalSetText(text)
        return
      }
      // Full text replacement through floor
      const currentText = self.getFloorText()
      const inoName = self.inoName
      self.floor.perform(function* (t) {
        const api = t.byIno(inoName)
        api.stringUpdate(0, currentText.length, text)
      })
      self._applyingRemote = true
      try {
        self.originalSetText(self.getFloorText())
      } finally {
        self._applyingRemote = false
      }
      self.requestRenderFn()
    }

    this.editBuffer.replaceText = (text: string): void => {
      if (self._applyingRemote || self.destroyed) {
        self.originalReplaceText(text)
        return
      }
      // Treat like setText through floor
      self.editBuffer.setText(text)
    }

    this.editBuffer.clear = (): void => {
      if (self._applyingRemote || self.destroyed) {
        self.originalClear()
        return
      }
      self.editBuffer.setText("")
    }
  }

  private patchUndoRedo(): void {
    // Disable undo/redo in collaborative mode
    this.editBuffer.undo = (): string | null => {
      if (this.destroyed) return this.originalUndo()
      return null
    }

    this.editBuffer.redo = (): string | null => {
      if (this.destroyed) return this.originalRedo()
      return null
    }
  }

  /**
   * Apply a server update packet to the floor and sync to EditBuffer.
   * This MUST be used instead of calling floor.update() directly,
   * because it saves cursor position as InoPosRef BEFORE the OT transform
   * and resolves it AFTER, so the cursor stays relative to its surrounding text.
   *
   * Returns the InoChanges from floor.update().
   */
  public applyServerUpdate(packet: { p: Record<string, unknown> }): InoChanges {
    if (this.destroyed) {
      return this.floor.update(packet as any)
    }

    // Save cursor and anchor as InoPosRef BEFORE the update
    const cursorOffset = this.editorView.getVisualCursor().offset
    const oldText = this.editBuffer.getText()
    const cursorStringIndex = displayWidthToStringIndex(oldText, cursorOffset)
    const clampedCursorIndex = Math.min(cursorStringIndex, this.model.length())
    const cursorRef = this.model.length() > 0 ? this.floor.byIno(this.inoName).refAt(clampedCursorIndex) : null

    // Apply the update to the floor
    const changes = this.floor.update(packet as any)

    // Check if our text inode changed
    if (!changes.has(this.inoName) && !changes.has(this.cursorsInoName ?? "")) {
      return changes
    }

    if (changes.has(this.inoName)) {
      // Read updated text from floor
      const newText = this.getFloorText()

      // Resolve cursor ref to get new position
      let newCursorStringIndex = 0
      if (cursorRef) {
        newCursorStringIndex = Math.min(this.floor.resolveRef(cursorRef), newText.length)
      }
      const newCursorDisplayOffset = stringIndexToDisplayWidth(newText, newCursorStringIndex)

      // Apply to EditBuffer
      this._applyingRemote = true
      try {
        this.originalSetText(newText)
        this.editorView.setCursorByOffset(newCursorDisplayOffset)
      } finally {
        this._applyingRemote = false
      }

      // Reset dedup so cursor broadcast picks up the new text state
      this.lastBroadcastOffset = -1
    }

    // Update remote cursor highlights when text or cursors change
    if (this.cursorsInoName && (changes.has(this.cursorsInoName) || changes.has(this.inoName))) {
      this.renderRemoteCursors()
    }

    this.requestRenderFn()
    return changes
  }

  /**
   * Acknowledge a server sequence number.
   * Wraps floor.ackToSeq() for convenience.
   */
  public applyServerAck(seq: number): void {
    this.floor.ackToSeq(seq)
  }

  /**
   * Render remote cursor positions as highlights in the EditBuffer.
   * Uses addHighlightByCharRange with a dedicated hlRef for easy removal/update.
   * Filters out the local user's own cursor.
   */
  public renderRemoteCursors(): void {
    if (!this.cursorsInoName) return

    // Clear previous remote cursor highlights
    this.editBuffer.removeHighlightsByRef(CollaborativeAdapter.REMOTE_CURSOR_HLREF)

    const cursorsIno = this.floor.byIno(this.cursorsInoName)
    const data = cursorsIno.data()
    const textContent = this.getFloorText()

    // Determine our own slot index so we can skip it
    const selfSlotIndex = this.localCursorSlotRef
      ? this.floor.resolveRef(this.localCursorSlotRef) - 1
      : -1

    // Collect cursors per highlight offset so overlapping cursors cycle colors
    const cursorsByOffset = new Map<number, number[]>()
    const colorCount = Math.max(this.remoteCursorStyleIds.length, 1)

    data.forEach((v, index) => {
      // Skip our own cursor
      if (index === selfSlotIndex) return
      if (!(v instanceof InoPosRef)) return
      // Only render refs that point to our text inode
      if (v.target !== this.inoName) return

      const stringPos = this.floor.resolveRef(v)
      const clampedPos = Math.min(stringPos, textContent.length)
      const displayOffset = stringIndexToDisplayWidth(textContent, clampedPos)

      // addHighlightByCharRange uses offsets that EXCLUDE newlines
      // (walkLines with include_newlines_in_offset=false), but our
      // displayOffset INCLUDES newlines. Subtract the newline count.
      const newlinesBefore = countNewlinesBefore(textContent, clampedPos)
      const hlOffset = displayOffset - newlinesBefore

      // Color is tied to the user's slot index so it stays stable
      const colorIdx = index % colorCount

      if (!cursorsByOffset.has(hlOffset)) {
        cursorsByOffset.set(hlOffset, [])
      }
      cursorsByOffset.get(hlOffset)!.push(colorIdx)
    })

    // Render highlights, cycling through colors at each position
    for (const [hlOffset, colorIndices] of cursorsByOffset) {
      // Use the last color in the list for overlapping cursors (most recently assigned)
      // This creates a visual cycle as users join
      const colorIdx = colorIndices[colorIndices.length - 1]
      const styleId = this.remoteCursorStyleIds[colorIdx] ?? 0
      const highlightEnd = hlOffset + 1
      this.editBuffer.addHighlightByCharRange({
        start: hlOffset,
        end: highlightEnd,
        styleId,
        priority: 100,
        hlRef: CollaborativeAdapter.REMOTE_CURSOR_HLREF,
      })
    }
  }

  /**
   * Register cursor styles for remote users on the given SyntaxStyle.
   * Each color in the palette gets its own underline style.
   * Must be called before remote cursors will render.
   */
  public registerCursorStyles(syntaxStyle: SyntaxStyle): void {
    this.remoteCursorStyleIds = CURSOR_COLORS.map(([r, g, b], i) =>
      syntaxStyle.registerStyle(`remote-cursor-${i}`, {
        fg: RGBA.fromValues(r, g, b, 1),
        underline: true,
      }),
    )
  }

  /**
   * Broadcast the local cursor position to the cursors inode.
   * Should be called after local edits and on cursor movement.
   */
  public broadcastLocalCursor(): void {
    if (this.destroyed || !this.cursorsInoName) return

    const cursorOffset = this.editorView.getVisualCursor().offset
    if (cursorOffset === this.lastBroadcastOffset) return
    this.lastBroadcastOffset = cursorOffset
    const currentText = this.getFloorText()
    const cursorStringIndex = displayWidthToStringIndex(currentText, cursorOffset)
    const clampedIndex = Math.min(cursorStringIndex, this.model.length())

    const inoName = this.inoName
    const cursorsInoName = this.cursorsInoName
    let slotRef = this.localCursorSlotRef

    this.floor.perform(function* (t) {
      const cursors = t.byIno(cursorsInoName)
      const text = t.byIno(inoName)

      let pos = slotRef ? t.resolveRef(slotRef) : 0
      if (pos === 0) {
        // First time: insert a new slot at the END so existing indices are stable
        const len = cursors.length()
        cursors.dataUpdate(len, 0, null)
        slotRef = cursors.refAt(len + 1)
        pos = len + 1
      }

      cursors.set(pos, text.refAt(clampedIndex))
    })

    // Store the ref back (set on first insert, unchanged on subsequent calls)
    this.localCursorSlotRef = slotRef
  }

  /**
   * Clean up: restore original methods.
   */
  public destroy(): void {
    if (this.destroyed) return
    this.destroyed = true

    // Remove our cursor slot from the cursors inode
    if (this.cursorsInoName && this.localCursorSlotRef) {
      const cursorsInoName = this.cursorsInoName
      const slotRef = this.localCursorSlotRef
      this.floor.perform(function* (t) {
        const cursors = t.byIno(cursorsInoName)
        const pos = t.resolveRef(slotRef)
        if (pos > 0) {
          // dataUpdate index is pos - 1 (pos is 1-indexed)
          cursors.dataUpdate(pos - 1, 1)
        }
      })
    }

    // Clear remote cursor highlights
    this.editBuffer.removeHighlightsByRef(CollaborativeAdapter.REMOTE_CURSOR_HLREF)

    this.editBuffer.insertText = this.originalInsertText
    this.editBuffer.insertChar = this.originalInsertChar
    this.editBuffer.deleteChar = this.originalDeleteChar
    this.editBuffer.deleteCharBackward = this.originalDeleteCharBackward
    this.editBuffer.deleteRange = this.originalDeleteRange
    this.editBuffer.newLine = this.originalNewLine
    this.editBuffer.deleteLine = this.originalDeleteLine
    this.editorView.deleteSelectedText = this.originalDeleteSelectedText
    this.editBuffer.undo = this.originalUndo
    this.editBuffer.redo = this.originalRedo
    this.editBuffer.setText = this.originalSetText
    this.editBuffer.replaceText = this.originalReplaceText
    this.editBuffer.clear = this.originalClear
  }

  /**
   * Get the GumnutFloor instance.
   */
  public getFloor(): GumnutFloor {
    return this.floor
  }

  /**
   * Get the inode name for the text content.
   */
  public getInoName(): string {
    return this.inoName
  }
}
