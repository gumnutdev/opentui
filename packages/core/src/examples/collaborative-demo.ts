import {
  CliRenderer,
  TextareaRenderable,
  BoxRenderable,
  TextRenderable,
  KeyEvent,
} from "../index.js"
import { CollaborativeAdapter } from "../lib/collaborative-adapter.js"
import { CursorSync } from "../lib/cursor-sync.js"
import { GumnutFloor } from "foiled/client/lib/gumnut/floor.ts"
import { connectToPulse } from "foiled/client/lib/pulse/conn.ts"
import type { InPacket, OutPacket } from "foiled/client/lib/ymodel/types.ts"
import { setupCommonDemoKeys } from "./lib/standalone-keys.js"

const FIXED_STRING = "fixed-string"
const FIXED_CURSORS = "cursors"

let renderer: CliRenderer | null = null
let editor: TextareaRenderable | null = null
let statusText: TextRenderable | null = null

export async function run(rendererInstance: CliRenderer): Promise<void> {
  renderer = rendererInstance
  renderer.setBackgroundColor("#0D1117")

  const ac = new AbortController()

  const parentContainer = new BoxRenderable(renderer, {
    id: "parent-container",
    zIndex: 10,
    padding: 1,
  })
  renderer.root.add(parentContainer)

  const editorBox = new BoxRenderable(renderer, {
    id: "editor-box",
    borderStyle: "single",
    borderColor: "#6BCF7F",
    backgroundColor: "#0D1117",
    title: "Collaborative Editor",
    titleAlignment: "left",
    border: true,
  })
  parentContainer.add(editorBox)

  editor = new TextareaRenderable(renderer, {
    id: "editor",
    textColor: "#F0F6FC",
    selectionBg: "#264F78",
    selectionFg: "#FFFFFF",
    wrapMode: "word",
    showCursor: true,
    cursorColor: "#4ECDC4",
    placeholder: "Connecting to collaboration server...",
  })
  editorBox.add(editor)

  statusText = new TextRenderable(renderer, {
    id: "status",
    content: "Connecting...",
    fg: "#A5D6FF",
    height: 1,
  })
  parentContainer.add(statusText)

  editor.focus()

  // Set up collaborative editing
  const floor = new GumnutFloor()

  const adapter = new CollaborativeAdapter(editor.editBuffer, editor.editorView, floor, {
    inoName: FIXED_STRING,
    cursorsInoName: FIXED_CURSORS,
    signal: ac.signal,
  }, () => {
    renderer?.requestRender()
  })

  const cursorSync = new CursorSync(floor, editor.editBuffer, editor.editorView, {
    cursorsInoName: FIXED_CURSORS,
    textInoName: FIXED_STRING,
    signal: ac.signal,
    onCursorsChanged: (cursors) => {
      if (statusText) {
        const cursorInfo = cursors.map((c) => `User ${c.userId}@${c.displayOffset}`).join(", ")
        const localCursor = editor?.logicalCursor
        statusText.content = `Line ${(localCursor?.row ?? 0) + 1}, Col ${(localCursor?.col ?? 0) + 1} | Remote cursors: ${cursorInfo || "none"}`
      }
    },
  })

  // Update cursor on change
  editor.onCursorChange = () => {
    const cursor = editor?.editorView.getVisualCursor()
    if (cursor) {
      cursorSync.updateLocalCursor(cursor.offset)
    }
  }

  // Handle ESC to quit
  rendererInstance.keyInput.on("keypress", (key: KeyEvent) => {
    if (key.name === "escape") {
      ac.abort()
      rendererInstance.stop()
    }
  })

  setupCommonDemoKeys(rendererInstance)

  // Update status display
  rendererInstance.setFrameCallback(async () => {
    if (statusText && editor && !editor.isDestroyed) {
      try {
        const cursor = editor.logicalCursor
        statusText.content = `Line ${cursor.row + 1}, Col ${cursor.col + 1} | Collaborative mode`
      } catch {
        // Ignore errors during shutdown
      }
    }
  })

  // Connect to foiled server
  const serverUrl = process.env.FOILED_SERVER ?? "http://localhost:8080/demo"
  const docId = process.env.FOILED_DOC_ID ?? "opentui-collab-demo"

  try {
    const conn = connectToPulse(ac.signal, {
      remote: serverUrl,
      log: () => {}, // suppress logs in TUI
    })

    await conn.ready

    const sess = conn.joinSession(ac.signal, docId, "")
    let version = 0

    // Main event loop
    for (;;) {
      if (ac.signal.aborted) break

      await Promise.race([sess.in.wait(), floor.wait()])

      if (sess.in.closed) {
        throw new Error("Remote socket closed")
      }

      // Inbound event from server
      const nextIn = sess.in.next()
      if (nextIn !== undefined) {
        if (nextIn instanceof Error) {
          throw nextIn
        }

        const pack = nextIn.d as OutPacket
        version = pack.v

        if ("seq" in pack) {
          floor.ackToSeq(pack.seq)
          continue
        }

        floor.update(pack)
      }

      // Outbound events to server
      const nextOut = floor.next()
      nextOut?.forEach((prep, seq) => {
        const pack: InPacket = {
          ...prep,
          v: version,
          seq,
        }
        sess.send({ d: pack })
      })
    }
  } catch (err) {
    if (statusText) {
      statusText.content = `Connection error: ${err}`
    }
  }
}

// Standalone entry point
if (import.meta.main) {
  const { createCliRenderer } = await import("../index.js")
  const renderer = await createCliRenderer()
  await run(renderer)
}
