import { describe, expect, it } from "vitest";
import { columnLetter, crc32, xlsxFile, xmlText, zipStored } from "./xlsx";

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

describe("crc32", () => {
  it("matches the standard check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
});

describe("zipStored", () => {
  it("starts with a file header and ends with the end record", () => {
    const zip = zipStored([{ name: "a.txt", data: new TextEncoder().encode("hi") }]);
    const view = new DataView(zip.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint32(zip.length - 22, true)).toBe(0x06054b50);
    expect(view.getUint16(zip.length - 22 + 10, true)).toBe(1);
  });
});

describe("xmlText", () => {
  it("escapes markup and drops characters XML refuses", () => {
    expect(xmlText(`<a & "b">\u0001\n`)).toBe("&lt;a &amp; &quot;b&quot;&gt;\n");
  });
});

describe("columnLetter", () => {
  it("names columns like Excel", () => {
    expect([0, 25, 26, 27, 701, 702].map(columnLetter)).toEqual(["A", "Z", "AA", "AB", "ZZ", "AAA"]);
  });
});

describe("xlsxFile", () => {
  it("writes numbers as numbers and text as text, each in its own cell", () => {
    const sheet = text(xlsxFile([["Task", "Задача, с запятой"], ["Hours", 2.5], [null, ""]]));
    expect(sheet).toContain('<c r="B1" t="inlineStr"><is><t xml:space="preserve">Задача, с запятой</t></is></c>');
    expect(sheet).toContain('<c r="B2"><v>2.5</v></c>');
    expect(sheet).toContain('<row r="3"></row>');
  });

  it("makes the chosen rows bold and sets column widths", () => {
    const sheet = text(xlsxFile([["Head"], ["Body"]], { boldRows: [0], widths: [30] }));
    expect(sheet).toContain('<c r="A1" s="1" t="inlineStr">');
    expect(sheet).toContain('<c r="A2" t="inlineStr">');
    expect(sheet).toContain('<col min="1" max="1" width="30" customWidth="1"/>');
  });

  it("keeps the sheet name within Excel's rules", () => {
    const book = text(xlsxFile([], { sheetName: "S1: a/b [test] and a very long name" }));
    const name = /<sheet name="([^"]*)"/.exec(book)?.[1] ?? "";
    expect(name.startsWith("S1  a b  test")).toBe(true);
    expect(name.length).toBeLessThanOrEqual(31);
    expect(name).not.toMatch(/[\\/?*[\]:]/);
  });
});
