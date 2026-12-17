declare module 'fontkit' {
  interface Glyph { path: { toSVG(): string } }
  interface Position { xAdvance: number; yAdvance: number; xOffset: number; yOffset: number }
  interface Run { glyphs: Glyph[]; positions: Position[]; advanceWidth: number }
  interface Font { unitsPerEm: number; layout(text: string): Run }
  const fontkit: { openSync(path: string): Font };
  export default fontkit;
}
