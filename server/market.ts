import type { Router } from "express";
import { search } from "./search.js";
import { social } from "./social.js";
import multer from "multer";
import sharp from "sharp";
import { z } from "zod";
import type { Db } from "./db.js";
import { check, Failure, uid } from "./auth.js";
import { listing, measure, price } from "../shared/land.js";
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 7, fileSize: 8 * 1024 * 1024, fields: 2, fieldSize: 64000 },
});
function validVideo(b: Buffer) {
  if (
    b.subarray(4, 8).toString() !== "ftyp" ||
    !["isom", "mp42", "mp41", "avc1"].includes(b.subarray(8, 12).toString())
  )
    return false;
  let metadata = false,
    media = false,
    offset = 0;
  while (offset + 8 <= b.length) {
    const size = b.readUInt32BE(offset),
      tag = b.subarray(offset + 4, offset + 8).toString();
    if (size < 8 || offset + size > b.length) return false;
    if (
      tag === "moov" &&
      size > 128 &&
      b.subarray(offset, offset + size).includes("vide")
    )
      metadata = true;
    if (tag === "mdat" && size > 16) media = true;
    offset += size;
  }
  return offset === b.length && metadata && media;
}
async function sanitize(file: Express.Multer.File) {
  const b = file.buffer;
  const privateDoc = file.fieldname === "document";
  if (privateDoc && b.subarray(0, 5).toString() === "%PDF-")
    return { mime: "application/pdf", data: b, privateDoc };
  if (!privateDoc && validVideo(b))
    return { mime: "video/mp4", data: b, privateDoc };
  try {
    const image = sharp(b, { limitInputPixels: 30000000 });
    check(
      ["jpeg", "png", "webp"].includes((await image.metadata()).format || ""),
    );
    return {
      data: await image
        .rotate()
        .resize({ width: 1800, withoutEnlargement: true })
        .webp({ quality: 84 })
        .toBuffer(),
      mime: "image/webp",
      privateDoc,
    };
  } catch {
    throw new Failure("Use JPEG, PNG, WebP, MP4 or a private PDF document");
  }
}
export function market(api: Router, db: Db) {
  const { q, tx } = db;
  api.post(
    "/properties",
    (req, res, next) => {
      uid(res);
      next();
    },
    upload.fields([
      { name: "photos", maxCount: 6 },
      { name: "document", maxCount: 1 },
    ]),
    async (req, res) => {
      const seller = uid(res);
      let raw = req.body;
      if (typeof raw.data === "string")
        try {
          raw = JSON.parse(raw.data);
        } catch {
          throw new Failure("Invalid listing");
        }
      const {
        title,
        category,
        city,
        phone,
        whatsapp,
        visibility,
        pin,
        ...details
      } = listing.parse(raw);
      let area, perimeter, total;
      try {
        ({ area, perimeter } = measure(details));
        total = price(area, details.rate, details.basis);
      } catch (e) {
        throw new Failure((e as Error).message);
      }
      check(area > 0 && area < 1e12, "Enter a positive land area", 400);
      const files: Awaited<ReturnType<typeof sanitize>>[] = [];
      for (const f of Object.values(req.files || {}).flat())
        files.push(await sanitize(f));
      const id = await tx(async (sql) => {
        const [p] = await sql(
          "INSERT INTO properties(seller,title,category,city,area,price,details,contact,latitude,longitude) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id",
          [
            seller,
            title,
            category,
            city,
            area,
            total,
            JSON.stringify({ ...details, perimeter }),
            JSON.stringify({ phone, whatsapp, visibility }),
            pin?.[0],
            pin?.[1],
          ],
        );
        const [duplicate] = await sql(
          "SELECT id FROM properties WHERE seller=$1 AND lower(title)=lower($2) AND lower(city)=lower($3) AND area=$4 AND id<>$5 AND visible LIMIT 1",
          [seller, title, city, area, p.id],
        );
        if (duplicate || total < area * 100 || title.includes("://")) {
          const reason = duplicate
            ? "Possible duplicate of " + duplicate.id
            : "Unusual price or title. Review required.";
          await sql("INSERT INTO reports(actor,item,reason) VALUES($1,$2,$3)", [
            seller,
            p.id,
            reason,
          ]);
        }
        for (const f of files)
          await sql(
            "INSERT INTO media(owner_id,property,mime,data,private) VALUES($1,$2,$3,$4,$5)",
            [seller, p.id, f.mime, f.data, f.privateDoc],
          );
        for (const saved of await sql(
          "SELECT actor,filters FROM searches WHERE actor<>$1",
          [seller],
        )) {
          if (
            (
              await search(
                sql,
                { ...saved.filters, id: p.id, page: 0 },
                saved.actor,
              )
            ).length
          )
            await sql("INSERT INTO notices(actor,body) VALUES($1,$2)", [
              saved.actor,
              "New match • " + title + " in " + city,
            ]);
        }
        return p.id;
      });
      res.json({ id, area, price: total });
    },
  );
  api.get("/media/:id", async (req, res) => {
    const [file] = await q(
      "SELECT m.mime,m.data,m.private FROM media m JOIN properties p ON p.id=m.property WHERE m.id=$1 AND ((NOT m.private AND p.visible) OR m.owner_id=$2)",
      [z.uuid().parse(req.params.id), res.locals.user?.id],
    );
    check(file, "File unavailable", 404);
    if (file.private)
      res.attachment(
        "document." + (file.mime === "application/pdf" ? "pdf" : "webp"),
      );
    res.type(file.mime).send(Buffer.from(file.data));
  });
  api.delete("/properties/:id", async (req, res) => {
    check(
      (
        await q(
          "UPDATE properties SET visible=false WHERE id=$1 AND seller=$2 RETURNING id",
          [z.uuid().parse(req.params.id), uid(res)],
        )
      ).length,
    );
    res.json({ ok: true });
  });
  api.get("/properties", async (req, res) =>
    res.json(await search(q, req.query, res.locals.user?.id)),
  );
  social(api, db);
}
