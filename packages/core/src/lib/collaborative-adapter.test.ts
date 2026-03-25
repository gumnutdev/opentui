import { test, expect, describe } from "bun:test"
import { displayWidthToStringIndex, stringIndexToDisplayWidth } from "./collaborative-adapter.js"

describe("displayWidthToStringIndex", () => {
  test("ASCII text: offsets match 1:1", () => {
    const text = "hello world"
    expect(displayWidthToStringIndex(text, 0)).toBe(0)
    expect(displayWidthToStringIndex(text, 5)).toBe(5)
    expect(displayWidthToStringIndex(text, 11)).toBe(11)
  })

  test("text with newlines: newline counts as width 1", () => {
    const text = "abc\ndef"
    // a=1, b=2, c=3, \n=4, d=5, e=6, f=7
    expect(displayWidthToStringIndex(text, 0)).toBe(0)
    expect(displayWidthToStringIndex(text, 3)).toBe(3)  // at \n
    expect(displayWidthToStringIndex(text, 4)).toBe(4)  // at d
    expect(displayWidthToStringIndex(text, 7)).toBe(7)  // end
  })

  test("CJK characters: width 2 each", () => {
    const text = "a世b"
    // a=width1 (index 0), 世=width2 (index 1), b=width1 (index 2)
    expect(displayWidthToStringIndex(text, 0)).toBe(0) // before a
    expect(displayWidthToStringIndex(text, 1)).toBe(1) // after a, before 世
    expect(displayWidthToStringIndex(text, 3)).toBe(2) // after 世, before b (width 1+2=3)
    expect(displayWidthToStringIndex(text, 4)).toBe(3) // after b
  })

  test("emoji: surrogate pairs", () => {
    // 🌟 is U+1F31F, encoded as 2 UTF-16 code units (surrogate pair), display width 2
    const text = "a🌟b"
    expect(displayWidthToStringIndex(text, 0)).toBe(0)  // before a
    expect(displayWidthToStringIndex(text, 1)).toBe(1)  // after a, before 🌟
    expect(displayWidthToStringIndex(text, 3)).toBe(3)  // after 🌟 (string index skips surrogates)
    expect(displayWidthToStringIndex(text, 4)).toBe(4)  // after b
  })

  test("empty string", () => {
    expect(displayWidthToStringIndex("", 0)).toBe(0)
  })

  test("offset beyond text length clamps to end", () => {
    expect(displayWidthToStringIndex("hi", 10)).toBe(2)
  })
})

describe("stringIndexToDisplayWidth", () => {
  test("ASCII text: widths match 1:1", () => {
    const text = "hello world"
    expect(stringIndexToDisplayWidth(text, 0)).toBe(0)
    expect(stringIndexToDisplayWidth(text, 5)).toBe(5)
    expect(stringIndexToDisplayWidth(text, 11)).toBe(11)
  })

  test("text with newlines", () => {
    const text = "abc\ndef"
    expect(stringIndexToDisplayWidth(text, 3)).toBe(3)  // at \n
    expect(stringIndexToDisplayWidth(text, 4)).toBe(4)  // at d
  })

  test("CJK characters: width 2 each", () => {
    const text = "a世b"
    expect(stringIndexToDisplayWidth(text, 0)).toBe(0)  // before a
    expect(stringIndexToDisplayWidth(text, 1)).toBe(1)  // after a
    expect(stringIndexToDisplayWidth(text, 2)).toBe(3)  // after 世 (width 1+2=3)
    expect(stringIndexToDisplayWidth(text, 3)).toBe(4)  // after b
  })

  test("emoji: surrogate pairs", () => {
    const text = "a🌟b"
    expect(stringIndexToDisplayWidth(text, 0)).toBe(0)
    expect(stringIndexToDisplayWidth(text, 1)).toBe(1)  // after a
    expect(stringIndexToDisplayWidth(text, 3)).toBe(3)  // after 🌟 (surrogate pair = 2 JS indices, width 2)
    expect(stringIndexToDisplayWidth(text, 4)).toBe(4)  // after b
  })

  test("empty string", () => {
    expect(stringIndexToDisplayWidth("", 0)).toBe(0)
  })

  test("roundtrip: displayWidth -> stringIndex -> displayWidth for char boundaries", () => {
    const text = "hello 世界 🌟 test"
    // Test at known character boundaries only
    // h(1) e(2) l(3) l(4) o(5) ' '(6) 世(8) 界(10) ' '(11) 🌟(13) ' '(14) t(15) e(16) s(17) t(18)
    const charBoundaryOffsets = [0, 1, 2, 3, 4, 5, 6, 8, 10, 11, 13, 14, 15, 16, 17, 18]
    for (const displayOffset of charBoundaryOffsets) {
      const stringIdx = displayWidthToStringIndex(text, displayOffset)
      const backToDisplay = stringIndexToDisplayWidth(text, stringIdx)
      expect(backToDisplay).toBe(displayOffset)
    }
  })
})
