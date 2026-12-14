import { categories, faces } from "./land";
export function parseSearch(query: string) {
  const q = query
    .toLowerCase()
    .replace(/[०-९]/g, (n) => String(n.charCodeAt(0) - 2406))
    .replaceAll(",", "")
    .replace(/[.!?।]+$/, "")
    .trim();
  const f: Record<string, string> = {};
  const category = [
    /residential|आवासीय/,
    /agricultur|farm land|कृषि|खेती/,
    /commercial|व्यावसायिक/,
    /shop|दुकान/,
    /industrial|औद्योगिक/,
    /farmhouse/,
    /independent house|मकान/,
  ].findIndex((p) => p.test(q));
  if (category >= 0) f.category = categories[category];
  else if (/plot|प्लॉट/.test(q)) f.category = categories[0];
  const budget = q.match(/(\d+(?:\.\d+)?)\s*(lakh|lac|लाख|crore|करोड़)/);
  if (budget)
    f.maxPrice = String(
      +budget[1] * (/crore|करोड़/.test(budget[2]) ? 1e7 : 1e5),
    );
  const amount = q.match(/(\d+(?:\.\d+)?)\s*(gaj|गज|acre|एकड़|sq\s*ft)/);
  if (amount) {
    f.minArea = amount[1];
    f.unit = /gaj|गज/.test(amount[2])
      ? "Gaj"
      : /acre|एकड़/.test(amount[2])
        ? "Acre"
        : "Square Feet";
  }
  const front = q.match(/(\d+)\s*(?:ft|feet|फीट)\s*(?:front|सामना)/);
  if (front) f.front = front[1];
  const facing = [
    /north|उत्तर/,
    /south|दक्षिण/,
    /east|पूर्व/,
    /west|पश्चिम/,
  ].findIndex((r) => r.test(q));
  if (facing >= 0) f.facing = faces[facing];
  if (/main road|मुख्य सड़क/.test(q)) f.road = "1";
  if (/farming|खेती/.test(q)) f.purpose = "Farming";
  if (/warehouse|गोदाम/.test(q)) f.purpose = "Warehouse";
  const location =
    q.match(/(?:near | in )([a-z\s\u0900-\u097f]+)$/)?.[1] ||
    q.match(/^([^\d]+?)\s+(?:mein|में|me)\s/)?.[1];
  if (location && !location.includes("road")) f.q = location.trim();
  else if (!Object.keys(f).length) f.q = query;
  return f;
}
