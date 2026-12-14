import { strToU8, zipSync } from "fflate";
import { bookable, disclaimer, type Shape } from "../shared/planning";
import type { Data } from "./ui";
const xml = (s: unknown) =>
  String(s ?? "")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function workbook(tables: Record<string, unknown[][]>) {
  const sheets = Object.entries(tables),
    files: Record<string, Uint8Array> = {};
  const put = (n: string, s: string) =>
    (files[n] = strToU8('<?xml version="1.0" encoding="UTF-8"?>' + s));
  const rel =
      "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    rels = "http://schemas.openxmlformats.org/package/2006/relationships";
  put(
    "[Content_Types].xml",
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`,
  );
  put(
    "_rels/.rels",
    `<Relationships xmlns="${rels}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  );
  put(
    "xl/workbook.xml",
    `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${sheets.map(([n], i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
  );
  put(
    "xl/_rels/workbook.xml.rels",
    `<Relationships xmlns="${rels}">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`,
  );
  sheets.forEach(([, rows], i) =>
    put(
      "xl/worksheets/sheet" + (i + 1) + ".xml",
      `<worksheet xmlns="${main}"><cols><col min="1" max="18" width="22" customWidth="1"/></cols><sheetData>${rows.map((r) => "<row>" + r.map((v) => (typeof v === "number" ? "<c><v>" + v + "</v></c>" : '<c t="inlineStr"><is><t>' + xml(v) + "</t></is></c>")).join("") + "</row>").join("")}</sheetData></worksheet>`,
    ),
  );
  return zipSync(files);
}
function download(name: string, blob: Blob) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
export function exportRegister(p: Data) {
  const header = [p.name, new Date().toISOString(), "Layout v" + p.revision];
  const financial = ["Owner", "Administrator"].includes(p.role);
  const current = p.records.filter(
    (r: Data) => !["Released", "Rejected", "Cancelled"].includes(r.status),
  );
  const rows = (kind?: string) => [
    header,
    [
      "Unit",
      "Type",
      "Width ft",
      "Depth ft",
      "Area ft²",
      "Facing",
      "Status",
      "Partner",
      ...(financial ? ["Price INR"] : []),
    ],
    ...p.layout
      .filter((s: Shape) => bookable(s) && (!kind || s.kind === kind))
      .map((s: Shape) => {
        const b = current.find((b: Data) => b.item === s.id);
        return [
          s.label,
          s.kind,
          s.w,
          s.h,
          s.w * s.h,
          s.facing,
          b?.status || "Available",
          b?.partner,
          ...(financial ? [(b?.price ?? s.price) / 100] : []),
        ];
      }),
  ];
  const file = workbook({
    Inventory: rows(),
    Plots: rows("Plot"),
    Shops: rows("Shop"),
    Bookings: [
      header,
      [
        "Reference",
        "Unit",
        "Partner",
        "Status",
        "Area ft²",
        "Date",
        "Notes",
        ...(financial ? ["Snapshot INR"] : []),
      ],
      ...p.records.map((b: Data) => [
        b.id,
        b.label,
        b.partner,
        b.status,
        Number(b.area),
        b.created,
        b.notes,
        ...(financial ? [b.price / 100] : []),
      ]),
    ],
    Partners: [
      header,
      ["Name", "Colour", "Active allocations", "Area ft²", "Confirmed", "Sold"],
      ...p.members.map((m: Data) => {
        const r = current.filter((b: Data) => b.actor === m.actor);
        return [
          m.name,
          m.colour,
          r.length,
          r.reduce((n: number, b: Data) => n + Number(b.area), 0),
          r.filter((b: Data) => b.status === "Confirmed").length,
          r.filter((b: Data) => b.status === "Sold").length,
        ];
      }),
    ],
  });
  download(
    p.name + ".xlsx",
    new Blob([new Uint8Array(file)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
}
export async function exportMap(
  svg: SVGSVGElement,
  p: Data,
  view: string,
  print = false,
) {
  const node = svg.cloneNode(true) as SVGSVGElement;
  node.setAttribute("viewBox", view);
  node.setAttribute("width", "2600");
  node.setAttribute("height", "1850");
  node.querySelectorAll("[data-overlay]").forEach((el) => el.remove());
  const src = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(node)], {
      type: "image/svg+xml",
    }),
  );
  const image = new Image();
  image.src = src;
  await image.decode();
  URL.revokeObjectURL(src);
  const c = document.createElement("canvas");
  c.width = 2700;
  c.height = 2140 + Math.ceil(p.members.length / 5) * 56;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = "#174c3c";
  ctx.font = "bold 52px sans-serif";
  ctx.fillText(p.name, 60, 85);
  ctx.font = "32px sans-serif";
  ctx.fillText(new Date().toLocaleDateString(), 2320, 85);
  ctx.drawImage(image, 50, 130);
  p.members.forEach((m: Data, i: number) => {
    const x = (i % 5) * 520 + 60,
      y = 2000 + Math.floor(i / 5) * 56;
    ctx.fillStyle = m.colour;
    ctx.fillRect(x, y, 34, 34);
    ctx.fillStyle = "#292f2b";
    ctx.fillText(m.initials + " · " + m.name, x + 50, y + 30, 440);
  });
  ctx.fillText(disclaimer, 60, c.height - 45);
  if (print) {
    const img = new Image();
    img.src = c.toDataURL();
    img.id = "print-map";
    document.body.append(img);
    await img.decode();
    window.print();
    img.remove();
  } else
    c.toBlob((blob) => {
      if (blob) download(p.name + ".png", blob);
    });
}
