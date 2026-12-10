import { type ExtractionFields } from "./extraction";

export type ExtractionSample = {
  id: string; name: string; category: string; state: string; referenceDate: string;
  images: { src: string; name: string; width: number; height: number }[];
  fields: ExtractionFields; note: string;
};
const receipts = [
  { src: "/datasets/extraction/harbor.png", name: "Harbor Cafe receipt", width: 640, height: 900 },
  { src: "/datasets/extraction/cedar.png", name: "Cedar Books receipt", width: 640, height: 900 },
  { src: "/datasets/extraction/market.png", name: "Sample Market receipt", width: 640, height: 900 },
  { src: "/datasets/extraction/station.png", name: "North Station receipt", width: 640, height: 900 },
];
export const extractionSamples: ExtractionSample[] = [
  {
    id: "shipping", name: "Shipping confirmation", category: "Text · copied values",
    state: "Order 4471 shipped on 2026-10-12. Package weight: 3.2 kg. Total paid: $1,234.50 USD. Pickup time: 14:30. Processing duration: 2 hours.",
    referenceDate: "2026-10-31", images: [],
    fields: {
      order_number: { type: "text", instructions: "Order number" },
      ship_date: { type: "date", instructions: "Date the order shipped" },
      weight_g: { type: "number", unit: "g", instructions: "Package weight" },
      total_paid: { type: "number", decimals: 2, unit: "USD", instructions: "Total paid" },
      pickup_time: { type: "time" },
      processing_minutes: { type: "duration", unit: "minutes", instructions: "Processing duration" },
      refund_reason: { type: "text", instructions: "Explicit reason for a refund, if present" },
    },
    note: "Copied values and unit conversion: the weight is 3,200 g, duration 120 minutes, and no refund reason is provided. Expected facts are independent of the model response.",
  },
  {
    id: "schedule", name: "Schedule and dates", category: "Text · temporal fields",
    state: "The review starts tomorrow at 09:15. Scheduled maintenance is 2026-11-03T18:30:00. Release dates: 2026-11-05, 2026-11-12, 2026-11-19. The workshop lasts 90 minutes.",
    referenceDate: "2026-10-31", images: [],
    fields: {
      review_date: { type: "date", instructions: "Review date" },
      review_time: { type: "time", instructions: "Review start time" },
      maintenance: { type: "datetime", instructions: "Scheduled maintenance timestamp" },
      release_dates: { type: "list", items: "date", instructions: "All release dates" },
      workshop_hours: { type: "duration", unit: "hours", decimals: 2, instructions: "Workshop duration" },
    },
    note: "The fixed reference date makes tomorrow November 1, 2026. The workshop lasts 1.5 hours. Time zones are not retained.",
  },
  {
    id: "computed-invoice", name: "Invoice arithmetic", category: "Text · preview limitations",
    state: "Invoice INV-2291 from Northwind Supply, issued 2026-09-02, net 30. 4 pallets at $250.00 each, shipping $80.00. Contact: Dana Ruiz, Priya Shah.",
    referenceDate: "2026-10-31", images: [],
    fields: {
      invoice_number: { type: "text" },
      due_date: { type: "date", instructions: "Issue date plus the net payment days" },
      total: { type: "number", decimals: 2, unit: "USD", instructions: "Amount due including shipping" },
      terms: { type: "duration", unit: "days", instructions: "Payment terms" },
      contacts: { type: "list", items: "text", instructions: "Contact people" },
      po_number: { type: "text", instructions: "Purchase order number" },
    },
    note: "Known hard case: the expected total is $1,080 and due date October 2. The preview may omit shipping, merge contacts, or confuse a purchase-order number with the invoice number. Inspect results rather than assuming confidence means correctness.",
  },
  {
    id: "receipt", name: "Cafe receipt", category: "Image · transcription",
    state: "", referenceDate: "2026-10-31", images: [receipts[0]],
    fields: {
      merchant: { type: "text", instructions: "Merchant name" },
      purchased_items: { type: "list", items: "text", instructions: "Names of purchased items" },
      total: { type: "number", decimals: 2, unit: "USD", instructions: "Total paid" },
      purchased_on: { type: "date", instructions: "Receipt date" },
    },
    note: "Original synthetic receipt. The total is $7.50. Image-only text appears as a transcription guess with value=null; lists may merge items.",
  },
  {
    id: "invoice-and-note", name: "Invoice plus payment note", category: "Text + image · combined evidence",
    state: "This invoice was paid by bank transfer on 2026-10-30. Payment reference: BANK-DEMO-42. No refund was requested.",
    referenceDate: "2026-10-31",
    images: [{ src: "/datasets/bounding-boxes/invoice.png", name: "Synthetic invoice", width: 760, height: 1000 }],
    fields: {
      invoice_number: { type: "text", instructions: "Invoice number on the document" },
      customer: { type: "text", instructions: "Customer billed on the document" },
      invoice_total: { type: "number", unit: "USD", decimals: 2, instructions: "Invoice total due" },
      payment_reference: { type: "text", instructions: "Payment reference from the note" },
      paid_on: { type: "date", instructions: "Payment date from the note" },
    },
    note: "The document contains INV-0042, Alex Sample, and $1,200. The note supplies payment metadata. State spans and image transcription have different provenance.",
  },
  {
    id: "expense-packet", name: "Four-receipt expense packet", category: "4 images + text · ordered evidence",
    state: "These receipts belong to one fictional trip. Report the receipt totals in image order. Claim reference: TRIP-DEMO-17.",
    referenceDate: "2026-10-31", images: receipts,
    fields: {
      claim_reference: { type: "text" },
      receipt_totals: { type: "list", items: "number", decimals: 2, instructions: "Receipt totals in image order" },
      receipt_dates: { type: "list", items: "date", instructions: "Receipt dates in image order" },
      merchants: { type: "list", items: "text", instructions: "Merchant names in image order" },
    },
    note: "All four images are sent in their visible order. Expected totals: [7.50, 14.50, 9.00, 18.00]. Text lists are a preview weakness; no invented fallback replaces model output.",
  },
];
