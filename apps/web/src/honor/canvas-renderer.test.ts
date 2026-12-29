import { describe, expect, it, vi } from "vitest";
import {
  fitCanvasText,
  getHonorCanvasSize,
  renderHonorCanvas,
  wrapCanvasText,
} from "./canvas-renderer";

const textContext = (measure: (s: string) => number) =>
  ({
    font: "",
    measureText: (value: string) => ({ width: measure(value) }),
  }) as unknown as CanvasRenderingContext2D;

describe("Honor Canvas HD renderer", () => {
  it("maps the four layouts to high-definition canvas sizes", () => {
    expect(getHonorCanvasSize("PORTRAIT_4_5")).toEqual({
      width: 2400,
      height: 3000,
    });
    expect(getHonorCanvasSize("SQUARE_1_1")).toEqual({
      width: 3000,
      height: 3000,
    });
    expect(getHonorCanvasSize("LANDSCAPE_16_9")).toEqual({
      width: 3840,
      height: 2160,
    });
    expect(getHonorCanvasSize("A4_PRINT")).toEqual({
      width: 2480,
      height: 3508,
    });
  });

  it("wraps long text at the box width and shrinks text to stay inside the box", () => {
    const ctx = textContext((s) => s.length * 10);
    expect(wrapCanvasText(ctx, "one two three", 70)).toEqual([
      "one two",
      "three",
    ]);
    expect(wrapCanvasText(ctx, "name exceptionallylongword", 60)).toEqual([
      "name",
      "except",
      "ionall",
      "ylongw",
      "ord",
    ]);
    const fit = fitCanvasText(
      ctx,
      "A long student achievement line",
      { x: 0, y: 0, w: 0.12, h: 0.03, fontSize: 8 },
      1000,
      1000,
    );
    expect(fit.fontSize).toBeLessThan(80);
    expect(fit.lines.length * fit.lineHeight).toBeLessThanOrEqual(30);
  });

  it("draws the chosen student layout on an HD canvas without an external drawing package", async () => {
    const canvas = { width: 0, height: 0 } as HTMLCanvasElement;
    const ctx = {
      canvas,
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      fill: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      stroke: vi.fn(),
      ellipse: vi.fn(),
      fillText: vi.fn(),
      measureText: (s: string) => ({ width: s.length * 10 }),
      drawImage: vi.fn(),
      set fillStyle(_v: string) {},
      set strokeStyle(_v: string) {},
      set lineWidth(_v: number) {},
      set font(_v: string) {},
      set textAlign(_v: CanvasTextAlign) {},
      set textBaseline(_v: CanvasTextBaseline) {},
    } as unknown as CanvasRenderingContext2D;
    const background = { width: 2, height: 1 } as CanvasImageSource;
    await renderHonorCanvas(
      ctx,
      {
        type: "CERTIFICATE",
        layout: "PORTRAIT_4_5",
        config: {
          font: { family: "OpenSans" },
          colors: { primary: "#153f70", text: "#202020", accent: "#c99a32" },
          fields: {
            fullName: {
              x: 0.1,
              y: 0.3,
              w: 0.8,
              h: 0.1,
              fontSize: 6,
              align: "center",
            },
            awardTitle: {
              x: 0.1,
              y: 0.1,
              w: 0.8,
              h: 0.1,
              fontSize: 5,
              align: "center",
            },
          },
          signature: { enabled: false },
        },
      },
      [
        {
          mssv: "23211TT3834",
          fullName: "Nguyá»…n An",
          className: "23TT1",
          faculty: "CNTT",
          awardTitle: "TEST AWARD",
          achievementContent: "ThĂ nh tĂ­ch",
        },
      ],
      { background },
    );
    expect(canvas.width).toBe(2400);
    expect(canvas.height).toBe(3000);
    expect(ctx.strokeRect).toHaveBeenCalled();
    expect(ctx.fillText).toHaveBeenCalled();
    const awardCall = vi
      .mocked(ctx.fillText)
      .mock.calls.find(([value]) => value === "TEST AWARD");
    expect(awardCall?.[2]).toBeGreaterThan(300 + (16 * 2400) / 1080);
    expect(awardCall?.[2]).toBeLessThan(300 + 300 + (16 * 2400) / 1080);
    expect(ctx.drawImage).toHaveBeenCalledWith(
      background,
      0.6,
      0,
      0.8,
      1,
      0,
      0,
      2400,
      3000,
    );
  });

  it("draws text on plain paper (no procedural ornament) for every layout", async () => {
    const layouts = [
      "PORTRAIT_4_5",
      "SQUARE_1_1",
      "LANDSCAPE_16_9",
      "A4_PRINT",
      "PORTRAIT_3_4",
      "LANDSCAPE_BANNER",
    ] as const;
    const palettes = [
      { primary: "#153f70", text: "#202020", accent: "#c99a32" },
      { primary: "#8d2035", text: "#32141a", accent: "#e0b84f" },
      { primary: "#236448", text: "#162b23", accent: "#d8b35b" },
    ];
    for (const layout of layouts)
      for (const colors of palettes) {
        const gradient = () => ({ addColorStop: vi.fn() });
        const canvas = { width: 0, height: 0 } as HTMLCanvasElement;
        const ctx = {
          canvas,
          save: vi.fn(),
          restore: vi.fn(),
          beginPath: vi.fn(),
          moveTo: vi.fn(),
          lineTo: vi.fn(),
          closePath: vi.fn(),
          rect: vi.fn(),
          clip: vi.fn(),
          fill: vi.fn(),
          fillRect: vi.fn(),
          strokeRect: vi.fn(),
          stroke: vi.fn(),
          ellipse: vi.fn(),
          fillText: vi.fn(),
          measureText: (value: string) => ({ width: value.length * 10 }),
          createRadialGradient: vi.fn(gradient),
          createLinearGradient: vi.fn(gradient),
          set fillStyle(_value: string | CanvasGradient) {},
          set strokeStyle(_value: string) {},
          set lineWidth(_value: number) {},
          set font(_value: string) {},
          set textAlign(_value: CanvasTextAlign) {},
          set textBaseline(_value: CanvasTextBaseline) {},
        } as unknown as CanvasRenderingContext2D;
        const template = {
          type: "CERTIFICATE" as const,
          layout,
          config: {
            font: { family: "Open Sans" },
            colors,
            fields: {
              fullName: {
                x: 0.1,
                y: 0.52,
                w: 0.8,
                h: 0.05,
                fontSize: 6,
                align: "center" as const,
              },
              awardTitle: {
                x: 0.1,
                y: 0.68,
                w: 0.8,
                h: 0.08,
                fontSize: 5,
                align: "center" as const,
              },
              studentPhoto: {
                x: 0.42,
                y: 0.28,
                w: 0.16,
                h: 0.2,
                shape: "CIRCLE" as const,
              },
            },
            signature: { enabled: false },
          },
        };
        await renderHonorCanvas(ctx, template, [
          {
            mssv: "23211TT3834",
            fullName: "Nguyen Thi Minh Chau Nguyen Thi Minh Chau",
            className: "CNTT22A",
            faculty: "CNTT",
            awardTitle: "Sinh vien tieu bieu",
            achievementContent: "",
          },
        ]);
        expect(canvas.width).toBe(getHonorCanvasSize(layout).width);
        expect(canvas.height).toBe(getHonorCanvasSize(layout).height);
        // khong con khung vien tu ve (drawDecoration da bo): chi con giay tron + chu
        expect((ctx.strokeRect as ReturnType<typeof vi.fn>).mock.calls.length).toBeLessThanOrEqual(1);
        expect(ctx.createRadialGradient).not.toHaveBeenCalled();
        expect(ctx.fillText).toHaveBeenCalled();
      }
  });
});
